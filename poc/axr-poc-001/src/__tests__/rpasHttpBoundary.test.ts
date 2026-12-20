// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startRpasServer, type RpasServerHandle } from "../../server/rpasServer.mjs";
import { CAPABILITY_IDS } from "../catalog/capabilityCatalog";
import {
  HttpRpasTransport,
  RpasBoundaryClient,
} from "../runtime/rpasClient";
import { executeScenario } from "../scenarios/demoScenarios";

describe("AXR-POC-001 Out-of-Process HTTP RPAS Boundary", () => {
  let server: RpasServerHandle;

  beforeAll(async () => {
    server = await startRpasServer({ host: "127.0.0.1", port: 0 });
  });

  afterAll(async () => {
    await server.close();
  });

  it("exposes /healthz and authorizes radix -> fluent swap over real HTTP", async () => {
    const healthRes = await fetch(`${server.url}/healthz`);
    expect(healthRes.status).toBe(200);
    expect(await healthRes.json()).toEqual({
      status: "ok",
      service: "rpas-boundary",
    });

    const client = new RpasBoundaryClient(new HttpRpasTransport(server.url), {
      timeoutMs: 3000,
    });
    const res = await executeScenario("radix-to-fluent-allow", {
      rpasClient: client,
    });

    expect(res.activeSnapshot.rpasModeLabel).toContain("HTTP RPAS");
    expect(res.activeSnapshot.boundaryFailClosed).toBe(false);
    expect(res.activeSnapshot.decision.verdict).toBe("allow");
    expect(res.activeSnapshot.activeSlot.fallbackActive).toBe(false);
    expect(res.activeSnapshot.outcomeEvidence.businessOutcomeStatus).toBe(
      "achieved"
    );
  });

  it("enforces low-assurance deny over HTTP RPAS", async () => {
    const client = new RpasBoundaryClient(new HttpRpasTransport(server.url));
    const res = await executeScenario("rpas-deny-low-assurance", {
      rpasClient: client,
    });

    expect(res.activeSnapshot.boundaryFailClosed).toBe(false);
    expect(res.activeSnapshot.decision.verdict).toBe("deny");
    expect(res.activeSnapshot.activeSlot.fallbackActive).toBe(true);
    expect(res.activeSnapshot.activeSlot.capabilityId).toBe(
      CAPABILITY_IDS.ACCESSIBLE_FALLBACK
    );
  });

  it("fails closed on AbortController timeout against slow HTTP RPAS", async () => {
    const slowServer = await startRpasServer({
      host: "127.0.0.1",
      port: 0,
      artificialDelayMs: 250,
    });
    try {
      const client = new RpasBoundaryClient(
        new HttpRpasTransport(slowServer.url),
        { timeoutMs: 35 }
      );
      const res = await executeScenario("radix-to-fluent-allow", {
        rpasClient: client,
      });

      expect(res.activeSnapshot.boundaryFailClosed).toBe(true);
      expect(res.activeSnapshot.decision.verdict).toBe("fail_closed_fallback");
      expect(res.activeSnapshot.decision.grantedCapabilities).toEqual([]);
      expect(res.activeSnapshot.activeSlot.fallbackActive).toBe(true);
      expect(res.activeSnapshot.outcomeEvidence.executionCompletionStatus).toBe(
        "blocked_fail_closed"
      );
    } finally {
      await slowServer.close();
    }
  });

  it("fails closed when HTTP RPAS returns duplicate-key malformed JSON", async () => {
    const corruptServer = await startRpasServer({
      host: "127.0.0.1",
      port: 0,
      corruptedEvaluateBody: '{"verdict":"allow","verdict":"deny"}',
    });
    try {
      const client = new RpasBoundaryClient(
        new HttpRpasTransport(corruptServer.url)
      );
      const res = await executeScenario("radix-to-fluent-allow", {
        rpasClient: client,
      });

      expect(res.activeSnapshot.boundaryFailClosed).toBe(true);
      expect(res.activeSnapshot.decision.verdict).toBe("fail_closed_fallback");
      expect(res.activeSnapshot.activeSlot.fallbackActive).toBe(true);
    } finally {
      await corruptServer.close();
    }
  });

  it("fails closed when HTTP RPAS endpoint is unreachable", async () => {
    const closedServer = await startRpasServer({ host: "127.0.0.1", port: 0 });
    const unreachableUrl = closedServer.url;
    await closedServer.close();

    const client = new RpasBoundaryClient(
      new HttpRpasTransport(unreachableUrl),
      { timeoutMs: 500 }
    );
    const res = await executeScenario("radix-to-fluent-allow", {
      rpasClient: client,
    });

    expect(res.activeSnapshot.boundaryFailClosed).toBe(true);
    expect(res.activeSnapshot.decision.verdict).toBe("fail_closed_fallback");
    expect(res.activeSnapshot.activeSlot.fallbackActive).toBe(true);
  });

  it("rejects authority-leaking ExperienceInstance with 400 and forged execution with 403", async () => {
    const client = new RpasBoundaryClient(new HttpRpasTransport(server.url));
    const validRun = await executeScenario("radix-to-fluent-allow", {
      rpasClient: client,
    });

    const badExperience = {
      ...validRun.activeSnapshot.experience,
      grantedPermissions: ["admin:all"],
    };
    const evalReject = await fetch(`${server.url}/v1/rpas/evaluate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        experience: badExperience,
        manifest: validRun.activeSnapshot.manifest,
      }),
    });
    expect(evalReject.status).toBe(400);

    const execReject = await fetch(`${server.url}/v1/rpas/verify-execution`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        decision: {
          ...validRun.activeSnapshot.decision,
          verdict: "deny",
          grantedCapabilities: [],
          fallbackMode: "accessible_non_sensitive_fallback",
        },
        experience: validRun.activeSnapshot.experience,
        capabilityId: CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW,
        requestedAction: "approve_invoice_variance",
        nowIso: "2026-12-20T18:01:06Z",
      }),
    });
    expect(execReject.status).toBe(403);
    const body = (await execReject.json()) as { allowed: boolean };
    expect(body.allowed).toBe(false);
  });

  it("enforces Content-Type 415, body-size 413, and non-JSON proxy errors fail closed", async () => {
    const wrongTypeRes = await fetch(`${server.url}/v1/rpas/evaluate`, {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: "{}",
    });
    expect(wrongTypeRes.status).toBe(415);

    const smallLimitServer = await startRpasServer({
      host: "127.0.0.1",
      port: 0,
      maxBodyBytes: 128,
    });
    try {
      const oversizedRes = await fetch(`${smallLimitServer.url}/v1/rpas/evaluate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pad: "x".repeat(256) }),
      });
      expect(oversizedRes.status).toBe(413);
    } finally {
      await smallLimitServer.close();
    }

    const htmlProxyClient = new RpasBoundaryClient({
      modeLabel: "Proxy Error Stub",
      async postJson() {
        return { status: 403, rawBody: "<html><body>Forbidden Proxy</body></html>" };
      },
    });
    const res = await executeScenario("radix-to-fluent-allow", {
      rpasClient: htmlProxyClient,
    });
    expect(res.activeSnapshot.boundaryFailClosed).toBe(true);
    expect(res.activeSnapshot.decision.verdict).toBe("fail_closed_fallback");
    expect(res.activeSnapshot.activeSlot.fallbackActive).toBe(true);

    const execNonJson = await htmlProxyClient.verifyExecution({
      decision: res.activeSnapshot.decision,
      experience: res.activeSnapshot.experience,
      capabilityId: CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW,
      requestedAction: "approve_invoice_variance",
      nowIso: "2026-12-20T18:01:06Z",
    });
    expect(execNonJson.allowed).toBe(false);
    expect(execNonJson.boundaryFailClosed).toBe(true);
  });
});
