import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import {
  ContractValidationError,
  parseContractJson,
} from "../src/contracts/jsonGuard.mjs";
import { assertValid, compileRepoSchema } from "./httpUtils.mjs";

const validateHandoff = compileRepoSchema(
  "schemas/axr-contract-002/continuity-handoff.schema.json"
);
const validateExperience = compileRepoSchema(
  "schemas/axr-contract-001/experience-instance.schema.json"
);

export function assertCheckpointEntryValid(entry) {
  if (!entry || typeof entry !== "object") {
    throw new ContractValidationError("CheckpointRecord", [
      "Expected checkpoint object",
    ]);
  }
  assertValid(validateHandoff, "ContinuityHandoff", entry.handoff);
  if (
    typeof entry.durableStateRef !== "string" ||
    entry.durableStateRef !== entry.handoff.durableStateRef
  ) {
    throw new ContractValidationError("CheckpointRecord", [
      "durableStateRef must match handoff.durableStateRef",
    ]);
  }
  if (entry.experience !== undefined && entry.experience !== null) {
    assertValid(validateExperience, "ExperienceInstance", entry.experience);
    if (entry.experience.authorizationDecisionRef !== null) {
      throw new ContractValidationError("CheckpointRecord", [
        "Persisted checkpoint experience must strip authorizationDecisionRef (must be null)",
      ]);
    }
  }
}

export function normalizeCheckpointRecord(record) {
  const entry = {
    durableStateRef: record.durableStateRef,
    handoff: record.handoff,
    experience: record.experience ?? null,
    savedAt: record.savedAt ?? new Date().toISOString(),
  };
  assertCheckpointEntryValid(entry);
  return entry;
}

