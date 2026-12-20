import * as Dialog from "@radix-ui/react-dialog";
import React, { useState } from "react";
import type { ActiveSurfaceSlot } from "../runtime/axrRuntime";
import type { ExperienceInstance } from "../generated/contracts";

export interface ProviderRenderProps {
  slot: ActiveSurfaceSlot;
  experience: ExperienceInstance;
  onPrimaryAction?: () => void;
  onTriggerFallbackReauth?: () => void;
}

export const RadixAdapter: React.FC<ProviderRenderProps> = ({
  slot,
  experience,
  onPrimaryAction,
  onTriggerFallbackReauth,
}) => {
  const [open, setOpen] = useState(false);

  if (slot.fallbackActive) {
    return (
      <section
        aria-label="Accessible Non-Sensitive Fallback"
        role="status"
        data-provider="radix-ui"
        data-slot={slot.capabilityId}
        style={{
          border: "2px solid #9a3412",
          borderRadius: 8,
          padding: 16,
          background: "#fff7ed",
          color: "#431407",
        }}
      >
        <h3 style={{ margin: "0 0 8px" }}>
          Radix Accessible Fallback ({slot.componentName})
        </h3>
        <p style={{ margin: "0 0 12px" }}>
          Protected data and execution remain blocked until RPAS authorization
          is verified. {slot.fallbackReason ?? ""}
        </p>
        <button
          type="button"
          onClick={onTriggerFallbackReauth}
          style={{
            padding: "8px 14px",
            borderRadius: 6,
            border: "1px solid #9a3412",
            background: "#ffffff",
            cursor: "pointer",
          }}
        >
          Re-verify with RPAS
        </button>
      </section>
    );
  }

  return (
    <section
      aria-label="Radix Intent Intake Surface"
      data-provider="radix-ui"
      data-slot={slot.capabilityId}
      style={{
        border: "1px solid #cbd5e1",
        borderRadius: 8,
        padding: 16,
        background: "#ffffff",
      }}
    >
      <h3 style={{ margin: "0 0 8px" }}>
        Radix UI Primitive Surface ({slot.componentName})
      </h3>
      <p style={{ margin: "0 0 12px", color: "#334155" }}>
        Intent: <strong>{experience.intent.goal}</strong> (
        {experience.intent.interpretationMode})
      </p>
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Trigger asChild>
          <button
            type="button"
            style={{
              padding: "8px 14px",
              borderRadius: 6,
              border: "1px solid #0f172a",
              background: "#0f172a",
              color: "#ffffff",
              cursor: "pointer",
            }}
          >
            Open Radix Intent Dialog
          </button>
        </Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Overlay
            style={{
              position: "fixed",
              inset: 0,
              background: "rgba(15, 23, 42, 0.35)",
            }}
          />
          <Dialog.Content
            style={{
              position: "fixed",
              top: "50%",
              left: "50%",
              transform: "translate(-50%, -50%)",
              background: "#ffffff",
              padding: 20,
              borderRadius: 8,
              width: 380,
              boxShadow: "0 12px 32px rgba(0,0,0,0.2)",
            }}
          >
            <Dialog.Title style={{ margin: "0 0 8px" }}>
              Intent Capture ({experience.intent.intentId})
            </Dialog.Title>
            <Dialog.Description style={{ margin: "0 0 16px", color: "#475569" }}>
              Unstyled Radix primitive capturing non-sensitive draft context.
            </Dialog.Description>
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
              <Dialog.Close asChild>
                <button type="button" onClick={onPrimaryAction}>
                  Confirm Draft
                </button>
              </Dialog.Close>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </section>
  );
};
