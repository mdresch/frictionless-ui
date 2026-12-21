import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { parseContractJson } from "../src/contracts/jsonGuard.mjs";
import {
  evalRedisScript,
  loadOptionalPgPool,
  loadOptionalRedisClient,
  resolveBackendSelection,
  setRedisKeyIfAbsent,
} from "./durableCheckpointStore.mjs";

export class ReplayDetectedError extends Error {
  constructor(decisionId) {
    super(
      `Replay detected: AuthorizationDecision '${decisionId}' was already consumed`
    );
    this.name = "ReplayDetectedError";
    this.decisionId = decisionId;
  }
}

function computeNextInvoiceOutcome(currentStatus, effectiveErpHold, requestedAction) {
  let nextStatus = currentStatus;
  let businessOutcomeAchieved = true;
  let outcomeSummary = `Downstream execution '${requestedAction}' committed.`;

  if (requestedAction === "approve_invoice_variance") {
    if (effectiveErpHold) {
      nextStatus = "erp_hold";
      businessOutcomeAchieved = false;
      outcomeSummary =
        "Approval request committed, but downstream ERP hold kept invoice 4821 in 'erp_hold'.";
    } else {
      nextStatus = "approved";
      outcomeSummary = "Invoice 4821 approved and settled in downstream ledger.";
    }
  }

  return { nextStatus, businessOutcomeAchieved, outcomeSummary };
}

