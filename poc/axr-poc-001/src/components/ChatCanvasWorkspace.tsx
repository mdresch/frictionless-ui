import React, { useEffect, useMemo, useRef, useState } from "react";
import { compileSpecToAdaptiveCard } from "../catalog/adaptiveCardCompiler";
import {
  interpretDesignStudioTurn,
  type CanvasDisplayMode,
  type ComposedPageSpec,
  type DesignBlock,
  type DesignBlockType,
} from "../catalog/designBlockCatalog";
import {
  STUDIO_PROVIDERS,
  type SupportedProviderId,
} from "../catalog/providerManifests";
import {
  composedSpecToW3cScreenLayout,
  loadScreenLayoutFromJson,
  loadScreenLayoutFromParsed,
  type W3cTokenOverrides,
} from "../catalog/screenLayoutLoader";
import { buildVisibleUiContext } from "../catalog/visibleUiContextBuilder";
import type { ContinuityHandoff, WaiAriaMetadata } from "../generated/contracts";
import {
  runStudioGovernanceCheck,
  type StudioGovernanceRecord,
} from "../runtime/studioGovernance";
import {
  MAX_VISIBLE_UI_CONTEXT_BYTES,
  parseContractJson,
} from "../contracts/validators";
import { DesignBlockRenderer } from "./DesignBlockRenderer";

interface ChatMessage {
  id: string;
  sender: "user" | "assistant";
  text: string;
  timestamp: string;
  versionNumber?: number;
  versionTitle?: string;
  versionMeta?: string;
  versionSpec?: ComposedPageSpec | null;
  versionWaiAria?: WaiAriaMetadata | null;
  versionTokenOverrides?: W3cTokenOverrides | null;
  blocked?: boolean;
}

export interface ChatCanvasWorkspaceProps {
  designProxyUrl?: string;
  maxContextBytes?: number;
}

const QUICK_STARTERS = [
  {
    id: "starter-dashboard",
    label: "1. SaaS Analytics Dashboard (KPIs + Chart + Table)",
    prompt:
      "Build a SaaS analytics dashboard with KPI cards, monthly revenue chart, and customers table",
  },
  {
    id: "starter-landing",
    label: "2. AI DevTool Landing Page (Hero + Features + Pricing + FAQ)",
    prompt:
      "Create a modern AI devtool landing page with hero, feature cards, pricing tiers, and FAQ",
  },
  {
    id: "starter-kanban",
    label: "3. Sprint Kanban Board + Metrics",
    prompt: "Build a sprint Kanban board with KPI metrics",
  },
  {
    id: "starter-offsite",
    label: "4. Offsite Comparison with Budget Sliders",
    prompt:
      "Compare 3 team offsites (Utrecht, Lisbon, Munich) with budget slider and Direct Rail filter",
  },
  {
    id: "starter-intranet",
    label: "5. SPFx Look Book: Intranet Home",
    prompt:
      "Create a SharePoint Look Book Intranet Organization Home portal with announcement banner, hero, department quick links, and document table",
  },
  {
    id: "starter-helpdesk",
    label: "6. SPFx Look Book: IT Help Desk",
    prompt:
      "Build a SharePoint Look Book IT Help Desk portal with ticket queue table, SLA metrics, incident form, and FAQ",
  },
  {
    id: "starter-onboarding",
    label: "7. SPFx Look Book: Employee Onboarding",
    prompt:
      "Create a SharePoint Look Book Employee Onboarding hub with welcome hero, Day-1 checklist, buddy resources, and setup form",
  },
] as const;

const STUDIO_BLOCK_CATALOG: Array<{ type: DesignBlockType; label: string }> = [
  { type: "hero", label: "Hero" },
  { type: "kpi_grid", label: "KPI Grid" },
  { type: "chart", label: "SVG Chart" },
  { type: "data_table", label: "Data Table" },
  { type: "card_grid", label: "Card Grid" },
  { type: "pricing_tiers", label: "Pricing Tiers" },
  { type: "kanban", label: "Kanban Board" },
  { type: "form_card", label: "Form Card" },
  { type: "controls_bar", label: "Controls Bar" },
  { type: "checklist", label: "Checklist" },
  { type: "faq", label: "FAQ Accordion" },
  { type: "callout", label: "Callout" },
];

const UNSAFE_PROXY_CONTENT_RE =
  /<script\b|javascript:|<\s*[a-z][^>]*\son[a-z]+\s*=|\bon(?:abort|afterprint|beforeunload|blur|change|click|contextmenu|copy|cut|dblclick|drag|drop|error|focus|focusin|focusout|hashchange|input|invalid|keydown|keypress|keyup|load|message|mousedown|mouseenter|mouseleave|mousemove|mouseout|mouseover|mouseup|paste|pointerdown|pointerup|popstate|reset|resize|scroll|select|submit|toggle|touchstart|touchend|unload|wheel)\s*=|document\.cookie/i;

