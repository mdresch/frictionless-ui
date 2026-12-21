import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ContractValidationError } from "../src/contracts/jsonGuard.mjs";
import {
  ReplayDetectedError,
  createPgDownstreamStore,
  createRedisDownstreamStore,
} from "../server/downstreamStore.mjs";
import {
  OptionalDriverNotAvailableError,
  createPgCheckpointStore,
  createRedisCheckpointStore,
  loadOptionalPgPool,
  loadOptionalRedisClient,
} from "../server/durableCheckpointStore.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "../../..");

const requireExternal = process.argv.includes("--require");
const pgUrl = process.env.AXR_PG_URL?.trim() || null;
const redisUrl = process.env.AXR_REDIS_URL?.trim() || null;

function loadBaseFixtures(runId) {
  const handoff = JSON.parse(
    fs.readFileSync(
      path.join(
        REPO_ROOT,
        "examples/axr-contract-002/valid-continuity-handoff-radix-to-fluent.json"
      ),
      "utf8"
    )
  );
  const experience = JSON.parse(
    fs.readFileSync(
      path.join(
        REPO_ROOT,
        "examples/axr-contract-001/valid-experience-instance.json"
      ),
      "utf8"
    )
  );

  const durableStateRef = `state-ext-${runId}`;
  handoff.durableStateRef = durableStateRef;
  handoff.checkpointSequence = 1;
  experience.durableStateRef = durableStateRef;
  experience.authorizationDecisionRef = null;
  return { handoff, experience, durableStateRef };
}

async function runPostgresSuite(url, runId) {
  let pool;
  try {
    pool = await loadOptionalPgPool(url);
  } catch (err) {
    if (err instanceof OptionalDriverNotAvailableError && !requireExternal) {
      console.log(`[SKIP] Postgres: ${err.message}`);
      return "skipped";
    }
    throw err;
  }

  const safeSuffix = runId.replace(/[^a-z0-9_]/gi, "_");
  const checkpointTable = `axr_ext_cp_${safeSuffix}`;
  const decisionIds = Array.from(
    { length: 4 },
    (_, idx) => `ext-pg-${runId}-${idx + 1}`
  );
  const correlationId = `corr-ext-pg-${runId}`;
  const experienceId = "exp-0195c4a2-7b1e-4d1c-9a0b-3e8a10f9d201";
  const { handoff, experience, durableStateRef } = loadBaseFixtures(runId);

  const cpStore = createPgCheckpointStore({ pool, tableName: checkpointTable });
  const dsStore = createPgDownstreamStore({ pool });
  let initialInvoice = null;
  let baselineCount = null;

  try {
    // 1. Checkpoints: save seq=1, verify stripped decision ref, block stale seq=1, race seq=2.
    await cpStore.saveCheckpoint({
      durableStateRef,
      handoff,
      experience,
    });
    const loaded = await cpStore.getCheckpoint(durableStateRef);
    assert.ok(loaded);
    assert.equal(loaded.handoff.checkpointSequence, 1);
    assert.equal(loaded.experience?.authorizationDecisionRef, null);

    await assert.rejects(
      () =>
        cpStore.saveCheckpoint({
          durableStateRef,
          handoff,
          experience,
        }),
      (err) => err instanceof ContractValidationError
    );

    const raceResults = await Promise.allSettled([
      cpStore.saveCheckpoint({
        durableStateRef,
        handoff: { ...handoff, checkpointSequence: 2 },
        experience,
      }),
      cpStore.saveCheckpoint({
        durableStateRef,
        handoff: { ...handoff, checkpointSequence: 2 },
        experience,
      }),
    ]);
    const cpFulfilled = raceResults.filter((r) => r.status === "fulfilled");
    const cpRejected = raceResults.filter((r) => r.status === "rejected");
    assert.equal(cpFulfilled.length, 1);
    assert.equal(cpRejected.length, 1);
    assert.ok(cpRejected[0].reason instanceof ContractValidationError);

    const refs = await cpStore.listRefs();
    assert.ok(refs.includes(durableStateRef));

    // 2. Downstream: pre-seed schema, then run 4 concurrent distinct decisions + replay test.
    initialInvoice = await dsStore.getInvoiceState("4821");
    assert.ok(initialInvoice);
    baselineCount = initialInvoice.mutations.length;

    const concurrentMutations = await Promise.all(
      decisionIds.map((decisionId, idx) =>
        dsStore.consumeDecisionAndMutate({
          decisionId,
          experienceId,
          correlationId: `${correlationId}-${idx + 1}`,
          invoiceId: "4821",
          requestedAction: "approve_invoice_variance",
          actorId: "user:ext-verifier",
          executedAt: `2026-12-21T02:00:0${idx}Z`,
        })
      )
    );

    const observedCounts = concurrentMutations
      .map((r) => r.mutationCount)
      .sort((a, b) => a - b);
    assert.deepEqual(
      observedCounts,
      [baselineCount + 1, baselineCount + 2, baselineCount + 3, baselineCount + 4]
    );
    assert.equal(
      new Set(concurrentMutations.map((r) => r.executionRecordId)).size,
      4
    );

    await assert.rejects(
      () =>
        dsStore.consumeDecisionAndMutate({
          decisionId: decisionIds[0],
          experienceId,
          correlationId: `${correlationId}-replay`,
          invoiceId: "4821",
          requestedAction: "approve_invoice_variance",
          actorId: "user:ext-verifier",
          executedAt: "2026-12-21T02:01:00Z",
        }),
      (err) => err instanceof ReplayDetectedError
    );

    console.log(
      `[PASS] Postgres external store verification succeeded (table=${checkpointTable}, concurrentMutations=4, replayBlocked=true)`
    );
    return "passed";
  } finally {
    await pool.query(`DROP TABLE IF EXISTS ${checkpointTable}`).catch(() => {});
    await pool
      .query(
        "DELETE FROM downstream_ledger_mutations WHERE decision_id = ANY($1)",
        [decisionIds]
      )
      .catch(() => {});
    await pool
      .query(
        "DELETE FROM downstream_consumed_decisions WHERE decision_id = ANY($1)",
        [decisionIds]
      )
      .catch(() => {});
    if (initialInvoice && baselineCount === 0) {
      await pool
        .query(
          "UPDATE downstream_ledger SET status = $1, erp_hold_active = $2 WHERE invoice_id = '4821'",
          [initialInvoice.status, initialInvoice.erpHoldActive]
        )
        .catch(() => {});
    }
    await pool.end().catch(() => {});
  }
}

