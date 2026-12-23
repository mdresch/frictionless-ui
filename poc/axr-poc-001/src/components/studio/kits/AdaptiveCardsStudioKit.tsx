import "adaptivecards/dist/adaptivecards.css";
import * as AdaptiveCards from "adaptivecards";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { compileSpecToAdaptiveCard } from "../../../catalog/adaptiveCardCompiler";
import type {
  CanvasDisplayMode,
  ComposedPageSpec,
} from "../../../catalog/designBlockCatalog";
import type { W3cTokenOverrides } from "../../../catalog/screenLayoutLoader";
import type { WaiAriaMetadata } from "../../../generated/contracts";
import type { StudioPaletteTokens } from "../studioKitTypes";

function escapeAdaptiveTextHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

if (!AdaptiveCards.AdaptiveCard.onProcessMarkdown) {
  AdaptiveCards.AdaptiveCard.onProcessMarkdown = (text, result) => {
    result.outputHtml = `<span>${escapeAdaptiveTextHtml(text)}</span>`;
    result.didProcess = true;
  };
}

export interface AdaptiveCardsStudioKitProps {
  spec: ComposedPageSpec;
  darkSurface: boolean;
  displayMode: CanvasDisplayMode;
  palette: StudioPaletteTokens;
  waiAria?: WaiAriaMetadata | null;
  tokenOverrides?: W3cTokenOverrides | null;
}

