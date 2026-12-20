export class ContractValidationError extends Error {
  constructor(objectType, details) {
    super(`${objectType} validation failed: ${details.join("; ")}`);
    this.name = "ContractValidationError";
    this.objectType = objectType;
    this.details = details;
  }
}

/**
 * Parse raw JSON while rejecting duplicate object keys at any nesting depth,
 * matching `scripts/validate_repo.py` ingestion invariants.
 */
export function parseContractJson(rawJson) {
  let index = 0;
  const len = rawJson.length;

  const skipWs = () => {
    while (index < len && /\s/.test(rawJson[index])) {
      index += 1;
    }
  };

  const scanString = () => {
    const start = index;
    index += 1; // opening quote
    while (index < len) {
      const ch = rawJson[index];
      if (ch === "\\") {
        index += 2;
        continue;
      }
      if (ch === '"') {
        index += 1;
        return JSON.parse(rawJson.slice(start, index));
      }
      index += 1;
    }
    throw new ContractValidationError("JsonInput", ["Unterminated JSON string"]);
  };

  const scanValue = () => {
    skipWs();
    if (index >= len) {
      throw new ContractValidationError("JsonInput", ["Unexpected end of JSON"]);
    }
    const ch = rawJson[index];
    if (ch === "{") {
      index += 1;
      skipWs();
      const seenKeys = new Set();
      if (rawJson[index] === "}") {
        index += 1;
        return;
      }
      while (index < len) {
        skipWs();
        if (rawJson[index] !== '"') {
          throw new ContractValidationError("JsonInput", [
            "Expected JSON object key",
          ]);
        }
        const key = scanString();
        if (seenKeys.has(key)) {
          throw new ContractValidationError("JsonInput", [
            `Duplicate JSON key '${key}'`,
          ]);
        }
        seenKeys.add(key);
        skipWs();
        if (rawJson[index] !== ":") {
          throw new ContractValidationError("JsonInput", [
            "Expected ':' after key",
          ]);
        }
        index += 1;
        scanValue();
        skipWs();
        if (rawJson[index] === ",") {
          index += 1;
          continue;
        }
        if (rawJson[index] === "}") {
          index += 1;
          return;
        }
        throw new ContractValidationError("JsonInput", [
          "Expected ',' or '}' in object",
        ]);
      }
    } else if (ch === "[") {
      index += 1;
      skipWs();
      if (rawJson[index] === "]") {
        index += 1;
        return;
      }
      while (index < len) {
        scanValue();
        skipWs();
        if (rawJson[index] === ",") {
          index += 1;
          continue;
        }
        if (rawJson[index] === "]") {
          index += 1;
          return;
        }
        throw new ContractValidationError("JsonInput", [
          "Expected ',' or ']' in array",
        ]);
      }
    } else if (ch === '"') {
      scanString();
    } else {
      while (index < len && !/[\s,}\]]/.test(rawJson[index])) {
        index += 1;
      }
    }
  };

  let parsed;
  try {
    parsed = JSON.parse(rawJson);
  } catch (err) {
    throw new ContractValidationError("JsonInput", [
      err instanceof Error ? err.message : "Invalid JSON",
    ]);
  }
  scanValue();
  return parsed;
}
