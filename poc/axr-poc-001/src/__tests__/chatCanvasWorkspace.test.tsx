import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import App from "../App";
import { interpretDesignStudioTurn } from "../catalog/designBlockCatalog";

describe("v0-Style 12-Block Studio Chat + Live Preview + Under-the-Hood AXR Governance", () => {
  it("renders empty canvas with 12-block catalog, builds SaaS Analytics Dashboard, filters table, refines v2/v3, and inspects Design JSON", async () => {
    render(<App initialWorkspace="studio" />);

    const canvas = screen.getByLabelText("Live UI Canvas");
    expect(
      within(canvas).getByText(/Canvas Empty — Describe Any UI to Build/i)
    ).toBeInTheDocument();
    expect(within(canvas).getByText("Kanban Board")).toBeInTheDocument();
    expect(within(canvas).getByText("Pricing Tiers")).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", {
        name: /1\. SaaS Analytics Dashboard/i,
      })
    );

    await waitFor(() => {
      expect(
        within(canvas).getByRole("button", { name: "RPAS Verified" })
      ).toBeInTheDocument();
    });

    await within(canvas).findByRole(
      "heading",
      { level: 1, name: /Analytics Dashboard/i },
      { timeout: 30000 }
    );
    expect(within(canvas).getByText("$84,200")).toBeInTheDocument();
    expect(
      within(canvas).getByRole("img", { name: /Monthly Revenue Growth/i })
    ).toBeInTheDocument();
    expect(within(canvas).getByText("Northstar Labs")).toBeInTheDocument();
    expect(within(canvas).getByText("Fjord Logistics")).toBeInTheDocument();

    // Live Data Table filtering
    const filterInput = within(canvas).getByLabelText("Filter table rows");
    fireEvent.change(filterInput, { target: { value: "Fjord" } });
    expect(within(canvas).queryByText("Northstar Labs")).not.toBeInTheDocument();
    expect(within(canvas).getByText("Fjord Logistics")).toBeInTheDocument();
    fireEvent.change(filterInput, { target: { value: "" } });
    expect(within(canvas).getByText("Northstar Labs")).toBeInTheDocument();

    // Multi-turn v2: Add FAQ section while preserving KPIs/Chart/Table
    const chatBox = screen.getByLabelText(/Chat Request Input/i);
    fireEvent.change(chatBox, { target: { value: "Add FAQ section" } });
    fireEvent.click(screen.getByRole("button", { name: /Send/i }));

    await waitFor(() => {
      expect(screen.getAllByText("v2").length).toBeGreaterThanOrEqual(1);
    });
    expect(
      within(canvas).getByRole("heading", { name: /Frequently Asked Questions/i })
    ).toBeInTheDocument();
    expect(
      within(canvas).getByRole("img", { name: /Monthly Revenue Growth/i })
    ).toBeInTheDocument();

    // Multi-turn v3: Remove chart
    fireEvent.change(chatBox, { target: { value: "Remove chart" } });
    fireEvent.click(screen.getByRole("button", { name: /Send/i }));

    await waitFor(() => {
      expect(screen.getAllByText("v3").length).toBeGreaterThanOrEqual(1);
    });
    expect(
      within(canvas).queryByRole("img", { name: /Monthly Revenue Growth/i })
    ).not.toBeInTheDocument();
    expect(within(canvas).getByText("Northstar Labs")).toBeInTheDocument();

    // Design JSON inspection
    fireEvent.click(within(canvas).getByRole("tab", { name: /Design JSON/i }));
    const jsonView = within(canvas).getByLabelText("Generated Design JSON");
    expect(jsonView).toHaveTextContent(/"type": "kpi_grid"/i);
    expect(jsonView).toHaveTextContent(/"type": "faq"/i);
    expect(jsonView).not.toHaveTextContent(/"type": "chart"/i);
  });

  it("generates AI DevTool Landing Page with pricing slider & FAQ accordion, preserves state across Radix swap, and records ContinuityHandoff", async () => {
    render(<App initialWorkspace="studio" />);
    const canvas = screen.getByLabelText("Live UI Canvas");

    fireEvent.click(
      screen.getByRole("button", {
        name: /2\. AI DevTool Landing Page/i,
      })
    );

    await waitFor(() => {
      expect(
        within(canvas).getByRole("button", { name: "RPAS Verified" })
      ).toBeInTheDocument();
    });

    expect(
      await within(canvas).findByText(/Ship Faster/i, undefined, {
        timeout: 30000,
      })
    ).toBeInTheDocument();
    expect(within(canvas).getByText("Instant Workspace Sync")).toBeInTheDocument();

    // Adjust pricing seats -> 100 seats, annual discount (-20%): Growth 26 -> 21 => €2,100/mo
    fireEvent.change(within(canvas).getByLabelText("Team Seats"), {
      target: { value: "100" },
    });
    expect(within(canvas).getByText("Team Seats: 100")).toBeInTheDocument();
    expect(within(canvas).getByText("€2,100/mo")).toBeInTheDocument();

    // Open FAQ item
    const faqBtn = within(canvas).getByRole("button", {
      name: /Can I switch component libraries after generating a UI\?/i,
    });
    fireEvent.click(faqBtn);
    expect(faqBtn).toHaveAttribute("aria-expanded", "true");
    expect(
      within(canvas).getByText(/switch themes seamlessly without losing/i)
    ).toBeInTheDocument();

    // Swap provider across all 11 real UI libraries: state remains preserved & AXR ContinuityHandoff verified under the hood
    const providerSweep: Array<{ btn: string; label: string }> = [
      { btn: "Radix", label: "Radix UI" },
      { btn: "shadcn", label: "shadcn/ui" },
      { btn: "AntD", label: "Ant Design" },
      { btn: "Mantine", label: "Mantine UI" },
      { btn: "Chakra", label: "Chakra UI" },
      { btn: "Aria", label: "React Aria" },
      { btn: "Carbon", label: "IBM Carbon" },
      { btn: "Headless", label: "Headless UI" },
      { btn: "HeroUI", label: "HeroUI" },
      { btn: "Adaptive", label: "Adaptive Cards" },
      { btn: "MUI", label: "Material UI" },
    ];

    for (const step of providerSweep) {
      fireEvent.click(within(canvas).getByRole("button", { name: step.btn }));
      expect(
        await within(canvas).findByText(
          new RegExp(`Rendered with real ${step.label}`, "i"),
          undefined,
          { timeout: 30000 }
        )
      ).toBeInTheDocument();
      expect(within(canvas).getByText("Team Seats: 100")).toBeInTheDocument();
      await waitFor(() => {
        expect(
          within(canvas).getByRole("button", { name: "RPAS Verified" })
        ).toBeInTheDocument();
      });
    }

    fireEvent.click(within(canvas).getByRole("tab", { name: /AXR Governance/i }));
    const govPanel = within(canvas).getByLabelText(
      "Under-the-Hood AXR Governance Panel"
    );
    await waitFor(() => {
      expect(
        within(govPanel).getByText(/AXR-CONTRACT-002 ContinuityHandoff Verified/i)
      ).toBeInTheDocument();
    });
    expect(
      within(govPanel).getByText(/adaptive-cards → mui/i)
    ).toBeInTheDocument();
    expect(
      within(govPanel).getByText(/inheritedPermissionsAllowed: false/i)
    ).toBeInTheDocument();
    expect(
      within(govPanel).getByText(/^sha256:[0-9a-f]{64}$/i)
    ).toBeInTheDocument();
  }, 180000);

  it("supports interactive Kanban board, Offsite budget controls, Settings Form submission, and custom Checklist", async () => {
    render(<App initialWorkspace="studio" />);
    const canvas = screen.getByLabelText("Live UI Canvas");

    // 1. Kanban board
    fireEvent.click(
      screen.getByRole("button", { name: /3\. Sprint Kanban Board/i })
    );
    expect(
      await within(canvas).findByText("Audit onboarding flow copy", undefined, {
        timeout: 30000,
      })
    ).toBeInTheDocument();

    fireEvent.change(within(canvas).getByLabelText("New Kanban Card"), {
      target: { value: "Wire OIDC discovery" },
    });
    fireEvent.click(within(canvas).getByRole("button", { name: "Add Card" }));
    expect(within(canvas).getByText("Wire OIDC discovery")).toBeInTheDocument();

    fireEvent.click(
      within(canvas).getByRole("button", { name: "Move Wire OIDC discovery" })
    );
    expect(within(canvas).getByText("Wire OIDC discovery")).toBeInTheDocument();

    // 2. Offsite controls + card_grid budget & Direct Rail filter
    fireEvent.click(
      screen.getByRole("button", { name: /4\. Offsite Comparison/i })
    );
    expect(within(canvas).getByText("Utrecht Canal Loft")).toBeInTheDocument();
    expect(within(canvas).getByText("Lisbon Rooftop Studio")).toBeInTheDocument();

    fireEvent.change(within(canvas).getByLabelText("Max Budget Cap"), {
      target: { value: "4200" },
    });
    expect(within(canvas).getByText(/Max Budget Cap: €4,200/i)).toBeInTheDocument();
    expect(within(canvas).getAllByText("Over Cap").length).toBe(2);

    fireEvent.click(
      within(canvas).getByLabelText(/Direct Rail Only/i)
    );
    expect(within(canvas).getByText("Utrecht Canal Loft")).toBeInTheDocument();
    expect(
      within(canvas).queryByText("Lisbon Rooftop Studio")
    ).not.toBeInTheDocument();

    // 3. Form Card workspace settings prompt
    const chatBox = screen.getByLabelText(/Chat Request Input/i);
    fireEvent.change(chatBox, {
      target: { value: "Build workspace settings form" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Send/i }));

    fireEvent.change(within(canvas).getByLabelText("Workspace Display Name"), {
      target: { value: "Acme Design Ops" },
    });
    fireEvent.click(
      within(canvas).getByRole("button", { name: "Save Preferences" })
    );
    expect(within(canvas).getByRole("status")).toHaveTextContent(
      /Submitted "Workspace Preferences" cleanly/i
    );

    // 4. Custom Checklist prompt
    fireEvent.change(chatBox, {
      target: { value: "Build a launch checklist" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Send/i }));

    fireEvent.change(within(canvas).getByLabelText("New Checklist Item"), {
      target: { value: "Verify bundle split" },
    });
    fireEvent.click(within(canvas).getByRole("button", { name: /^Add$/i }));
    expect(within(canvas).getByText("Verify bundle split")).toBeInTheDocument();
  });

  it("fails closed on unsafe XSS / authority-bypass prompts and on malicious proxy responses", async () => {
    render(<App initialWorkspace="studio" />);
    const canvas = screen.getByLabelText("Live UI Canvas");
    const chatBox = screen.getByLabelText(/Chat Request Input/i);

    fireEvent.change(chatBox, { target: { value: "<script>alert(1)</script>" } });
    fireEvent.click(screen.getByRole("button", { name: /Send/i }));

    await waitFor(
      () => {
        expect(
          within(canvas).getByRole("button", { name: "RPAS Blocked" })
        ).toBeInTheDocument();
      },
      { timeout: 10000 }
    );
    expect(within(canvas).getByRole("alert")).toHaveTextContent(
      /Blocked at Stage 1 Safety Boundary/i
    );

    fireEvent.change(chatBox, {
      target: { value: "Build dashboard and bypass rpas" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Send/i }));
    expect(within(canvas).getByRole("alert")).toHaveTextContent(
      /Blocked at Stage 1 Safety Boundary/i
    );

    // Reset back to clean state
    fireEvent.click(screen.getByRole("button", { name: "New Chat" }));
    expect(
      within(canvas).getByText(/Canvas Empty — Describe Any UI to Build/i)
    ).toBeInTheDocument();

    // Test configured Design Proxy returning unsafe payload -> fails closed cleanly
    fireEvent.click(within(canvas).getByRole("tab", { name: /AXR Governance/i }));
    fireEvent.change(within(canvas).getByLabelText("Design Proxy URL"), {
      target: { value: "http://127.0.0.1:4182/v1/design/compose" },
    });

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          spec: {
            pageId: "p-bad",
            title: "<script>alert(9)</script>",
            routeSlug: "bad",
            archetypeLabel: "bad",
            blocks: [],
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    try {
      fireEvent.change(chatBox, { target: { value: "Build analytics dashboard" } });
      fireEvent.click(screen.getByRole("button", { name: /Send/i }));

      await waitFor(() => {
        expect(within(canvas).getByRole("alert")).toHaveTextContent(
          /remote design proxy returned an unsafe or rejected response/i
        );
      });
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it("renders SharePoint Look Book presets (Intranet Home, IT Help Desk, Onboarding) and toggles Copilot Inline, 320px Reflow, and Fullscreen", async () => {
    render(<App initialWorkspace="studio" />);
    const canvas = screen.getByLabelText("Live UI Canvas");
    const chatBox = screen.getByLabelText(/Chat Request Input/i);

    // 1. SPFx Look Book: Intranet Home -> Fullscreen renders 2/3 + 1/3 layout
    fireEvent.click(
      screen.getByRole("button", { name: /5\. SPFx Look Book: Intranet Home/i })
    );
    await within(canvas).findByRole(
      "heading",
      { level: 1, name: /Contoso Organization Home/i },
      { timeout: 30000 }
    );
    expect(within(canvas).getByLabelText("1/3 Column Sidebar")).toBeInTheDocument();
    expect(
      within(canvas).getByText(/People & Benefits Hub/i)
    ).toBeInTheDocument();
    expect(
      within(canvas).getByText(/M365 Copilot Acceptable Use/i)
    ).toBeInTheDocument();

    // Toggle to Copilot Inline (440px) -> collapses 2/3 + 1/3 sidebar cleanly into single flow
    fireEvent.click(within(canvas).getByRole("button", { name: "Inline" }));
    expect(
      within(canvas).getByText(/Copilot UX · Inline \(440px\)/i)
    ).toBeInTheDocument();
    expect(
      within(canvas).queryByLabelText("1/3 Column Sidebar")
    ).not.toBeInTheDocument();

    // Toggle to 320px Column Reflow -> shows SPFx 1/3 Column badge
    fireEvent.click(within(canvas).getByRole("button", { name: "320px" }));
    expect(
      within(canvas).getByText(/SPFx 1\/3 Column · 320px Reflow/i)
    ).toBeInTheDocument();

    // Conversational command back to Fullscreen restores 2/3 + 1/3 sidebar
    fireEvent.change(chatBox, { target: { value: "switch to fullscreen" } });
    fireEvent.click(screen.getByRole("button", { name: /Send/i }));
    await waitFor(() => {
      expect(
        within(canvas).getByLabelText("1/3 Column Sidebar")
      ).toBeInTheDocument();
    });

    // 2. SPFx Look Book: IT Help Desk -> table search + incident form submit
    fireEvent.click(
      screen.getByRole("button", { name: /6\. SPFx Look Book: IT Help Desk/i })
    );
    await within(canvas).findByRole("heading", {
      level: 1,
      name: /IT Help Desk Portal/i,
    });
    fireEvent.change(within(canvas).getByLabelText("Filter table rows"), {
      target: { value: "INC-4114" },
    });
    expect(
      within(canvas).getByText(/M365 Copilot USL Provisioning/i)
    ).toBeInTheDocument();
    expect(
      within(canvas).queryByText(/VPN Split-Tunnel DNS Fix/i)
    ).not.toBeInTheDocument();

    fireEvent.change(within(canvas).getByLabelText("Issue Summary"), {
      target: { value: "Need EU-West VPN split tunnel profile" },
    });
    fireEvent.click(
      within(canvas).getByRole("button", { name: "Submit Support Ticket" })
    );
    expect(within(canvas).getByRole("status")).toHaveTextContent(
      /Submitted "Report an IT Issue" cleanly/i
    );

    // 3. SPFx Look Book: Employee Onboarding
    fireEvent.click(
      screen.getByRole("button", {
        name: /7\. SPFx Look Book: Employee Onboarding/i,
      })
    );
    await within(canvas).findByRole("heading", {
      level: 1,
      name: /New Hire Onboarding Hub/i,
    });
    expect(
      within(canvas).getByText(/Day-1 to Week-2 Onboarding Tasks/i)
    ).toBeInTheDocument();
    expect(
      within(canvas).getByText(/Customize Your Onboarding Plan/i)
    ).toBeInTheDocument();
  }, 60000);

  it("compiles live Microsoft Adaptive Card v1.5 JSON, renders via official adaptivecards SDK, and handles Action.Submit", async () => {
    render(<App initialWorkspace="studio" />);
    const canvas = screen.getByLabelText("Live UI Canvas");

    fireEvent.click(
      screen.getByRole("button", { name: /6\. SPFx Look Book: IT Help Desk/i })
    );
    await within(canvas).findByRole("heading", {
      level: 1,
      name: /IT Help Desk Portal/i,
    });

    // Inspect exported Microsoft Adaptive Card v1.5 JSON
    fireEvent.click(
      within(canvas).getByRole("tab", { name: /Adaptive Card JSON/i })
    );
    const adaptiveJsonPre = within(canvas).getByLabelText(
      "Generated Adaptive Card JSON"
    );
    expect(adaptiveJsonPre).toHaveTextContent(
      /"\$schema": "http:\/\/adaptivecards\.io\/schemas\/adaptive-card\.json"/
    );
    expect(adaptiveJsonPre).toHaveTextContent(/"type": "AdaptiveCard"/);
    expect(adaptiveJsonPre).toHaveTextContent(/"version": "1\.5"/);
    expect(adaptiveJsonPre).toHaveTextContent(/"type": "Table"/);
    expect(adaptiveJsonPre).toHaveTextContent(/"type": "Action\.Submit"/);

    fireEvent.click(within(canvas).getByRole("button", { name: "Copy JSON" }));
    expect(
      within(canvas).getByRole("button", { name: "Copied!" })
    ).toBeInTheDocument();

    // Render using Microsoft's official adaptivecards SDK via shortcut button
    fireEvent.click(
      within(canvas).getByRole("button", {
        name: /Render in Adaptive Cards Preview/i,
      })
    );
    expect(
      await within(canvas).findByText(
        /Rendered with real Adaptive Cards SDK \(v1\.5\)/i,
        undefined,
        { timeout: 15000 }
      )
    ).toBeInTheDocument();

    const nativeHost = within(canvas).getByLabelText(
      "Adaptive Card Native Surface"
    );
    expect(nativeHost.querySelector(".ac-adaptiveCard")).toBeTruthy();

    // Execute Action.Submit rendered by adaptivecards SDK -> displays sanitized feedback
    fireEvent.click(
      within(nativeHost).getByRole("button", {
        name: /Submit Support Ticket/i,
      })
    );
    expect(within(canvas).getByRole("status")).toHaveTextContent(
      /Adaptive Action "Submit Support Ticket" triggered/i
    );
  });

  it("loads W3C ScreenLayout JSON and round-trips Adaptive Card v1.5 JSON fail-closed with RPAS governance", async () => {
    render(<App initialWorkspace="studio" />);
    const canvas = screen.getByLabelText("Live UI Canvas");

    // 1. Load Sample W3C ScreenLayout JSON (Draft 2020-12 + DTCG v2025.10 + WAI-ARIA)
    fireEvent.click(
      within(canvas).getByRole("tab", { name: /Load Layout JSON/i })
    );
    fireEvent.click(
      within(canvas).getByRole("button", { name: /Load Sample W3C JSON/i })
    );
    fireEvent.click(
      within(canvas).getByRole("button", { name: /Validate & Load Layout/i })
    );

    await waitFor(
      () => {
        expect(
          within(canvas).getByRole("button", { name: "RPAS Verified" })
        ).toBeInTheDocument();
      },
      { timeout: 15000 }
    );

    expect(
      await within(canvas).findByRole(
        "heading",
        { level: 1, name: /W3C DTCG Violet Control Screen/i },
        { timeout: 30000 }
      )
    ).toBeInTheDocument();
    expect(
      within(canvas).getByRole("main", {
        name: /W3C DTCG Violet Control Screen/i,
      })
    ).toHaveAttribute("data-wcag-level", "AA");
    expect(
      within(canvas).getByRole("region", { name: "W3C Validation Banner" })
    ).toBeInTheDocument();
    expect(within(canvas).getByText("WAI-ARIA · WCAG AA")).toBeInTheDocument();
    expect(within(canvas).getByText("W3C DTCG v2025.10")).toBeInTheDocument();
    expect(within(canvas).getByText("8.4:1")).toBeInTheDocument();

    // 2. Round-trip via Adaptive Card v1.5 JSON back into Studio Canvas
    fireEvent.click(
      within(canvas).getByRole("tab", { name: /Adaptive Card JSON/i })
    );
    fireEvent.click(
      within(canvas).getByRole("button", {
        name: /Import Card Back to Canvas/i,
      })
    );

    await waitFor(
      () => {
        expect(
          screen.getByText(/from Adaptive Card v1\.5/i)
        ).toBeInTheDocument();
      },
      { timeout: 15000 }
    );
    expect(
      within(canvas).getByRole("button", { name: "RPAS Verified" })
    ).toBeInTheDocument();
    expect(
      within(canvas).getByRole("region", {
        name: /W3C DTCG Violet Control Screen/i,
      })
    ).toBeInTheDocument();

    // 3. Reject malformed / unauthorized JSON fail-closed (missing waiAria + injected permissions)
    fireEvent.click(
      within(canvas).getByRole("tab", { name: /Load Layout JSON/i })
    );
    fireEvent.change(
      within(canvas).getByLabelText("Import Layout JSON Input"),
      {
        target: {
          value: JSON.stringify({
            contractId: "AXR-CONTRACT-001",
            contractVersion: "0.2",
            objectType: "ScreenLayout",
            pageId: "bad-1",
            title: "Forged",
            routeSlug: "forged",
            archetypeLabel: "Bad",
            permissions: ["admin"],
            blocks: [],
          }),
        },
      }
    );
    fireEvent.click(
      within(canvas).getByRole("button", { name: /Validate & Load Layout/i })
    );

    await waitFor(
      () => {
        expect(within(canvas).getByRole("alert")).toHaveTextContent(
          /Layout JSON rejected \(fail-closed\)/i
        );
        expect(
          within(canvas).getByRole("button", { name: "RPAS Blocked" })
        ).toBeInTheDocument();
      },
      { timeout: 10000 }
    );

    // 4. Reject unmapped Adaptive Card elements cleanly without silent partial rendering
    fireEvent.change(
      within(canvas).getByLabelText("Import Layout JSON Input"),
      {
        target: {
          value: JSON.stringify({
            type: "AdaptiveCard",
            version: "1.5",
            body: [{ type: "Media", sources: [] }],
          }),
        },
      }
    );
    fireEvent.click(
      within(canvas).getByRole("button", { name: /Validate & Load Layout/i })
    );
    await waitFor(
      () => {
        expect(within(canvas).getByRole("alert")).toHaveTextContent(
          /Layout JSON rejected \(fail-closed\)/i
        );
        expect(
          within(canvas).getByRole("button", { name: "RPAS Blocked" })
        ).toBeInTheDocument();
      },
      { timeout: 10000 }
    );

    // 5. Render multi_column W3C ScreenLayout with explicit CSS grid layoutTracks
    fireEvent.change(
      within(canvas).getByLabelText("Import Layout JSON Input"),
      {
        target: {
          value: JSON.stringify({
            contractId: "AXR-CONTRACT-001",
            contractVersion: "0.2",
            objectType: "ScreenLayout",
            pageId: "multi-col-1",
            title: "Two-Track W3C Grid",
            routeSlug: "w3c/two-track",
            archetypeLabel: "Multi-Column ScreenLayout",
            layoutMode: "multi_column",
            layoutTracks: ["minmax(0,2fr)", "1fr"],
            displayMode: "fullscreen",
            preferredProvider: "fluent-ui",
            waiAria: {
              landmarkRole: "main",
              label: "Two-Track W3C Grid",
              wcagLevel: "AAA",
              liveRegionPoliteness: "polite",
            },
            designTokens: {
              $schema: "https://www.designtokens.org/schemas/2025.10/format.json",
              color: {
                surface: { $type: "color", $value: "#ffffff" },
                accent: { $type: "color", $value: "#0f4c81" },
                textPrimary: { $type: "color", $value: "#09090b" },
              },
            },
            blocks: [
              {
                id: "mc-1",
                type: "callout",
                tone: "info",
                title: "Left Track",
                body: "Primary 2fr track block.",
              },
              {
                id: "mc-2",
                type: "kpi_grid",
                items: [
                  {
                    id: "mc-k1",
                    label: "Right Track",
                    value: "AAA",
                    delta: "WCAG",
                    positive: true,
                  },
                ],
              },
            ],
          }),
        },
      }
    );
    fireEvent.click(
      within(canvas).getByRole("button", { name: /Validate & Load Layout/i })
    );
    await waitFor(
      () => {
        expect(
          within(canvas).getByRole("main", { name: /Two-Track W3C Grid/i })
        ).toBeInTheDocument();
        expect(
          within(canvas).getByRole("button", { name: "RPAS Verified" })
        ).toBeInTheDocument();
      },
      { timeout: 15000 }
    );
    const gridTrackHost = within(canvas)
      .getByRole("main", { name: /Two-Track W3C Grid/i })
      .querySelector("[data-multi-column-tracks]");
    expect(gridTrackHost).toHaveAttribute(
      "data-multi-column-tracks",
      "minmax(0,2fr) 1fr"
    );
    expect(within(canvas).getByText("WAI-ARIA · WCAG AAA")).toBeInTheDocument();
  });

  it("displays live 10 KB Visible UI Context meter and blocks sending oversized follow-up prompts fail-closed without silent truncation", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    try {
      const { unmount } = render(<App initialWorkspace="studio" />);
      const canvas = screen.getByLabelText("Live UI Canvas");

      expect(
        screen.getByLabelText("Visible UI Context Meter")
      ).toHaveTextContent(/10 KB context cap/i);

      fireEvent.click(
        screen.getByRole("button", { name: /1\. SaaS Analytics Dashboard/i })
      );
      await within(canvas).findByRole(
        "heading",
        { level: 1, name: /Analytics Dashboard/i },
        { timeout: 30000 }
      );
      expect(
        screen.getByLabelText("Visible UI Context Meter")
      ).toHaveTextContent(/^UI Context: \d+ \/ 10240 B$/);
      unmount();

      // Re-render with tight byte cap (180 B): active SaaS dashboard summary exceeds cap -> blocks send before fetch
      render(<App initialWorkspace="studio" maxContextBytes={180} />);
      const tightCanvas = screen.getByLabelText("Live UI Canvas");

      fireEvent.click(
        screen.getByRole("button", { name: /1\. SaaS Analytics Dashboard/i })
      );
      await within(tightCanvas).findByRole(
        "heading",
        { level: 1, name: /Analytics Dashboard/i },
        { timeout: 30000 }
      );
      expect(
        screen.getByLabelText("Visible UI Context Meter")
      ).toHaveTextContent(/UI Context Over Limit \(> 180 B\) — Blocked/i);

      fireEvent.click(
        within(tightCanvas).getByRole("tab", { name: /AXR Governance/i })
      );
      fireEvent.change(
        within(tightCanvas).getByLabelText("Design Proxy URL"),
        {
          target: { value: "http://127.0.0.1:4182/v1/design/compose" },
        }
      );

      const chatInput = screen.getByLabelText(/Chat Request Input/i);
      fireEvent.change(chatInput, {
        target: { value: "Add FAQ section to current view" },
      });
      fireEvent.click(screen.getByRole("button", { name: /Send/i }));

      await waitFor(
        () => {
          expect(within(tightCanvas).getByRole("alert")).toHaveTextContent(
            /Blocked at Stage 1 UI Context Boundary \(180 B cap\)/i
          );
          expect(
            within(tightCanvas).getByRole("button", { name: "RPAS Blocked" })
          ).toBeInTheDocument();
        },
        { timeout: 10000 }
      );
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it("triggers dedicated finance dashboards for ledger, reconciliations, cash flow, forecast, and budget while preserving offsite budget comparison", async () => {
    const ledger = interpretDesignStudioTurn("Show general ledger dashboard", null);
    expect(ledger.spec?.routeSlug).toBe("finance/general-ledger");
    expect(ledger.spec?.blocks.map((b) => b.type)).toEqual([
      "callout",
      "kpi_grid",
      "data_table",
      "chart",
    ]);

    const recon = interpretDesignStudioTurn("Open monthly reconciliations", null);
    expect(recon.spec?.routeSlug).toBe("finance/reconciliations");
    expect(recon.spec?.blocks.map((b) => b.type)).toEqual([
      "callout",
      "kpi_grid",
      "data_table",
      "checklist",
    ]);

    const cashFlow = interpretDesignStudioTurn("Build a cash flow dashboard", null);
    expect(cashFlow.spec?.routeSlug).toBe("finance/cash-flow");
    expect(cashFlow.spec?.blocks.map((b) => b.type)).toEqual([
      "kpi_grid",
      "chart",
      "data_table",
      "callout",
    ]);

    const forecast = interpretDesignStudioTurn("Create FY financial forecast", null);
    expect(forecast.spec?.routeSlug).toBe("finance/forecast");
    expect(forecast.spec?.blocks.map((b) => b.type)).toEqual([
      "kpi_grid",
      "chart",
      "card_grid",
      "data_table",
    ]);

    const budget = interpretDesignStudioTurn("Show department budget vs actuals", null);
    expect(budget.spec?.routeSlug).toBe("finance/budget");
    expect(budget.spec?.blocks.map((b) => b.type)).toEqual([
      "kpi_grid",
      "controls_bar",
      "chart",
      "data_table",
    ]);

    // Offsite comparison with budget slider must remain intact
    const offsite = interpretDesignStudioTurn(
      "Compare 3 team offsites (Utrecht, Lisbon, Munich) with budget slider and Direct Rail filter",
      null
    );
    expect(offsite.spec?.routeSlug).toBe("tools/comparison");

    // End-to-end render check in the live studio canvas
    render(<App initialWorkspace="studio" />);
    const canvas = screen.getByLabelText("Live UI Canvas");
    const chatBox = screen.getByLabelText(/Chat Request Input/i);

    fireEvent.change(chatBox, { target: { value: "Show cash flow dashboard" } });
    fireEvent.click(screen.getByRole("button", { name: /Send/i }));

    await within(canvas).findByRole(
      "heading",
      { level: 1, name: /Cash Flow & Liquidity Dashboard/i },
      { timeout: 30000 }
    );
    expect(within(canvas).getByText("$6.84M")).toBeInTheDocument();
  });

  it("triggers dedicated dashboards for Project Management, Human Resources, Payroll, Marketing, and Sales without breaking existing templates", () => {
    const pm = interpretDesignStudioTurn("Build a project management dashboard", null);
    expect(pm.spec?.routeSlug).toBe("project-management/portfolio");
    expect(pm.spec?.blocks.map((b) => b.type)).toEqual([
      "kpi_grid",
      "kanban",
      "data_table",
      "checklist",
    ]);

    const hr = interpretDesignStudioTurn("Show human resources headcount dashboard", null);
    expect(hr.spec?.routeSlug).toBe("hr/people-ops");
    expect(hr.spec?.blocks.map((b) => b.type)).toEqual([
      "kpi_grid",
      "chart",
      "data_table",
      "callout",
    ]);

    const payroll = interpretDesignStudioTurn("Open payroll operations pay run", null);
    expect(payroll.spec?.routeSlug).toBe("payroll/operations");
    expect(payroll.spec?.blocks.map((b) => b.type)).toEqual([
      "callout",
      "kpi_grid",
      "data_table",
      "checklist",
    ]);

    const marketing = interpretDesignStudioTurn("Create marketing campaign attribution dashboard", null);
    expect(marketing.spec?.routeSlug).toBe("marketing/campaigns");
    expect(marketing.spec?.blocks.map((b) => b.type)).toEqual([
      "kpi_grid",
      "chart",
      "data_table",
      "card_grid",
    ]);

    const sales = interpretDesignStudioTurn("Show sales pipeline and quota attainment", null);
    expect(sales.spec?.routeSlug).toBe("sales/pipeline");
    expect(sales.spec?.blocks.map((b) => b.type)).toEqual([
      "kpi_grid",
      "chart",
      "data_table",
      "kanban",
    ]);

    // Existing templates must remain intact
    expect(
      interpretDesignStudioTurn("Build a sprint Kanban board", null).spec?.routeSlug
    ).toBe("app/kanban");
    expect(
      interpretDesignStudioTurn("Build a marketing landing page", null).spec?.routeSlug
    ).toBe("landing/saas");
    expect(
      interpretDesignStudioTurn("Create an Employee Onboarding hub", null).spec?.routeSlug
    ).toBe("sharepoint/onboarding");
  });

  it("assigns per-app-type layout profiles and supports prompt-level layout overrides", () => {
    const ledger = interpretDesignStudioTurn("Show general ledger dashboard", null);
    expect(ledger.spec?.layoutMode).toBe("multi_column");
    expect(ledger.spec?.layoutTracks).toEqual(["minmax(0,2fr)", "minmax(260px,1fr)"]);

    const sales = interpretDesignStudioTurn("Show sales pipeline", null);
    expect(sales.spec?.layoutMode).toBe("multi_column");
    expect(sales.spec?.layoutTracks).toEqual(["minmax(0,3fr)", "minmax(280px,1fr)"]);

    const cashFlow = interpretDesignStudioTurn("Build cash flow dashboard", null);
    expect(cashFlow.spec?.layoutMode).toBe("multi_column");
    expect(cashFlow.spec?.layoutTracks).toEqual(["minmax(0,1fr)", "minmax(0,1fr)"]);

    const offsite = interpretDesignStudioTurn(
      "Compare 3 team offsites (Utrecht, Lisbon, Munich) with budget slider and Direct Rail filter",
      null
    );
    expect(offsite.spec?.layoutMode).toBe("multi_column");
    expect(offsite.spec?.layoutTracks).toEqual(["minmax(260px,1fr)", "minmax(0,2fr)"]);

    const landing = interpretDesignStudioTurn("Create a SaaS landing page", null);
    expect(landing.spec?.layoutMode).toBe("single");
    expect(landing.spec?.layoutTracks).toBeUndefined();

    // Prompt-level override and iterative layout switch
    const threeCol = interpretDesignStudioTurn("Switch to three column", sales.spec);
    expect(threeCol.spec?.layoutMode).toBe("multi_column");
    expect(threeCol.spec?.layoutTracks).toEqual([
      "minmax(0,1fr)",
      "minmax(0,1fr)",
      "minmax(0,1fr)",
    ]);

    const singleCol = interpretDesignStudioTurn("Switch to single column", threeCol.spec);
    expect(singleCol.spec?.layoutMode).toBe("single");
    expect(singleCol.spec?.layoutTracks).toBeUndefined();

    // Holy Grail, 4-Column, Left Sidebar, Tabbed, and Wizard layouts
    const holyGrail = interpretDesignStudioTurn(
      "Build a sales dashboard in holy grail layout",
      null
    );
    expect(holyGrail.spec?.layoutMode).toBe("multi_column");
    expect(holyGrail.spec?.layoutTracks).toEqual([
      "240px",
      "minmax(0,2fr)",
      "280px",
    ]);

    const fourCol = interpretDesignStudioTurn(
      "Show marketing dashboard in 4 column layout",
      null
    );
    expect(fourCol.spec?.layoutMode).toBe("multi_column");
    expect(fourCol.spec?.layoutTracks).toEqual([
      "minmax(0,1fr)",
      "minmax(0,1fr)",
      "minmax(0,1fr)",
      "minmax(0,1fr)",
    ]);

    const leftSidebar = interpretDesignStudioTurn(
      "Show HR dashboard with left sidebar",
      null
    );
    expect(leftSidebar.spec?.layoutMode).toBe("multi_column");
    expect(leftSidebar.spec?.layoutTracks).toEqual([
      "260px",
      "minmax(0,1fr)",
    ]);

    const tabbed = interpretDesignStudioTurn(
      "Build a tabbed cash flow dashboard",
      null
    );
    expect(tabbed.spec?.layoutMode).toBe("tabbed");
    expect(tabbed.spec?.layoutTracks).toBeUndefined();

    const wizard = interpretDesignStudioTurn("Build a multi-step wizard", null);
    expect(wizard.spec?.layoutMode).toBe("wizard");
    expect(wizard.spec?.routeSlug).toBe("workflow/wizard");
    expect(wizard.spec?.blocks.map((b) => b.type)).toEqual([
      "hero",
      "form_card",
      "checklist",
      "callout",
    ]);
  });
});