export function createSqliteCheckpointStore(options = {}) {
  const dbPath = options.dbPath ?? ":memory:";
  if (dbPath !== ":memory:") {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  if (dbPath !== ":memory:") {
    db.exec("PRAGMA journal_mode = WAL;");
  }
  db.exec(`
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS axr_checkpoints (
      durable_state_ref TEXT PRIMARY KEY,
      checkpoint_sequence INTEGER NOT NULL,
      handoff_json TEXT NOT NULL,
      experience_json TEXT,
      saved_at TEXT NOT NULL
    );
  `);

  const selectSeqStmt = db.prepare(
    "SELECT checkpoint_sequence FROM axr_checkpoints WHERE durable_state_ref = ?"
  );
  const upsertStmt = db.prepare(`
    INSERT INTO axr_checkpoints (
      durable_state_ref,
      checkpoint_sequence,
      handoff_json,
      experience_json,
      saved_at
    ) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(durable_state_ref) DO UPDATE SET
      checkpoint_sequence = excluded.checkpoint_sequence,
      handoff_json = excluded.handoff_json,
      experience_json = excluded.experience_json,
      saved_at = excluded.saved_at
  `);
  const selectEntryStmt = db.prepare(
    "SELECT durable_state_ref, handoff_json, experience_json, saved_at FROM axr_checkpoints WHERE durable_state_ref = ?"
  );
  const listRefsStmt = db.prepare(
    "SELECT durable_state_ref FROM axr_checkpoints ORDER BY rowid ASC"
  );

  let closed = false;

  return {
    backend: "sqlite",
    async saveCheckpoint(record) {
      const entry = normalizeCheckpointRecord(record);
      db.exec("BEGIN IMMEDIATE");
      try {
        const existing = selectSeqStmt.get(entry.durableStateRef);
        if (
          existing &&
          entry.handoff.checkpointSequence <= Number(existing.checkpoint_sequence)
        ) {
          throw new ContractValidationError("CheckpointRecord", [
            `Stale checkpointSequence ${entry.handoff.checkpointSequence} <= existing ${existing.checkpoint_sequence}`,
          ]);
        }

        upsertStmt.run(
          entry.durableStateRef,
          entry.handoff.checkpointSequence,
          JSON.stringify(entry.handoff),
          entry.experience ? JSON.stringify(entry.experience) : null,
          entry.savedAt
        );
        db.exec("COMMIT");
      } catch (err) {
        try {
          db.exec("ROLLBACK");
        } catch {
          // ignore rollback error when transaction not active
        }
        throw err;
      }
      return entry;
    },

    async getCheckpoint(durableStateRef) {
      const row = selectEntryStmt.get(durableStateRef);
      if (!row) {
        return null;
      }
      const entry = {
        durableStateRef: String(row.durable_state_ref),
        handoff: parseContractJson(String(row.handoff_json)),
        experience: row.experience_json
          ? parseContractJson(String(row.experience_json))
          : null,
        savedAt: String(row.saved_at),
      };
      assertCheckpointEntryValid(entry);
      return entry;
    },

    async listRefs() {
      return listRefsStmt.all().map((row) => String(row.durable_state_ref));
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
 * Pluggable Postgres-compatible async CheckpointStore adapter (`pg.Pool` shape).
 */
export function createPgCheckpointStore(options) {
  const pool = options?.pool;
  if (!pool || (typeof pool.connect !== "function" && typeof pool.query !== "function")) {
    throw new Error("createPgCheckpointStore requires a Postgres pool ({ connect | query })");
  }
  const tableName = options.tableName ?? "axr_checkpoints";
  let initialized = false;

  async function ensureSchema(queryable) {
    if (initialized) {
      return;
    }
    await queryable.query(`
      CREATE TABLE IF NOT EXISTS ${tableName} (
        durable_state_ref TEXT PRIMARY KEY,
        checkpoint_sequence INTEGER NOT NULL,
        handoff_json JSONB NOT NULL,
        experience_json JSONB,
        saved_at TIMESTAMPTZ NOT NULL
      )
    `);
    initialized = true;
  }

  return {
    backend: "postgres",
    async saveCheckpoint(record) {
      const entry = normalizeCheckpointRecord(record);
      const client =
        typeof pool.connect === "function" ? await pool.connect() : pool;
      const managedTx = typeof pool.connect === "function";
      try {
        await ensureSchema(client);
        if (managedTx) {
          await client.query("BEGIN");
        }
        const existingRes = await client.query(
          `SELECT checkpoint_sequence FROM ${tableName} WHERE durable_state_ref = $1 FOR UPDATE`,
          [entry.durableStateRef]
        );
        const existingSeq = existingRes.rows?.[0]?.checkpoint_sequence;
        if (
          existingSeq !== undefined &&
          entry.handoff.checkpointSequence <= Number(existingSeq)
        ) {
          throw new ContractValidationError("CheckpointRecord", [
            `Stale checkpointSequence ${entry.handoff.checkpointSequence} <= existing ${existingSeq}`,
          ]);
        }

        await client.query(
          `INSERT INTO ${tableName} (durable_state_ref, checkpoint_sequence, handoff_json, experience_json, saved_at)
           VALUES ($1, $2, $3::jsonb, $4::jsonb, $5)
           ON CONFLICT (durable_state_ref) DO UPDATE SET
             checkpoint_sequence = EXCLUDED.checkpoint_sequence,
             handoff_json = EXCLUDED.handoff_json,
             experience_json = EXCLUDED.experience_json,
             saved_at = EXCLUDED.saved_at`,
          [
            entry.durableStateRef,
            entry.handoff.checkpointSequence,
            JSON.stringify(entry.handoff),
            entry.experience ? JSON.stringify(entry.experience) : null,
            entry.savedAt,
          ]
        );
        if (managedTx) {
          await client.query("COMMIT");
        }
        return entry;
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

    async getCheckpoint(durableStateRef) {
      await ensureSchema(pool);
      const res = await pool.query(
        `SELECT durable_state_ref, handoff_json, experience_json, saved_at FROM ${tableName} WHERE durable_state_ref = $1`,
        [durableStateRef]
      );
      const row = res.rows?.[0];
      if (!row) {
        return null;
      }
      const handoff =
        typeof row.handoff_json === "string"
          ? parseContractJson(row.handoff_json)
          : row.handoff_json;
      const experience = row.experience_json
        ? typeof row.experience_json === "string"
          ? parseContractJson(row.experience_json)
          : row.experience_json
        : null;
      const entry = {
        durableStateRef: String(row.durable_state_ref),
        handoff,
        experience,
        savedAt:
          row.saved_at instanceof Date
            ? row.saved_at.toISOString()
            : String(row.saved_at),
      };
      assertCheckpointEntryValid(entry);
      return entry;
    },

    async listRefs() {
      await ensureSchema(pool);
      const res = await pool.query(
        `SELECT durable_state_ref FROM ${tableName} ORDER BY saved_at ASC`
      );
      return (res.rows ?? []).map((row) => String(row.durable_state_ref));
    },

    async close() {
      if (typeof pool.end === "function") {
        await pool.end();
      }
    },
  };
}

export class OptionalDriverNotAvailableError extends Error {
  constructor(driver, message) {
    super(message);
    this.name = "OptionalDriverNotAvailableError";
    this.driver = driver;
    this.code = "OPTIONAL_DRIVER_UNAVAILABLE";
  }
}

export function isNodeRedisClient(client, dialect) {
  if (dialect === "node-redis") {
    return true;
  }
  if (dialect === "ioredis") {
    return false;
  }
  return Boolean(
    typeof client?.isOpen === "boolean" ||
      typeof client?.sendCommand === "function"
  );
}

export async function setRedisKeyIfAbsent(client, key, value, dialect) {
  if (isNodeRedisClient(client, dialect)) {
    return await client.set(key, value, { NX: true });
  }
  return await client.set(key, value, "NX");
}

export async function evalRedisScript(client, script, keys, args, dialect) {
  const stringKeys = keys.map(String);
  const stringArgs = args.map(String);
  if (isNodeRedisClient(client, dialect)) {
    return await client.eval(script, {
      keys: stringKeys,
      arguments: stringArgs,
    });
  }
  return await client.eval(
    script,
    stringKeys.length,
    ...stringKeys,
    ...stringArgs
  );
}

/**
 * Pluggable Redis-compatible async CheckpointStore adapter (`get`/`set`/`keys`/`eval`).
 */
export function createRedisCheckpointStore(options) {
  const client = options?.client;
  if (
    !client ||
    typeof client.get !== "function" ||
    typeof client.set !== "function"
  ) {
    throw new Error(
      "createRedisCheckpointStore requires a Redis-compatible client ({ get, set })"
    );
  }
  const keyPrefix = options.keyPrefix ?? "axr:checkpoint:";
  const indexKey = options.indexKey ?? `${keyPrefix}refs`;
  const dialect = options.dialect;

  return {
    backend: "redis",
    async saveCheckpoint(record) {
      const entry = normalizeCheckpointRecord(record);
      const key = `${keyPrefix}${entry.durableStateRef}`;
      const serialized = JSON.stringify(entry);

      if (typeof client.eval === "function") {
        const script = `
          local raw = redis.call("GET", KEYS[1])
          if raw then
            local ok, existing = pcall(cjson.decode, raw)
            if ok and existing and existing.handoff and tonumber(existing.handoff.checkpointSequence) >= tonumber(ARGV[1]) then
              return {err = "STALE_SEQUENCE:" .. tostring(existing.handoff.checkpointSequence)}
            end
          end
          redis.call("SET", KEYS[1], ARGV[2])
          redis.call("SADD", KEYS[2], ARGV[3])
          return "OK"
        `;
        try {
          await evalRedisScript(
            client,
            script,
            [key, indexKey],
            [
              String(entry.handoff.checkpointSequence),
              serialized,
              entry.durableStateRef,
            ],
            dialect
          );
          return entry;
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          const stale = msg.match(/STALE_SEQUENCE:(\d+)/);
          if (stale) {
            throw new ContractValidationError("CheckpointRecord", [
              `Stale checkpointSequence ${entry.handoff.checkpointSequence} <= existing ${stale[1]}`,
            ]);
          }
          throw err;
        }
      }

      const rawExisting = await client.get(key);
      if (rawExisting) {
        const existing = parseContractJson(String(rawExisting));
        if (
          entry.handoff.checkpointSequence <=
          existing.handoff.checkpointSequence
        ) {
          throw new ContractValidationError("CheckpointRecord", [
            `Stale checkpointSequence ${entry.handoff.checkpointSequence} <= existing ${existing.handoff.checkpointSequence}`,
          ]);
        }
      }
      await client.set(key, serialized);
      if (typeof client.sAdd === "function") {
        await client.sAdd(indexKey, entry.durableStateRef);
      } else if (typeof client.sadd === "function") {
        await client.sadd(indexKey, entry.durableStateRef);
      }
      return entry;
    },

    async getCheckpoint(durableStateRef) {
      const raw = await client.get(`${keyPrefix}${durableStateRef}`);
      if (!raw) {
        return null;
      }
      const entry = parseContractJson(String(raw));
      assertCheckpointEntryValid(entry);
      return entry;
    },

    async listRefs() {
      if (typeof client.sMembers === "function") {
        return (await client.sMembers(indexKey)).map(String);
      }
      if (typeof client.smembers === "function") {
        return (await client.smembers(indexKey)).map(String);
      }
      return [];
    },

    async close() {
      if (typeof client.quit === "function" && client.isOpen !== false) {
        await client.quit();
      }
    },
  };
}

/**
 * Legacy/unified factory returning an async CheckpointStore:
 * uses SQLite by default (`dbPath` or `.sqlite`/`.db`), or legacy JSONL if `.jsonl` `filePath` is given.
 */
export function createDurableCheckpointStore(options = {}) {
  const dbPath = options.dbPath ?? null;
  const filePath = options.filePath ?? null;

  if (dbPath) {
    return createSqliteCheckpointStore({ dbPath });
  }
  if (filePath && (filePath.endsWith(".sqlite") || filePath.endsWith(".db"))) {
    return createSqliteCheckpointStore({ dbPath: filePath });
  }
  if (!filePath) {
    return createSqliteCheckpointStore({ dbPath: ":memory:" });
  }

  const checkpoints = new Map();
  if (fs.existsSync(filePath)) {
    const rawLines = fs
      .readFileSync(filePath, "utf8")
      .split(/\r?\n/)
      .filter((line) => line.trim().length > 0);
    for (const line of rawLines) {
      const entry = parseContractJson(line);
      assertCheckpointEntryValid(entry);
      const existing = checkpoints.get(entry.durableStateRef);
      if (
        !existing ||
        entry.handoff.checkpointSequence > existing.handoff.checkpointSequence
      ) {
        checkpoints.set(entry.durableStateRef, entry);
      }
    }
  }

  return {
    backend: "jsonl",
    async saveCheckpoint(record) {
      const entry = normalizeCheckpointRecord(record);
      const existing = checkpoints.get(entry.durableStateRef);
      if (
        existing &&
        entry.handoff.checkpointSequence <= existing.handoff.checkpointSequence
      ) {
        throw new ContractValidationError("CheckpointRecord", [
          `Stale checkpointSequence ${entry.handoff.checkpointSequence} <= existing ${existing.handoff.checkpointSequence}`,
        ]);
      }

      checkpoints.set(entry.durableStateRef, entry);
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.appendFileSync(filePath, `${JSON.stringify(entry)}\n`, "utf8");
      return entry;
    },

    async getCheckpoint(durableStateRef) {
      return checkpoints.get(durableStateRef) ?? null;
    },

    async listRefs() {
      return Array.from(checkpoints.keys());
    },

    async close() {},
  };
}

export function createTempCheckpointFile(prefix = "axr-checkpoints-") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  const filePath = path.join(dir, "checkpoints.jsonl");
  return {
    filePath,
    cleanup() {
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}

export function createTempSqlitePath(
  filename = "axr.sqlite",
  prefix = "axr-sqlite-"
) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  const dbPath = path.join(dir, filename);
  return {
    dir,
    dbPath,
    cleanup() {
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}

function isModuleNotFoundError(err, packageName) {
  const code = err && typeof err === "object" ? err.code : undefined;
  if (
    code === "ERR_MODULE_NOT_FOUND" ||
    code === "MODULE_NOT_FOUND" ||
    code === "ERR_PACKAGE_PATH_NOT_EXPORTED"
  ) {
    return true;
  }
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes(`Cannot find package '${packageName}'`) ||
    msg.includes(`Cannot find module '${packageName}'`)
  );
}

export async function loadOptionalPgPool(pgUrl, options = {}) {
  if (typeof pgUrl !== "string" || pgUrl.trim().length === 0) {
    throw new Error("loadOptionalPgPool requires a non-empty PostgreSQL URL");
  }
  let parsedUrl;
  try {
    parsedUrl = new URL(pgUrl);
  } catch {
    throw new Error(`Invalid AXR_PG_URL: ${pgUrl}`);
  }
  if (parsedUrl.protocol !== "postgres:" && parsedUrl.protocol !== "postgresql:") {
    throw new Error(
      `Unsupported PostgreSQL URL protocol '${parsedUrl.protocol}' (expected postgres: or postgresql:)`
    );
  }

  const importer = options.importer ?? ((specifier) => import(specifier));
  let mod;
  try {
    const pkg = "pg";
    mod = await importer(pkg);
  } catch (err) {
    throw new OptionalDriverNotAvailableError(
      "pg",
      `Optional PostgreSQL driver 'pg' is not installed for AXR_PG_URL (${err instanceof Error ? err.message : String(err)}). Install 'pg' outside the base lockfile or inject a PgPoolLike instance.`
    );
  }

  const PoolCtor = mod?.Pool ?? mod?.default?.Pool;
  if (typeof PoolCtor !== "function") {
    throw new OptionalDriverNotAvailableError(
      "pg",
      "Optional package 'pg' did not export a Pool constructor"
    );
  }

  const pool = new PoolCtor({ connectionString: pgUrl });
  try {
    await pool.query("SELECT 1");
    return pool;
  } catch (err) {
    if (typeof pool.end === "function") {
      await pool.end().catch(() => {});
    }
    throw err;
  }
}

export async function loadOptionalRedisClient(redisUrl, options = {}) {
  if (typeof redisUrl !== "string" || redisUrl.trim().length === 0) {
    throw new Error("loadOptionalRedisClient requires a non-empty Redis URL");
  }
  let parsedUrl;
  try {
    parsedUrl = new URL(redisUrl);
  } catch {
    throw new Error(`Invalid AXR_REDIS_URL: ${redisUrl}`);
  }
  if (parsedUrl.protocol !== "redis:" && parsedUrl.protocol !== "rediss:") {
    throw new Error(
      `Unsupported Redis URL protocol '${parsedUrl.protocol}' (expected redis: or rediss:)`
    );
  }

  const importer = options.importer ?? ((specifier) => import(specifier));
  const candidates = options.candidates ?? ["redis", "ioredis"];
  const importErrors = [];

  for (const candidate of candidates) {
    let mod;
    try {
      mod = await importer(candidate);
    } catch (err) {
      if (isModuleNotFoundError(err, candidate)) {
        importErrors.push(`${candidate}: ${err instanceof Error ? err.message : String(err)}`);
        continue;
      }
      importErrors.push(`${candidate}: ${err instanceof Error ? err.message : String(err)}`);
      continue;
    }

    if (candidate === "redis") {
      const createClient = mod?.createClient ?? mod?.default?.createClient;
      if (typeof createClient !== "function") {
        importErrors.push("redis: missing createClient export");
        continue;
      }
      const client = createClient({ url: redisUrl });
      client.on?.("error", () => {});
      try {
        if (typeof client.connect === "function" && client.isOpen !== true) {
          await client.connect();
        }
        if (typeof client.ping === "function") {
          await client.ping();
        }
        return client;
      } catch (err) {
        if (typeof client.quit === "function" && client.isOpen !== false) {
          await client.quit().catch(() => {});
        } else if (typeof client.disconnect === "function") {
          await Promise.resolve(client.disconnect()).catch(() => {});
        }
        throw err;
      }
    }

    if (candidate === "ioredis") {
      const RedisCtor = mod?.default ?? mod?.Redis ?? mod;
      if (typeof RedisCtor !== "function") {
        importErrors.push("ioredis: missing Redis constructor export");
        continue;
      }
      const client = new RedisCtor(redisUrl);
      client.on?.("error", () => {});
      try {
        if (typeof client.ping === "function") {
          await client.ping();
        }
        return client;
      } catch (err) {
        if (typeof client.quit === "function") {
          await client.quit().catch(() => {});
        } else if (typeof client.disconnect === "function") {
          client.disconnect();
        }
        throw err;
      }
    }
  }

  throw new OptionalDriverNotAvailableError(
    "redis",
    `Optional Redis driver not available for AXR_REDIS_URL: tried ${candidates.join(", ")} (${importErrors.join("; ")}). Install 'redis' or 'ioredis' outside the base lockfile or inject a RedisClientLike instance.`
  );
}

export function resolveBackendSelection(options = {}) {
  const env = options.env ?? process.env;
  const rawBackend = (options.backend ?? env.AXR_STORE_BACKEND ?? "")
    .trim()
    .toLowerCase();
  const pgUrl = (options.pgUrl ?? env.AXR_PG_URL ?? "").trim() || null;
  const redisUrl = (options.redisUrl ?? env.AXR_REDIS_URL ?? "").trim() || null;

  if (rawBackend) {
    if (
      rawBackend !== "sqlite" &&
      rawBackend !== "jsonl" &&
      rawBackend !== "pg" &&
      rawBackend !== "postgres" &&
      rawBackend !== "redis"
    ) {
      throw new Error(
        `Unsupported AXR_STORE_BACKEND '${rawBackend}' (expected sqlite, pg, or redis)`
      );
    }
    if ((rawBackend === "pg" || rawBackend === "postgres") && !pgUrl) {
      throw new Error(
        `AXR_STORE_BACKEND=${rawBackend} requires AXR_PG_URL to be set`
      );
    }
    if (rawBackend === "redis" && !redisUrl) {
      throw new Error("AXR_STORE_BACKEND=redis requires AXR_REDIS_URL to be set");
    }
    const normalized = rawBackend === "postgres" ? "pg" : rawBackend;
    return { backend: normalized, pgUrl, redisUrl };
  }

  if (pgUrl) {
    return { backend: "pg", pgUrl, redisUrl };
  }
  if (redisUrl) {
    return { backend: "redis", pgUrl, redisUrl };
  }
  return { backend: "sqlite", pgUrl: null, redisUrl: null };
}

export async function resolveCheckpointStoreFromEnv(options = {}) {
  const selection = resolveBackendSelection(options);
  if (selection.backend === "pg" && selection.pgUrl) {
    const pool = await loadOptionalPgPool(selection.pgUrl, {
      importer: options.importer,
    });
    return createPgCheckpointStore({
      pool,
      tableName: options.tableName,
    });
  }
  if (selection.backend === "redis" && selection.redisUrl) {
    const client = await loadOptionalRedisClient(selection.redisUrl, {
      importer: options.importer,
    });
    return createRedisCheckpointStore({
      client,
      keyPrefix: options.keyPrefix,
      indexKey: options.indexKey,
      dialect: options.dialect,
    });
  }
  return createDurableCheckpointStore({
    dbPath: options.dbPath ?? null,
    filePath: options.filePath ?? null,
  });
}
