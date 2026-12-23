import { compile } from "json-schema-to-typescript";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pocRoot = path.resolve(__dirname, "..");
const repoRoot = path.resolve(pocRoot, "../..");
const genDir = path.resolve(pocRoot, "src/generated");

const SCHEMA_ENTRIES = [
  {
    name: "ProviderManifest",
    outFile: "provider-manifest.ts",
    file: "schemas/axr-contract-001/provider-manifest.schema.json",
  },
  {
    name: "ExperienceInstance",
    outFile: "experience-instance.ts",
    file: "schemas/axr-contract-001/experience-instance.schema.json",
  },
  {
    name: "AuthorizationDecision",
    outFile: "authorization-decision.ts",
    file: "schemas/axr-contract-001/authorization-decision.schema.json",
  },
  {
    name: "OutcomeEvidence",
    outFile: "outcome-evidence.ts",
    file: "schemas/axr-contract-001/outcome-evidence.schema.json",
  },
  {
    name: "ScreenLayout",
    outFile: "screen-layout.ts",
    file: "schemas/axr-contract-001/screen-layout.schema.json",
  },
  {
    name: "ContinuityHandoff",
    outFile: "continuity-handoff.ts",
    file: "schemas/axr-contract-002/continuity-handoff.schema.json",
  },
];

const HEADER = [
  "/* eslint-disable */",
  "// AUTO-GENERATED FROM schemas/**/*.schema.json via `npm run codegen`.",
  "// Do not edit manually; re-run codegen after modifying contract schemas.",
  "",
].join("\n");

async function buildFiles() {
  const outputs = new Map();

  for (const entry of SCHEMA_ENTRIES) {
    const schemaPath = path.resolve(repoRoot, entry.file);
    const schema = JSON.parse(fs.readFileSync(schemaPath, "utf8"));
    const compiled = await compile(schema, entry.name, {
      bannerComment: "",
      strictIndexSignatures: false,
      unknownAny: true,
      style: {
        singleQuote: false,
        semi: true,
      },
    });
    const content = `${HEADER}\n${compiled.trim()}\n`.replace(/\r\n/g, "\n");
    outputs.set(path.resolve(genDir, entry.outFile), content);
  }

  const barrel = [
    HEADER,
    'export type { ProviderManifest } from "./provider-manifest";',
    'export type {',
    "  ExperienceInstance,",
    "  NonSensitiveObject,",
    "  NonSensitiveValue,",
    '} from "./experience-instance";',
    'export type { AuthorizationDecision } from "./authorization-decision";',
    'export type { OutcomeEvidence } from "./outcome-evidence";',
    'export type {',
    "  ScreenLayout,",
    "  WaiAriaMetadata,",
    "  W3CDtcgDesignTokens,",
    "  DtcgColorToken,",
    "  DtcgDimensionToken,",
    '} from "./screen-layout";',
    'export type { ContinuityHandoff, ProviderEndpoint } from "./continuity-handoff";',
    "",
    'import type { ExperienceInstance } from "./experience-instance";',
    'import type { ProviderManifest } from "./provider-manifest";',
    "",
    'export type AXRStage = ExperienceInstance["currentStage"];',
    'export type ActionClass = ExperienceInstance["intent"]["actionClass"];',
    'export type SlotKind = ProviderManifest["capabilities"][number]["slotKind"];',
    'export type ProviderTier = ProviderManifest["providerTier"];',
    "",
  ]
    .join("\n")
    .replace(/\r\n/g, "\n");

  outputs.set(path.resolve(genDir, "contracts.ts"), barrel);
  return outputs;
}

async function main() {
  const checkOnly = process.argv.includes("--check");
  const expectedFiles = await buildFiles();

  if (checkOnly) {
    for (const [filePath, expectedContent] of expectedFiles.entries()) {
      if (!fs.existsSync(filePath)) {
        console.error(
          `Generated types file missing: ${path.relative(pocRoot, filePath)}`
        );
        process.exit(1);
      }
      const current = fs.readFileSync(filePath, "utf8").replace(/\r\n/g, "\n");
      if (current !== expectedContent) {
        console.error(
          `Generated TypeScript types out of sync: ${path.relative(pocRoot, filePath)}. Run \`npm run codegen\`.`
        );
        process.exit(1);
      }
    }
    console.log(
      "[OK] Generated TypeScript contract types are in sync with schemas/."
    );
    return;
  }

  fs.mkdirSync(genDir, { recursive: true });
  for (const [filePath, content] of expectedFiles.entries()) {
    fs.writeFileSync(filePath, content, "utf8");
    console.log(`[OK] Generated ${path.relative(pocRoot, filePath)}`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