async function runRedisSuite(url, runId) {
  let client;
  try {
    client = await loadOptionalRedisClient(url);
  } catch (err) {
    if (err instanceof OptionalDriverNotAvailableError && !requireExternal) {
      console.log(`[SKIP] Redis: ${err.message}`);
      return "skipped";
    }
    throw err;
  }

  const cpPrefix = `axr:ext:${runId}:cp:`;
  const cpIndexKey = `${cpPrefix}refs`;
  const dsPrefix = `axr:ext:${runId}:ds:`;
  const { handoff, experience, durableStateRef } = loadBaseFixtures(runId);

  const cpStore = createRedisCheckpointStore({
    client,
    keyPrefix: cpPrefix,
    indexKey: cpIndexKey,
  });
  const dsStore = createRedisDownstreamStore({
    client,
    keyPrefix: dsPrefix,
  });

  const decisionIds = Array.from(
    { length: 6 },
    (_, idx) => `ext-redis-${runId}-${idx + 1}`
  );

  try {
    // 1. Checkpoints via Lua EVAL: seq=1 save, stale rejection, concurrent seq=2 race.
    await cpStore.saveCheckpoint({
      durableStateRef,
      handoff,
      experience,
    });
    const loaded = await cpStore.getCheckpoint(durableStateRef);
    assert.ok(loaded);
    assert.equal(loaded.handoff.checkpointSequence, 1);
    assert.equal(loaded.experience?.authorizationDecisionRef, null);

    await assert.rejects(
      () =>
        cpStore.saveCheckpoint({
          durableStateRef,
          handoff,
          experience,
        }),
      (err) => err instanceof ContractValidationError
    );

    const cpRace = await Promise.allSettled([
      cpStore.saveCheckpoint({
        durableStateRef,
        handoff: { ...handoff, checkpointSequence: 2 },
        experience,
      }),
      cpStore.saveCheckpoint({
        durableStateRef,
        handoff: { ...handoff, checkpointSequence: 2 },
        experience,
      }),
    ]);
    assert.equal(cpRace.filter((r) => r.status === "fulfilled").length, 1);
    assert.equal(cpRace.filter((r) => r.status === "rejected").length, 1);
    assert.deepEqual(await cpStore.listRefs(), [durableStateRef]);

    // 2. Downstream atomic Lua EVAL: 6 concurrent distinct decisions on invoice 4821 -> 0 lost mutations!
    const concurrentMutations = await Promise.all(
      decisionIds.map((decisionId, idx) =>
        dsStore.consumeDecisionAndMutate({
          decisionId,
          experienceId: experience.experienceId,
          correlationId: `corr-ext-redis-${runId}-${idx + 1}`,
          invoiceId: "4821",
          requestedAction: "approve_invoice_variance",
          actorId: "user:ext-verifier",
          executedAt: `2026-12-21T02:05:0${idx}Z`,
        })
      )
    );

    const counts = concurrentMutations
      .map((r) => r.mutationCount)
      .sort((a, b) => a - b);
    assert.deepEqual(counts, [1, 2, 3, 4, 5, 6]);

    const finalState = await dsStore.getInvoiceState("4821");
    assert.ok(finalState);
    assert.equal(finalState.status, "approved");
    assert.equal(finalState.mutations.length, 6);

    // 3. Duplicate decisionId rejected atomically by Lua script.
    await assert.rejects(
      () =>
        dsStore.consumeDecisionAndMutate({
          decisionId: decisionIds[2],
          experienceId: experience.experienceId,
          correlationId: `corr-ext-redis-${runId}-replay`,
          invoiceId: "4821",
          requestedAction: "approve_invoice_variance",
          actorId: "user:ext-verifier",
          executedAt: "2026-12-21T02:06:00Z",
        }),
      (err) => err instanceof ReplayDetectedError
    );

    const afterReplayState = await dsStore.getInvoiceState("4821");
    assert.equal(afterReplayState?.mutations.length, 6);

    console.log(
      "[PASS] Redis external store verification succeeded (luaAtomicMutations=6, lostUpdates=0, replayBlocked=true)"
    );
    return "passed";
  } finally {
    const keysToDelete = [
      `${cpPrefix}${durableStateRef}`,
      cpIndexKey,
      `${dsPrefix}ledger:4821`,
      ...decisionIds.map((id) => `${dsPrefix}decision:${id}`),
    ];
    if (typeof client.del === "function") {
      await client.del(keysToDelete).catch(() => {});
    }
    await dsStore.close?.().catch(() => {});
  }
}

async function main() {
  if (!pgUrl && !redisUrl) {
    const msg =
      "[SKIP] Neither AXR_PG_URL nor AXR_REDIS_URL is configured. Bring up docker compose services and set AXR_PG_URL / AXR_REDIS_URL to run live checks.";
    if (requireExternal) {
      console.error(msg);
      process.exit(1);
    }
    console.log(msg);
    return;
  }

  const runId = `${Date.now()}_${Math.random().toString(16).slice(2, 8)}`;
  const results = {};
  if (pgUrl) {
    results.postgres = await runPostgresSuite(pgUrl, runId);
  }
  if (redisUrl) {
    results.redis = await runRedisSuite(redisUrl, runId);
  }

  const anyRan = Object.values(results).some((status) => status === "passed");
  const anySkipped = Object.values(results).some(
    (status) => status === "skipped"
  );
  if (requireExternal && (!anyRan || anySkipped)) {
    console.error(
      `[FAIL] --require set but external suites did not all run: ${JSON.stringify(results)}`
    );
    process.exit(1);
  }
  console.log(`[SUMMARY] External store suite results: ${JSON.stringify(results)}`);
}

await main();
