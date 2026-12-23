import React from "react";
import type { SupportedProviderId } from "../catalog/providerManifests";
import type { ActiveSurfaceSlot } from "../runtime/axrRuntime";

const PROVIDER_FALLBACK_LABEL: Record<SupportedProviderId, string> = {
  "radix-ui": "Radix Accessible Fallback",
  mui: "MUI Accessible Fallback",
  "fluent-ui": "Fluent UI Accessible Fallback",
  "shadcn-ui": "shadcn/ui Accessible Fallback",
  antd: "Ant Design Accessible Fallback",
  mantine: "Mantine Accessible Fallback",
  "chakra-ui": "Chakra UI Accessible Fallback",
  "react-aria": "React Aria Accessible Fallback",
  carbon: "IBM Carbon Accessible Fallback",
  "headless-ui": "Headless UI Accessible Fallback",
  heroui: "HeroUI Accessible Fallback",
  "adaptive-cards": "Adaptive Cards Accessible Fallback",
};

export interface EagerAccessibleFallbackProps {
  slot: ActiveSurfaceSlot;
  onTriggerFallbackReauth?: () => void;
  loadingProvider?: boolean;
}

/**
 * Eager, zero-external-UI-dependency fallback surface.
 * Statically bundled so fail_closed_fallback states render synchronously
 * without waiting on lazy Radix, MUI, or Fluent UI network chunks.
 */
export const EagerAccessibleFallback: React.FC<
  EagerAccessibleFallbackProps
> = ({ slot, onTriggerFallbackReauth, loadingProvider = false }) => {
  const titlePrefix = PROVIDER_FALLBACK_LABEL[slot.providerId];

  return (
    <section
      aria-label="Accessible Non-Sensitive Fallback"
      aria-live="polite"
      role="status"
      data-provider={slot.providerId}
      data-slot={slot.capabilityId}
      data-eager-fallback="true"
      style={{
        border: "2px solid #9a3412",
        borderRadius: 8,
        padding: 16,
        background: "#fff7ed",
        color: "#431407",
      }}
    >
      <h3 style={{ margin: "0 0 8px", fontSize: 16 }}>
        {loadingProvider
          ? `Loading ${slot.providerId} provider surface...`
          : `${titlePrefix} (${slot.componentName})`}
      </h3>
      <p style={{ margin: "0 0 12px", lineHeight: 1.5 }}>
        {loadingProvider
          ? "Protected data remains withheld until the provider adapter finishes loading and RPAS verification is active."
          : `Protected data and consequential execution remain blocked until RPAS authorization is verified. ${slot.fallbackReason ?? ""}`}
      </p>
      {!loadingProvider && (
        <button
          type="button"
          onClick={onTriggerFallbackReauth}
          style={{
            padding: "8px 14px",
            borderRadius: 6,
            border: "1px solid #9a3412",
            background: "#ffffff",
            color: "#431407",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          Re-verify with RPAS
        </button>
      )}
    </section>
  );
};
