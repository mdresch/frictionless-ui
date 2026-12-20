// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  generateDecisionKeyPair,
  issueSessionToken,
  signDecisionToken,
} from "../../server/cryptoTokens.mjs";
import { createTempCheckpointFile } from "../../server/durableCheckpointStore.mjs";
import {
  startDownstreamServer,
  type DownstreamServerHandle,
} from "../../server/downstreamServer.mjs";
import {
  DEV_SESSION_SECRET,
  startRpasServer,
  type RpasServerHandle,
} from "../../server/rpasServer.mjs";
import { CAPABILITY_IDS } from "../catalog/capabilityCatalog";
import { getValidatedManifests } from "../catalog/providerManifests";
import { verifyOutcomeEvidenceDigest } from "../contracts/validators";
import {
  resumeFromContinuityHandoff,
  runAxrPipeline,
} from "../runtime/axrRuntime";
import { HttpDurableCheckpointClient } from "../runtime/durableStore";
import {
  HttpRpasTransport,
  RpasBoundaryClient,
  type RpasTransport,
} from "../runtime/rpasClient";
import { executeScenario } from "../scenarios/demoScenarios";

describe("AXR-POC-001 Gate 1: Signed RPAS Auth, Decision Signatures & Downstream API", () => {
  let server: RpasServerHandle;
  let highAssuranceToken: string;
  let lowAssuranceToken: string;

  beforeAll(async () => {
    server = await startRpasServer({ host: "127.0.0.1", port: 0 });
    highAssuranceToken = issueSessionToken(
      {
        subjectId: "user:finance-reviewer-104",
        subjectType: "human",
        assuranceLevel: "high",
      },
      DEV_SESSION_SECRET
    );
    lowAssuranceToken = issueSessionToken(
      {
        subjectId: "user:finance-reviewer-104",
        subjectType: "human",
        assuranceLevel: "low",
      },
      DEV_SESSION_SECRET
    );
  });

  afterAll(async () => {
    await server.close();
  });

  it("exposes /healthz and mutates downstream invoice ledger only with signed RPAS decision", async () => {
    const downstream: DownstreamServerHandle = await startDownstreamServer({
      host: "127.0.0.1",
      port: 0,
      jwksUrl: `${server.url}/.well-known/jwks.json`,
    });
    try {
      const healthRes = await fetch(`${server.url}/healthz`);
      expect(healthRes.status).toBe(200);
      expect(await healthRes.json()).toEqual({
        status: "ok",
        service: "rpas-boundary",
      });

      const initialInvoice = await (
        await fetch(`${downstream.url}/v1/invoices/4821`)
      ).json();
      expect(initialInvoice.status).toBe("pending_exception");

      const client = new RpasBoundaryClient(
        new HttpRpasTransport(server.url, { downstreamUrl: downstream.url }),
        { timeoutMs: 3000, sessionToken: highAssuranceToken }
      );
      const res = await executeScenario("radix-to-fluent-allow", {
        rpasClient: client,
      });

      expect(res.activeSnapshot.rpasModeLabel).toContain("Downstream");
      expect(res.activeSnapshot.boundaryFailClosed).toBe(false);
      expect(res.activeSnapshot.decision.verdict).toBe("allow");
      expect(res.activeSnapshot.decisionToken).toBeTruthy();
      expect(res.activeSnapshot.downstreamResult?.executed).toBe(true);
      expect(res.activeSnapshot.downstreamResult?.invoiceStatus).toBe(
        "approved"
      );
      expect(res.activeSnapshot.outcomeEvidence.executionCompletionStatus).toBe(
        "completed"
      );
      expect(res.activeSnapshot.outcomeEvidence.businessOutcomeStatus).toBe(
        "achieved"
      );

      const mutatedInvoice = await (
        await fetch(`${downstream.url}/v1/invoices/4821`)
      ).json();
      expect(mutatedInvoice.status).toBe("approved");
      expect(mutatedInvoice.mutations.length).toBeGreaterThanOrEqual(1);
    } finally {
      await downstream.close();
    }
  });

  it("records completed execution with businessOutcomeStatus='not_achieved' when downstream ERP hold is active", async () => {
    const heldDownstream = await startDownstreamServer({
      host: "127.0.0.1",
      port: 0,
      jwksUrl: `${server.url}/.well-known/jwks.json`,
      erpHoldActive: true,
    });
    try {
      const client = new RpasBoundaryClient(
        new HttpRpasTransport(server.url, { downstreamUrl: heldDownstream.url }),
        { timeoutMs: 3000, sessionToken: highAssuranceToken }
      );
      const res = await executeScenario("radix-to-fluent-allow", {
        rpasClient: client,
      });

      expect(res.activeSnapshot.downstreamResult?.executed).toBe(true);
      expect(res.activeSnapshot.downstreamResult?.invoiceStatus).toBe(
        "erp_hold"
      );
      expect(res.activeSnapshot.outcomeEvidence.executionCompletionStatus).toBe(
        "completed"
      );
      expect(res.activeSnapshot.outcomeEvidence.businessOutcomeStatus).toBe(
        "not_achieved"
      );
    } finally {
      await heldDownstream.close();
    }
  });

  it("rejects unauthenticated requests (401) and fails AXR closed", async () => {
    const noAuthClient = new RpasBoundaryClient(
      new HttpRpasTransport(server.url)
    );
    const res = await executeScenario("radix-to-fluent-allow", {
      rpasClient: noAuthClient,
    });

    expect(res.activeSnapshot.boundaryFailClosed).toBe(true);
    expect(res.activeSnapshot.decision.verdict).toBe("fail_closed_fallback");
    expect(res.activeSnapshot.decisionToken).toBeNull();
    expect(res.activeSnapshot.activeSlot.fallbackActive).toBe(true);
  });

  it("rejects spoofed caller subject escalation (403) when Bearer token is low assurance", async () => {
    const validClient = new RpasBoundaryClient(
      new HttpRpasTransport(server.url),
      { sessionToken: highAssuranceToken }
    );
    const validRun = await executeScenario("radix-to-fluent-allow", {
      rpasClient: validClient,
    });

    const spoofRes = await fetch(`${server.url}/v1/rpas/evaluate`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${lowAssuranceToken}`,
      },
      body: JSON.stringify({
        experience: validRun.activeSnapshot.experience,
        manifest: validRun.activeSnapshot.manifest,
        requestedCapabilityId: CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW,
        requestedAction: "approve_invoice_variance",
        resourceScope: "urn:fui:finance:invoice:4821",
        subject: {
          subjectId: "user:finance-reviewer-104",
          subjectType: "human",
          assuranceLevel: "high",
        },
        evaluatedStage: "governance_evaluation",
        policyFixture: { mode: "allow" },
        nowIso: "2026-12-20T18:01:05Z",
      }),
    });
    expect(spoofRes.status).toBe(403);
  });

  it("enforces low-assurance deny over authenticated HTTP RPAS", async () => {
    const client = new RpasBoundaryClient(new HttpRpasTransport(server.url), {
      sessionToken: lowAssuranceToken,
    });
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

  it("rejects tampered AuthorizationDecision or missing decisionToken at downstream mutating boundary", async () => {
    const downstream = await startDownstreamServer({
      host: "127.0.0.1",
      port: 0,
      jwksUrl: `${server.url}/.well-known/jwks.json`,
    });
    try {
      const client = new RpasBoundaryClient(
        new HttpRpasTransport(server.url),
        { sessionToken: lowAssuranceToken }
      );
      const deniedRun = await executeScenario("rpas-deny-low-assurance", {
        rpasClient: client,
      });

      const forgedDecision = {
        ...deniedRun.activeSnapshot.decision,
        verdict: "allow",
        grantedCapabilities: [CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW],
        fallbackMode: "none",
      };

      const tamperedRes = await fetch(`${downstream.url}/v1/downstream/execute`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision: forgedDecision,
          decisionToken: deniedRun.activeSnapshot.decisionToken,
          experience: deniedRun.activeSnapshot.experience,
          capabilityId: CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW,
          requestedAction: "approve_invoice_variance",
          nowIso: "2026-12-20T18:00:01Z",
        }),
      });
      expect(tamperedRes.status).toBe(403);

      const unsignedRes = await fetch(`${downstream.url}/v1/downstream/execute`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision: forgedDecision,
          experience: deniedRun.activeSnapshot.experience,
          capabilityId: CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW,
          requestedAction: "approve_invoice_variance",
          nowIso: "2026-12-20T18:00:01Z",
        }),
      });
      expect(unsignedRes.status).toBe(403);

      const untouchedInvoice = await (
        await fetch(`${downstream.url}/v1/invoices/4821`)
      ).json();
      expect(untouchedInvoice.status).toBe("pending_exception");
      expect(untouchedInvoice.mutations).toHaveLength(0);
    } finally {
      await downstream.close();
    }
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
        { timeoutMs: 35, sessionToken: highAssuranceToken }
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
        new HttpRpasTransport(corruptServer.url),
        { sessionToken: highAssuranceToken }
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
      { timeoutMs: 500, sessionToken: highAssuranceToken }
    );
    const res = await executeScenario("radix-to-fluent-allow", {
      rpasClient: client,
    });

    expect(res.activeSnapshot.boundaryFailClosed).toBe(true);
    expect(res.activeSnapshot.decision.verdict).toBe("fail_closed_fallback");
    expect(res.activeSnapshot.activeSlot.fallbackActive).toBe(true);
  });

  it("rejects authority-leaking ExperienceInstance (400) and unsigned verification (403)", async () => {
    const client = new RpasBoundaryClient(new HttpRpasTransport(server.url), {
      sessionToken: highAssuranceToken,
    });
    const validRun = await executeScenario("radix-to-fluent-allow", {
      rpasClient: client,
    });

    const badExperience = {
      ...validRun.activeSnapshot.experience,
      grantedPermissions: ["admin:all"],
    };
    const evalReject = await fetch(`${server.url}/v1/rpas/evaluate`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${highAssuranceToken}`,
      },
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
        decision: validRun.activeSnapshot.decision,
        decisionToken: "forged.token.sig",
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
      headers: {
        "Content-Type": "text/plain",
        Authorization: `Bearer ${highAssuranceToken}`,
      },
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
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${highAssuranceToken}`,
        },
        body: JSON.stringify({ pad: "x".repeat(256) }),
      });
      expect(oversizedRes.status).toBe(413);
    } finally {
      await smallLimitServer.close();
    }

    const htmlProxyClient = new RpasBoundaryClient({
      modeLabel: "Proxy Error Stub",
      async postJson() {
        return {
          status: 403,
          rawBody: "<html><body>Forbidden Proxy</body></html>",
        };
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

  it("blocks replay of an already-consumed AuthorizationDecision token at downstream boundary", async () => {
    const downstream = await startDownstreamServer({
      host: "127.0.0.1",
      port: 0,
      jwksUrl: `${server.url}/.well-known/jwks.json`,
    });
    try {
      const client = new RpasBoundaryClient(
        new HttpRpasTransport(server.url, { downstreamUrl: downstream.url }),
        { timeoutMs: 3000, sessionToken: highAssuranceToken }
      );
      const validRun = await executeScenario("radix-to-fluent-allow", {
        rpasClient: client,
      });
      expect(validRun.activeSnapshot.downstreamResult?.executed).toBe(true);

      const beforeReplay = await (
        await fetch(`${downstream.url}/v1/invoices/4821`)
      ).json();
      expect(beforeReplay.mutations).toHaveLength(2);

      const replayRes = await fetch(`${downstream.url}/v1/downstream/execute`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision: validRun.activeSnapshot.decision,
          decisionToken: validRun.activeSnapshot.decisionToken,
          experience: validRun.activeSnapshot.experience,
          capabilityId: CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW,
          requestedAction: "approve_invoice_variance",
          nowIso: "2026-12-20T18:01:06Z",
        }),
      });
      expect(replayRes.status).toBe(403);
      const replayBody = (await replayRes.json()) as {
        executed: boolean;
        reason: string;
      };
      expect(replayBody.executed).toBe(false);
      expect(replayBody.reason).toMatch(/Replay detected/i);

      const invoice = await (
        await fetch(`${downstream.url}/v1/invoices/4821`)
      ).json();
      expect(invoice.mutations).toHaveLength(2);
    } finally {
      await downstream.close();
    }
  });

  it("validates /v1/rpas/context-exposure via Ajv and fails closed on leaked context keys", async () => {
    const invalidCapRes = await fetch(`${server.url}/v1/rpas/context-exposure`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${highAssuranceToken}`,
      },
      body: JSON.stringify({
        subject: {
          subjectId: "user:finance-reviewer-104",
          subjectType: "human",
          assuranceLevel: "high",
        },
        capability: { capabilityId: "invalid-incomplete" },
        rawContext: { locale: "en-US" },
      }),
    });
    expect(invalidCapRes.status).toBe(400);

    const manifests = getValidatedManifests();
    const fluentCap = manifests["fluent-ui"].capabilities[0];
    const client = new RpasBoundaryClient(new HttpRpasTransport(server.url), {
      sessionToken: highAssuranceToken,
    });
    const leakyAttempt = await client.checkContextExposure({
      subject: {
        subjectId: "user:finance-reviewer-104",
        subjectType: "human",
        assuranceLevel: "high",
      },
      capability: fluentCap,
      rawContext: {
        locale: "en-US",
        accessToken: "should-be-blocked-by-response-schema",
      },
    });
    expect(leakyAttempt.boundaryFailClosed).toBe(true);
    expect(leakyAttempt.clearedContext).toEqual({});
    expect(leakyAttempt.redactedFields).toEqual(["locale", "accessToken"]);
  });

  it("persists durableStateRef checkpoints across process restarts without inherited authority", async () => {
    const tempFile = createTempCheckpointFile();
    const durableKeyPair = generateDecisionKeyPair();
    const downstream = await startDownstreamServer({
      host: "127.0.0.1",
      port: 0,
      publicJwks: [durableKeyPair.publicJwk],
    });
    const server1 = await startRpasServer({
      host: "127.0.0.1",
      port: 0,
      decisionKeyPair: durableKeyPair,
      checkpointFilePath: tempFile.filePath,
    });

    let durableStateRef = "";
    try {
      const client1 = new RpasBoundaryClient(new HttpRpasTransport(server1.url), {
        sessionToken: highAssuranceToken,
      });
      const initialSwap = await executeScenario("radix-to-fluent-allow", {
        rpasClient: client1,
      });
      const handoff = initialSwap.handoff!;
      durableStateRef = handoff.durableStateRef;

      const store1 = new HttpDurableCheckpointClient(
        server1.url,
        highAssuranceToken
      );
      const saved = await store1.saveCheckpoint({
        handoff,
        experience: initialSwap.activeSnapshot.experience,
      });
      expect(saved.durableStateRef).toBe(durableStateRef);
      expect(saved.experience?.authorizationDecisionRef).toBeNull();

      // Reject stale sequence regression and unauthenticated reads.
      await expect(
        store1.saveCheckpoint({ handoff })
      ).rejects.toThrow(/HTTP 400/);

      const unauthGet = await fetch(
        `${server1.url}/v1/axr/checkpoints/${encodeURIComponent(durableStateRef)}`
      );
      expect(unauthGet.status).toBe(401);
    } finally {
      await server1.close();
    }

    // Boot fresh server2 from the same JSONL file to simulate process restart.
    const server2 = await startRpasServer({
      host: "127.0.0.1",
      port: 0,
      decisionKeyPair: durableKeyPair,
      checkpointFilePath: tempFile.filePath,
    });
    try {
      const store2 = new HttpDurableCheckpointClient(
        server2.url,
        highAssuranceToken
      );
      const recovered = await store2.loadCheckpoint(durableStateRef);
      expect(recovered).not.toBeNull();
      expect(recovered?.handoff.inheritedPermissionsAllowed).toBe(false);
      expect(recovered?.handoff.reverificationRequired).toBe(true);
      expect(recovered?.experience?.authorizationDecisionRef).toBeNull();

      const manifests = getValidatedManifests();
      const client2 = new RpasBoundaryClient(
        new HttpRpasTransport(server2.url, { downstreamUrl: downstream.url }),
        { sessionToken: highAssuranceToken }
      );
      const resumed = await resumeFromContinuityHandoff({
        handoff: recovered!.handoff,
        targetManifest: manifests["fluent-ui"],
        requestedCapabilityId: CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW,
        requestedAction: "approve_invoice_variance",
        resourceScope: "urn:fui:finance:invoice:4821",
        subject: {
          subjectId: "user:finance-reviewer-104",
          subjectType: "human",
          assuranceLevel: "high",
        },
        policyFixture: { mode: "allow" },
        rpasClient: client2,
        nowIso: "2026-12-20T18:05:00Z",
      });
      expect(resumed.decision.verdict).toBe("allow");
      expect(resumed.downstreamResult?.invoiceStatus).toBe("approved");
      expect(resumed.outcomeEvidence.businessOutcomeStatus).toBe("achieved");
    } finally {
      await server2.close();
      await downstream.close();
      tempFile.cleanup();
    }
  });
});

