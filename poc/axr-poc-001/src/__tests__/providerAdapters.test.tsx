import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import App from "../App";
import { ProviderSurfaceRenderer } from "../adapters/ProviderSurfaceRenderer";
import { RadixAdapter } from "../adapters/RadixAdapter";
import { executeScenario } from "../scenarios/demoScenarios";

describe("AXR-POC-001 Provider UI Adapters", () => {
  it("renders Fluent UI governance surface, MUI audit ledger, and missing-slot fallback", async () => {
    render(<App />);

    expect(
      await screen.findByText(
        /Fluent UI Governance Exception Review/i,
        {},
        { timeout: 10000 }
      )
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /5\. Missing Capability Slot/i })
    );
    expect(await screen.findByRole("status")).toHaveTextContent(
      /MUI Accessible Fallback/i
    );

    fireEvent.click(
      screen.getByRole("button", { name: /6\. MUI Enterprise Audit Ledger/i })
    );
    expect(
      await screen.findByRole(
        "table",
        { name: /Redacted Audit Entries/i },
        { timeout: 10000 }
      )
    ).toBeInTheDocument();
  });

  it("recovers expired context rollback via accessible fallback re-verification", async () => {
    render(<App />);
    await screen.findByText(/Fluent UI Governance Exception Review/i);

    fireEvent.click(
      screen.getByRole("button", { name: /3\. Expired Context Rollback/i })
    );
    expect(await screen.findByRole("status")).toHaveTextContent(
      /Fluent UI Accessible Fallback/i
    );

    fireEvent.click(
      screen.getByRole("button", { name: /Re-verify with RPAS/i })
    );
    expect(
      await screen.findByText(/Fluent UI Governance Exception Review/i)
    ).toBeInTheDocument();
  });

  it("fails closed on simulated RPAS timeout and recovers when boundary mode restores", async () => {
    render(<App />);
    await screen.findByText(/Fluent UI Governance Exception Review/i);

    fireEvent.click(
      screen.getByRole("button", { name: /Simulate Timeout \(Fail-Closed\)/i })
    );
    expect(await screen.findByRole("status")).toHaveTextContent(
      /Fluent UI Accessible Fallback/i
    );

    fireEvent.click(
      screen.getByRole("button", { name: /Re-verify with RPAS/i })
    );
    expect(
      await screen.findByText(/Fluent UI Governance Exception Review/i)
    ).toBeInTheDocument();
  });

  it("renders Radix UI dialog primitive from source intake snapshot", async () => {
    const res = await executeScenario("radix-to-fluent-allow");
    const source = res.sourceSnapshot!;
    render(
      <RadixAdapter slot={source.activeSlot} experience={source.experience} />
    );

    fireEvent.click(
      screen.getByRole("button", { name: /Open Radix Intent Dialog/i })
    );
    expect(screen.getByRole("dialog")).toHaveTextContent(/Intent Capture/i);
  });

  it("renders EagerAccessibleFallback synchronously on fail-closed state without lazy loading", async () => {
    const res = await executeScenario("rpas-deny-low-assurance");
    const onReauth = vi.fn();

    render(
      <ProviderSurfaceRenderer
        slot={res.activeSnapshot.activeSlot}
        experience={res.activeSnapshot.experience}
        onTriggerFallbackReauth={onReauth}
      />
    );

    const status = screen.getByRole("status");
    expect(status).toHaveAttribute("data-eager-fallback", "true");
    expect(status).toHaveTextContent(/Fluent UI Accessible Fallback/i);
    fireEvent.click(screen.getByRole("button", { name: /Re-verify with RPAS/i }));
    expect(onReauth).toHaveBeenCalledTimes(1);
  });
});
