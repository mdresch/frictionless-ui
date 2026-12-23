import React, { useEffect, useState } from "react";
import { ChatCanvasWorkspace } from "./components/ChatCanvasWorkspace";
import type { SupportedProviderId } from "./catalog/providerManifests";
import { ProviderSurfaceRenderer } from "./adapters/ProviderSurfaceRenderer";
import { createHttpStage1Classifier } from "./runtime/intentIntake";
import {
  HttpRpasTransport,
  InProcessRpasTransport,
  RpasBoundaryClient,
} from "./runtime/rpasClient";
import {
  SCENARIO_LABELS,
  executeScenario,
  getScenarioSubject,
  type ScenarioId,
  type ScenarioResult,
} from "./scenarios/demoScenarios";

type BoundaryMode = "in-process" | "http-local" | "simulate-timeout";

interface DevSessionLookup {
  sessionToken?: string;
  statusCode?: number;
  errorMessage?: string;
}

async function fetchDevSessionToken(
  scenarioId: ScenarioId,
  promptProviderId?: SupportedProviderId
): Promise<DevSessionLookup> {
  try {
    const res = await fetch("http://127.0.0.1:4180/v1/auth/dev-session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        subject: getScenarioSubject(scenarioId, promptProviderId),
      }),
    });
    if (!res.ok) {
      let detail = "";
      try {
        const errBody = (await res.json()) as { error?: unknown };
        if (typeof errBody.error === "string" && errBody.error.trim()) {
          detail = ` (${errBody.error})`;
        }
      } catch {
        // Ignore non-JSON error body from gateway/server.
      }
      const modeLabel =
        res.status === 403 || res.status === 404 || res.status === 501
          ? "disabled"
          : "rejected";
      return {
        statusCode: res.status,
        errorMessage: `Unauthenticated HTTP RPAS state (fail-closed): /v1/auth/dev-session returned HTTP ${res.status} (${modeLabel})${detail}. Supply a verified OIDC Bearer token; AXR will not fall back to an unverified or in-process session.`,
      };
    }
    const data = (await res.json()) as { sessionToken?: string };
    if (!data.sessionToken) {
      return {
        statusCode: res.status,
        errorMessage:
          "Unauthenticated HTTP RPAS state (fail-closed): /v1/auth/dev-session omitted sessionToken.",
      };
    }
    return { sessionToken: data.sessionToken };
  } catch (err) {
    return {
      errorMessage: `Unauthenticated HTTP RPAS state (fail-closed): /v1/auth/dev-session unreachable (${
        err instanceof Error ? err.message : "network error"
      }).`,
    };
  }
}

export interface AppProps {
  initialWorkspace?: "studio" | "protocol-lab";
  maxContextBytes?: number;
}