export function createSqliteDownstreamStore(options = {}) {
  const dbPath = options.dbPath ?? ":memory:";
  const configuredErpHold = Boolean(options.erpHoldActive);
  if (dbPath !== ":memory:") {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  if (dbPath !== ":memory:") {
    db.exec("PRAGMA journal_mode = WAL;");
  }
  db.exec(`
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS downstream_consumed_decisions (
      decision_id TEXT PRIMARY KEY,
      correlation_id TEXT NOT NULL,
      experience_id TEXT NOT NULL,
      consumed_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS downstream_ledger (
      invoice_id TEXT PRIMARY KEY,
      status TEXT NOT NULL,
      erp_hold_active INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS downstream_ledger_mutations (
      seq INTEGER PRIMARY KEY AUTOINCREMENT,
      invoice_id TEXT NOT NULL,
      execution_record_id TEXT NOT NULL,
      decision_id TEXT NOT NULL UNIQUE,
      correlation_id TEXT NOT NULL,
      requested_action TEXT NOT NULL,
      actor_id TEXT NOT NULL,
      executed_at TEXT NOT NULL
    );
  `);

  db.prepare(
    `INSERT OR IGNORE INTO downstream_ledger (invoice_id, status, erp_hold_active)
     VALUES (?, ?, ?)`
  ).run(
    "4821",
    configuredErpHold ? "erp_hold" : "pending_exception",
    configuredErpHold ? 1 : 0
  );

  const selectLedgerStmt = db.prepare(
    "SELECT invoice_id, status, erp_hold_active FROM downstream_ledger WHERE invoice_id = ?"
  );
  const selectMutationsStmt = db.prepare(
    `SELECT execution_record_id, decision_id, correlation_id, requested_action, actor_id, executed_at
     FROM downstream_ledger_mutations
     WHERE invoice_id = ?
     ORDER BY seq ASC`
  );
  const insertDecisionStmt = db.prepare(
    `INSERT OR IGNORE INTO downstream_consumed_decisions (decision_id, correlation_id, experience_id, consumed_at)
     VALUES (?, ?, ?, ?)`
  );
  const countMutationsStmt = db.prepare(
    "SELECT COUNT(*) AS cnt FROM downstream_ledger_mutations WHERE invoice_id = ?"
  );
  const updateLedgerStmt = db.prepare(
    "UPDATE downstream_ledger SET status = ?, erp_hold_active = ? WHERE invoice_id = ?"
  );
  const insertMutationStmt = db.prepare(
    `INSERT INTO downstream_ledger_mutations (
      invoice_id,
      execution_record_id,
      decision_id,
      correlation_id,
      requested_action,
      actor_id,
      executed_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?)`
  );

  let closed = false;

  return {
    backend: "sqlite",
    async getInvoiceState(invoiceId = "4821") {
      const ledgerRow = selectLedgerStmt.get(invoiceId);
      if (!ledgerRow) {
        return null;
      }
      const mutations = selectMutationsStmt.all(invoiceId).map((row) => ({
        executionRecordId: String(row.execution_record_id),
        decisionId: String(row.decision_id),
        correlationId: String(row.correlation_id),
        requestedAction: String(row.requested_action),
        actorId: String(row.actor_id),
        executedAt: String(row.executed_at),
      }));
      return {
        invoiceId: String(ledgerRow.invoice_id),
        status: String(ledgerRow.status),
        erpHoldActive: Boolean(ledgerRow.erp_hold_active),
        mutations,
      };
    },

    async consumeDecisionAndMutate(params) {
      const invoiceId = params.invoiceId ?? "4821";
      db.exec("BEGIN IMMEDIATE");
      try {
        const insertRes = insertDecisionStmt.run(
          params.decisionId,
          params.correlationId,
          params.experienceId,
          params.executedAt
        );
        if (Number(insertRes.changes) === 0) {
          throw new ReplayDetectedError(params.decisionId);
        }

        const ledgerRow = selectLedgerStmt.get(invoiceId);
        const currentStatus = ledgerRow
          ? String(ledgerRow.status)
          : configuredErpHold
            ? "erp_hold"
            : "pending_exception";
        const effectiveErpHold =
          configuredErpHold || Boolean(ledgerRow?.erp_hold_active);
        const countRow = countMutationsStmt.get(invoiceId);
        const nextSeq = Number(countRow?.cnt ?? 0) + 1;
        const executionRecordId = `exec-rec-${nextSeq}-${Date.parse(
          params.executedAt
        )}`;

        const { nextStatus, businessOutcomeAchieved, outcomeSummary } =
          computeNextInvoiceOutcome(
            currentStatus,
            effectiveErpHold,
            params.requestedAction
          );

        updateLedgerStmt.run(
          nextStatus,
          effectiveErpHold ? 1 : 0,
          invoiceId
        );
        insertMutationStmt.run(
          invoiceId,
          executionRecordId,
          params.decisionId,
          params.correlationId,
          params.requestedAction,
          params.actorId,
          params.executedAt
        );
        db.exec("COMMIT");

        return {
          executionRecordId,
          invoiceStatus: nextStatus,
          erpHoldActive: effectiveErpHold,
          businessOutcomeAchieved,
          outcomeSummary,
          mutationCount: nextSeq,
        };
      } catch (err) {
        try {
          db.exec("ROLLBACK");
        } catch {
          // ignore if transaction not active
        }
        throw err;
      }
    },

    async close() {
      if (!closed) {
        closed = true;
        db.close();
      }
    },
  };
}

/**
 * Pluggable Postgres-compatible DownstreamReplayStore (`pg.Pool` shape).
 */
export function createPgDownstreamStore(options) {
  const pool = options?.pool;
  if (!pool || (typeof pool.connect !== "function" && typeof pool.query !== "function")) {
    throw new Error(
      "createPgDownstreamStore requires a Postgres pool ({ connect | query })"
    );
  }
  const configuredErpHold = Boolean(options.erpHoldActive);
  let initialized = false;

  async function ensureSchema(queryable) {
    if (initialized) {
      return;
    }
    await queryable.query(`
      CREATE TABLE IF NOT EXISTS downstream_consumed_decisions (
        decision_id TEXT PRIMARY KEY,
        correlation_id TEXT NOT NULL,
        experience_id TEXT NOT NULL,
        consumed_at TIMESTAMPTZ NOT NULL
      );
      CREATE TABLE IF NOT EXISTS downstream_ledger (
        invoice_id TEXT PRIMARY KEY,
        status TEXT NOT NULL,
        erp_hold_active BOOLEAN NOT NULL DEFAULT FALSE
      );
      CREATE TABLE IF NOT EXISTS downstream_ledger_mutations (
        seq BIGSERIAL PRIMARY KEY,
        invoice_id TEXT NOT NULL,
        execution_record_id TEXT NOT NULL,
        decision_id TEXT NOT NULL UNIQUE,
        correlation_id TEXT NOT NULL,
        requested_action TEXT NOT NULL,
        actor_id TEXT NOT NULL,
        executed_at TIMESTAMPTZ NOT NULL
      );
    `);
    await queryable.query(
      `INSERT INTO downstream_ledger (invoice_id, status, erp_hold_active)
       VALUES ($1, $2, $3)
       ON CONFLICT (invoice_id) DO NOTHING`,
      [
        "4821",
        configuredErpHold ? "erp_hold" : "pending_exception",
        configuredErpHold,
      ]
    );
    initialized = true;
  }

  return {
    backend: "postgres",
    async getInvoiceState(invoiceId = "4821") {
      await ensureSchema(pool);
      const ledgerRes = await pool.query(
        "SELECT invoice_id, status, erp_hold_active FROM downstream_ledger WHERE invoice_id = $1",
        [invoiceId]
      );
      const row = ledgerRes.rows?.[0];
      if (!row) {
        return null;
      }
      const mutRes = await pool.query(
        `SELECT execution_record_id, decision_id, correlation_id, requested_action, actor_id, executed_at
         FROM downstream_ledger_mutations
         WHERE invoice_id = $1
         ORDER BY seq ASC`,
        [invoiceId]
      );
      return {
        invoiceId: String(row.invoice_id),
        status: String(row.status),
        erpHoldActive: Boolean(row.erp_hold_active),
        mutations: (mutRes.rows ?? []).map((m) => ({
          executionRecordId: String(m.execution_record_id),
          decisionId: String(m.decision_id),
          correlationId: String(m.correlation_id),
          requestedAction: String(m.requested_action),
          actorId: String(m.actor_id),
          executedAt:
            m.executed_at instanceof Date
              ? m.executed_at.toISOString()
              : String(m.executed_at),
        })),
      };
    },

    async consumeDecisionAndMutate(params) {
      const invoiceId = params.invoiceId ?? "4821";
      const client =
        typeof pool.connect === "function" ? await pool.connect() : pool;
      const managedTx = typeof pool.connect === "function";
      try {
        await ensureSchema(client);
        if (managedTx) {
          await client.query("BEGIN");
        }
        const replayInsert = await client.query(
          `INSERT INTO downstream_consumed_decisions (decision_id, correlation_id, experience_id, consumed_at)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (decision_id) DO NOTHING
           RETURNING decision_id`,
          [
            params.decisionId,
            params.correlationId,
            params.experienceId,
            params.executedAt,
          ]
        );
        if (!replayInsert.rows || replayInsert.rows.length === 0) {
          throw new ReplayDetectedError(params.decisionId);
        }

        const ledgerRes = await client.query(
          "SELECT status, erp_hold_active FROM downstream_ledger WHERE invoice_id = $1 FOR UPDATE",
          [invoiceId]
        );
        const row = ledgerRes.rows?.[0];
        const currentStatus = row
          ? String(row.status)
          : configuredErpHold
            ? "erp_hold"
            : "pending_exception";
        const effectiveErpHold =
          configuredErpHold || Boolean(row?.erp_hold_active);
        const countRes = await client.query(
          "SELECT COUNT(*)::int AS cnt FROM downstream_ledger_mutations WHERE invoice_id = $1",
          [invoiceId]
        );
        const nextSeq = Number(countRes.rows?.[0]?.cnt ?? 0) + 1;
        const executionRecordId = `exec-rec-${nextSeq}-${Date.parse(
          params.executedAt
        )}`;

        const { nextStatus, businessOutcomeAchieved, outcomeSummary } =
          computeNextInvoiceOutcome(
            currentStatus,
            effectiveErpHold,
            params.requestedAction
          );

        await client.query(
          "UPDATE downstream_ledger SET status = $1, erp_hold_active = $2 WHERE invoice_id = $3",
          [nextStatus, effectiveErpHold, invoiceId]
        );
        await client.query(
          `INSERT INTO downstream_ledger_mutations (
            invoice_id,
            execution_record_id,
            decision_id,
            correlation_id,
            requested_action,
            actor_id,
            executed_at
          ) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [
            invoiceId,
            executionRecordId,
            params.decisionId,
            params.correlationId,
            params.requestedAction,
            params.actorId,
            params.executedAt,
          ]
        );
        if (managedTx) {
          await client.query("COMMIT");
        }
        return {
          executionRecordId,
          invoiceStatus: nextStatus,
          erpHoldActive: effectiveErpHold,
          businessOutcomeAchieved,
          outcomeSummary,
          mutationCount: nextSeq,
        };
      } catch (err) {
        if (managedTx) {
          try {
            await client.query("ROLLBACK");
          } catch {
            // ignore rollback error
          }
        }
        throw err;
      } finally {
        if (managedTx && typeof client.release === "function") {
          client.release();
        }
      }
    },

    async close() {
      if (typeof pool.end === "function") {
        await pool.end();
      }
    },
  };
}

const CONSUME_AND_MUTATE_LUA = `
local nx = redis.call("SET", KEYS[1], ARGV[1], "NX")
if not nx then
  return {err = "REPLAY_DETECTED:" .. ARGV[5]}
end

local configuredErpHold = (ARGV[3] == "1")
local state = nil
local rawLedger = redis.call("GET", KEYS[2])
if rawLedger then
  local ok, decoded = pcall(cjson.decode, rawLedger)
  if ok and type(decoded) == "table" then
    state = decoded
  end
end

if not state then
  local initialStatus = "pending_exception"
  if configuredErpHold then
    initialStatus = "erp_hold"
  end
  state = {
    invoiceId = ARGV[9],
    status = initialStatus,
    erpHoldActive = configuredErpHold,
    mutations = {}
  }
end

if type(state.mutations) ~= "table" then
  state.mutations = {}
end

local effectiveErpHold = configuredErpHold or (state.erpHoldActive == true)
local nextSeq = #state.mutations + 1
local executionRecordId = "exec-rec-" .. tostring(nextSeq) .. "-" .. ARGV[4]

local nextStatus = state.status
local businessOutcomeAchieved = true
local outcomeSummary = "Downstream execution '" .. ARGV[2] .. "' committed."

if ARGV[2] == "approve_invoice_variance" then
  if effectiveErpHold then
    nextStatus = "erp_hold"
    businessOutcomeAchieved = false
    outcomeSummary = "Approval request committed, but downstream ERP hold kept invoice 4821 in 'erp_hold'."
  else
    nextStatus = "approved"
    outcomeSummary = "Invoice 4821 approved and settled in downstream ledger."
  end
end

state.status = nextStatus
state.erpHoldActive = effectiveErpHold
state.mutations[nextSeq] = {
  executionRecordId = executionRecordId,
  decisionId = ARGV[5],
  correlationId = ARGV[6],
  requestedAction = ARGV[2],
  actorId = ARGV[7],
  executedAt = ARGV[8]
}

redis.call("SET", KEYS[2], cjson.encode(state))

return cjson.encode({
  executionRecordId = executionRecordId,
  invoiceStatus = nextStatus,
  erpHoldActive = effectiveErpHold,
  businessOutcomeAchieved = businessOutcomeAchieved,
  outcomeSummary = outcomeSummary,
  mutationCount = nextSeq
})
`;

/**
 * Pluggable Redis-compatible DownstreamReplayStore (`get`/`set`/`eval`).
 */
export function createRedisDownstreamStore(options) {
  const client = options?.client;
  if (
    !client ||
    typeof client.get !== "function" ||
    typeof client.set !== "function"
  ) {
    throw new Error(
      "createRedisDownstreamStore requires a Redis-compatible client ({ get, set })"
    );
  }
  const keyPrefix = options.keyPrefix ?? "axr:downstream:";
  const configuredErpHold = Boolean(options.erpHoldActive);
  const dialect = options.dialect;
  const initializedInvoices = new Set();

  async function ensureLedger(invoiceId = "4821") {
    if (initializedInvoices.has(invoiceId)) {
      return;
    }
    const ledgerKey = `${keyPrefix}ledger:${invoiceId}`;
    await setRedisKeyIfAbsent(
      client,
      ledgerKey,
      JSON.stringify({
        invoiceId,
        status: configuredErpHold ? "erp_hold" : "pending_exception",
        erpHoldActive: configuredErpHold,
        mutations: [],
      }),
      dialect
    );
    initializedInvoices.add(invoiceId);
  }

  return {
    backend: "redis",
    async getInvoiceState(invoiceId = "4821") {
      await ensureLedger(invoiceId);
      const raw = await client.get(`${keyPrefix}ledger:${invoiceId}`);
      return raw ? parseContractJson(String(raw)) : null;
    },

    async consumeDecisionAndMutate(params) {
      const invoiceId = params.invoiceId ?? "4821";
      const decisionKey = `${keyPrefix}decision:${params.decisionId}`;
      const ledgerKey = `${keyPrefix}ledger:${invoiceId}`;
      const decisionMetaJson = JSON.stringify({
        correlationId: params.correlationId,
        experienceId: params.experienceId,
        consumedAt: params.executedAt,
      });
      const parsedMs = Date.parse(params.executedAt);
      const executedAtMsStr = String(Number.isFinite(parsedMs) ? parsedMs : 0);

      if (typeof client.eval === "function") {
        let rawResult;
        try {
          rawResult = await evalRedisScript(
            client,
            CONSUME_AND_MUTATE_LUA,
            [decisionKey, ledgerKey],
            [
              decisionMetaJson,
              params.requestedAction,
              configuredErpHold ? "1" : "0",
              executedAtMsStr,
              params.decisionId,
              params.correlationId,
              params.actorId,
              params.executedAt,
              invoiceId,
            ],
            dialect
          );
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          if (msg.includes("REPLAY_DETECTED:")) {
            throw new ReplayDetectedError(params.decisionId);
          }
          throw err;
        }
        if (
          rawResult &&
          typeof rawResult === "object" &&
          typeof rawResult.err === "string" &&
          rawResult.err.includes("REPLAY_DETECTED:")
        ) {
          throw new ReplayDetectedError(params.decisionId);
        }
        initializedInvoices.add(invoiceId);
        const parsed =
          typeof rawResult === "string"
            ? parseContractJson(rawResult)
            : rawResult && typeof rawResult === "object"
              ? rawResult
              : parseContractJson(String(rawResult));
        return {
          executionRecordId: String(parsed.executionRecordId),
          invoiceStatus: String(parsed.invoiceStatus),
          erpHoldActive: Boolean(parsed.erpHoldActive),
          businessOutcomeAchieved: Boolean(parsed.businessOutcomeAchieved),
          outcomeSummary: String(parsed.outcomeSummary),
          mutationCount: Number(parsed.mutationCount),
        };
      }

      await ensureLedger(invoiceId);
      const nxRes = await setRedisKeyIfAbsent(
        client,
        decisionKey,
        decisionMetaJson,
        dialect
      );
      if (nxRes === null || nxRes === false || nxRes === 0) {
        throw new ReplayDetectedError(params.decisionId);
      }

      const rawLedger = await client.get(ledgerKey);
      const state = rawLedger
        ? parseContractJson(String(rawLedger))
        : {
            invoiceId,
            status: configuredErpHold ? "erp_hold" : "pending_exception",
            erpHoldActive: configuredErpHold,
            mutations: [],
          };
      const effectiveErpHold =
        configuredErpHold || Boolean(state.erpHoldActive);
      const nextSeq = state.mutations.length + 1;
      const executionRecordId = `exec-rec-${nextSeq}-${executedAtMsStr}`;
      const { nextStatus, businessOutcomeAchieved, outcomeSummary } =
        computeNextInvoiceOutcome(
          state.status,
          effectiveErpHold,
          params.requestedAction
        );

      state.status = nextStatus;
      state.erpHoldActive = effectiveErpHold;
      state.mutations.push({
        executionRecordId,
        decisionId: params.decisionId,
        correlationId: params.correlationId,
        requestedAction: params.requestedAction,
        actorId: params.actorId,
        executedAt: params.executedAt,
      });
      await client.set(ledgerKey, JSON.stringify(state));

      return {
        executionRecordId,
        invoiceStatus: nextStatus,
        erpHoldActive: effectiveErpHold,
        businessOutcomeAchieved,
        outcomeSummary,
        mutationCount: nextSeq,
      };
    },

    async close() {
      if (typeof client.quit === "function" && client.isOpen !== false) {
        await client.quit();
      }
    },
  };
}

export async function resolveDownstreamStoreFromEnv(options = {}) {
  const env = options.env ?? process.env;
  const selection = resolveBackendSelection({
    env,
    backend: options.backend,
    pgUrl: options.pgUrl,
    redisUrl: options.redisUrl,
  });
  const erpHoldActive =
    options.erpHoldActive ?? env.DOWNSTREAM_ERP_HOLD === "1";

  if (selection.backend === "pg" && selection.pgUrl) {
    const pool = await loadOptionalPgPool(selection.pgUrl, {
      importer: options.importer,
    });
    return createPgDownstreamStore({
      pool,
      erpHoldActive,
    });
  }
  if (selection.backend === "redis" && selection.redisUrl) {
    const client = await loadOptionalRedisClient(selection.redisUrl, {
      importer: options.importer,
    });
    return createRedisDownstreamStore({
      client,
      keyPrefix: options.keyPrefix,
      dialect: options.dialect,
      erpHoldActive,
    });
  }
  return createSqliteDownstreamStore({
    dbPath: options.dbPath ?? ":memory:",
    erpHoldActive,
  });
}