describe("AXR-POC-001 Gate 3: Dynamic Evidence Digest & Integrity Verification", () => {
  it("verifies downstream SHA-256 evidenceDigest and detects corrupted digests at Stage 7", async () => {
    const rpas = await startRpasServer({ host: "127.0.0.1", port: 0 });
    const downstream = await startDownstreamServer({
      host: "127.0.0.1",
      port: 0,
      jwksUrl: `${rpas.url}/.well-known/jwks.json`,
    });

    try {
      const token = issueSessionToken(
        {
          subjectId: "user:finance-reviewer-104",
          subjectType: "human",
          assuranceLevel: "high",
        },
        DEV_SESSION_SECRET
      );
      const httpTransport = new HttpRpasTransport(rpas.url, {
        downstreamUrl: downstream.url,
      });
      const client = new RpasBoundaryClient(httpTransport, {
        sessionToken: token,
      });

      const validRun = await executeScenario("probabilistic-prompt-intake", {
        rpasClient: client,
      });
      const dsResult = validRun.activeSnapshot.downstreamResult;
      expect(dsResult?.executed).toBe(true);
      expect(dsResult?.evidenceDigest).toMatch(/^sha256:[a-f0-9]{64}$/);
      expect(dsResult?.attestationRef).toMatch(
        /^urn:fui:attestation:downstream:/
      );
      expect(validRun.activeSnapshot.outcomeEvidence.evidenceDigest).toBe(
        dsResult?.evidenceDigest
      );

      await expect(
        verifyOutcomeEvidenceDigest(
          validRun.activeSnapshot.outcomeEvidence,
          validRun.activeSnapshot.attestedArtifact
        )
      ).resolves.toBeUndefined();

      await expect(
        verifyOutcomeEvidenceDigest(validRun.activeSnapshot.outcomeEvidence, {
          ...validRun.activeSnapshot.attestedArtifact,
          invoiceStatus: "tampered",
        })
      ).rejects.toThrow(/evidenceDigest mismatch/);

      const tamperedTransport: RpasTransport = {
        modeLabel: "Stubbed Downstream With Corrupted Digest",
        hasDownstreamBoundary: true,
        async postJson(endpoint, body, signal, headers) {
          const response = await httpTransport.postJson(
            endpoint,
            body,
            signal,
            headers
          );
          if (endpoint === "/v1/downstream/execute" && response.status === 200) {
            const payload = JSON.parse(response.rawBody) as Record<
              string,
              unknown
            >;
            payload.evidenceDigest = `sha256:${"0".repeat(64)}`;
            return {
              status: response.status,
              rawBody: JSON.stringify(payload),
            };
          }
          return response;
        },
      };

      const manifests = getValidatedManifests();
      const tamperedRun = await runAxrPipeline({
        experienceId: "exp-gate3-corrupt-digest",
        correlationId: "corr-gate3-corrupt-digest",
        durableStateRef: "state-gate3-corrupt-digest",
        manifest: manifests["fluent-ui"],
        requestedCapabilityId: CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW,
        requestedAction: "approve_invoice_variance",
        resourceScope: "urn:fui:finance:invoice:4821",
        intent: {
          intentId: "intent-resolve-invoice-variance",
          goal: "Approve variance under corrupted downstream digest check",
          actionClass: "approve",
          interpretationMode: "probabilistic",
          interpretationConfidence: 0.91,
        },
        rawContext: {
          locale: "en-US",
          surfaceDensity: "compact",
          tenantId: "tenant-acme",
        },
        subject: {
          subjectId: "user:finance-reviewer-104",
          subjectType: "human",
          assuranceLevel: "high",
        },
        policyFixture: { mode: "allow" },
        rpasClient: new RpasBoundaryClient(tamperedTransport, {
          sessionToken: token,
        }),
        nowIso: "2026-12-20T18:25:00Z",
      });

      expect(tamperedRun.boundaryFailClosed).toBe(true);
      expect(tamperedRun.outcomeEvidence.boundaryChecksPassed).toBe(false);
      expect(tamperedRun.outcomeEvidence.businessOutcomeStatus).toBe(
        "indeterminate"
      );
      expect(
        tamperedRun.stageTrace.find(
          (stage) => stage.stage === "outcome_verification"
        )?.status
      ).toBe("blocked_fail_closed");
    } finally {
      await rpas.close();
      await downstream.close();
    }
  });
});

