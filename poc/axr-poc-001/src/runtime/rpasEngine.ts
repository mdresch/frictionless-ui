import type { AuthorizationDecision } from "../generated/contracts";
import { validateAuthorizationDecision } from "../contracts/validators";
import {
  buildRpasAuthorizationDecision,
  evaluateRpasExposureForContext,
  filterCapabilitiesByRpas,
  type RpasEvaluationInput,
  type RpasPolicyFixture,
  type RpasSubjectInput,
  verifyExecutionBoundary,
} from "./rpasCore.mjs";

export {
  buildRpasAuthorizationDecision,
  evaluateRpasExposureForContext,
  filterCapabilitiesByRpas,
  verifyExecutionBoundary,
  type RpasEvaluationInput,
  type RpasPolicyFixture,
  type RpasSubjectInput,
};

export function evaluateRpasGovernance(
  input: RpasEvaluationInput
): AuthorizationDecision {
  return validateAuthorizationDecision(buildRpasAuthorizationDecision(input));
}
