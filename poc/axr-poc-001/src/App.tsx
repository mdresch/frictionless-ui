import React, { useMemo, useState } from "react";
import { ProviderSurfaceRenderer } from "./adapters/ProviderSurfaceRenderer";
import {
  SCENARIO_LABELS,
  executeScenario,
  type ScenarioId,
} from "./scenarios/demoScenarios";

export const App: React.FC = () => {
  const [scenarioId, setScenarioId] =
    useState<ScenarioId>("radix-to-fluent-allow");
  const [recollectedExpiredContext, setRecollectedExpiredContext] =
    useState(false);

  const result = useMemo(
    () => executeScenario(scenarioId, { recollectedExpiredContext }),
    [scenarioId, recollectedExpiredContext]
  );

  const { activeSnapshot, handoff } = result;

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
      <header style={{ marginBottom: 24 }}>
        <h1 style={{ margin: "0 0 8px", fontSize: 28 }}>
          AXR-POC-001: Governed Runtime Composition
        </h1>
        <p style={{ margin: 0, color: "#475569" }}>
          AXR composes surfaces across <strong>Radix</strong>,{" "}
          <strong>MUI</strong>, and <strong>Fluent UI</strong> using shared
          normalized capability IDs, while <strong>RPAS</strong> governs
          exposure, authorization, and execution boundaries.
        </p>
      </header>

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
          onTriggerFallbackReauth={() => {
            if (scenarioId === "expired-context-rollback") {
              setRecollectedExpiredContext(true);
            }
          }}
        />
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
                    color: entry.status === "passed" ? "#166534" : "#991b1b",
                  }}
                >
                  {entry.status}
                </span>
                <div style={{ fontSize: 13, color: "#475569", marginTop: 2 }}>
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
            <dt style={{ fontWeight: 600 }}>Active Provider &amp; Slot</dt>
            <dd style={{ margin: "2px 0 8px", color: "#334155" }}>
              {activeSnapshot.activeSlot.providerId} /{" "}
              <code>{activeSnapshot.activeSlot.capabilityId}</code> (fallback=
              {String(activeSnapshot.activeSlot.fallbackActive)})
            </dd>
            <dt style={{ fontWeight: 600 }}>RPAS AuthorizationDecision</dt>
            <dd style={{ margin: "2px 0 8px", color: "#334155" }}>
              verdict=<code>{activeSnapshot.decision.verdict}</code>, authority=
              <code>{activeSnapshot.decision.governanceAuthority}</code>,
              transferable=
              <code>
                {String(activeSnapshot.decision.transferableAcrossProviders)}
              </code>
            </dd>
            <dt style={{ fontWeight: 600 }}>OutcomeEvidence (Stage 7)</dt>
            <dd style={{ margin: "2px 0 8px", color: "#334155" }}>
              executionCompletionStatus=
              <code>
                {activeSnapshot.outcomeEvidence.executionCompletionStatus}
              </code>
              , businessOutcomeStatus=
              <code>{activeSnapshot.outcomeEvidence.businessOutcomeStatus}</code>
            </dd>
            {handoff && (
              <>
                <dt style={{ fontWeight: 600 }}>
                  ContinuityHandoff (AXR-CONTRACT-002)
                </dt>
                <dd style={{ margin: "2px 0 8px", color: "#334155" }}>
                  inheritedPermissionsAllowed=
                  <code>{String(handoff.inheritedPermissionsAllowed)}</code>,
                  minimumResumeStage=<code>{handoff.minimumResumeStage}</code>,
                  contextState=<code>{handoff.contextFreshness.contextState}</code>
                  , scopeTransition=
                  <code>{handoff.scopeTransition.scopeTransitionKind}</code>
                </dd>
              </>
            )}
          </dl>
        </section>
      </div>
    </main>
  );
};

export default App;