function decodeBase64UrlJson(segment: string): Record<string, unknown> {
  const padded = segment.replace(/-/g, "+").replace(/_/g, "/");
  const normalized = padded + "=".repeat((4 - (padded.length % 4)) % 4);
  return JSON.parse(atob(normalized)) as Record<string, unknown>;
}

function encodeBase64UrlJson(value: unknown): string {
  return btoa(JSON.stringify(value))
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

describe("AXR-POC-001 v0.4 Step 1: Ed25519 Decision Signing & JWKS Verification", () => {
  it("serves public-only Ed25519 JWKS, rotates keys without shared secrets, and blocks rogue/downgraded tokens", async () => {
    const rpas = await startRpasServer({ host: "127.0.0.1", port: 0 });
    const downstream = await startDownstreamServer({
      host: "127.0.0.1",
      port: 0,
      jwksUrl: `${rpas.url}/.well-known/jwks.json`,
    });

    try {
      const jwksRes = await fetch(`${rpas.url}/.well-known/jwks.json`);
      expect(jwksRes.status).toBe(200);
      const jwksBody = (await jwksRes.json()) as {
        keys: Array<Record<string, unknown>>;
      };
      expect(jwksBody.keys).toHaveLength(1);
      const initialKey = jwksBody.keys[0];
      expect(initialKey.kty).toBe("OKP");
      expect(initialKey.crv).toBe("Ed25519");
      expect(initialKey.alg).toBe("EdDSA");
      expect(initialKey.use).toBe("sig");
      expect("d" in initialKey).toBe(false);

      const token = issueSessionToken(
        {
          subjectId: "user:finance-reviewer-104",
          subjectType: "human",
          assuranceLevel: "high",
        },
        DEV_SESSION_SECRET
      );
      const client = new RpasBoundaryClient(
        new HttpRpasTransport(rpas.url, { downstreamUrl: downstream.url }),
        { sessionToken: token }
      );

      const run1 = await executeScenario("radix-to-fluent-allow", {
        rpasClient: client,
      });
      expect(run1.activeSnapshot.downstreamResult?.executed).toBe(true);
      const tokenParts = run1.activeSnapshot.decisionToken!.split(".");
      expect(tokenParts).toHaveLength(3);
      const header1 = decodeBase64UrlJson(tokenParts[0]);
      expect(header1.alg).toBe("EdDSA");
      expect(header1.typ).toBe("AXR");
      expect(header1.kid).toBe(initialKey.kid);

      // Rogue Ed25519 key pair claiming even the legitimate kid must be rejected.
      const attackerKey = generateDecisionKeyPair({
        kid: String(initialKey.kid),
      });
      const forgedEdToken = signDecisionToken(
        run1.activeSnapshot.decision as unknown as Record<string, unknown>,
        attackerKey
      );
      const rogueRes = await fetch(`${downstream.url}/v1/downstream/execute`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision: run1.activeSnapshot.decision,
          decisionToken: forgedEdToken,
          experience: run1.activeSnapshot.experience,
          capabilityId: CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW,
          requestedAction: "approve_invoice_variance",
          nowIso: "2026-12-20T18:30:00Z",
        }),
      });
      expect(rogueRes.status).toBe(403);

      // Algorithm-downgrade token (HS256 / alg: none) must be rejected before JWKS lookup.
      const downgradeToken = `${encodeBase64UrlJson({
        alg: "HS256",
        typ: "AXR",
        kid: initialKey.kid,
      })}.${tokenParts[1]}.invalidsig`;
      const downgradeRes = await fetch(
        `${downstream.url}/v1/downstream/execute`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            decision: run1.activeSnapshot.decision,
            decisionToken: downgradeToken,
            experience: run1.activeSnapshot.experience,
            capabilityId: CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW,
            requestedAction: "approve_invoice_variance",
            nowIso: "2026-12-20T18:30:01Z",
          }),
        }
      );
      expect(downgradeRes.status).toBe(403);

      // Rotate RPAS Ed25519 key: downstream refreshes JWKS automatically on unknown kid.
      const rotated = rpas.rotateDecisionKey(undefined, {
        retainPrevious: true,
      });
      expect(rotated.kid).not.toBe(initialKey.kid);
      expect(rpas.getPublicJwks().keys).toHaveLength(2);

      const manifests = getValidatedManifests();
      const run2 = await runAxrPipeline({
        experienceId: "exp-v04-rotated-key",
        correlationId: "corr-v04-rotated-key",
        durableStateRef: "state-v04-rotated-key",
        manifest: manifests["fluent-ui"],
        requestedCapabilityId: CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW,
        requestedAction: "approve_invoice_variance",
        resourceScope: "urn:fui:finance:invoice:4821",
        intent: {
          intentId: "intent-rotated-key",
          goal: "Approve variance after Ed25519 key rotation",
          actionClass: "approve",
          interpretationMode: "deterministic",
        },
        rawContext: {
          locale: "en-US",
          surfaceDensity: "compact",
          tenantId: "tenant-acme",
        },
        subject: {
          subjectId: "user:finance-reviewer-104",
          subjectType: "human",
          assuranceLevel: "high",
        },
        policyFixture: { mode: "allow" },
        rpasClient: client,
        nowIso: "2026-12-20T18:35:00Z",
      });
      expect(run2.downstreamResult?.executed).toBe(true);
      const header2 = decodeBase64UrlJson(run2.decisionToken!.split(".")[0]);
      expect(header2.kid).toBe(rotated.kid);

      // Retired key with retainPrevious=false must no longer verify at downstream.
      const unretainedKey = generateDecisionKeyPair();
      rpas.rotateDecisionKey(undefined, { retainPrevious: false });
      const retiredDecisionToken = signDecisionToken(
        run2.decision as unknown as Record<string, unknown>,
        unretainedKey
      );
      const retiredRes = await fetch(
        `${downstream.url}/v1/downstream/execute`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            decision: run2.decision,
            decisionToken: retiredDecisionToken,
            experience: run2.experience,
            capabilityId: CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW,
            requestedAction: "approve_invoice_variance",
            nowIso: "2026-12-20T18:36:00Z",
          }),
        }
      );
      expect(retiredRes.status).toBe(403);
    } finally {
      await rpas.close();
      await downstream.close();
    }
  });

  it("fails downstream closed when JWKS is unconfigured, times out, returns 503, or leaks private 'd' fields", async () => {
    const rpas = await startRpasServer({ host: "127.0.0.1", port: 0 });
    const token = issueSessionToken(
      {
        subjectId: "user:finance-reviewer-104",
        subjectType: "human",
        assuranceLevel: "high",
      },
      DEV_SESSION_SECRET
    );
    const validRun = await executeScenario("radix-to-fluent-allow", {
      rpasClient: new RpasBoundaryClient(new HttpRpasTransport(rpas.url), {
        sessionToken: token,
      }),
    });

    const unconfiguredDownstream = await startDownstreamServer({
      host: "127.0.0.1",
      port: 0,
    });
    const rpas503 = await startRpasServer({
      host: "127.0.0.1",
      port: 0,
      jwksStatusCode: 503,
    });
    const downstream503 = await startDownstreamServer({
      host: "127.0.0.1",
      port: 0,
      jwksUrl: `${rpas503.url}/.well-known/jwks.json`,
    });
    const rpasSlowJwks = await startRpasServer({
      host: "127.0.0.1",
      port: 0,
      jwksDelayMs: 250,
    });
    const downstreamTimeout = await startDownstreamServer({
      host: "127.0.0.1",
      port: 0,
      jwksUrl: `${rpasSlowJwks.url}/.well-known/jwks.json`,
      jwksTimeoutMs: 40,
    });
    const rpasLeakyJwks = await startRpasServer({
      host: "127.0.0.1",
      port: 0,
      corruptJwksBody: JSON.stringify({
        keys: [
          {
            ...rpas.getPublicJwks().keys[0],
            d: "leaked-private-scalar",
          },
        ],
      }),
    });
    const downstreamLeaky = await startDownstreamServer({
      host: "127.0.0.1",
      port: 0,
      jwksUrl: `${rpasLeakyJwks.url}/.well-known/jwks.json`,
    });

    try {
      const payload = {
        decision: validRun.activeSnapshot.decision,
        decisionToken: validRun.activeSnapshot.decisionToken,
        experience: validRun.activeSnapshot.experience,
        capabilityId: CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW,
        requestedAction: "approve_invoice_variance",
        nowIso: "2026-12-20T18:40:00Z",
      };

      for (const ds of [
        unconfiguredDownstream,
        downstream503,
        downstreamTimeout,
        downstreamLeaky,
      ]) {
        const res = await fetch(`${ds.url}/v1/downstream/execute`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        expect(res.status).toBe(403);
        const body = (await res.json()) as { executed: boolean };
        expect(body.executed).toBe(false);
      }
    } finally {
      await unconfiguredDownstream.close();
      await downstream503.close();
      await rpas503.close();
      await downstreamTimeout.close();
      await rpasSlowJwks.close();
      await downstreamLeaky.close();
      await rpasLeakyJwks.close();
      await rpas.close();
    }
  });
});