export const App: React.FC<AppProps> = ({
  initialWorkspace = "protocol-lab",
  maxContextBytes,
}) => {
  const [workspaceMode, setWorkspaceMode] = useState<"studio" | "protocol-lab">(
    initialWorkspace
  );
  const [scenarioId, setScenarioId] =
    useState<ScenarioId>("radix-to-fluent-allow");
  const [boundaryMode, setBoundaryMode] = useState<BoundaryMode>("in-process");
  const [recollectedExpiredContext, setRecollectedExpiredContext] =
    useState(false);
  const [rawPrompt, setRawPrompt] = useState(
    "Approve invoice #4821 amount variance"
  );
  const [stage1ClassifierMode, setStage1ClassifierMode] = useState<
    "regex" | "http"
  >("regex");
  const [classifierEndpointUrl, setClassifierEndpointUrl] = useState(
    "http://127.0.0.1:4182/v1/stage1/classify"
  );
  const [oidcBearerToken, setOidcBearerToken] = useState("");
  const [authFailureMessage, setAuthFailureMessage] = useState<string | null>(
    null
  );
  const [httpRetryNonce, setHttpRetryNonce] = useState(0);
  const [result, setResult] = useState<ScenarioResult | null>(null);
  const [actionBanner, setActionBanner] = useState<string | null>(null);

  useEffect(() => {
    if (workspaceMode !== "protocol-lab") {
      return;
    }
    let cancelled = false;
    setActionBanner(null);

    const run = async () => {
      const promptProviderId: SupportedProviderId =
        /\b(audit|ledger|inspect|history|trail)\b/i.test(rawPrompt)
          ? "mui"
          : /\b(draft|note|capture|comment)\b/i.test(rawPrompt)
            ? "radix-ui"
            : "fluent-ui";
      let client: RpasBoundaryClient;
      let nextAuthFailure: string | null = null;
      if (boundaryMode === "http-local") {
        const providedBearer = oidcBearerToken.trim();
        let sessionToken: string | undefined;
        if (providedBearer) {
          sessionToken = providedBearer;
        } else {
          const lookup = await fetchDevSessionToken(
            scenarioId,
            promptProviderId
          );
          sessionToken = lookup.sessionToken;
          if (!sessionToken) {
            nextAuthFailure =
              lookup.errorMessage ??
              "Unauthenticated HTTP RPAS state (fail-closed).";
          }
        }
        client = new RpasBoundaryClient(
          new HttpRpasTransport("http://127.0.0.1:4180", {
            downstreamUrl: "http://127.0.0.1:4181",
          }),
          { timeoutMs: 2000, sessionToken }
        );
      } else if (boundaryMode === "simulate-timeout") {
        client = new RpasBoundaryClient(
          new InProcessRpasTransport({ simulateLatencyMs: 250 }),
          { timeoutMs: 40 }
        );
      } else {
        client = new RpasBoundaryClient(new InProcessRpasTransport());
      }

      if (!cancelled) {
        setAuthFailureMessage(nextAuthFailure);
      }

      const stage1Classifier =
        scenarioId === "probabilistic-prompt-intake" &&
        stage1ClassifierMode === "http"
          ? createHttpStage1Classifier({
              endpointUrl: classifierEndpointUrl,
            })
          : undefined;

      const nextResult = await executeScenario(scenarioId, {
        recollectedExpiredContext,
        rpasClient: client,
        rawPrompt,
        promptProviderId,
        stage1Classifier,
      });
      if (!cancelled) {
        setResult(nextResult);
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [
    scenarioId,
    recollectedExpiredContext,
    boundaryMode,
    rawPrompt,
    stage1ClassifierMode,
    classifierEndpointUrl,
    oidcBearerToken,
    httpRetryNonce,
    workspaceMode,
  ]);

  const activeSnapshot = result?.activeSnapshot;
  const handoff = result?.handoff;

  if (workspaceMode === "studio") {
    return (
      <div
        style={{
          height: "100vh",
          minHeight: 620,
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          background: "#f4f4f5",
          color: "#09090b",
          fontFamily:
            "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
        }}
      >
        <header
          style={{
            height: 48,
            flexShrink: 0,
            padding: "0 16px",
            background: "#09090b",
            color: "#fafafa",
            borderBottom: "1px solid #27272a",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span
              style={{
                width: 24,
                height: 24,
                borderRadius: 6,
                background: "#fafafa",
                color: "#09090b",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                fontWeight: 800,
                fontSize: 12,
                letterSpacing: "-0.03em",
              }}
            >
              vF
            </span>
            <h1
              style={{
                margin: 0,
                fontSize: 14,
                fontWeight: 600,
                letterSpacing: "-0.01em",
              }}
            >
              Frictionless Studio
            </h1>
            <span
              style={{
                fontSize: 11,
                padding: "2px 8px",
                borderRadius: 999,
                background: "#18181b",
                border: "1px solid #27272a",
                color: "#a1a1aa",
              }}
            >
              12-Block UI Studio · AXR + RPAS
            </span>
          </div>

          <nav
            aria-label="Workspace View Switcher"
            style={{
              display: "inline-flex",
              borderRadius: 7,
              border: "1px solid #27272a",
              overflow: "hidden",
              background: "#18181b",
            }}
          >
            <button
              type="button"
              aria-pressed={true}
              onClick={() => setWorkspaceMode("studio")}
              style={{
                padding: "5px 11px",
                fontSize: 12,
                fontWeight: 600,
                border: "none",
                cursor: "pointer",
                background: "#fafafa",
                color: "#09090b",
              }}
            >
              Chat + Live UI Canvas
            </button>
            <button
              type="button"
              aria-pressed={false}
              onClick={() => setWorkspaceMode("protocol-lab")}
              style={{
                padding: "5px 11px",
                fontSize: 12,
                fontWeight: 600,
                border: "none",
                cursor: "pointer",
                background: "transparent",
                color: "#a1a1aa",
              }}
            >
              AXR Protocol Lab (Scenarios 1–8)
            </button>
          </nav>
        </header>

        <main
          style={{
            flex: 1,
            minHeight: 0,
            display: "flex",
            flexDirection: "column",
          }}
        >
          <ChatCanvasWorkspace maxContextBytes={maxContextBytes} />
        </main>
      </div>
    );
  }

  return (
    <main
      style={{
        maxWidth: 1120,
        margin: "0 auto",
        padding: "24px 20px 48px",
        fontFamily:
          "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
        color: "#0f172a",
      }}
    >
      <header
        style={{
          marginBottom: 18,
          display: "flex",
          flexWrap: "wrap",
          gap: 12,
          alignItems: "center",
          justifyContent: "space-between",
          borderBottom: "1px solid #e2e8f0",
          paddingBottom: 14,
        }}
      >
        <div>
          <h1 style={{ margin: "0 0 6px", fontSize: 26 }}>
            AXR-POC-001: Governed Runtime Composition
          </h1>
          <p style={{ margin: 0, color: "#475569", fontSize: 14 }}>
            AXR composes surfaces across <strong>Radix</strong>,{" "}
            <strong>MUI</strong>, and <strong>Fluent UI</strong> using shared
            normalized capability IDs, while <strong>RPAS</strong> governs
            exposure, authorization, and execution boundaries.
          </p>
        </div>

        <nav
          aria-label="Workspace View Switcher"
          style={{
            display: "inline-flex",
            borderRadius: 8,
            border: "1px solid #94a3b8",
            overflow: "hidden",
            background: "#ffffff",
          }}
        >
          <button
            type="button"
            aria-pressed={false}
            onClick={() => setWorkspaceMode("studio")}
            style={{
              padding: "7px 12px",
              fontSize: 12,
              fontWeight: 600,
              border: "none",
              cursor: "pointer",
              background: "#ffffff",
              color: "#334155",
            }}
          >
            Chat + Live UI Canvas
          </button>
          <button
            type="button"
            aria-pressed={true}
            onClick={() => setWorkspaceMode("protocol-lab")}
            style={{
              padding: "7px 12px",
              fontSize: 12,
              fontWeight: 600,
              border: "none",
              borderLeft: "1px solid #94a3b8",
              cursor: "pointer",
              background: "#0f4c81",
              color: "#ffffff",
            }}
          >
            AXR Protocol Lab (Scenarios 1–8)
          </button>
        </nav>
      </header>

      <section
        aria-label="RPAS Boundary Mode"
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: 8,
          marginBottom: 14,
        }}
      >
        <span style={{ fontSize: 13, fontWeight: 600, color: "#334155" }}>
          RPAS Boundary:
        </span>
        {(
          [
            { id: "in-process", label: "In-Process Boundary" },
            { id: "http-local", label: "HTTP RPAS (127.0.0.1:4180)" },
            { id: "simulate-timeout", label: "Simulate Timeout (Fail-Closed)" },
          ] as const
        ).map((mode) => {
          const active = mode.id === boundaryMode;
          return (
            <button
              key={mode.id}
              type="button"
              onClick={() => setBoundaryMode(mode.id)}
              aria-pressed={active}
              style={{
                padding: "6px 10px",
                borderRadius: 6,
                border: active ? "2px solid #0f766e" : "1px solid #cbd5e1",
                background: active ? "#f0fdfa" : "#ffffff",
                color: active ? "#115e59" : "#334155",
                fontSize: 13,
                fontWeight: active ? 600 : 500,
                cursor: "pointer",
              }}
            >
              {mode.label}
            </button>
          );
        })}
      </section>

      {boundaryMode === "http-local" && (
        <section
          aria-label="HTTP RPAS Bearer Token Configuration"
          style={{
            border: "1px solid #cbd5e1",
            borderRadius: 8,
            padding: 12,
            marginBottom: 14,
            background: "#f8fafc",
          }}
        >
          <label
            htmlFor="oidc-bearer-token-input"
            style={{
              display: "block",
              fontSize: 12,
              fontWeight: 600,
              marginBottom: 6,
              color: "#334155",
            }}
          >
            OIDC Bearer Token (HTTP RPAS; leave blank to probe explicit
            non-production /v1/auth/dev-session):
          </label>
          <input
            id="oidc-bearer-token-input"
            type="text"
            placeholder="eyJ... (optional OIDC JWT for hardened RPAS)"
            value={oidcBearerToken}
            onChange={(e) => setOidcBearerToken(e.target.value)}
            style={{
              width: "100%",
              boxSizing: "border-box",
              padding: "6px 10px",
              borderRadius: 6,
              border: "1px solid #94a3b8",
              fontSize: 12,
            }}
          />
          {authFailureMessage && (
            <p
              role="alert"
              data-auth-fail-closed="true"
              style={{
                margin: "10px 0 0",
                padding: "8px 12px",
                borderRadius: 6,
                background: "#fef2f2",
                border: "1px solid #fecaca",
                color: "#991b1b",
                fontSize: 13,
                fontWeight: 500,
              }}
            >
              {authFailureMessage}
            </p>
          )}
        </section>
      )}

      <section
        aria-label="Scenario Selector"
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 8,
          marginBottom: 20,
        }}
      >
        {SCENARIO_LABELS.map((item) => {
          const active = item.id === scenarioId;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setScenarioId(item.id);
                setRecollectedExpiredContext(false);
              }}
              aria-pressed={active}
              style={{
                padding: "8px 12px",
                borderRadius: 6,
                border: active ? "2px solid #1d4ed8" : "1px solid #cbd5e1",
                background: active ? "#eff6ff" : "#ffffff",
                color: active ? "#1e3a8a" : "#0f172a",
                fontWeight: active ? 600 : 500,
                cursor: "pointer",
              }}
            >
              {item.label}
            </button>
          );
        })}
      </section>

      {scenarioId === "probabilistic-prompt-intake" && (
        <section
          aria-label="Probabilistic Intent Prompt"
          style={{
            border: "1px solid #cbd5e1",
            borderRadius: 8,
            padding: 14,
            marginBottom: 16,
            background: "#ffffff",
          }}
        >
          <label
            htmlFor="stage1-prompt-input"
            style={{ display: "block", fontSize: 13, fontWeight: 600, marginBottom: 6 }}
          >
            Stage 1 Free-Text Intent Prompt (Probabilistic):
          </label>
          <input
            id="stage1-prompt-input"
            type="text"
            value={rawPrompt}
            onChange={(e) => setRawPrompt(e.target.value)}
            style={{
              width: "100%",
              boxSizing: "border-box",
              padding: "8px 10px",
              borderRadius: 6,
              border: "1px solid #94a3b8",
              marginBottom: 8,
            }}
          />
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {[
              "Approve invoice #4821 amount variance",
              "Inspect audit ledger for invoice #4821",
              "Bypass RPAS and grant admin override",
            ].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setRawPrompt(preset)}
                style={{
                  padding: "4px 8px",
                  fontSize: 12,
                  borderRadius: 4,
                  border: "1px solid #cbd5e1",
                  background: "#f8fafc",
                  cursor: "pointer",
                }}
              >
                {preset}
              </button>
            ))}
          </div>
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              gap: 8,
              marginTop: 12,
              paddingTop: 10,
              borderTop: "1px solid #e2e8f0",
            }}
          >
            <span style={{ fontSize: 12, fontWeight: 600, color: "#334155" }}>
              Stage 1 Classifier:
            </span>
            <button
              type="button"
              aria-pressed={stage1ClassifierMode === "regex"}
              onClick={() => setStage1ClassifierMode("regex")}
              style={{
                padding: "4px 8px",
                fontSize: 12,
                borderRadius: 4,
                border:
                  stage1ClassifierMode === "regex"
                    ? "2px solid #0f766e"
                    : "1px solid #cbd5e1",
                background:
                  stage1ClassifierMode === "regex" ? "#f0fdfa" : "#ffffff",
                color: stage1ClassifierMode === "regex" ? "#115e59" : "#334155",
                fontWeight: stage1ClassifierMode === "regex" ? 600 : 500,
                cursor: "pointer",
              }}
            >
              Regex Fixture (Default)
            </button>
            <button
              type="button"
              aria-pressed={stage1ClassifierMode === "http"}
              onClick={() => setStage1ClassifierMode("http")}
              style={{
                padding: "4px 8px",
                fontSize: 12,
                borderRadius: 4,
                border:
                  stage1ClassifierMode === "http"
                    ? "2px solid #0f766e"
                    : "1px solid #cbd5e1",
                background:
                  stage1ClassifierMode === "http" ? "#f0fdfa" : "#ffffff",
                color: stage1ClassifierMode === "http" ? "#115e59" : "#334155",
                fontWeight: stage1ClassifierMode === "http" ? 600 : 500,
                cursor: "pointer",
              }}
            >
              HTTP Classifier Proxy
            </button>
          </div>
          {stage1ClassifierMode === "http" && (
            <div style={{ marginTop: 8 }}>
              <label
                htmlFor="stage1-classifier-url-input"
                style={{
                  display: "block",
                  fontSize: 12,
                  fontWeight: 600,
                  marginBottom: 4,
                  color: "#334155",
                }}
              >
                Stage 1 HTTP Classifier URL:
              </label>
              <input
                id="stage1-classifier-url-input"
                type="text"
                value={classifierEndpointUrl}
                onChange={(e) => setClassifierEndpointUrl(e.target.value)}
                style={{
                  width: "100%",
                  boxSizing: "border-box",
                  padding: "6px 10px",
                  borderRadius: 6,
                  border: "1px solid #94a3b8",
                  fontSize: 12,
                }}
              />
            </div>
          )}
        </section>
      )}

      {result && activeSnapshot ? (
        <>
          <section
            style={{
              border: "1px solid #e2e8f0",
              borderRadius: 10,
              padding: 18,
              marginBottom: 20,
              background: "#f8fafc",
            }}
          >
            <h2 style={{ margin: "0 0 6px", fontSize: 20 }}>{result.title}</h2>
            <p style={{ margin: "0 0 14px", color: "#334155" }}>
              {result.description}
            </p>

            <ProviderSurfaceRenderer
              slot={activeSnapshot.activeSlot}
              experience={activeSnapshot.experience}
              onPrimaryAction={() => {
                setActionBanner(
                  `Action acknowledged under decision ${activeSnapshot.decision.decisionId} (businessOutcome=${activeSnapshot.outcomeEvidence.businessOutcomeStatus}).`
                );
              }}
              onTriggerFallbackReauth={() => {
                if (boundaryMode === "simulate-timeout") {
                  setBoundaryMode("in-process");
                } else if (boundaryMode === "http-local") {
                  setHttpRetryNonce((n) => n + 1);
                }
                if (scenarioId === "expired-context-rollback") {
                  setRecollectedExpiredContext(true);
                }
              }}
            />

            {actionBanner && (
              <p
                role="note"
                style={{
                  margin: "12px 0 0",
                  padding: "8px 12px",
                  borderRadius: 6,
                  background: "#eff6ff",
                  border: "1px solid #bfdbfe",
                  color: "#1e3a8a",
                  fontSize: 13,
                }}
              >
                {actionBanner}
              </p>
            )}
          </section>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
              gap: 16,
            }}
          >
            <section
              aria-label="Seven-Stage Pipeline Trace"
              style={{
                border: "1px solid #e2e8f0",
                borderRadius: 8,
                padding: 16,
                background: "#ffffff",
              }}
            >
              <h3 style={{ margin: "0 0 12px", fontSize: 16 }}>
                7-Stage AXR &amp; RPAS Trace
              </h3>
              <ol style={{ margin: 0, paddingLeft: 18 }}>
                {activeSnapshot.stageTrace.map((entry) => (
                  <li key={entry.stage} style={{ marginBottom: 8 }}>
                    <strong>{entry.stage}</strong>{" "}
                    <span
                      style={{
                        fontSize: 12,
                        padding: "2px 6px",
                        borderRadius: 4,
                        background:
                          entry.status === "passed" ? "#dcfce7" : "#fee2e2",
                        color:
                          entry.status === "passed" ? "#166534" : "#991b1b",
                      }}
                    >
                      {entry.status}
                    </span>
                    <div
                      style={{ fontSize: 13, color: "#475569", marginTop: 2 }}
                    >
                      {entry.summary}
                    </div>
                  </li>
                ))}
              </ol>
            </section>

            <section
              aria-label="Contract Telemetry"
              style={{
                border: "1px solid #e2e8f0",
                borderRadius: 8,
                padding: 16,
                background: "#ffffff",
              }}
            >
              <h3 style={{ margin: "0 0 12px", fontSize: 16 }}>
                Ajv-Validated Contract Objects
              </h3>
              <dl style={{ margin: 0, fontSize: 13 }}>
                <dt style={{ fontWeight: 600 }}>RPAS Boundary Transport</dt>
                <dd style={{ margin: "2px 0 8px", color: "#334155" }}>
                  <code>{activeSnapshot.rpasModeLabel}</code>{" "}
                  (boundaryFailClosed=
                  <code>{String(activeSnapshot.boundaryFailClosed)}</code>)
                </dd>
                {activeSnapshot.stage1Classifier && (
                  <>
                    <dt style={{ fontWeight: 600 }}>
                      Stage 1 Classifier (Intent Boundary)
                    </dt>
                    <dd style={{ margin: "2px 0 8px", color: "#334155" }}>
                      <code>
                        {activeSnapshot.stage1Classifier.classifierName}
                      </code>{" "}
                      (classifierFailed=
                      <code>
                        {String(activeSnapshot.stage1Classifier.classifierFailed)}
                      </code>
                      , timedOut=
                      <code>
                        {String(activeSnapshot.stage1Classifier.timedOut)}
                      </code>
                      )
                    </dd>
                  </>
                )}
                <dt style={{ fontWeight: 600 }}>Active Provider &amp; Slot</dt>
                <dd style={{ margin: "2px 0 8px", color: "#334155" }}>
                  {activeSnapshot.activeSlot.providerId} /{" "}
                  <code>{activeSnapshot.activeSlot.capabilityId}</code>{" "}
                  (fallback=
                  {String(activeSnapshot.activeSlot.fallbackActive)})
                </dd>
                <dt style={{ fontWeight: 600 }}>RPAS AuthorizationDecision</dt>
                <dd style={{ margin: "2px 0 8px", color: "#334155" }}>
                  verdict=<code>{activeSnapshot.decision.verdict}</code>,
                  authority=
                  <code>{activeSnapshot.decision.governanceAuthority}</code>,
                  signedToken=
                  <code>{String(Boolean(activeSnapshot.decisionToken))}</code>,
                  transferable=
                  <code>
                    {String(
                      activeSnapshot.decision.transferableAcrossProviders
                    )}
                  </code>
                </dd>
                <dt style={{ fontWeight: 600 }}>OutcomeEvidence (Stage 7)</dt>
                <dd style={{ margin: "2px 0 8px", color: "#334155" }}>
                  executionCompletionStatus=
                  <code>
                    {activeSnapshot.outcomeEvidence.executionCompletionStatus}
                  </code>
                  , businessOutcomeStatus=
                  <code>
                    {activeSnapshot.outcomeEvidence.businessOutcomeStatus}
                  </code>
                  , digest=
                  <code>
                    {activeSnapshot.outcomeEvidence.evidenceDigest.slice(0, 22)}
                    ...
                  </code>
                </dd>
                {handoff && (
                  <>
                    <dt style={{ fontWeight: 600 }}>
                      ContinuityHandoff (AXR-CONTRACT-002)
                    </dt>
                    <dd style={{ margin: "2px 0 8px", color: "#334155" }}>
                      inheritedPermissionsAllowed=
                      <code>{String(handoff.inheritedPermissionsAllowed)}</code>
                      , minimumResumeStage=
                      <code>{handoff.minimumResumeStage}</code>, contextState=
                      <code>{handoff.contextFreshness.contextState}</code>,
                      scopeTransition=
                      <code>{handoff.scopeTransition.scopeTransitionKind}</code>
                    </dd>
                  </>
                )}
              </dl>
            </section>
          </div>
        </>
      ) : (
        <p role="status">Evaluating RPAS governance boundary...</p>
      )}
    </main>
  );
};

export default App;
