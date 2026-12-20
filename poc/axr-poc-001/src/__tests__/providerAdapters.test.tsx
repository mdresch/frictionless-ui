import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import App from "../App";
import { RadixAdapter } from "../adapters/RadixAdapter";
import { executeScenario } from "../scenarios/demoScenarios";

describe("AXR-POC-001 Provider UI Adapters", () => {
  it("renders Fluent UI governance surface, MUI audit ledger, and missing-slot fallback", () => {
    render(<App />);

    expect(
      screen.getByText(/Fluent UI Governance Exception Review/i)
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /5\. Missing Capability Slot/i })
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      /MUI Accessible Fallback/i
    );

    fireEvent.click(
      screen.getByRole("button", { name: /6\. MUI Enterprise Audit Ledger/i })
    );
    expect(
      screen.getByRole("table", { name: /Redacted Audit Entries/i })
    ).toBeInTheDocument();
  });

  it("recovers expired context rollback via accessible fallback re-verification", () => {
    render(<App />);

    fireEvent.click(
      screen.getByRole("button", { name: /3\. Expired Context Rollback/i })
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      /Fluent UI Accessible Fallback/i
    );

    fireEvent.click(
      screen.getByRole("button", { name: /Re-verify with RPAS/i })
    );
    expect(
      screen.getByText(/Fluent UI Governance Exception Review/i)
    ).toBeInTheDocument();
  });

  it("renders Radix UI dialog primitive from source intake snapshot", () => {
    const res = executeScenario("radix-to-fluent-allow");
    const source = res.sourceSnapshot!;
    render(
      <RadixAdapter slot={source.activeSlot} experience={source.experience} />
    );

    fireEvent.click(
      screen.getByRole("button", { name: /Open Radix Intent Dialog/i })
    );
    expect(screen.getByRole("dialog")).toHaveTextContent(/Intent Capture/i);
  });
});
