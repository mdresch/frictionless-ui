import type { ExperienceInstance } from "../generated/contracts";
import type { ActiveSurfaceSlot } from "../runtime/axrRuntime";

export interface ProviderRenderProps {
  slot: ActiveSurfaceSlot;
  experience: ExperienceInstance;
  onPrimaryAction?: () => void;
  onTriggerFallbackReauth?: () => void;
}
