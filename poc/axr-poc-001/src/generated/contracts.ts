/* eslint-disable */
// AUTO-GENERATED FROM schemas/**/*.schema.json via `npm run codegen`.
// Do not edit manually; re-run codegen after modifying contract schemas.

export type { ProviderManifest } from "./provider-manifest";
export type {
  ExperienceInstance,
  NonSensitiveObject,
  NonSensitiveValue,
} from "./experience-instance";
export type { AuthorizationDecision } from "./authorization-decision";
export type { OutcomeEvidence } from "./outcome-evidence";
export type {
  ScreenLayout,
  WaiAriaMetadata,
  W3CDtcgDesignTokens,
  DtcgColorToken,
  DtcgDimensionToken,
} from "./screen-layout";
export type { ContinuityHandoff, ProviderEndpoint } from "./continuity-handoff";

import type { ExperienceInstance } from "./experience-instance";
import type { ProviderManifest } from "./provider-manifest";

export type AXRStage = ExperienceInstance["currentStage"];
export type ActionClass = ExperienceInstance["intent"]["actionClass"];
export type SlotKind = ProviderManifest["capabilities"][number]["slotKind"];
export type ProviderTier = ProviderManifest["providerTier"];