export default function AdaptiveCardsStudioKit({
  spec,
  darkSurface,
  displayMode,
  palette,
  waiAria,
  tokenOverrides,
}: AdaptiveCardsStudioKitProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [renderError, setRenderError] = useState<string | null>(null);

  const cardPayload = useMemo(
    () => compileSpecToAdaptiveCard(spec, displayMode),
    [spec, displayMode]
  );

  useLayoutEffect(() => {
    const container = hostRef.current;
    if (!container) {
      return;
    }
    setActionNotice(null);
    setRenderError(null);

    try {
      const card = new AdaptiveCards.AdaptiveCard();
      card.hostConfig = new AdaptiveCards.HostConfig({
        fontFamily: '"Segoe UI", system-ui, -apple-system, sans-serif',
        supportsInteractivity: true,
        containerStyles: {
          default: {
            backgroundColor: palette.cardBg,
            foregroundColors: {
              default: {
                default: palette.textPrimary,
                subtle: palette.textMuted,
              },
              accent: {
                default: palette.accent,
                subtle: palette.accent,
              },
              good: {
                default: darkSurface ? "#4ade80" : "#15803d",
                subtle: darkSurface ? "#166534" : "#dcfce7",
              },
              warning: {
                default: darkSurface ? "#fbbf24" : "#b45309",
                subtle: darkSurface ? "#78350f" : "#fef3c7",
              },
              attention: {
                default: darkSurface ? "#f87171" : "#b91c1c",
                subtle: darkSurface ? "#7f1d1d" : "#fee2e2",
              },
            },
          },
          emphasis: {
            backgroundColor: palette.subtleBg,
            foregroundColors: {
              default: {
                default: palette.textPrimary,
                subtle: palette.textMuted,
              },
              accent: {
                default: darkSurface ? "#38bdf8" : "#0078d4",
                subtle: darkSurface ? "#0284c7" : "#0f4c81",
              },
              good: {
                default: darkSurface ? "#4ade80" : "#15803d",
                subtle: darkSurface ? "#166534" : "#dcfce7",
              },
              warning: {
                default: darkSurface ? "#fbbf24" : "#b45309",
                subtle: darkSurface ? "#78350f" : "#fef3c7",
              },
              attention: {
                default: darkSurface ? "#f87171" : "#b91c1c",
                subtle: darkSurface ? "#7f1d1d" : "#fee2e2",
              },
            },
          },
          accent: {
            backgroundColor: darkSurface ? "#0c4a6e" : "#eff6ff",
            foregroundColors: {
              default: {
                default: darkSurface ? "#f0f9ff" : "#1e3a8a",
                subtle: darkSurface ? "#bae6fd" : "#1e40af",
              },
            },
          },
          good: {
            backgroundColor: darkSurface ? "#052e16" : "#ecfdf5",
            foregroundColors: {
              default: {
                default: darkSurface ? "#bbf7d0" : "#166534",
                subtle: darkSurface ? "#86efac" : "#15803d",
              },
            },
          },
          warning: {
            backgroundColor: darkSurface ? "#451a03" : "#fffbeb",
            foregroundColors: {
              default: {
                default: darkSurface ? "#fde68a" : "#92400e",
                subtle: darkSurface ? "#fcd34d" : "#b45309",
              },
            },
          },
          attention: {
            backgroundColor: darkSurface ? "#450a0a" : "#fef2f2",
            foregroundColors: {
              default: {
                default: darkSurface ? "#fecaca" : "#991b1b",
                subtle: darkSurface ? "#fca5a5" : "#b91c1c",
              },
            },
          },
        },
        actions: {
          actionsOrientation: "horizontal",
          actionAlignment: "left",
          buttonSpacing: 8,
          maxActions: 6,
          spacing: "default",
          showCard: {
            actionMode: "inline",
            inlineTopMargin: 8,
          },
        },
      });

      card.onExecuteAction = (action) => {
        const title = action.title ?? "Adaptive Action";
        const serializedData =
          action instanceof AdaptiveCards.SubmitAction && action.data
            ? JSON.stringify(action.data)
            : "";
        setActionNotice(
          serializedData
            ? `Adaptive Action "${title}" triggered (sanitized data=${serializedData})`
            : `Adaptive Action "${title}" triggered`
        );
      };

      card.parse(cardPayload);
      const renderedElement = card.render();
      container.innerHTML = "";
      if (renderedElement) {
        renderedElement.style.borderRadius = "10px";
        renderedElement.style.border = `1px solid ${palette.border}`;
        renderedElement.style.padding = "14px";
        container.appendChild(renderedElement);
      }
    } catch (err) {
      setRenderError(
        err instanceof Error ? err.message : "Failed to render Adaptive Card"
      );
    }
  }, [cardPayload, darkSurface, palette]);

  const isInline = displayMode === "inline";
  const isCompact320 = displayMode === "compact_320";

  return (
    <div
      role={waiAria?.landmarkRole}
      aria-label={waiAria?.label ?? spec.title}
      aria-live={waiAria?.liveRegionPoliteness}
      data-wcag-level={waiAria?.wcagLevel}
      data-w3c-tokens={tokenOverrides ? "active" : undefined}
      data-provider="adaptive-cards"
      data-studio-kit="Adaptive Cards"
      data-canvas-display-mode={displayMode}
      data-layout-mode={spec.layoutMode ?? "single"}
      style={{
        display: "grid",
        gap: tokenOverrides?.gap ?? 14,
        maxWidth: isCompact320 ? 320 : isInline ? 440 : tokenOverrides?.maxWidth ?? 940,
        margin: "0 auto",
        padding: isCompact320 ? 10 : isInline ? 14 : 0,
        borderRadius: tokenOverrides?.radius ?? (isCompact320 ? 10 : isInline ? 14 : 0),
        border: isCompact320
          ? `1.5px dashed ${palette.accent}`
          : isInline
            ? `1px solid ${palette.border}`
            : "none",
      }}
    >
      <header
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 10,
          paddingBottom: 10,
          borderBottom: `1px solid ${palette.border}`,
        }}
      >
        <div style={{ display: "grid", gap: 4 }}>
          <h1
            style={{
              margin: 0,
              fontSize: isCompact320 ? 17 : 20,
              fontWeight: 700,
              color: palette.textPrimary,
            }}
          >
            {spec.title}
          </h1>
          <span style={{ fontSize: 12, color: palette.textMuted }}>
            {`${spec.archetypeLabel} · Rendered with real Adaptive Cards SDK (v1.5)`}
          </span>
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
          {waiAria && (
            <span
              style={{
                fontSize: 11,
                fontWeight: 600,
                padding: "2px 8px",
                borderRadius: 999,
                background: darkSurface ? "#052e16" : "#dcfce7",
                color: darkSurface ? "#86efac" : "#166534",
              }}
            >
              {`WAI-ARIA · WCAG ${waiAria.wcagLevel}`}
            </span>
          )}
          {tokenOverrides && (
            <span
              style={{
                fontSize: 11,
                fontWeight: 600,
                padding: "2px 8px",
                borderRadius: 999,
                border: `1px solid ${palette.border}`,
                color: palette.textMuted,
              }}
            >
              W3C DTCG v2025.10
            </span>
          )}
          {isInline && (
            <span
              style={{
                fontSize: 11,
                fontWeight: 600,
                padding: "2px 8px",
                borderRadius: 999,
                border: `1px solid ${palette.border}`,
                color: palette.textMuted,
              }}
            >
              Copilot UX · Inline (440px)
            </span>
          )}
          {isCompact320 && (
            <span
              style={{
                fontSize: 11,
                fontWeight: 700,
                padding: "2px 8px",
                borderRadius: 999,
                background: "#fef3c7",
                color: "#92400e",
              }}
            >
              SPFx 1/3 Column · 320px Reflow
            </span>
          )}
          <span
            style={{
              fontSize: 11,
              fontWeight: 700,
              padding: "2px 8px",
              borderRadius: 999,
              background: palette.accent,
              color: palette.accentText,
            }}
          >
            {`${spec.blocks.length} Composed Blocks`}
          </span>
        </div>
      </header>

      {renderError && (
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
          {renderError}
        </div>
      )}

      <div ref={hostRef} aria-label="Adaptive Card Native Surface" />

      {actionNotice && (
        <div
          role="status"
          style={{
            padding: "9px 12px",
            borderRadius: 8,
            border: `1px solid ${palette.border}`,
            background: palette.subtleBg,
            color: darkSurface ? "#4ade80" : "#15803d",
            fontSize: 12,
            fontWeight: 600,
          }}
        >
          {actionNotice}
        </div>
      )}
    </div>
  );
}