export const ChatCanvasWorkspace: React.FC<ChatCanvasWorkspaceProps> = ({
  designProxyUrl: initialProxyUrl = "",
  maxContextBytes = MAX_VISIBLE_UI_CONTEXT_BYTES,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome-1",
      sender: "assistant",
      text: "Describe any SaaS dashboard, landing page, pricing calculator, kanban board, or form. I'll compose the UI on the right while AXR + RPAS verify every turn under the hood.",
      timestamp: "Ready",
    },
  ]);
  const [chatInput, setChatInput] = useState("");
  const [activeSpec, setActiveSpec] = useState<ComposedPageSpec | null>(null);
  const [activeVersion, setActiveVersion] = useState<number>(0);
  const [blockedReason, setBlockedReason] = useState<string | null>(null);
  const [previewTab, setPreviewTab] = useState<
    "preview" | "adaptive" | "spec" | "loader" | "governance"
  >("preview");
  const [providerId, setProviderId] =
    useState<SupportedProviderId>("fluent-ui");
  const [darkSurface, setDarkSurface] = useState(false);
  const [displayMode, setDisplayMode] =
    useState<CanvasDisplayMode>("fullscreen");
  const [copiedAdaptiveJson, setCopiedAdaptiveJson] = useState(false);
  const [copiedDesignJson, setCopiedDesignJson] = useState(false);
  const [activeWaiAria, setActiveWaiAria] = useState<WaiAriaMetadata | null>(
    null
  );
  const [activeTokenOverrides, setActiveTokenOverrides] =
    useState<W3cTokenOverrides | null>(null);
  const [layoutImportText, setLayoutImportText] = useState<string>("");
  const [layoutImportError, setLayoutImportError] = useState<string | null>(
    null
  );
  const [layoutImportSource, setLayoutImportSource] = useState<string | null>(
    null
  );

  const [proxyUrlInput, setProxyUrlInput] = useState(initialProxyUrl);
  const [governanceRecord, setGovernanceRecord] =
    useState<StudioGovernanceRecord | null>(null);
  const [governancePending, setGovernancePending] = useState(false);
  const [governanceError, setGovernanceError] = useState<string | null>(null);

  const versionCounterRef = useRef(0);
  const govSeqRef = useRef(0);
  const checkpointSeqRef = useRef(1);
  const chatBottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView?.({ behavior: "smooth" });
  }, [messages.length]);

  const surfaceBg =
    previewTab === "preview" && activeTokenOverrides?.surfaceBg
      ? activeTokenOverrides.surfaceBg
      : darkSurface
        ? "#09090b"
        : "#ffffff";

  const compiledAdaptiveCardJson = useMemo(
    () =>
      activeSpec
        ? JSON.stringify(compileSpecToAdaptiveCard(activeSpec, displayMode), null, 2)
        : null,
    [activeSpec, displayMode]
  );

  const visibleUiContextState = useMemo(() => {
    if (!activeSpec) {
      return null;
    }
    try {
      const built = buildVisibleUiContext({
        spec: activeSpec,
        providerId,
        displayMode,
        waiAria: activeWaiAria,
        maxContextBytes,
      });
      return { ok: true as const, ...built };
    } catch (err) {
      return {
        ok: false as const,
        error:
          err instanceof Error
            ? err.message
            : "Visible UI context failed bounded schema validation.",
        maxContextBytes,
      };
    }
  }, [activeSpec, providerId, displayMode, activeWaiAria, maxContextBytes]);

  const exportedScreenLayoutJson = useMemo(() => {
    if (!activeSpec) {
      return null;
    }
    try {
      return JSON.stringify(
        composedSpecToW3cScreenLayout(activeSpec, {
          providerId,
          darkSurface,
          displayMode,
          customTokens: activeTokenOverrides,
          customAria: activeWaiAria,
        }),
        null,
        2
      );
    } catch {
      return JSON.stringify(activeSpec, null, 2);
    }
  }, [
    activeSpec,
    providerId,
    darkSurface,
    displayMode,
    activeTokenOverrides,
    activeWaiAria,
  ]);

  function handleCopyAdaptiveJson() {
    if (!compiledAdaptiveCardJson) {
      return;
    }
    try {
      void Promise.resolve(
        navigator.clipboard?.writeText(compiledAdaptiveCardJson)
      ).catch(() => undefined);
    } catch {
      // Ignore clipboard failures in restricted environments
    }
    setCopiedAdaptiveJson(true);
    setTimeout(() => setCopiedAdaptiveJson(false), 1800);
  }

  function handleCopyDesignJson() {
    if (!exportedScreenLayoutJson) {
      return;
    }
    try {
      void Promise.resolve(
        navigator.clipboard?.writeText(exportedScreenLayoutJson)
      ).catch(() => undefined);
    } catch {
      // Ignore clipboard failures in restricted environments
    }
    setCopiedDesignJson(true);
    setTimeout(() => setCopiedDesignJson(false), 1800);
  }

  async function handleLoadLayoutJson(rawJson: string) {
    const trimmed = rawJson.trim();
    if (!trimmed) {
      setLayoutImportError(
        "Paste a strict W3C ScreenLayout JSON or Microsoft Adaptive Card v1.5 JSON payload before loading."
      );
      return;
    }

    const userMsg: ChatMessage = {
      id: `u-import-${Date.now()}-${Math.random()}`,
      sender: "user",
      text: `Load layout JSON (${trimmed.length} chars)`,
      timestamp: "JSON Import",
    };

    try {
      const loaded = loadScreenLayoutFromJson(trimmed, {
        providerId,
        darkSurface,
        displayMode,
      });

      const targetProvider = loaded.preferredProvider ?? providerId;
      const nextDark = loaded.darkSurface ?? darkSurface;
      const nextDisplay = loaded.displayMode ?? displayMode;

      const govRecord = await runStudioGovernanceCheck({
        runSeq: govSeqRef.current + 1,
        providerId: targetProvider,
        spec: loaded.spec,
        blockedUnsafe: false,
        priorSnapshot:
          governanceRecord &&
          governanceRecord.snapshot.decision.verdict === "allow"
            ? governanceRecord.snapshot
            : null,
        handoffReason:
          targetProvider !== providerId && governanceRecord
            ? "provider_swap"
            : undefined,
        checkpointSequence:
          targetProvider !== providerId && governanceRecord
            ? (checkpointSeqRef.current += 1)
            : checkpointSeqRef.current,
      });

      govSeqRef.current += 1;
      setGovernanceRecord(govRecord);
      setGovernanceError(null);

      if (govRecord.snapshot.decision.verdict !== "allow") {
        const denyReason = `RPAS denied imported layout (verdict=${govRecord.snapshot.decision.verdict}).`;
        versionCounterRef.current += 1;
        const v = versionCounterRef.current;
        setLayoutImportError(denyReason);
        setBlockedReason(denyReason);
        setActiveSpec(null);
        setActiveWaiAria(null);
        setActiveTokenOverrides(null);
        setActiveVersion(v);
        setMessages((prev) => [
          ...prev,
          userMsg,
          {
            id: `a-import-deny-${Date.now()}`,
            sender: "assistant",
            text: denyReason,
            timestamp: "Blocked",
            versionNumber: v,
            versionTitle: "Imported Layout Denied by RPAS",
            versionMeta: "RPAS Stage 5 fail-closed",
            versionSpec: null,
            blocked: true,
          },
        ]);
        return;
      }

      versionCounterRef.current += 1;
      const v = versionCounterRef.current;
      setProviderId(targetProvider);
      setDarkSurface(nextDark);
      setDisplayMode(nextDisplay);
      setActiveSpec(loaded.spec);
      setActiveWaiAria(loaded.waiAria);
      setActiveTokenOverrides(loaded.tokenOverrides);
      setLayoutImportError(null);
      setLayoutImportSource(loaded.sourceFormat);
      setBlockedReason(null);
      setActiveVersion(v);
      setPreviewTab("preview");

      const formatLabel =
        loaded.sourceFormat === "adaptive-card-v1.5"
          ? "Adaptive Card v1.5"
          : "W3C ScreenLayout";
      setMessages((prev) => [
        ...prev,
        userMsg,
        {
          id: `a-import-${Date.now()}`,
          sender: "assistant",
          text: `Loaded "${loaded.spec.title}" from ${formatLabel} (${loaded.spec.blocks.length} Ajv-validated blocks · WAI-ARIA role=${loaded.waiAria.landmarkRole}, WCAG ${loaded.waiAria.wcagLevel} · DTCG v2025.10 tokens) and verified via RPAS.`,
          timestamp: "Loaded",
          versionNumber: v,
          versionTitle: loaded.spec.title,
          versionMeta: `${loaded.spec.blocks.length} blocks · ${formatLabel}`,
          versionSpec: loaded.spec,
          versionWaiAria: loaded.waiAria,
          versionTokenOverrides: loaded.tokenOverrides,
          blocked: false,
        },
      ]);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Failed schema validation for screen layout JSON.";
      versionCounterRef.current += 1;
      const v = versionCounterRef.current;
      setLayoutImportError(msg);
      setBlockedReason(`Rejected imported layout JSON (fail-closed): ${msg}`);
      setActiveSpec(null);
      setActiveWaiAria(null);
      setActiveTokenOverrides(null);
      setActiveVersion(v);
      setMessages((prev) => [
        ...prev,
        userMsg,
        {
          id: `a-import-err-${Date.now()}`,
          sender: "assistant",
          text: msg,
          timestamp: "Blocked",
          versionNumber: v,
          versionTitle: "Invalid Layout JSON Blocked",
          versionMeta: "Ajv / parseContractJson fail-closed",
          versionSpec: null,
          blocked: true,
        },
      ]);
      void triggerUnderTheHoodGovernance({
        targetProvider: providerId,
        spec: null,
        blockedUnsafe: true,
        priorRecord: null,
      });
    }
  }

  async function triggerUnderTheHoodGovernance(params: {
    targetProvider: SupportedProviderId;
    spec: ComposedPageSpec | null;
    blockedUnsafe: boolean;
    priorRecord?: StudioGovernanceRecord | null;
    handoffReason?: ContinuityHandoff["handoffReason"];
  }) {
    govSeqRef.current += 1;
    const seq = govSeqRef.current;
    setGovernancePending(true);
    setGovernanceError(null);

    try {
      const nextCheckpoint = params.handoffReason
        ? (checkpointSeqRef.current += 1)
        : checkpointSeqRef.current;

      let govUiContext = null;
      let govUiContextBytes: number | undefined;
      if (params.spec && !params.blockedUnsafe) {
        try {
          const built = buildVisibleUiContext({
            spec: params.spec,
            providerId: params.targetProvider,
            displayMode,
            waiAria: activeWaiAria,
            maxContextBytes,
          });
          govUiContext = built.context;
          govUiContextBytes = built.byteLength;
        } catch {
          govUiContext = null;
        }
      }

      const record = await runStudioGovernanceCheck({
        runSeq: seq,
        providerId: params.targetProvider,
        spec: params.spec,
        blockedUnsafe: params.blockedUnsafe,
        priorSnapshot: params.priorRecord?.snapshot ?? null,
        handoffReason: params.handoffReason,
        checkpointSequence: nextCheckpoint,
        visibleUiContext: govUiContext,
        visibleUiContextBytes: govUiContextBytes,
      });

      if (govSeqRef.current === seq) {
        setGovernanceRecord(record);
      }
    } catch (err) {
      if (govSeqRef.current === seq) {
        setGovernanceError(
          err instanceof Error ? err.message : "AXR governance verification failed"
        );
      }
    } finally {
      if (govSeqRef.current === seq) {
        setGovernancePending(false);
      }
    }
  }

  async function handleSendPrompt(rawText: string) {
    const text = rawText.trim();
    if (!text) {
      return;
    }

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}-${Math.random()}`,
      sender: "user",
      text,
      timestamp: "Prompt",
    };

    if (visibleUiContextState && !visibleUiContextState.ok) {
      const blockMsg = `Blocked at Stage 1 UI Context Boundary (${maxContextBytes} B cap): ${visibleUiContextState.error}`;
      versionCounterRef.current += 1;
      const v = versionCounterRef.current;
      setBlockedReason(blockMsg);
      setActiveSpec(null);
      setActiveWaiAria(null);
      setActiveTokenOverrides(null);
      setLayoutImportSource(null);
      setLayoutImportError(null);
      setActiveVersion(v);
      setPreviewTab("preview");
      setChatInput("");
      setMessages((prev) => [
        ...prev,
        userMsg,
        {
          id: `a-ctx-block-${Date.now()}`,
          sender: "assistant",
          text: blockMsg,
          timestamp: "Blocked",
          versionNumber: v,
          versionTitle: "UI Context Limit Exceeded",
          versionMeta: `Stage 1 fail-closed (> ${maxContextBytes} B)`,
          versionSpec: null,
          blocked: true,
        },
      ]);
      await triggerUnderTheHoodGovernance({
        targetProvider: providerId,
        spec: null,
        blockedUnsafe: true,
        priorRecord: null,
      });
      return;
    }

    const trimmedProxy = proxyUrlInput.trim();
    let outcome = interpretDesignStudioTurn(text, activeSpec);

    let proxyAria: WaiAriaMetadata | null = null;
    let proxyTokens: W3cTokenOverrides | null = null;
    let proxyFormatMeta: string | null = null;

    // Optional live backend composer (/v1/design/compose) when explicitly configured:
    if (trimmedProxy && !outcome.rejectedUnsafe) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 4000);
        const resp = await fetch(trimmedProxy, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            rawPrompt: text,
            currentSpec: activeSpec,
            ...(visibleUiContextState?.ok
              ? {
                  visibleUiContext: visibleUiContextState.context,
                  maxContextBytes,
                }
              : {}),
          }),
          signal: controller.signal,
        });
        clearTimeout(timer);

        const rawBody = await resp.text();
        if (!resp.ok || UNSAFE_PROXY_CONTENT_RE.test(rawBody)) {
          outcome = {
            spec: null,
            assistantReply:
              "Blocked at Stage 1 Safety Boundary: remote design proxy returned an unsafe or rejected response.",
            versionTitle: "Unsafe Proxy Output Blocked",
            versionMeta: `RPAS Stage 1 fail-closed (${resp.status})`,
            rejectedUnsafe: true,
          };
        } else {
          const parsed = parseContractJson(rawBody) as Record<string, unknown>;
          const rawCandidate = parsed.spec ?? parsed;
          const loadedProxy = loadScreenLayoutFromParsed(rawCandidate, {
            providerId: outcome.suggestedProvider ?? providerId,
            darkSurface: outcome.darkSurface ?? darkSurface,
            displayMode: outcome.displayMode ?? displayMode,
          });
          proxyAria = loadedProxy.waiAria;
          proxyTokens = loadedProxy.tokenOverrides;
          proxyFormatMeta = loadedProxy.sourceFormat;
          outcome = {
            spec: loadedProxy.spec,
            suggestedProvider:
              loadedProxy.preferredProvider ?? outcome.suggestedProvider,
            darkSurface: loadedProxy.darkSurface ?? outcome.darkSurface,
            displayMode: loadedProxy.displayMode ?? outcome.displayMode,
            assistantReply:
              typeof parsed.assistantReply === "string"
                ? parsed.assistantReply
                : `Generated "${loadedProxy.spec.title}" via schema-validated W3C proxy (${loadedProxy.sourceFormat}) and verified via AXR + RPAS.`,
            versionTitle: loadedProxy.spec.title,
            versionMeta: `${loadedProxy.spec.blocks.length} blocks · W3C Proxy`,
            rejectedUnsafe: false,
          };
        }
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : "Design proxy payload failed schema validation or timed out";
        outcome = {
          spec: null,
          assistantReply: `Blocked at Stage 1 Safety Boundary: remote design proxy returned an unsafe or rejected response (${msg}).`,
          versionTitle: "Design Proxy Fail-Closed",
          versionMeta: "Ajv / RPAS Stage 1 fail-closed",
          rejectedUnsafe: true,
        };
      }
    }

    const nextProvider = outcome.suggestedProvider ?? providerId;
    if (outcome.suggestedProvider) {
      setProviderId(outcome.suggestedProvider);
    }
    if (outcome.darkSurface !== undefined) {
      setDarkSurface(outcome.darkSurface);
    }
    if (outcome.displayMode !== undefined) {
      setDisplayMode(outcome.displayMode);
    }

    if (outcome.rejectedUnsafe) {
      versionCounterRef.current += 1;
      const v = versionCounterRef.current;
      setBlockedReason(outcome.assistantReply);
      setActiveSpec(null);
      setActiveWaiAria(null);
      setActiveTokenOverrides(null);
      setLayoutImportSource(null);
      setLayoutImportError(null);
      setActiveVersion(v);
      setPreviewTab("preview");
      setChatInput("");
      setMessages((prev) => [
        ...prev,
        userMsg,
        {
          id: `a-${Date.now()}-${Math.random()}`,
          sender: "assistant",
          text: outcome.assistantReply,
          timestamp: "Blocked",
          versionNumber: v,
          versionTitle: outcome.versionTitle,
          versionMeta: outcome.versionMeta,
          versionSpec: null,
          blocked: true,
        },
      ]);

      await triggerUnderTheHoodGovernance({
        targetProvider: nextProvider,
        spec: null,
        blockedUnsafe: true,
        priorRecord: null,
      });
      return;
    }

    setBlockedReason(null);
    if (outcome.spec) {
      versionCounterRef.current += 1;
      const v = versionCounterRef.current;
      setActiveSpec(outcome.spec);
      setActiveWaiAria(proxyAria);
      setActiveTokenOverrides(proxyTokens);
      setLayoutImportSource(proxyFormatMeta);
      setLayoutImportError(null);
      setActiveVersion(v);
      setPreviewTab("preview");
      setChatInput("");
      setMessages((prev) => [
        ...prev,
        userMsg,
        {
          id: `a-${Date.now()}-${Math.random()}`,
          sender: "assistant",
          text: outcome.assistantReply,
          timestamp: `v${v}`,
          versionNumber: v,
          versionTitle: outcome.versionTitle,
          versionMeta: outcome.versionMeta,
          versionSpec: outcome.spec,
          versionWaiAria: proxyAria,
          versionTokenOverrides: proxyTokens,
        },
      ]);

      await triggerUnderTheHoodGovernance({
        targetProvider: nextProvider,
        spec: outcome.spec,
        blockedUnsafe: false,
        priorRecord:
          outcome.suggestedProvider &&
          outcome.suggestedProvider !== providerId &&
          governanceRecord &&
          governanceRecord.snapshot.decision.verdict === "allow"
            ? governanceRecord
            : null,
        handoffReason:
          outcome.suggestedProvider && outcome.suggestedProvider !== providerId
            ? "provider_swap"
            : undefined,
      });
    } else {
      setChatInput("");
      setMessages((prev) => [
        ...prev,
        userMsg,
        {
          id: `a-${Date.now()}-${Math.random()}`,
          sender: "assistant",
          text: outcome.assistantReply,
          timestamp: "Reply",
        },
      ]);
    }
  }

  function handleSwitchProvider(nextProvider: SupportedProviderId) {
    if (nextProvider === providerId) {
      return;
    }
    setProviderId(nextProvider);

    if (activeSpec && !blockedReason) {
      void triggerUnderTheHoodGovernance({
        targetProvider: nextProvider,
        spec: activeSpec,
        blockedUnsafe: false,
        priorRecord:
          governanceRecord && governanceRecord.snapshot.decision.verdict === "allow"
            ? governanceRecord
            : null,
        handoffReason:
          governanceRecord && governanceRecord.snapshot.decision.verdict === "allow"
            ? "provider_swap"
            : undefined,
      });
    }
  }

  function handleRestoreVersion(msg: ChatMessage) {
    if (msg.versionNumber === undefined) {
      return;
    }
    if (msg.blocked) {
      setBlockedReason(msg.text);
      setActiveSpec(null);
      setActiveWaiAria(null);
      setActiveTokenOverrides(null);
      setActiveVersion(msg.versionNumber);
      setPreviewTab("preview");
      void triggerUnderTheHoodGovernance({
        targetProvider: providerId,
        spec: null,
        blockedUnsafe: true,
        priorRecord: null,
      });
      return;
    }
    if (msg.versionSpec) {
      setBlockedReason(null);
      setActiveSpec(msg.versionSpec);
      setActiveWaiAria(msg.versionWaiAria ?? null);
      setActiveTokenOverrides(msg.versionTokenOverrides ?? null);
      setLayoutImportError(null);
      setActiveVersion(msg.versionNumber);
      setPreviewTab("preview");
      void triggerUnderTheHoodGovernance({
        targetProvider: providerId,
        spec: msg.versionSpec,
        blockedUnsafe: false,
        priorRecord: null,
      });
    }
  }

  function handleResetStudio() {
    versionCounterRef.current = 0;
    govSeqRef.current += 1;
    checkpointSeqRef.current = 1;
    setActiveSpec(null);
    setActiveWaiAria(null);
    setActiveTokenOverrides(null);
    setLayoutImportError(null);
    setLayoutImportSource(null);
    setActiveVersion(0);
    setBlockedReason(null);
    setPreviewTab("preview");
    setDarkSurface(false);
    setDisplayMode("fullscreen");
    setGovernanceRecord(null);
    setGovernancePending(false);
    setGovernanceError(null);
    setMessages([
      {
        id: "reset-1",
        sender: "assistant",
        text: "Cleared canvas. Ask for a SaaS analytics dashboard, landing page, pricing calculator, kanban board, or custom UI below.",
        timestamp: "Ready",
      },
    ]);
  }

  function handleUpdateBlock(
    blockId: string,
    updater: (block: DesignBlock) => DesignBlock
  ) {
    setActiveSpec((prev) => {
      if (!prev) {
        return prev;
      }
      return {
        ...prev,
        blocks: prev.blocks.map((b) => (b.id === blockId ? updater(b) : b)),
      };
    });
  }

  const routeSlug = blockedReason
    ? "blocked"
    : activeSpec
      ? `${activeSpec.routeSlug}/v${activeVersion}`
      : "new-app";

  const decisionVerdict = governanceRecord?.snapshot.decision.verdict;
  const govBadgeLabel = governancePending
    ? "Verifying AXR..."
    : blockedReason ||
        decisionVerdict === "deny" ||
        decisionVerdict === "fail_closed_fallback"
      ? "RPAS Blocked"
      : decisionVerdict === "allow"
        ? "RPAS Verified"
        : "AXR Ready";

  const govBadgeColors =
    govBadgeLabel === "RPAS Verified"
      ? { bg: "#ecfdf5", border: "#a7f3d0", fg: "#065f46" }
      : govBadgeLabel === "RPAS Blocked"
        ? { bg: "#fef2f2", border: "#fecaca", fg: "#991b1b" }
        : { bg: "#f4f4f5", border: "#e4e4e7", fg: "#52525b" };

  return (
    <div
      style={{
        flex: 1,
        minHeight: 0,
        display: "flex",
        flexDirection: "row",
        background: "#f4f4f5",
      }}
    >
      {/* LEFT PANE: v0-STYLE CHAT WINDOW */}
      <section
        aria-label="Workspace Chat"
        style={{
          width: "36%",
          minWidth: 310,
          maxWidth: 450,
          borderRight: "1px solid #e4e4e7",
          background: "#ffffff",
          display: "flex",
          flexDirection: "column",
          minHeight: 0,
        }}
      >
        <div
          style={{
            height: 44,
            flexShrink: 0,
            padding: "0 14px",
            borderBottom: "1px solid #f4f4f5",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <h2 style={{ margin: 0, fontSize: 13, fontWeight: 600, color: "#09090b" }}>
              Studio Chat
            </h2>
            {activeVersion > 0 && (
              <span
                style={{
                  fontSize: 11,
                  padding: "1px 6px",
                  borderRadius: 5,
                  background: "#f4f4f5",
                  color: "#52525b",
                  fontWeight: 600,
                }}
              >
                {`v${activeVersion}`}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={handleResetStudio}
            style={{
              padding: "4px 9px",
              fontSize: 11,
              fontWeight: 500,
              borderRadius: 6,
              border: "1px solid #e4e4e7",
              background: "#ffffff",
              color: "#52525b",
              cursor: "pointer",
            }}
          >
            New Chat
          </button>
        </div>

        <div
          role="log"
          aria-label="Conversation History"
          style={{
            flex: 1,
            minHeight: 0,
            overflowY: "auto",
            padding: "14px 16px",
            display: "flex",
            flexDirection: "column",
            gap: 12,
          }}
        >
          {messages.map((m) => {
            const isSelectedVersion =
              m.versionNumber !== undefined && m.versionNumber === activeVersion;
            return (
              <div
                key={m.id}
                style={{
                  alignSelf: m.sender === "user" ? "flex-end" : "stretch",
                  maxWidth: m.sender === "user" ? "88%" : "100%",
                  display: "grid",
                  gap: 6,
                }}
              >
                <div
                  style={{
                    padding: m.sender === "user" ? "9px 12px" : "6px 8px",
                    borderRadius: 10,
                    background:
                      m.sender === "user"
                        ? "#f4f4f5"
                        : m.blocked
                          ? "#fef2f2"
                          : "#ffffff",
                    border:
                      m.sender === "user"
                        ? "1px solid #e4e4e7"
                        : m.blocked
                          ? "1px solid #fecaca"
                          : "none",
                    color: m.blocked ? "#991b1b" : "#18181b",
                    fontSize: 13,
                    lineHeight: 1.48,
                  }}
                >
                  {m.sender === "assistant" && (
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                        marginBottom: 4,
                        fontSize: 11,
                        fontWeight: 600,
                        color: m.blocked ? "#b91c1c" : "#71717a",
                      }}
                    >
                      <span
                        style={{
                          width: 16,
                          height: 16,
                          borderRadius: 4,
                          background: m.blocked ? "#dc2626" : "#09090b",
                          color: "#ffffff",
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: 9,
                        }}
                      >
                        v
                      </span>
                      <span>Builder</span>
                      <span>{`· ${m.timestamp}`}</span>
                    </div>
                  )}
                  <div>{m.text}</div>
                </div>

                {m.versionNumber !== undefined && (
                  <button
                    type="button"
                    onClick={() => handleRestoreVersion(m)}
                    style={{
                      textAlign: "left",
                      padding: "9px 11px",
                      borderRadius: 9,
                      border: isSelectedVersion
                        ? m.blocked
                          ? "1px solid #ef4444"
                          : "1px solid #09090b"
                        : "1px solid #e4e4e7",
                      background: m.blocked ? "#fff5f5" : "#fafafa",
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 10,
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: 12,
                          fontWeight: 600,
                          color: m.blocked ? "#991b1b" : "#09090b",
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        {m.versionTitle}
                      </div>
                      <div style={{ fontSize: 11, color: "#71717a", marginTop: 2 }}>
                        {m.versionMeta}
                      </div>
                    </div>
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 700,
                        padding: "3px 7px",
                        borderRadius: 6,
                        background: isSelectedVersion
                          ? m.blocked
                            ? "#dc2626"
                            : "#09090b"
                          : "#e4e4e7",
                        color: isSelectedVersion ? "#fafafa" : "#52525b",
                        flexShrink: 0,
                      }}
                    >
                      {`v${m.versionNumber}`}
                    </span>
                  </button>
                )}
              </div>
            );
          })}
          <div ref={chatBottomRef} />
        </div>

        <div
          style={{
            padding: "8px 14px",
            borderTop: "1px solid #f4f4f5",
            background: "#fafafa",
            display: "grid",
            gap: 4,
            flexShrink: 0,
            maxHeight: 168,
            overflowY: "auto",
          }}
        >
          <span
            style={{
              fontSize: 10,
              fontWeight: 700,
              textTransform: "uppercase",
              letterSpacing: "0.05em",
              color: "#71717a",
            }}
          >
            Starter Designs
          </span>
          {QUICK_STARTERS.map((q) => (
            <button
              key={q.id}
              type="button"
              onClick={() => void handleSendPrompt(q.prompt)}
              style={{
                textAlign: "left",
                padding: "5px 8px",
                fontSize: 11,
                borderRadius: 6,
                border: "1px solid #e4e4e7",
                background: "#ffffff",
                color: "#27272a",
                cursor: "pointer",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
              title={q.prompt}
            >
              {q.label}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSendPrompt(chatInput);
          }}
          style={{
            padding: "10px 14px 12px",
            background: "#ffffff",
            flexShrink: 0,
          }}
        >
          <div
            style={{
              border: "1px solid #d4d4d8",
              borderRadius: 12,
              padding: "9px 11px",
              background: "#ffffff",
              boxShadow: "0 2px 10px rgba(9, 9, 11, 0.04)",
              display: "grid",
              gap: 8,
            }}
          >
            <textarea
              id="workspace-chat-input"
              aria-label="Chat Request Input"
              rows={2}
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void handleSendPrompt(chatInput);
                }
              }}
              placeholder="Ask for a SaaS dashboard, landing page, pricing calculator, or tweak blocks..."
              style={{
                width: "100%",
                resize: "none",
                border: "none",
                outline: "none",
                fontFamily: "inherit",
                fontSize: 13,
                lineHeight: 1.4,
                color: "#09090b",
                background: "transparent",
              }}
            />

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
                paddingTop: 6,
                borderTop: "1px solid #f4f4f5",
              }}
            >
              <span
                aria-label="Visible UI Context Meter"
                style={{
                  fontSize: 11,
                  color:
                    visibleUiContextState && !visibleUiContextState.ok
                      ? "#991b1b"
                      : "#71717a",
                  fontWeight:
                    visibleUiContextState && !visibleUiContextState.ok ? 600 : 400,
                }}
              >
                {!visibleUiContextState
                  ? `Enter to build · ${Math.round(maxContextBytes / 1024)} KB context cap`
                  : visibleUiContextState.ok
                    ? `UI Context: ${visibleUiContextState.byteLength} / ${maxContextBytes} B`
                    : `UI Context Over Limit (> ${maxContextBytes} B) — Blocked`}
              </span>
              <button
                type="submit"
                style={{
                  padding: "6px 12px",
                  borderRadius: 8,
                  border: "none",
                  background: "#09090b",
                  color: "#fafafa",
                  fontWeight: 600,
                  fontSize: 12,
                  cursor: "pointer",
                }}
              >
                Send ↑
              </button>
            </div>
          </div>
        </form>
      </section>

      {/* RIGHT PANE: LIVE BROWSER PREVIEW CANVAS */}
      <section
        aria-label="Live UI Canvas"
        style={{
          flex: 1,
          minWidth: 0,
          padding: 12,
          display: "flex",
          flexDirection: "column",
          minHeight: 0,
        }}
      >
        <div
          style={{
            flex: 1,
            minHeight: 0,
            background: surfaceBg,
            border: "1px solid #e4e4e7",
            borderRadius: 12,
            boxShadow: "0 6px 24px rgba(9, 9, 11, 0.06)",
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
          }}
        >
          {/* Browser Chrome Header */}
          <div
            style={{
              minHeight: 44,
              flexShrink: 0,
              padding: "6px 12px",
              background: "#fafafa",
              borderBottom: "1px solid #e4e4e7",
              display: "flex",
              flexWrap: "wrap",
              gap: 10,
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div style={{ display: "inline-flex", gap: 5 }} aria-hidden="true">
                <span style={{ width: 10, height: 10, borderRadius: "50%", background: "#e4e4e7" }} />
                <span style={{ width: 10, height: 10, borderRadius: "50%", background: "#e4e4e7" }} />
                <span style={{ width: 10, height: 10, borderRadius: "50%", background: "#e4e4e7" }} />
              </div>

              <div
                role="tablist"
                aria-label="Canvas View Mode"
                style={{
                  display: "inline-flex",
                  padding: 2,
                  borderRadius: 7,
                  background: "#f4f4f5",
                  border: "1px solid #e4e4e7",
                }}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={previewTab === "preview"}
                  onClick={() => setPreviewTab("preview")}
                  style={{
                    padding: "4px 10px",
                    borderRadius: 5,
                    border: "none",
                    fontSize: 11,
                    fontWeight: previewTab === "preview" ? 600 : 500,
                    background: previewTab === "preview" ? "#ffffff" : "transparent",
                    color: previewTab === "preview" ? "#09090b" : "#71717a",
                    boxShadow:
                      previewTab === "preview"
                        ? "0 1px 2px rgba(0,0,0,0.06)"
                        : "none",
                    cursor: "pointer",
                  }}
                >
                  Preview
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={previewTab === "adaptive"}
                  onClick={() => setPreviewTab("adaptive")}
                  style={{
                    padding: "4px 10px",
                    borderRadius: 5,
                    border: "none",
                    fontSize: 11,
                    fontWeight: previewTab === "adaptive" ? 600 : 500,
                    background: previewTab === "adaptive" ? "#ffffff" : "transparent",
                    color: previewTab === "adaptive" ? "#09090b" : "#71717a",
                    boxShadow:
                      previewTab === "adaptive"
                        ? "0 1px 2px rgba(0,0,0,0.06)"
                        : "none",
                    cursor: "pointer",
                  }}
                >
                  Adaptive Card JSON
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={previewTab === "spec"}
                  onClick={() => setPreviewTab("spec")}
                  style={{
                    padding: "4px 10px",
                    borderRadius: 5,
                    border: "none",
                    fontSize: 11,
                    fontWeight: previewTab === "spec" ? 600 : 500,
                    background: previewTab === "spec" ? "#ffffff" : "transparent",
                    color: previewTab === "spec" ? "#09090b" : "#71717a",
                    boxShadow:
                      previewTab === "spec"
                        ? "0 1px 2px rgba(0,0,0,0.06)"
                        : "none",
                    cursor: "pointer",
                  }}
                >
                  Design JSON
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={previewTab === "loader"}
                  onClick={() => setPreviewTab("loader")}
                  style={{
                    padding: "4px 10px",
                    borderRadius: 5,
                    border: "none",
                    fontSize: 11,
                    fontWeight: previewTab === "loader" ? 600 : 500,
                    background: previewTab === "loader" ? "#ffffff" : "transparent",
                    color: previewTab === "loader" ? "#09090b" : "#71717a",
                    boxShadow:
                      previewTab === "loader"
                        ? "0 1px 2px rgba(0,0,0,0.06)"
                        : "none",
                    cursor: "pointer",
                  }}
                >
                  Load Layout JSON
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={previewTab === "governance"}
                  onClick={() => setPreviewTab("governance")}
                  style={{
                    padding: "4px 10px",
                    borderRadius: 5,
                    border: "none",
                    fontSize: 11,
                    fontWeight: previewTab === "governance" ? 600 : 500,
                    background: previewTab === "governance" ? "#ffffff" : "transparent",
                    color: previewTab === "governance" ? "#09090b" : "#71717a",
                    boxShadow:
                      previewTab === "governance"
                        ? "0 1px 2px rgba(0,0,0,0.06)"
                        : "none",
                    cursor: "pointer",
                  }}
                >
                  AXR Governance
                </button>
              </div>
            </div>

            <div
              style={{
                padding: "3px 10px",
                borderRadius: 6,
                background: "#ffffff",
                border: "1px solid #e4e4e7",
                fontSize: 11,
                color: "#71717a",
                fontFamily: "ui-monospace, monospace",
              }}
            >
              {`preview.local/app/${routeSlug}`}
            </div>

            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <button
                type="button"
                onClick={() => setPreviewTab("governance")}
                title="Inspect under-the-hood AXR + RPAS verification"
                style={{
                  padding: "3px 8px",
                  borderRadius: 999,
                  fontSize: 11,
                  fontWeight: 700,
                  border: `1px solid ${govBadgeColors.border}`,
                  background: govBadgeColors.bg,
                  color: govBadgeColors.fg,
                  cursor: "pointer",
                }}
              >
                {govBadgeLabel}
              </button>

              <div style={{ display: "inline-flex", gap: 3, flexWrap: "wrap" }}>
                {STUDIO_PROVIDERS.map((prov) => (
                  <button
                    key={prov.id}
                    type="button"
                    onClick={() => handleSwitchProvider(prov.id)}
                    aria-pressed={providerId === prov.id}
                    title={prov.label}
                    style={{
                      padding: "3px 7px",
                      borderRadius: 5,
                      fontSize: 11,
                      cursor: "pointer",
                      border:
                        providerId === prov.id
                          ? "1px solid #09090b"
                          : "1px solid #e4e4e7",
                      background: providerId === prov.id ? "#09090b" : "#ffffff",
                      color: providerId === prov.id ? "#fafafa" : "#52525b",
                      fontWeight: providerId === prov.id ? 600 : 500,
                    }}
                  >
                    {prov.shortLabel}
                  </button>
                ))}
              </div>

              <div
                role="group"
                aria-label="Copilot & SPFx Display Mode"
                style={{ display: "inline-flex", gap: 3 }}
              >
                {(
                  [
                    { id: "fullscreen", label: "Fullscreen" },
                    { id: "inline", label: "Inline" },
                    { id: "compact_320", label: "320px" },
                  ] as const
                ).map((modeOpt) => (
                  <button
                    key={modeOpt.id}
                    type="button"
                    aria-pressed={displayMode === modeOpt.id}
                    onClick={() => setDisplayMode(modeOpt.id)}
                    style={{
                      padding: "3px 7px",
                      borderRadius: 5,
                      fontSize: 11,
                      cursor: "pointer",
                      border:
                        displayMode === modeOpt.id
                          ? "1px solid #09090b"
                          : "1px solid #e4e4e7",
                      background:
                        displayMode === modeOpt.id ? "#09090b" : "#ffffff",
                      color:
                        displayMode === modeOpt.id ? "#fafafa" : "#52525b",
                      fontWeight: displayMode === modeOpt.id ? 600 : 500,
                    }}
                  >
                    {modeOpt.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                aria-pressed={darkSurface}
                onClick={() => setDarkSurface((d) => !d)}
                style={{
                  padding: "3px 8px",
                  borderRadius: 5,
                  fontSize: 11,
                  cursor: "pointer",
                  border: "1px solid #e4e4e7",
                  background: darkSurface ? "#18181b" : "#ffffff",
                  color: darkSurface ? "#fafafa" : "#52525b",
                  fontWeight: 500,
                }}
              >
                {darkSurface ? "Dark" : "Light"}
              </button>
            </div>
          </div>

          {/* Scrollable Preview Body */}
          <div
            style={{
              flex: 1,
              minHeight: 0,
              overflowY: "auto",
              padding: 20,
              background:
                previewTab === "preview"
                  ? surfaceBg
                  : "#fafafa",
              color: previewTab === "preview" && darkSurface ? "#fafafa" : "#09090b",
            }}
          >
            {previewTab === "adaptive" ? (
              <div style={{ maxWidth: 880, margin: "0 auto", display: "grid", gap: 10 }}>
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 10,
                  }}
                >
                  <div style={{ display: "grid", gap: 2 }}>
                    <h2 style={{ margin: 0, fontSize: 15, color: "#09090b" }}>
                      Microsoft Adaptive Card v1.5 Payload
                    </h2>
                    <span style={{ fontSize: 12, color: "#71717a" }}>
                      Portable declarative schema for Teams Bots, Copilot Agents, Outlook, and Viva Connections ACEs
                    </span>
                  </div>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    <button
                      type="button"
                      onClick={() => {
                        handleSwitchProvider("adaptive-cards");
                        setPreviewTab("preview");
                      }}
                      style={{
                        padding: "5px 10px",
                        borderRadius: 6,
                        border: "1px solid #09090b",
                        background: "#09090b",
                        color: "#fafafa",
                        fontSize: 11,
                        fontWeight: 600,
                        cursor: "pointer",
                      }}
                    >
                      Render in Adaptive Cards Preview
                    </button>
                    <button
                      type="button"
                      disabled={!compiledAdaptiveCardJson}
                      onClick={handleCopyAdaptiveJson}
                      style={{
                        padding: "5px 10px",
                        borderRadius: 6,
                        border: "1px solid #d4d4d8",
                        background: "#ffffff",
                        color: "#18181b",
                        fontSize: 11,
                        fontWeight: 600,
                        cursor: compiledAdaptiveCardJson ? "pointer" : "not-allowed",
                      }}
                    >
                      {copiedAdaptiveJson ? "Copied!" : "Copy JSON"}
                    </button>
                    <button
                      type="button"
                      disabled={!compiledAdaptiveCardJson}
                      onClick={() => {
                        if (compiledAdaptiveCardJson) {
                          setLayoutImportText(compiledAdaptiveCardJson);
                          void handleLoadLayoutJson(compiledAdaptiveCardJson);
                        }
                      }}
                      style={{
                        padding: "5px 10px",
                        borderRadius: 6,
                        border: "1px solid #d4d4d8",
                        background: "#ffffff",
                        color: "#0f4c81",
                        fontSize: 11,
                        fontWeight: 600,
                        cursor: compiledAdaptiveCardJson ? "pointer" : "not-allowed",
                      }}
                    >
                      Import Card Back to Canvas
                    </button>
                  </div>
                </div>
                <pre
                  aria-label="Generated Adaptive Card JSON"
                  style={{
                    margin: 0,
                    padding: 14,
                    borderRadius: 8,
                    border: "1px solid #e4e4e7",
                    background: "#ffffff",
                    color: "#18181b",
                    fontSize: 12,
                    lineHeight: 1.5,
                    overflowX: "auto",
                  }}
                >
                  {compiledAdaptiveCardJson ??
                    "// No composed page yet. Ask in Studio Chat to generate a Microsoft Adaptive Card v1.5 payload."}
                </pre>
              </div>
            ) : previewTab === "spec" ? (
              <div style={{ maxWidth: 880, margin: "0 auto", display: "grid", gap: 10 }}>
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 10,
                  }}
                >
                  <div style={{ display: "grid", gap: 2 }}>
                    <h2 style={{ margin: 0, fontSize: 15, color: "#09090b" }}>
                      W3C ScreenLayout v0.2 JSON
                    </h2>
                    <span style={{ fontSize: 12, color: "#71717a" }}>
                      {activeSpec
                        ? `${activeSpec.blocks.length} active blocks · Draft 2020-12 + WAI-ARIA + W3C DTCG v2025.10`
                        : "Empty"}
                    </span>
                  </div>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    <button
                      type="button"
                      disabled={!exportedScreenLayoutJson}
                      onClick={handleCopyDesignJson}
                      style={{
                        padding: "5px 10px",
                        borderRadius: 6,
                        border: "1px solid #d4d4d8",
                        background: "#ffffff",
                        color: "#18181b",
                        fontSize: 11,
                        fontWeight: 600,
                        cursor: exportedScreenLayoutJson ? "pointer" : "not-allowed",
                      }}
                    >
                      {copiedDesignJson ? "Copied Screen JSON!" : "Copy Screen JSON"}
                    </button>
                    <button
                      type="button"
                      disabled={!exportedScreenLayoutJson}
                      onClick={() => {
                        if (exportedScreenLayoutJson) {
                          setLayoutImportText(exportedScreenLayoutJson);
                          setLayoutImportError(null);
                          setPreviewTab("loader");
                        }
                      }}
                      style={{
                        padding: "5px 10px",
                        borderRadius: 6,
                        border: "1px solid #09090b",
                        background: "#09090b",
                        color: "#fafafa",
                        fontSize: 11,
                        fontWeight: 600,
                        cursor: exportedScreenLayoutJson ? "pointer" : "not-allowed",
                      }}
                    >
                      Edit &amp; Re-Load JSON
                    </button>
                  </div>
                </div>
                <pre
                  aria-label="Generated Design JSON"
                  style={{
                    margin: 0,
                    padding: 14,
                    borderRadius: 8,
                    border: "1px solid #e4e4e7",
                    background: "#ffffff",
                    color: "#18181b",
                    fontSize: 12,
                    lineHeight: 1.5,
                    overflowX: "auto",
                  }}
                >
                  {exportedScreenLayoutJson ??
                    "// No composed page yet. Ask in Studio Chat or Load Layout JSON to inspect strict W3C ScreenLayout v0.2 JSON."}
                </pre>
              </div>
            ) : previewTab === "loader" ? (
              <div style={{ maxWidth: 880, margin: "0 auto", display: "grid", gap: 12 }}>
                <div style={{ display: "grid", gap: 3 }}>
                  <h2 style={{ margin: 0, fontSize: 15, color: "#09090b" }}>
                    W3C ScreenLayout &amp; Adaptive Card JSON Loader
                  </h2>
                  <p style={{ margin: 0, fontSize: 12, color: "#52525b", lineHeight: 1.5 }}>
                    Paste or upload either a strict <code>ScreenLayout</code> JSON (Draft 2020-12 + WAI-ARIA + W3C DTCG v2025.10 tokens) or a Microsoft <code>AdaptiveCard</code> v1.5 JSON. Every payload is verified fail-closed via <code>parseContractJson</code>, Ajv, and AXR + RPAS before rendering across any of the 12 providers.
                  </p>
                </div>

                <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
                  <button
                    type="button"
                    onClick={() => void handleLoadLayoutJson(layoutImportText)}
                    style={{
                      padding: "6px 12px",
                      borderRadius: 6,
                      border: "1px solid #09090b",
                      background: "#09090b",
                      color: "#fafafa",
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    Validate &amp; Load Layout
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLayoutImportError(null);
                      setLayoutImportText(
                        JSON.stringify(
                          {
                            $schema:
                              "https://fui.architecture/schemas/axr-contract-001/v0.2/screen-layout.schema.json",
                            contractId: "AXR-CONTRACT-001",
                            contractVersion: "0.2",
                            objectType: "ScreenLayout",
                            pageId: "w3c-sample-screen",
                            title: "W3C DTCG Violet Control Screen",
                            routeSlug: "w3c/control-screen",
                            archetypeLabel: "W3C DTCG v2025.10 + WAI-ARIA Screen",
                            layoutMode: "single",
                            displayMode: "fullscreen",
                            preferredProvider: "fluent-ui",
                            darkSurface: false,
                            waiAria: {
                              landmarkRole: "main",
                              label: "W3C DTCG Violet Control Screen",
                              wcagLevel: "AA",
                              headingLevel: 1,
                              liveRegionPoliteness: "polite",
                            },
                            designTokens: {
                              $schema:
                                "https://www.designtokens.org/schemas/2025.10/format.json",
                              color: {
                                surface: {
                                  $type: "color",
                                  $value: {
                                    colorSpace: "srgb",
                                    components: [1, 1, 1],
                                    hex: "#ffffff",
                                  },
                                },
                                accent: {
                                  $type: "color",
                                  $value: {
                                    colorSpace: "srgb",
                                    components: [0.43, 0.16, 0.85],
                                    hex: "#6d28d9",
                                  },
                                },
                                textPrimary: {
                                  $type: "color",
                                  $value: "#09090b",
                                },
                              },
                              dimension: {
                                radius: {
                                  $type: "dimension",
                                  $value: { value: 12, unit: "px" },
                                },
                                gap: {
                                  $type: "dimension",
                                  $value: "16px",
                                },
                              },
                            },
                            blocks: [
                              {
                                id: "w3c-callout-sample",
                                type: "callout",
                                ariaLabel: "W3C Validation Banner",
                                tone: "success",
                                title: "W3C DTCG & WAI-ARIA Verified",
                                body: "Loaded directly from strict screen-layout.schema.json with purple DTCG tokens.",
                              },
                              {
                                id: "w3c-kpi-sample",
                                type: "kpi_grid",
                                ariaLabel: "Schema Metrics",
                                items: [
                                  {
                                    id: "m-1",
                                    label: "Contrast Ratio",
                                    value: "8.4:1",
                                    delta: "WCAG AA Verified",
                                    positive: true,
                                  },
                                ],
                              },
                            ],
                          },
                          null,
                          2
                        )
                      );
                    }}
                    style={{
                      padding: "6px 10px",
                      borderRadius: 6,
                      border: "1px solid #d4d4d8",
                      background: "#ffffff",
                      color: "#18181b",
                      fontSize: 11,
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    Load Sample W3C JSON
                  </button>
                  <button
                    type="button"
                    disabled={!exportedScreenLayoutJson}
                    onClick={() => {
                      if (exportedScreenLayoutJson) {
                        setLayoutImportError(null);
                        setLayoutImportText(exportedScreenLayoutJson);
                      }
                    }}
                    style={{
                      padding: "6px 10px",
                      borderRadius: 6,
                      border: "1px solid #d4d4d8",
                      background: "#ffffff",
                      color: "#18181b",
                      fontSize: 11,
                      fontWeight: 600,
                      cursor: exportedScreenLayoutJson ? "pointer" : "not-allowed",
                    }}
                  >
                    Fill Active W3C JSON
                  </button>
                  <label
                    style={{
                      padding: "5px 10px",
                      borderRadius: 6,
                      border: "1px dashed #d4d4d8",
                      background: "#ffffff",
                      color: "#52525b",
                      fontSize: 11,
                      cursor: "pointer",
                    }}
                  >
                    Upload .json
                    <input
                      type="file"
                      accept=".json,application/json"
                      aria-label="Upload Layout JSON File"
                      style={{ display: "none" }}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          void file.text().then((content) => {
                            setLayoutImportError(null);
                            setLayoutImportText(content);
                          });
                        }
                      }}
                    />
                  </label>
                  {layoutImportSource && !layoutImportError && (
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 600,
                        color: "#065f46",
                      }}
                    >
                      {`Last loaded format: ${layoutImportSource}`}
                    </span>
                  )}
                </div>

                {layoutImportError && (
                  <div
                    role="alert"
                    style={{
                      padding: 12,
                      borderRadius: 8,
                      border: "1px solid #fecaca",
                      background: "#fef2f2",
                      color: "#991b1b",
                      fontSize: 12,
                      lineHeight: 1.5,
                    }}
                  >
                    {`Layout JSON rejected (fail-closed): ${layoutImportError}`}
                  </div>
                )}

                <textarea
                  aria-label="Import Layout JSON Input"
                  rows={16}
                  value={layoutImportText}
                  onChange={(e) => setLayoutImportText(e.target.value)}
                  placeholder='Paste ScreenLayout JSON (with "waiAria" and "designTokens") or AdaptiveCard v1.5 JSON...'
                  style={{
                    width: "100%",
                    boxSizing: "border-box",
                    padding: 12,
                    borderRadius: 8,
                    border: "1px solid #d4d4d8",
                    background: "#ffffff",
                    color: "#09090b",
                    fontSize: 12,
                    fontFamily: "ui-monospace, monospace",
                    lineHeight: 1.5,
                    resize: "vertical",
                  }}
                />
              </div>
            ) : previewTab === "governance" ? (
              <div
                aria-label="Under-the-Hood AXR Governance Panel"
                style={{ maxWidth: 880, margin: "0 auto", display: "grid", gap: 14 }}
              >
                <div style={{ display: "grid", gap: 4 }}>
                  <h2 style={{ margin: 0, fontSize: 16, color: "#09090b" }}>
                    AXR + RPAS Verification Telemetry
                  </h2>
                  <p style={{ margin: 0, fontSize: 12, color: "#52525b" }}>
                    Every chat turn and provider swap executes Stage 1 safety screening, Stage 2 context redaction, ContinuityHandoff, RPAS decision verification, and SHA-256 OutcomeEvidence under the hood.
                  </p>
                </div>

                {governanceError && (
                  <div
                    role="alert"
                    style={{
                      padding: 12,
                      borderRadius: 8,
                      border: "1px solid #fecaca",
                      background: "#fef2f2",
                      color: "#991b1b",
                      fontSize: 12,
                    }}
                  >
                    {governanceError}
                  </div>
                )}

                {!governanceRecord ? (
                  <div
                    style={{
                      padding: 16,
                      borderRadius: 8,
                      border: "1px dashed #d4d4d8",
                      background: "#ffffff",
                      color: "#52525b",
                      fontSize: 13,
                    }}
                  >
                    No active composition yet. Generate a UI in Studio Chat to inspect its 7-stage AXR trace, redacted fields, ContinuityHandoff, and SHA-256 OutcomeEvidence.
                  </div>
                ) : (
                  <div style={{ display: "grid", gap: 12 }}>
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                        gap: 10,
                      }}
                    >
                      <div
                        style={{
                          padding: 12,
                          borderRadius: 8,
                          border: "1px solid #e4e4e7",
                          background: "#ffffff",
                        }}
                      >
                        <div style={{ fontSize: 11, color: "#71717a" }}>RPAS Decision</div>
                        <strong style={{ fontSize: 14, color: "#09090b" }}>
                          {governanceRecord.snapshot.decision.verdict}
                        </strong>
                        <div style={{ fontSize: 11, color: "#71717a", marginTop: 2 }}>
                          {governanceRecord.snapshot.decision.decisionId}
                        </div>
                      </div>

                      <div
                        style={{
                          padding: 12,
                          borderRadius: 8,
                          border: "1px solid #e4e4e7",
                          background: "#ffffff",
                        }}
                      >
                        <div style={{ fontSize: 11, color: "#71717a" }}>Stage 2 Redacted Fields</div>
                        <strong style={{ fontSize: 14, color: "#09090b" }}>
                          {governanceRecord.snapshot.redactedContextFields.join(", ") || "none"}
                        </strong>
                        <div style={{ fontSize: 11, color: "#71717a", marginTop: 2 }}>
                          Stripped before preview surface
                        </div>
                      </div>

                      <div
                        style={{
                          padding: 12,
                          borderRadius: 8,
                          border: "1px solid #e4e4e7",
                          background: "#ffffff",
                        }}
                      >
                        <div style={{ fontSize: 11, color: "#71717a" }}>Stage 7 SHA-256 Evidence</div>
                        <strong
                          style={{
                            fontSize: 12,
                            fontFamily: "ui-monospace, monospace",
                            color: "#09090b",
                            wordBreak: "break-all",
                          }}
                        >
                          {governanceRecord.snapshot.outcomeEvidence.evidenceDigest}
                        </strong>
                        <div style={{ fontSize: 11, color: "#71717a", marginTop: 2 }}>
                          {`${governanceRecord.snapshot.outcomeEvidence.executionCompletionStatus} · ${governanceRecord.snapshot.outcomeEvidence.businessOutcomeStatus}`}
                        </div>
                      </div>
                    </div>

                    {governanceRecord.handoff && (
                      <div
                        style={{
                          padding: 12,
                          borderRadius: 8,
                          border: "1px solid #bfdbfe",
                          background: "#eff6ff",
                          color: "#1e3a8a",
                          fontSize: 12,
                          display: "grid",
                          gap: 4,
                        }}
                      >
                        <strong>AXR-CONTRACT-002 ContinuityHandoff Verified</strong>
                        <div>
                          {`Swap: ${governanceRecord.handoff.sourceProvider.providerId} → ${governanceRecord.handoff.targetProvider.providerId} · reason=${governanceRecord.handoff.handoffReason} · checkpoint=${governanceRecord.handoff.checkpointSequence}`}
                        </div>
                        <div>
                          {`inheritedPermissionsAllowed: ${String(
                            governanceRecord.handoff.inheritedPermissionsAllowed
                          )} · re-verified verdict=${governanceRecord.snapshot.decision.verdict}`}
                        </div>
                      </div>
                    )}

                    <div
                      style={{
                        padding: 12,
                        borderRadius: 8,
                        border: "1px solid #e4e4e7",
                        background: "#ffffff",
                        display: "grid",
                        gap: 6,
                      }}
                    >
                      <strong style={{ fontSize: 12, color: "#09090b" }}>
                        7-Stage AXR Pipeline Trace
                      </strong>
                      {governanceRecord.snapshot.stageTrace.map((st, idx) => (
                        <div
                          key={`${idx}-${st.stage}`}
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            gap: 10,
                            fontSize: 12,
                            padding: "4px 0",
                            borderBottom: "1px solid #f4f4f5",
                          }}
                        >
                          <span style={{ color: "#18181b", fontWeight: 500 }}>
                            {`${idx + 1}. ${st.stage}`}
                          </span>
                          <span style={{ color: "#52525b" }}>
                            {`${st.status} — ${st.summary}`}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <details
                  style={{
                    padding: 12,
                    borderRadius: 8,
                    border: "1px solid #e4e4e7",
                    background: "#ffffff",
                    fontSize: 12,
                  }}
                >
                  <summary style={{ cursor: "pointer", fontWeight: 600, color: "#09090b" }}>
                    Optional Remote Design Proxy (/v1/design/compose)
                  </summary>
                  <div style={{ marginTop: 8, display: "grid", gap: 6 }}>
                    <label htmlFor="design-proxy-url-input" style={{ color: "#52525b" }}>
                      Leave blank for instant deterministic local composition, or point to an HTTP JSON composer endpoint.
                    </label>
                    <input
                      id="design-proxy-url-input"
                      aria-label="Design Proxy URL"
                      type="url"
                      value={proxyUrlInput}
                      onChange={(e) => setProxyUrlInput(e.target.value)}
                      placeholder="http://127.0.0.1:4182/v1/design/compose"
                      style={{
                        padding: "7px 10px",
                        borderRadius: 6,
                        border: "1px solid #d4d4d8",
                        fontSize: 12,
                      }}
                    />
                  </div>
                </details>
              </div>
            ) : blockedReason ? (
              <div
                role="alert"
                style={{
                  maxWidth: 640,
                  margin: "48px auto",
                  padding: 20,
                  borderRadius: 12,
                  border: "1px solid #fecaca",
                  background: "#fef2f2",
                  color: "#991b1b",
                  display: "grid",
                  gap: 8,
                }}
              >
                <strong style={{ fontSize: 15 }}>
                  Blocked at Stage 1 Safety Boundary
                </strong>
                <div style={{ fontSize: 13, lineHeight: 1.5 }}>{blockedReason}</div>
                <div style={{ fontSize: 12, color: "#b91c1c" }}>
                  No unsafe markup or authority override reached the Live UI Canvas (fail-closed fallback active).
                </div>
              </div>
            ) : !activeSpec ? (
              <div
                style={{
                  maxWidth: 680,
                  margin: "48px auto",
                  padding: 28,
                  borderRadius: 14,
                  border: `1px dashed ${darkSurface ? "#3f3f46" : "#d4d4d8"}`,
                  background: darkSurface ? "#18181b" : "#fafafa",
                  textAlign: "center",
                  display: "grid",
                  gap: 14,
                }}
              >
                <strong style={{ fontSize: 17 }}>
                  Canvas Empty — Describe Any UI to Build
                </strong>
                <p
                  style={{
                    margin: 0,
                    fontSize: 13,
                    color: darkSurface ? "#a1a1aa" : "#71717a",
                    lineHeight: 1.5,
                  }}
                >
                  Pick a Starter Design on the left or describe your own SaaS dashboard, landing page, form, pricing calculator, or kanban board. Switch live across all 12 real UI providers (Fluent, MUI, Radix, shadcn/ui, Ant Design, Mantine, Chakra UI, React Aria, IBM Carbon, Headless UI, HeroUI, Adaptive Cards) while AXR + RPAS guard every turn under the hood.
                </p>
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    justifyContent: "center",
                    gap: 6,
                    marginTop: 4,
                  }}
                >
                  {STUDIO_BLOCK_CATALOG.map((blk) => (
                    <span
                      key={blk.type}
                      style={{
                        fontSize: 11,
                        padding: "3px 9px",
                        borderRadius: 999,
                        border: `1px solid ${darkSurface ? "#3f3f46" : "#e4e4e7"}`,
                        background: darkSurface ? "#09090b" : "#ffffff",
                        color: darkSurface ? "#d4d4d8" : "#52525b",
                      }}
                    >
                      {blk.label}
                    </span>
                  ))}
                </div>
              </div>
            ) : (
              <DesignBlockRenderer
                spec={activeSpec}
                providerId={providerId}
                darkSurface={darkSurface}
                displayMode={displayMode}
                waiAria={activeWaiAria}
                tokenOverrides={activeTokenOverrides}
                onUpdateBlock={handleUpdateBlock}
              />
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
