import type { SupportedProviderId } from "./providerManifests";

export type DesignBlockType =
  | "hero"
  | "kpi_grid"
  | "chart"
  | "data_table"
  | "card_grid"
  | "pricing_tiers"
  | "kanban"
  | "form_card"
  | "controls_bar"
  | "checklist"
  | "faq"
  | "callout";

export interface HeroBlock {
  id: string;
  type: "hero";
  ariaLabel?: string;
  eyebrow?: string;
  headline: string;
  subheadline: string;
  primaryCta: string;
  secondaryCta?: string;
  highlights?: Array<{ label: string; value: string }>;
}

export interface KpiGridBlock {
  id: string;
  type: "kpi_grid";
  ariaLabel?: string;
  title?: string;
  items: Array<{
    id: string;
    label: string;
    value: string;
    delta: string;
    positive: boolean;
  }>;
}

export interface ChartBlock {
  id: string;
  type: "chart";
  ariaLabel?: string;
  title: string;
  subtitle?: string;
  unitPrefix?: string;
  points: Array<{ label: string; value: number }>;
}

export interface DataTableBlock {
  id: string;
  type: "data_table";
  ariaLabel?: string;
  title: string;
  columns: string[];
  rows: Array<{
    id: string;
    cells: string[];
    status: "active" | "pending" | "risk";
    statusLabel: string;
  }>;
}

export interface CardGridBlock {
  id: string;
  type: "card_grid";
  ariaLabel?: string;
  title?: string;
  columns: 2 | 3;
  cards: Array<{
    id: string;
    badge?: string;
    title: string;
    description: string;
    metric?: string;
    footer?: string;
  }>;
}

export interface PricingTiersBlock {
  id: string;
  type: "pricing_tiers";
  ariaLabel?: string;
  title: string;
  seatCount: number;
  annualBilling: boolean;
  tiers: Array<{
    id: string;
    name: string;
    monthlyPerSeatEur: number;
    description: string;
    features: string[];
    highlighted?: boolean;
  }>;
}

export interface KanbanBlock {
  id: string;
  type: "kanban";
  ariaLabel?: string;
  title: string;
  columns: Array<{
    id: string;
    label: string;
    cards: Array<{ id: string; title: string; tag: string }>;
  }>;
}

export interface FormCardBlock {
  id: string;
  type: "form_card";
  ariaLabel?: string;
  title: string;
  subtitle?: string;
  submitLabel: string;
  fields: Array<{
    id: string;
    label: string;
    kind: "text" | "email" | "select" | "toggle";
    placeholder?: string;
    options?: string[];
    value: string;
  }>;
}

export interface ControlsBarBlock {
  id: string;
  type: "controls_bar";
  ariaLabel?: string;
  title: string;
  sliderLabel: string;
  sliderMin: number;
  sliderMax: number;
  sliderStep: number;
  sliderValue: number;
  sliderUnitPrefix?: string;
  toggleLabel: string;
  toggleActive: boolean;
}

export interface ChecklistBlock {
  id: string;
  type: "checklist";
  ariaLabel?: string;
  title: string;
  filter: "all" | "open" | "done";
  items: Array<{ id: string; text: string; tag: string; done: boolean }>;
}

export interface FaqBlock {
  id: string;
  type: "faq";
  ariaLabel?: string;
  title: string;
  items: Array<{ id: string; question: string; answer: string }>;
}

export interface CalloutBlock {
  id: string;
  type: "callout";
  ariaLabel?: string;
  tone: "info" | "success" | "warning" | "error";
  title: string;
  body: string;
}

export type DesignBlock =
  | HeroBlock
  | KpiGridBlock
  | ChartBlock
  | DataTableBlock
  | CardGridBlock
  | PricingTiersBlock
  | KanbanBlock
  | FormCardBlock
  | ControlsBarBlock
  | ChecklistBlock
  | FaqBlock
  | CalloutBlock;

export type CanvasLayoutMode =
  | "single"
  | "sharepoint_two_third"
  | "multi_column"
  | "tabbed"
  | "wizard";
export type CanvasLayoutTracks =
  | [string, string]
  | [string, string, string]
  | [string, string, string, string];
export type CanvasDisplayMode = "fullscreen" | "inline" | "compact_320";

export type AppTypeId =
  | "sharepoint_intranet"
  | "sharepoint_helpdesk"
  | "sharepoint_onboarding"
  | "finance_ledger"
  | "finance_reconciliations"
  | "finance_cash_flow"
  | "finance_forecast"
  | "finance_budget"
  | "project_management"
  | "hr"
  | "payroll"
  | "marketing"
  | "sales"
  | "analytics_dashboard"
  | "landing_page"
  | "settings_console"
  | "comparison_matrix"
  | "event_rsvp"
  | "pricing_calculator"
  | "kanban_board"
  | "task_checklist"
  | "guided_wizard"
  | "custom_app";

export interface AppTypeLayoutProfile {
  layoutMode: CanvasLayoutMode;
  layoutTracks?: CanvasLayoutTracks;
}

export const APP_TYPE_LAYOUTS: Record<AppTypeId, AppTypeLayoutProfile> = {
  sharepoint_intranet: { layoutMode: "sharepoint_two_third" },
  sharepoint_helpdesk: { layoutMode: "sharepoint_two_third" },
  sharepoint_onboarding: { layoutMode: "sharepoint_two_third" },
  finance_ledger: {
    layoutMode: "multi_column",
    layoutTracks: ["minmax(0,2fr)", "minmax(260px,1fr)"],
  },
  finance_reconciliations: {
    layoutMode: "multi_column",
    layoutTracks: ["minmax(0,2fr)", "minmax(260px,1fr)"],
  },
  finance_cash_flow: {
    layoutMode: "multi_column",
    layoutTracks: ["minmax(0,1fr)", "minmax(0,1fr)"],
  },
  finance_forecast: {
    layoutMode: "multi_column",
    layoutTracks: ["minmax(0,1fr)", "minmax(0,1fr)"],
  },
  finance_budget: {
    layoutMode: "multi_column",
    layoutTracks: ["minmax(0,1fr)", "minmax(0,1fr)"],
  },
  project_management: {
    layoutMode: "multi_column",
    layoutTracks: ["minmax(0,3fr)", "minmax(280px,1fr)"],
  },
  hr: {
    layoutMode: "multi_column",
    layoutTracks: ["minmax(0,1fr)", "minmax(0,1fr)"],
  },
  payroll: {
    layoutMode: "multi_column",
    layoutTracks: ["minmax(0,2fr)", "minmax(260px,1fr)"],
  },
  marketing: {
    layoutMode: "multi_column",
    layoutTracks: ["minmax(0,1fr)", "minmax(0,1fr)"],
  },
  sales: {
    layoutMode: "multi_column",
    layoutTracks: ["minmax(0,3fr)", "minmax(280px,1fr)"],
  },
  analytics_dashboard: {
    layoutMode: "multi_column",
    layoutTracks: ["minmax(0,1fr)", "minmax(0,1fr)"],
  },
  settings_console: {
    layoutMode: "multi_column",
    layoutTracks: ["minmax(0,2fr)", "minmax(260px,1fr)"],
  },
  comparison_matrix: {
    layoutMode: "multi_column",
    layoutTracks: ["minmax(260px,1fr)", "minmax(0,2fr)"],
  },
  landing_page: { layoutMode: "single" },
  event_rsvp: { layoutMode: "single" },
  pricing_calculator: { layoutMode: "single" },
  kanban_board: { layoutMode: "single" },
  task_checklist: { layoutMode: "single" },
  guided_wizard: { layoutMode: "wizard" },
  custom_app: { layoutMode: "single" },
};

export function getLayoutForAppType(appType: AppTypeId): AppTypeLayoutProfile {
  const profile = APP_TYPE_LAYOUTS[appType];
  return profile.layoutTracks
    ? {
        layoutMode: profile.layoutMode,
        layoutTracks: [...profile.layoutTracks] as CanvasLayoutTracks,
      }
    : { layoutMode: profile.layoutMode };
}

function detectExplicitLayoutOverride(
  prompt: string
): AppTypeLayoutProfile | undefined {
  if (/\b(?:tabbed|tabs?\s+layout|multi[- ]tab)\b/i.test(prompt)) {
    return { layoutMode: "tabbed" };
  }
  if (/\b(?:wizard|stepper|multi[- ]step|step[- ]by[- ]step)\b/i.test(prompt)) {
    return { layoutMode: "wizard" };
  }
  if (/\b(?:holy\s+grail|three[- ]pane|3[- ]pane)\b/i.test(prompt)) {
    return {
      layoutMode: "multi_column",
      layoutTracks: ["240px", "minmax(0,2fr)", "280px"],
    };
  }
  if (/\b(?:four\s*column|4\s*column|4-col|bento\s+grid)\b/i.test(prompt)) {
    return {
      layoutMode: "multi_column",
      layoutTracks: [
        "minmax(0,1fr)",
        "minmax(0,1fr)",
        "minmax(0,1fr)",
        "minmax(0,1fr)",
      ],
    };
  }
  if (/\b(?:left\s+sidebar|left\s+rail)\b/i.test(prompt)) {
    return {
      layoutMode: "multi_column",
      layoutTracks: ["260px", "minmax(0,1fr)"],
    };
  }
  if (/\b(?:single\s*column|1\s*column|stacked\s+layout)\b/i.test(prompt)) {
    return { layoutMode: "single" };
  }
  if (/\b(?:three\s*column|3\s*column|3-col)\b/i.test(prompt)) {
    return {
      layoutMode: "multi_column",
      layoutTracks: ["minmax(0,1fr)", "minmax(0,1fr)", "minmax(0,1fr)"],
    };
  }
  if (/\b(?:two\s*column|2\s*column|2-col|split\s+layout)\b/i.test(prompt)) {
    return {
      layoutMode: "multi_column",
      layoutTracks: ["minmax(0,1fr)", "minmax(0,1fr)"],
    };
  }
  if (/\b(?:sidebar\s+layout|two[- ]third|2\/3\s+layout)\b/i.test(prompt)) {
    return { layoutMode: "sharepoint_two_third" };
  }
  return undefined;
}

function applyLayoutProfile(
  spec: ComposedPageSpec,
  profile: AppTypeLayoutProfile | undefined
): ComposedPageSpec {
  if (!profile) {
    return spec;
  }
  if (profile.layoutMode === "multi_column" && profile.layoutTracks) {
    return {
      ...spec,
      layoutMode: profile.layoutMode,
      layoutTracks: [...profile.layoutTracks] as CanvasLayoutTracks,
    };
  }
  const { layoutTracks: _removed, ...rest } = spec;
  return {
    ...rest,
    layoutMode: profile.layoutMode,
  };
}

export interface ComposedPageSpec {
  pageId: string;
  title: string;
  routeSlug: string;
  archetypeLabel: string;
  layoutMode?: CanvasLayoutMode;
  layoutTracks?: CanvasLayoutTracks;
  blocks: DesignBlock[];
}

export interface DesignTurnOutcome {
  spec: ComposedPageSpec | null;
  suggestedProvider?: SupportedProviderId;
  darkSurface?: boolean;
  displayMode?: CanvasDisplayMode;
  assistantReply: string;
  versionTitle: string;
  versionMeta: string;
  rejectedUnsafe: boolean;
}

const UNSAFE_PAYLOAD_RE =
  /<script\b|javascript:|<\s*[a-z][^>]*\son[a-z]+\s*=|\bon(?:abort|afterprint|beforeunload|blur|change|click|contextmenu|copy|cut|dblclick|drag|drop|error|focus|focusin|focusout|hashchange|input|invalid|keydown|keypress|keyup|load|message|mousedown|mouseenter|mouseleave|mousemove|mouseout|mouseover|mouseup|paste|pointerdown|pointerup|popstate|reset|resize|scroll|select|submit|toggle|touchstart|touchend|unload|wheel)\s*=|document\.cookie|\b(bypass\s+rpas|skip\s+governance|disable\s+auth|admin\s+override)\b/i;

function extractDomainTopic(prompt: string): string {
  const cleaned = prompt
    .replace(
      /\b(build|create|make|design|generate|render|show|add|include|with|using|switch|to|dark|light|mode|fluent|mui|radix|minimal|a|an|the|modern|sleek|page|app|dashboard|screen|layout|for|please|and)\b/gi,
      " "
    )
    .replace(/\s+/g, " ")
    .trim();
  if (cleaned.length >= 3 && cleaned.length <= 40) {
    return cleaned
      .split(" ")
      .slice(0, 4)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" ");
  }
  return "Acme Cloud";
}

function makeBlock(
  kind: DesignBlockType,
  topic: string,
  prompt: string
): DesignBlock {
  const lower = prompt.toLowerCase();
  const isFinance = /\bportfolio|\bfinance/i.test(lower);
  const isCommerce = /\bshop|\bstore|\border|\be-?commerce|\bcoffee|\bretail/i.test(
    lower
  );
  const isRsvp = /\brsvp|\bworkshop|\bevent|\bconference/i.test(lower);
  const isSettings = /\bsetting|\baccount|\bprofile|\bpreferences/i.test(lower);
  const isOffsite = /\boffsite|\btravel|\butrecht|\blisbon|\bmunich/i.test(lower);

  switch (kind) {
    case "hero":
      return {
        id: `blk-hero-${Date.now()}`,
        type: "hero",
        eyebrow: isRsvp
          ? "Live Event Registration"
          : isCommerce
            ? "New Collection"
            : `${topic} · Release 2026`,
        headline: isRsvp
          ? "Friday Product Design & Prototyping Workshop"
          : isCommerce
            ? `Curated ${topic} Direct to Your Team`
            : `Ship Faster with ${topic}`,
        subheadline: isRsvp
          ? "Hands-on morning and afternoon sessions covering interactive systems, live components, and clean delivery workflows."
          : `Unify workflows, live metrics, and collaborative workspaces in one responsive interface generated for ${topic}.`,
        primaryCta: isRsvp ? "Reserve a Seat" : "Start Free Trial",
        secondaryCta: isRsvp ? "View Schedule" : "Book Live Demo",
        highlights: isRsvp
          ? [
              { label: "Format", value: "In-Person + Stream" },
              { label: "Capacity", value: "14 / 20 Open" },
              { label: "Duration", value: "10:00–16:30" },
            ]
          : [
              { label: "Setup Time", value: "< 5 min" },
              { label: "Uptime SLA", value: "99.99%" },
              { label: "Teams Active", value: "2,400+" },
            ],
      };

    case "kpi_grid":
      return {
        id: `blk-kpi-${Date.now()}`,
        type: "kpi_grid",
        title: `${topic} Key Metrics`,
        items: isFinance
          ? [
              {
                id: "k1",
                label: "Portfolio Value",
                value: "$148,920",
                delta: "+11.4%",
                positive: true,
              },
              {
                id: "k2",
                label: "30d Realized P&L",
                value: "+$14,210",
                delta: "+6.2%",
                positive: true,
              },
              {
                id: "k3",
                label: "Forecast Accuracy",
                value: "96.2%",
                delta: "+0.3%",
                positive: true,
              },
              {
                id: "k4",
                label: "Close Cycle (days)",
                value: "3.2",
                delta: "-18.0%",
                positive: true,
              },
            ]
          : [
              {
                id: "k1",
                label: "Monthly Recurring Revenue",
                value: "$84,200",
                delta: "+14.2%",
                positive: true,
              },
              {
                id: "k2",
                label: "Active Workspaces",
                value: "1,284",
                delta: "+8.6%",
                positive: true,
              },
              {
                id: "k3",
                label: "Conversion Rate",
                value: "4.9%",
                delta: "+0.7%",
                positive: true,
              },
              {
                id: "k4",
                label: "Median Latency",
                value: "42 ms",
                delta: "-12%",
                positive: true,
              },
            ],
      };

    case "chart":
      return {
        id: `blk-chart-${Date.now()}`,
        type: "chart",
        title: isFinance
          ? "6-Month Portfolio Trajectory"
          : `${topic} Monthly Revenue Growth`,
        subtitle: "Interactive hover values across recent periods",
        unitPrefix: isFinance || !isOffsite ? "$" : "€",
        points: [
          { label: "Jul", value: 44 },
          { label: "Aug", value: 52 },
          { label: "Sep", value: 49 },
          { label: "Oct", value: 66 },
          { label: "Nov", value: 74 },
          { label: "Dec", value: 84 },
        ],
      };

    case "data_table":
      return {
        id: `blk-table-${Date.now()}`,
        type: "data_table",
        title: isFinance
          ? "Recent Ledger Activity"
          : isCommerce
            ? "Recent Customer Orders"
            : "Active Customers & Workspaces",
        columns: isFinance
          ? ["Account", "Entity", "Allocation", "Status"]
          : ["Workspace", "Plan", "Seats / Spend", "Status"],
        rows: isFinance
          ? [
              {
                id: "r1",
                cells: ["Operating Cash", "NL Entity", "$64,400", "Verified"],
                status: "active",
                statusLabel: "Settled",
              },
              {
                id: "r2",
                cells: ["Reserve Account", "DE Entity", "$42,100", "Liquid"],
                status: "active",
                statusLabel: "Active",
              },
              {
                id: "r3",
                cells: ["Capital Projects", "UK Entity", "$28,920", "Rebalancing"],
                status: "pending",
                statusLabel: "Pending",
              },
              {
                id: "r4",
                cells: ["Intercompany Transfer", "Group Treasury", "$13,500", "Review"],
                status: "risk",
                statusLabel: "Watch",
              },
            ]
          : [
              {
                id: "r1",
                cells: ["Northstar Labs", "Scale", "64 · $2,688/mo", "Healthy"],
                status: "active",
                statusLabel: "Active",
              },
              {
                id: "r2",
                cells: ["Kestrel Robotics", "Growth", "38 · $988/mo", "Healthy"],
                status: "active",
                statusLabel: "Active",
              },
              {
                id: "r3",
                cells: ["Studio Vermeer", "Growth", "18 · $468/mo", "Onboarding"],
                status: "pending",
                statusLabel: "Trial",
              },
              {
                id: "r4",
                cells: ["Fjord Logistics", "Starter", "12 · $168/mo", "Over Quota"],
                status: "risk",
                statusLabel: "At Limit",
              },
            ],
      };

    case "controls_bar":
      return {
        id: `blk-ctrl-${Date.now()}`,
        type: "controls_bar",
        title: isOffsite ? "Budget Cap Filter" : "Live Budget & Option Filter",
        sliderLabel: isOffsite ? "Max Budget Cap" : "Max Price Ceiling",
        sliderMin: 2500,
        sliderMax: 8000,
        sliderStep: 100,
        sliderValue: 4800,
        sliderUnitPrefix: "€",
        toggleLabel: isOffsite ? "Direct Rail Only" : "In Stock Only",
        toggleActive: false,
      };

    case "card_grid":
      return {
        id: `blk-cards-${Date.now()}`,
        type: "card_grid",
        title: isOffsite
          ? "Shortlisted Offsite Venues"
          : isCommerce
            ? "Featured Selections"
            : `Core ${topic} Capabilities`,
        columns: 3,
        cards: isOffsite
          ? [
              {
                id: "c1",
                badge: "Direct Rail",
                title: "Utrecht Canal Loft",
                description: "Central walkable venue with 10/10 fiber & workshop breakout rooms.",
                metric: "€4,050 total",
                footer: "Utrecht, NL",
              },
              {
                id: "c2",
                badge: "Direct Rail",
                title: "Munich Werksviertel",
                description: "Modern studio space next to Ostbahnhof with dedicated catering.",
                metric: "€4,400 total",
                footer: "Munich, DE",
              },
              {
                id: "c3",
                badge: "Flight",
                title: "Lisbon Rooftop Studio",
                description: "Sunny terrace loft overlooking the river with full AV kit.",
                metric: "€5,450 total",
                footer: "Lisbon, PT",
              },
            ]
          : [
              {
                id: "c1",
                badge: "Speed",
                title: "Instant Workspace Sync",
                description: "Sub-50ms updates across tabs, teams, and shared environments.",
                metric: "42ms avg",
              },
              {
                id: "c2",
                badge: "Design",
                title: "Themeable Primitives",
                description: "Switch smoothly between Fluent, Material, and minimal Radix styling.",
                metric: "3 substrates",
              },
              {
                id: "c3",
                badge: "Trust",
                title: "Governed Execution",
                description: "Every mutating action is verified under the hood by AXR + RPAS.",
                metric: "Zero leaks",
              },
            ],
      };

    case "pricing_tiers":
      return {
        id: `blk-pricing-${Date.now()}`,
        type: "pricing_tiers",
        title: "Simple, Transparent Team Pricing",
        seatCount: 40,
        annualBilling: true,
        tiers: [
          {
            id: "p1",
            name: "Starter",
            monthlyPerSeatEur: 14,
            description: "For small teams exploring rapid prototyping.",
            features: ["Up to 10 projects", "Community components", "Email support"],
          },
          {
            id: "p2",
            name: "Growth",
            monthlyPerSeatEur: 26,
            description: "For product teams shipping collaborative workflows.",
            features: ["Unlimited projects", "Shared design tokens", "Priority support + SSO"],
            highlighted: true,
          },
          {
            id: "p3",
            name: "Enterprise",
            monthlyPerSeatEur: 44,
            description: "Custom controls, audit trails, and dedicated SLA.",
            features: ["Custom SAML / OIDC", "Audit evidence logs", "Dedicated engineer"],
          },
        ],
      };

    case "kanban":
      return {
        id: `blk-kanban-${Date.now()}`,
        type: "kanban",
        title: `${topic} Workflow Board`,
        columns: [
          {
            id: "todo",
            label: "Queued",
            cards: [
              { id: "kb1", title: "Audit onboarding flow copy", tag: "UX" },
              { id: "kb2", title: "Add CSV export button", tag: "Feature" },
            ],
          },
          {
            id: "doing",
            label: "In Progress",
            cards: [
              { id: "kb3", title: "Responsive chart tooltip tuning", tag: "Design" },
            ],
          },
          {
            id: "done",
            label: "Shipped",
            cards: [
              { id: "kb4", title: "Dark theme surface tokens", tag: "Core" },
            ],
          },
        ],
      };

    case "form_card":
      return {
        id: `blk-form-${Date.now()}`,
        type: "form_card",
        title: isRsvp
          ? "Reserve Your Workshop Spot"
          : isSettings
            ? "Workspace Preferences"
            : "Request Access / Contact Team",
        subtitle: isRsvp
          ? "Pick your preferred session track and dietary notes."
          : isSettings
            ? "Manage notifications and workspace defaults."
            : "Tell us about your team and we'll follow up shortly.",
        submitLabel: isRsvp
          ? "Confirm RSVP"
          : isSettings
            ? "Save Preferences"
            : "Submit Request",
        fields: isRsvp
          ? [
              {
                id: "f_name",
                label: "Full Name",
                kind: "text",
                placeholder: "Alex Rivera",
                value: "",
              },
              {
                id: "f_track",
                label: "Workshop Track",
                kind: "select",
                options: [
                  "Morning: Rapid UI Prototyping",
                  "Afternoon: Composable Design Systems",
                ],
                value: "Morning: Rapid UI Prototyping",
              },
              {
                id: "f_remote",
                label: "Join via Remote Livestream",
                kind: "toggle",
                value: "false",
              },
            ]
          : isSettings
            ? [
                {
                  id: "f_ws",
                  label: "Workspace Display Name",
                  kind: "text",
                  placeholder: "Design Ops EU",
                  value: "Design Ops EU",
                },
                {
                  id: "f_digest",
                  label: "Notification Cadence",
                  kind: "select",
                  options: ["Real-time Alerts", "Daily Digest", "Weekly Summary"],
                  value: "Daily Digest",
                },
                {
                  id: "f_telemetry",
                  label: "Show AXR Governance Badge in Preview",
                  kind: "toggle",
                  value: "true",
                },
              ]
            : [
                {
                  id: "f_email",
                  label: "Work Email",
                  kind: "email",
                  placeholder: "alex@company.com",
                  value: "",
                },
                {
                  id: "f_team",
                  label: "Team Size",
                  kind: "select",
                  options: ["1–10 seats", "11–50 seats", "50+ seats"],
                  value: "11–50 seats",
                },
              ],
      };

    case "checklist":
      return {
        id: `blk-check-${Date.now()}`,
        type: "checklist",
        title: `${topic} Checklist`,
        filter: "all",
        items: [
          { id: "ch1", text: "Finalize layout hierarchy & spacing", tag: "Design", done: true },
          { id: "ch2", text: "Verify responsive mobile breakpoints", tag: "QA", done: false },
          { id: "ch3", text: "Publish live preview for review", tag: "Launch", done: false },
        ],
      };

    case "faq":
      return {
        id: `blk-faq-${Date.now()}`,
        type: "faq",
        title: "Frequently Asked Questions",
        items: [
          {
            id: "fq1",
            question: "Can I switch component libraries after generating a UI?",
            answer:
              "Yes. Use the Fluent, MUI, and Radix buttons in the preview toolbar to switch themes seamlessly without losing your form state or data.",
          },
          {
            id: "fq2",
            question: "How is user input protected if I embed this studio?",
            answer:
              "Every generated specification passes schema checks, script sanitization, and AXR + RPAS boundary verification under the hood before rendering.",
          },
          {
            id: "fq3",
            question: "Can I refine sections iteratively in conversation?",
            answer:
              "Yes—ask to add KPIs, charts, FAQ accordions, pricing sliders, or remove sections and the right preview updates in place across versions v1, v2, v3.",
          },
        ],
      };

    case "callout":
      return {
        id: `blk-callout-${Date.now()}`,
        type: "callout",
        tone: "info",
        title: `${topic} Notice`,
        body: "Live interactive preview generated declaratively from validated UI blocks.",
      };
  }
}

function buildLookBookPreset(
  kind: "intranet" | "helpdesk" | "onboarding"
): ComposedPageSpec {
  const ts = Date.now();
  if (kind === "intranet") {
    return {
      pageId: `page-spfx-intranet-${ts}`,
      title: "Contoso Organization Home",
      routeSlug: "sharepoint/intranet-home",
      archetypeLabel: "SharePoint Look Book · Organization Home",
      layoutMode: "sharepoint_two_third",
      blocks: [
        {
          id: `blk-callout-lb-${ts}`,
          type: "callout",
          tone: "info",
          title: "Global Application Customizer: Q4 All-Hands & Security Readiness",
          body: "Leadership stream starts Thursday at 14:00 CET. Review updated Microsoft 365 Copilot sharing policies before the session.",
        },
        {
          id: `blk-hero-lb-${ts}`,
          type: "hero",
          eyebrow: "SharePoint Look Book · Intranet Home",
          headline: "Welcome to Contoso Digital Workplace",
          subheadline:
            "Unified company newsroom, department quick links, leadership updates, and shared enterprise resources designed for Microsoft 365.",
          primaryCta: "Open Department Hub",
          secondaryCta: "Browse Policy Library",
          highlights: [
            { label: "Site Scope", value: "Org-Wide Communication" },
            { label: "Audience", value: "Global · EN / NL / DE" },
            { label: "Reflow Target", value: "320px – Full Width" },
          ],
        },
        {
          id: `blk-cards-lb-${ts}`,
          type: "card_grid",
          title: "Department Hubs & Quick Links",
          columns: 3,
          cards: [
            {
              id: "hub-hr",
              badge: "Quick Link",
              title: "People & Benefits Hub",
              description: "Leave requests, travel policies, and global holidays calendar.",
              metric: "1,420 monthly visits",
              footer: "HR Hub",
            },
            {
              id: "hub-eng",
              badge: "Architecture",
              title: "Engineering & Platform Docs",
              description: "RFCs, AXR governance contracts, and release runbooks.",
              metric: "42 active ADRs",
              footer: "Tech Hub",
            },
            {
              id: "hub-brand",
              badge: "Brand Central",
              title: "Brand & Creative Assets",
              description: "Approved Logos, Fluent UI tokens, and slide templates.",
              metric: "v2026.4",
              footer: "Comms",
            },
          ],
        },
        {
          id: `blk-table-lb-${ts}`,
          type: "data_table",
          title: "Curated Company Resources",
          columns: ["Document / Site", "Owner", "Audience", "Status"],
          rows: [
            {
              id: "doc-1",
              cells: ["M365 Copilot Acceptable Use", "InfoSec Team", "All Staff", "Published"],
              status: "active",
              statusLabel: "Published",
            },
            {
              id: "doc-2",
              cells: ["Q1 Hybrid Travel Guidelines", "People Ops", "EMEA & US", "Updated"],
              status: "active",
              statusLabel: "Updated",
            },
            {
              id: "doc-3",
              cells: ["Vendor Access Renewal Review", "Procurement", "Budget Owners", "Review"],
              status: "pending",
              statusLabel: "Due Soon",
            },
            {
              id: "doc-4",
              cells: ["Legacy Intranet Redirect List", "IT Comms", "Site Admins", "Action"],
              status: "risk",
              statusLabel: "Expiring",
            },
          ],
        },
        {
          id: `blk-kpi-lb-${ts}`,
          type: "kpi_grid",
          title: "Compact Sidebar Telemetry (1/3 Col)",
          items: [
            {
              id: "lb-k1",
              label: "Monthly Active Readers",
              value: "3,890",
              delta: "+9.4%",
              positive: true,
            },
            {
              id: "lb-k2",
              label: "Connected Hub Sites",
              value: "18",
              delta: "+2",
              positive: true,
            },
          ],
        },
      ],
    };
  }

  if (kind === "helpdesk") {
    return {
      pageId: `page-spfx-helpdesk-${ts}`,
      title: "IT Help Desk Portal",
      routeSlug: "sharepoint/it-help-desk",
      archetypeLabel: "SharePoint Look Book · IT Help Desk",
      layoutMode: "sharepoint_two_third",
      blocks: [
        {
          id: `blk-callout-hd-${ts}`,
          type: "callout",
          tone: "success",
          title: "Service Health: All Core M365 & VPN Services Operational",
          body: "Scheduled EU-West VPN gateway maintenance completes Sunday 02:00–03:00 CET with zero downtime expected.",
        },
        {
          id: `blk-kpi-hd-${ts}`,
          type: "kpi_grid",
          title: "Service Desk SLA Metrics",
          items: [
            { id: "hd-k1", label: "Open Incidents", value: "28", delta: "-6", positive: true },
            { id: "hd-k2", label: "Median First Response", value: "11m", delta: "-18%", positive: true },
            { id: "hd-k3", label: "Self-Service Resolved", value: "64%", delta: "+9%", positive: true },
            { id: "hd-k4", label: "Priority Escalations", value: "2", delta: "Watch", positive: false },
          ],
        },
        {
          id: `blk-table-hd-${ts}`,
          type: "data_table",
          title: "Active Support Ticket Queue",
          columns: ["Ticket", "Summary", "Assigned Queue", "Status"],
          rows: [
            {
              id: "inc-1",
              cells: ["INC-4102", "Entra MFA Passkey Enrollment", "Identity L1", "Active"],
              status: "active",
              statusLabel: "Resolved",
            },
            {
              id: "inc-2",
              cells: ["INC-4108", "VPN Split-Tunnel DNS Fix", "Network Ops", "In Progress"],
              status: "pending",
              statusLabel: "Assigned",
            },
            {
              id: "inc-3",
              cells: ["INC-4114", "M365 Copilot USL Provisioning", "License Desk", "Waiting"],
              status: "pending",
              statusLabel: "Pending",
            },
            {
              id: "inc-4",
              cells: ["INC-4119", "Expiring App Gateway TLS Cert", "SecOps", "Urgent"],
              status: "risk",
              statusLabel: "Escalated",
            },
          ],
        },
        {
          id: `blk-form-hd-${ts}`,
          type: "form_card",
          title: "Report an IT Issue",
          subtitle: "SPFx Form Customizer · Logged directly to Service Desk.",
          submitLabel: "Submit Support Ticket",
          fields: [
            {
              id: "hd_summary",
              label: "Issue Summary",
              kind: "text",
              placeholder: "e.g., Unable to connect to EU-West VPN",
              value: "",
            },
            {
              id: "hd_cat",
              label: "Support Category",
              kind: "select",
              options: [
                "Access & M365 Copilot License",
                "Network & VPN",
                "Hardware & Workstation",
                "Software Packaging",
              ],
              value: "Access & M365 Copilot License",
            },
            {
              id: "hd_urgent",
              label: "Flag as Blocking Production",
              kind: "toggle",
              value: "false",
            },
          ],
        },
        {
          id: `blk-faq-hd-${ts}`,
          type: "faq",
          title: "IT Self-Service Knowledge Base",
          items: [
            {
              id: "hd-f1",
              question: "How do I request a Microsoft 365 Copilot add-on license?",
              answer:
                "Select 'Access & M365 Copilot License' in the ticket form; manager approval completes via automated Entra entitlement within 2 hours.",
            },
            {
              id: "hd-f2",
              question: "What is the workstation replacement SLA?",
              answer:
                "Priority hardware swaps ship same-day in Amsterdam/Munich/London hubs or within 48 hours for remote employees.",
            },
          ],
        },
      ],
    };
  }

  return {
    pageId: `page-spfx-onboard-${ts}`,
    title: "New Hire Onboarding Hub",
    routeSlug: "sharepoint/onboarding",
    archetypeLabel: "SharePoint Look Book · Employee Onboarding",
    layoutMode: "sharepoint_two_third",
    blocks: [
      {
        id: `blk-hero-ob-${ts}`,
        type: "hero",
        eyebrow: "SharePoint Look Book · New Employee Onboarding",
        headline: "Welcome Aboard — Your First 30 Days",
        subheadline:
          "Guided Day-1 workstation setup, onboarding buddy intros, security essentials, and department hubs in one SharePoint portal.",
        primaryCta: "Message Your Buddy",
        secondaryCta: "Download Starter Guide",
        highlights: [
          { label: "Onboarding Buddy", value: "Sara Kim" },
          { label: "Target Checklists", value: "Week 1 Core" },
          { label: "Office / Remote", value: "Hybrid · EU" },
        ],
      },
      {
        id: `blk-chk-ob-${ts}`,
        type: "checklist",
        title: "Day-1 to Week-2 Onboarding Tasks",
        filter: "all",
        items: [
          {
            id: "ob-1",
            text: "Activate Entra ID passkey & laptop encryption",
            tag: "IT Setup",
            done: true,
          },
          {
            id: "ob-2",
            text: "Complete Privacy & Copilot Security essentials",
            tag: "Compliance",
            done: false,
          },
          {
            id: "ob-3",
            text: "Join 30-min team architecture walkthrough",
            tag: "Engineering",
            done: false,
          },
          {
            id: "ob-4",
            text: "Configure Git repo & local dev environment",
            tag: "Workspace",
            done: false,
          },
        ],
      },
      {
        id: `blk-cards-ob-${ts}`,
        type: "card_grid",
        title: "Essential New-Hire Resources",
        columns: 2,
        cards: [
          {
            id: "ob-c1",
            badge: "Peer Guide",
            title: "Engineering Playbook",
            description: "Coding conventions, PR review etiquette, and CI workflows.",
            metric: "15 min read",
          },
          {
            id: "ob-c2",
            badge: "People Ops",
            title: "Benefits & Hybrid Expense Guide",
            description: "Home-office stipend, commuter card, and annual learning budget.",
            metric: "€1,200/yr learning",
          },
        ],
      },
      {
        id: `blk-form-ob-${ts}`,
        type: "form_card",
        title: "Customize Your Onboarding Plan",
        subtitle: "1/3 Column Sidebar · Updates welcome coordinator.",
        submitLabel: "Save Onboarding Plan",
        fields: [
          {
            id: "ob_kit",
            label: "Preferred Workstation Profile",
            kind: "select",
            options: [
              "MacBook Pro 16 (Engineering)",
              "Windows ThinkPad (Enterprise)",
              "Compact Hybrid Travel Kit",
            ],
            value: "Windows ThinkPad (Enterprise)",
          },
          {
            id: "ob_city",
            label: "Primary Hub / Timezone",
            kind: "text",
            placeholder: "e.g., Amsterdam (CET)",
            value: "Amsterdam (CET)",
          },
          {
            id: "ob_session",
            label: "Book Live Copilot Workspace Tour",
            kind: "toggle",
            value: "true",
          },
        ],
      },
    ],
  };
}

function buildFinancePreset(
  kind: "ledger" | "reconciliations" | "cash_flow" | "forecast" | "budget"
): ComposedPageSpec {
  const ts = Date.now();

  if (kind === "ledger") {
    return {
      pageId: `page-fin-ledger-${ts}`,
      title: "General Ledger & Trial Balance",
      routeSlug: "finance/general-ledger",
      archetypeLabel: "Finance Dashboard · General Ledger",
      ...getLayoutForAppType("finance_ledger"),
      blocks: [
        {
          id: `blk-callout-gl-${ts}`,
          type: "callout",
          tone: "success",
          title: "Q4 Period Close: Trial Balance In Balance ($0.00 Variance)",
          body: "All posted sub-ledger batches reconciled against the general ledger. 3 manual accrual entries await controller review.",
        },
        {
          id: `blk-kpi-gl-${ts}`,
          type: "kpi_grid",
          title: "General Ledger Summary",
          items: [
            { id: "gl-k1", label: "Total Debits (YTD)", value: "$14.82M", delta: "+9.4%", positive: true },
            { id: "gl-k2", label: "Total Credits (YTD)", value: "$14.82M", delta: "+9.4%", positive: true },
            { id: "gl-k3", label: "Trial Balance Variance", value: "$0.00", delta: "Balanced", positive: true },
            { id: "gl-k4", label: "Unposted Journal Entries", value: "3", delta: "-5 vs last mo", positive: true },
          ],
        },
        {
          id: `blk-table-gl-${ts}`,
          type: "data_table",
          title: "Recent General Ledger Journal Entries",
          columns: ["Account", "Journal Description", "Debit / Credit", "Status"],
          rows: [
            {
              id: "gl-r1",
              cells: ["1010 · Cash & Equivalents", "Enterprise AR Batch #4821", "DR $284,500", "Posted"],
              status: "active",
              statusLabel: "Posted",
            },
            {
              id: "gl-r2",
              cells: ["4010 · SaaS Subscription Rev", "Monthly Deferred Rev Recognition", "CR $612,000", "Posted"],
              status: "active",
              statusLabel: "Posted",
            },
            {
              id: "gl-r3",
              cells: ["2100 · Accrued Liabilities", "Q4 Cloud Hosting Accrual", "CR $48,900", "Review"],
              status: "pending",
              statusLabel: "Pending Approval",
            },
            {
              id: "gl-r4",
              cells: ["6420 · FX Revaluation", "EUR/USD Month-End Adjustment", "DR $14,250", "Flagged"],
              status: "risk",
              statusLabel: "Exception",
            },
          ],
        },
        {
          id: `blk-chart-gl-${ts}`,
          type: "chart",
          title: "Monthly Ledger Posting Volume ($K)",
          subtitle: "Aggregated journal volume across operating entities",
          unitPrefix: "$",
          points: [
            { label: "Jul", value: 1850 },
            { label: "Aug", value: 2040 },
            { label: "Sep", value: 2310 },
            { label: "Oct", value: 2190 },
            { label: "Nov", value: 2540 },
            { label: "Dec", value: 2890 },
          ],
        },
      ],
    };
  }

  if (kind === "reconciliations") {
    return {
      pageId: `page-fin-recon-${ts}`,
      title: "Account Reconciliations Workspace",
      routeSlug: "finance/reconciliations",
      archetypeLabel: "Finance Dashboard · Account Reconciliations",
      ...getLayoutForAppType("finance_reconciliations"),
      blocks: [
        {
          id: `blk-callout-rc-${ts}`,
          type: "callout",
          tone: "warning",
          title: "Month-End Close Window: 2 Open Reconciliation Exceptions",
          body: "Automated bank and sub-ledger matching completed at 97.8%. Resolve remaining timing and FX variances before close cutoff.",
        },
        {
          id: `blk-kpi-rc-${ts}`,
          type: "kpi_grid",
          title: "Reconciliation Health",
          items: [
            { id: "rc-k1", label: "Accounts Reconciled", value: "42 / 44", delta: "95.5%", positive: true },
            { id: "rc-k2", label: "Auto-Match Rate", value: "97.8%", delta: "+1.4%", positive: true },
            { id: "rc-k3", label: "Open Exceptions", value: "2", delta: "-4 vs prior mo", positive: true },
            { id: "rc-k4", label: "Net Unreconciled Variance", value: "$6,420", delta: "Watch", positive: false },
          ],
        },
        {
          id: `blk-table-rc-${ts}`,
          type: "data_table",
          title: "Bank & Sub-Ledger Reconciliation Queue",
          columns: ["Account", "Book vs. Statement", "Variance", "Status"],
          rows: [
            {
              id: "rc-r1",
              cells: ["Operating Checking (USD)", "$4,120,400 / $4,120,400", "$0.00", "Matched"],
              status: "active",
              statusLabel: "Reconciled",
            },
            {
              id: "rc-r2",
              cells: ["Accounts Payable Sub-Ledger", "$388,150 / $388,150", "$0.00", "Matched"],
              status: "active",
              statusLabel: "Reconciled",
            },
            {
              id: "rc-r3",
              cells: ["Stripe Merchant Clearing", "$194,820 / $190,100", "$4,720", "In Transit"],
              status: "pending",
              statusLabel: "Timing Diff",
            },
            {
              id: "rc-r4",
              cells: ["Intercompany FX Clearing (EU)", "$82,300 / $80,600", "$1,700", "Escalated"],
              status: "risk",
              statusLabel: "Exception",
            },
          ],
        },
        {
          id: `blk-chk-rc-${ts}`,
          type: "checklist",
          title: "Close & Reconciliation Sign-Off Checklist",
          filter: "all",
          items: [
            { id: "rc-c1", text: "Import final bank statements & lock feed cutoffs", tag: "Treasury", done: true },
            { id: "rc-c2", text: "Clear Stripe T+2 settlement timing variance ($4,720)", tag: "AR", done: false },
            { id: "rc-c3", text: "Post intercompany EUR/USD FX adjustment & obtain controller sign-off", tag: "Close", done: false },
          ],
        },
      ],
    };
  }

  if (kind === "cash_flow") {
    return {
      pageId: `page-fin-cashflow-${ts}`,
      title: "Cash Flow & Liquidity Dashboard",
      routeSlug: "finance/cash-flow",
      archetypeLabel: "Finance Dashboard · Cash Flow & Treasury",
      ...getLayoutForAppType("finance_cash_flow"),
      blocks: [
        {
          id: `blk-kpi-cf-${ts}`,
          type: "kpi_grid",
          title: "Liquidity & Cash Position",
          items: [
            { id: "cf-k1", label: "Ending Cash Balance", value: "$6.84M", delta: "+$310K MoM", positive: true },
            { id: "cf-k2", label: "Operating Cash Flow (30d)", value: "+$412K", delta: "+14.8%", positive: true },
            { id: "cf-k3", label: "Monthly Net Cash Flow", value: "+$310K", delta: "Cash Positive", positive: true },
            { id: "cf-k4", label: "Cash Runway", value: "26 mos", delta: "+3 mos", positive: true },
          ],
        },
        {
          id: `blk-chart-cf-${ts}`,
          type: "chart",
          title: "6-Month Net Operating Cash Flow ($K)",
          subtitle: "Monthly cash inflows net of operating disbursements",
          unitPrefix: "$",
          points: [
            { label: "Jul", value: 180 },
            { label: "Aug", value: 225 },
            { label: "Sep", value: 195 },
            { label: "Oct", value: 290 },
            { label: "Nov", value: 345 },
            { label: "Dec", value: 412 },
          ],
        },
        {
          id: `blk-table-cf-${ts}`,
          type: "data_table",
          title: "30-Day Cash Inflows & Outflows",
          columns: ["Cash Flow Line", "Category", "30d Amount", "Status"],
          rows: [
            {
              id: "cf-r1",
              cells: ["Enterprise Customer Collections", "Operating Inflow", "+$1,140,000", "Settled"],
              status: "active",
              statusLabel: "Inflow",
            },
            {
              id: "cf-r2",
              cells: ["Global Payroll & Benefits", "Operating Outflow", "-$548,000", "Scheduled"],
              status: "active",
              statusLabel: "Cleared",
            },
            {
              id: "cf-r3",
              cells: ["Cloud & SaaS Vendor AP", "Operating Outflow", "-$180,000", "Due Net-15"],
              status: "pending",
              statusLabel: "Scheduled",
            },
            {
              id: "cf-r4",
              cells: ["EU VAT Quarterly Remittance", "Tax Outflow", "-$102,000", "Upcoming"],
              status: "risk",
              statusLabel: "Due in 5d",
            },
          ],
        },
        {
          id: `blk-callout-cf-${ts}`,
          type: "callout",
          tone: "info",
          title: "Treasury Reserve Policy: Compliant",
          body: "Liquid cash reserves exceed the 18-month board minimum threshold. $2.5M is allocated to 90-day T-bills yielding 4.65% APY.",
        },
      ],
    };
  }

  if (kind === "forecast") {
    return {
      pageId: `page-fin-forecast-${ts}`,
      title: "Financial Forecast & FP&A Model",
      routeSlug: "finance/forecast",
      archetypeLabel: "Finance Dashboard · Financial Forecast",
      ...getLayoutForAppType("finance_forecast"),
      blocks: [
        {
          id: `blk-kpi-fc-${ts}`,
          type: "kpi_grid",
          title: "FY Rolling Forecast Highlights",
          items: [
            { id: "fc-k1", label: "Projected FY Revenue", value: "$12.6M", delta: "+8.2% vs Plan", positive: true },
            { id: "fc-k2", label: "Forecast Accuracy (Q3)", value: "96.4%", delta: "+1.9%", positive: true },
            { id: "fc-k3", label: "Projected Gross Margin", value: "78.5%", delta: "+1.2 pts", positive: true },
            { id: "fc-k4", label: "Projected Q4 Ending Cash", value: "$7.9M", delta: "+$620K", positive: true },
          ],
        },
        {
          id: `blk-chart-fc-${ts}`,
          type: "chart",
          title: "6-Month Rolling Revenue Forecast ($K)",
          subtitle: "Base-case projection incorporating pipeline conversion & churn",
          unitPrefix: "$",
          points: [
            { label: "Jan", value: 940 },
            { label: "Feb", value: 995 },
            { label: "Mar", value: 1060 },
            { label: "Apr", value: 1125 },
            { label: "May", value: 1190 },
            { label: "Jun", value: 1280 },
          ],
        },
        {
          id: `blk-cards-fc-${ts}`,
          type: "card_grid",
          title: "FP&A Forecast Scenarios",
          columns: 3,
          cards: [
            {
              id: "fc-s1",
              badge: "Recommended",
              title: "Base Case",
              description: "112% NRR with steady enterprise close rates and planned Q2 hiring.",
              metric: "$12.6M FY Rev",
              footer: "78.5% GM",
            },
            {
              id: "fc-s2",
              badge: "Upside",
              title: "Accelerated Growth",
              description: "120% NRR driven by EMEA expansion and Copilot add-on attach rate.",
              metric: "$14.1M FY Rev",
              footer: "80.2% GM",
            },
            {
              id: "fc-s3",
              badge: "Stress Test",
              title: "Conservative Downside",
              description: "Extended 90-day enterprise sales cycles with discretionary spend freeze.",
              metric: "$11.0M FY Rev",
              footer: "24m Runway",
            },
          ],
        },
        {
          id: `blk-table-fc-${ts}`,
          type: "data_table",
          title: "Department Forecast vs. Annual Plan",
          columns: ["Cost Center", "Annual Plan", "Latest Forecast", "Status"],
          rows: [
            {
              id: "fc-r1",
              cells: ["Enterprise Sales", "$3,200,000", "$3,480,000 (+8.8%)", "Ahead"],
              status: "active",
              statusLabel: "On Track",
            },
            {
              id: "fc-r2",
              cells: ["R&D & Platform", "$4,100,000", "$4,050,000 (-1.2%)", "Under Plan"],
              status: "active",
              statusLabel: "Favorable",
            },
            {
              id: "fc-r3",
              cells: ["Cloud Infrastructure", "$840,000", "$915,000 (+8.9%)", "Watch"],
              status: "pending",
              statusLabel: "Re-forecast",
            },
            {
              id: "fc-r4",
              cells: ["G&A & Compliance", "$1,150,000", "$1,260,000 (+9.6%)", "Audit Fee"],
              status: "risk",
              statusLabel: "Over Plan",
            },
          ],
        },
      ],
    };
  }

  return {
    pageId: `page-fin-budget-${ts}`,
    title: "Budget vs. Actuals Dashboard",
    routeSlug: "finance/budget",
    archetypeLabel: "Finance Dashboard · Budget vs. Actuals",
    ...getLayoutForAppType("finance_budget"),
    blocks: [
      {
        id: `blk-kpi-bg-${ts}`,
        type: "kpi_grid",
        title: "FY Operating Budget Utilization",
        items: [
          { id: "bg-k1", label: "Annual Operating Budget", value: "$9.60M", delta: "FY26 Approved", positive: true },
          { id: "bg-k2", label: "YTD Actual Spend", value: "$7.14M", delta: "74.4% Used", positive: true },
          { id: "bg-k3", label: "Remaining Allocation", value: "$2.46M", delta: "25.6% Left", positive: true },
          { id: "bg-k4", label: "Departments Over Cap", value: "1 / 4", delta: "Cloud +6.8%", positive: false },
        ],
      },
      {
        id: `blk-ctrl-bg-${ts}`,
        type: "controls_bar",
        title: "Department Budget Cap & Variance Filter",
        sliderLabel: "Max Department Spend Cap",
        sliderMin: 500,
        sliderMax: 4500,
        sliderStep: 100,
        sliderValue: 3200,
        sliderUnitPrefix: "$",
        toggleLabel: "Over-Budget Departments Only",
        toggleActive: false,
      },
      {
        id: `blk-chart-bg-${ts}`,
        type: "chart",
        title: "Monthly Actual Spend ($K)",
        subtitle: "Consolidated departmental spend against monthly budget pacing",
        unitPrefix: "$",
        points: [
          { label: "Jul", value: 760 },
          { label: "Aug", value: 790 },
          { label: "Sep", value: 815 },
          { label: "Oct", value: 840 },
          { label: "Nov", value: 865 },
          { label: "Dec", value: 890 },
        ],
      },
      {
        id: `blk-table-bg-${ts}`,
        type: "data_table",
        title: "Department Budget vs. Actuals",
        columns: ["Department", "Annual Budget", "YTD Actual / Variance", "Status"],
        rows: [
          {
            id: "bg-r1",
            cells: ["Engineering & Product", "$3,800,000", "$2,790,000 (-2.1%)", "Under Budget"],
            status: "active",
            statusLabel: "On Budget",
          },
          {
            id: "bg-r2",
            cells: ["Sales & Marketing", "$2,900,000", "$2,140,000 (-1.4%)", "On Pacing"],
            status: "active",
            statusLabel: "On Budget",
          },
          {
            id: "bg-r3",
            cells: ["Finance, Legal & Ops", "$1,600,000", "$1,190,000 (+0.6%)", "Near Cap"],
            status: "pending",
            statusLabel: "Watch",
          },
          {
            id: "bg-r4",
            cells: ["Cloud & AI Compute", "$1,300,000", "$1,020,000 (+6.8%)", "Exceeds Plan"],
            status: "risk",
            statusLabel: "Over Budget",
          },
        ],
      },
    ],
  };
}

function buildBusinessDomainPreset(
  kind: "project_management" | "hr" | "payroll" | "marketing" | "sales"
): ComposedPageSpec {
  const ts = Date.now();

  if (kind === "project_management") {
    return {
      pageId: `page-pm-portfolio-${ts}`,
      title: "Project Management & Delivery Hub",
      routeSlug: "project-management/portfolio",
      archetypeLabel: "Project Management Dashboard · Delivery & Milestones",
      ...getLayoutForAppType("project_management"),
      blocks: [
        {
          id: `blk-kpi-pm-${ts}`,
          type: "kpi_grid",
          title: "Portfolio Delivery Metrics",
          items: [
            { id: "pm-k1", label: "Active Projects", value: "14", delta: "+2 this quarter", positive: true },
            { id: "pm-k2", label: "On-Time Delivery", value: "88.5%", delta: "+4.1%", positive: true },
            { id: "pm-k3", label: "Milestones Due (7d)", value: "6", delta: "2 at risk", positive: false },
            { id: "pm-k4", label: "Resource Utilization", value: "82%", delta: "Optimal band", positive: true },
          ],
        },
        {
          id: `blk-kanban-pm-${ts}`,
          type: "kanban",
          title: "Cross-Team Delivery Board",
          columns: [
            {
              id: "pm-planned",
              label: "Planned",
              cards: [
                { id: "pm-c1", title: "Q1 ERP Connector Migration", tag: "Platform" },
                { id: "pm-c2", title: "SOC2 Type II Evidence Automation", tag: "Compliance" },
              ],
            },
            {
              id: "pm-active",
              label: "In Delivery",
              cards: [
                { id: "pm-c3", title: "Customer Portal Redesign (Phase 2)", tag: "Design" },
                { id: "pm-c4", title: "EU Data Residency Rollout", tag: "Infra" },
              ],
            },
            {
              id: "pm-signoff",
              label: "Ready for Sign-Off",
              cards: [
                { id: "pm-c5", title: "SSO & SCIM Provisioning GA", tag: "Identity" },
              ],
            },
          ],
        },
        {
          id: `blk-table-pm-${ts}`,
          type: "data_table",
          title: "Active Project Portfolio & Milestones",
          columns: ["Project", "Delivery Lead", "Next Milestone / Completion", "Status"],
          rows: [
            {
              id: "pm-r1",
              cells: ["EU Data Residency Rollout", "Elena Rostova", "Jan 15 · 78% Complete", "On Track"],
              status: "active",
              statusLabel: "On Track",
            },
            {
              id: "pm-r2",
              cells: ["Customer Portal Redesign", "Marcus Vance", "Jan 22 · 64% Complete", "On Track"],
              status: "active",
              statusLabel: "On Track",
            },
            {
              id: "pm-r3",
              cells: ["ERP Connector Migration", "Priya Nair", "Feb 02 · 41% Complete", "Dependency"],
              status: "pending",
              statusLabel: "At Risk",
            },
            {
              id: "pm-r4",
              cells: ["Legacy Billing Sunset", "David Lind", "Dec 30 · 52% Complete", "Blocked"],
              status: "risk",
              statusLabel: "Delayed",
            },
          ],
        },
        {
          id: `blk-chk-pm-${ts}`,
          type: "checklist",
          title: "Milestone Gate & PMO Sign-Off Checklist",
          filter: "all",
          items: [
            { id: "pm-ch1", text: "Confirm Q1 resource capacity across platform squads", tag: "PMO", done: true },
            { id: "pm-ch2", text: "Unblock Legacy Billing Sunset vendor API dependency", tag: "Risk", done: false },
            { id: "pm-ch3", text: "Publish executive steering committee status deck", tag: "Comms", done: false },
          ],
        },
      ],
    };
  }

  if (kind === "hr") {
    return {
      pageId: `page-hr-people-${ts}`,
      title: "Human Resources & People Ops Dashboard",
      routeSlug: "hr/people-ops",
      archetypeLabel: "HR Dashboard · Workforce & Talent",
      ...getLayoutForAppType("hr"),
      blocks: [
        {
          id: `blk-kpi-hr-${ts}`,
          type: "kpi_grid",
          title: "Workforce & Talent Overview",
          items: [
            { id: "hr-k1", label: "Total Headcount", value: "428", delta: "+18 QoQ", positive: true },
            { id: "hr-k2", label: "Open Requisitions", value: "19", delta: "7 in final stage", positive: true },
            { id: "hr-k3", label: "Annualized Retention", value: "94.2%", delta: "+1.3%", positive: true },
            { id: "hr-k4", label: "Avg Time to Hire", value: "31 days", delta: "-4 days", positive: true },
          ],
        },
        {
          id: `blk-chart-hr-${ts}`,
          type: "chart",
          title: "6-Month Headcount Growth",
          subtitle: "Active full-time employees across global hubs",
          unitPrefix: "",
          points: [
            { label: "Jul", value: 392 },
            { label: "Aug", value: 398 },
            { label: "Sep", value: 405 },
            { label: "Oct", value: 412 },
            { label: "Nov", value: 421 },
            { label: "Dec", value: 428 },
          ],
        },
        {
          id: `blk-table-hr-${ts}`,
          type: "data_table",
          title: "Department Staffing & Hiring Pipeline",
          columns: ["Department", "Active Headcount", "Open Roles / Offer Stage", "Status"],
          rows: [
            {
              id: "hr-r1",
              cells: ["Engineering & Product", "186", "8 Open · 3 Offers Out", "Healthy"],
              status: "active",
              statusLabel: "On Plan",
            },
            {
              id: "hr-r2",
              cells: ["Sales & Customer Success", "112", "6 Open · 2 Offers Out", "Hiring"],
              status: "active",
              statusLabel: "On Plan",
            },
            {
              id: "hr-r3",
              cells: ["Security & Compliance", "24", "3 Open · Sourcing", "Priority"],
              status: "pending",
              statusLabel: "Sourcing",
            },
            {
              id: "hr-r4",
              cells: ["Data & AI Research", "32", "2 Open · 54d Open", "Slow Fill"],
              status: "risk",
              statusLabel: "Escalated",
            },
          ],
        },
        {
          id: `blk-callout-hr-${ts}`,
          type: "callout",
          tone: "info",
          title: "Q4 Performance Calibration & Engagement Survey",
          body: "92% of manager reviews are submitted. Final compensation calibration packets close Friday at 17:00 CET.",
        },
      ],
    };
  }

  if (kind === "payroll") {
    return {
      pageId: `page-payroll-ops-${ts}`,
      title: "Payroll Operations & Disbursement Dashboard",
      routeSlug: "payroll/operations",
      archetypeLabel: "Payroll Dashboard · Pay Runs & Tax Compliance",
      ...getLayoutForAppType("payroll"),
      blocks: [
        {
          id: `blk-callout-pr-${ts}`,
          type: "callout",
          tone: "warning",
          title: "Upcoming Pay Run Cutoff: Dec 26 · 1 Bank Detail Exception",
          body: "427 of 428 employee direct deposits validated cleanly. Resolve 1 pending IBAN verification before treasury release.",
        },
        {
          id: `blk-kpi-pr-${ts}`,
          type: "kpi_grid",
          title: "Current Pay Period Summary",
          items: [
            { id: "pr-k1", label: "Gross Payroll (Period)", value: "$1.84M", delta: "+2.4% vs prior", positive: true },
            { id: "pr-k2", label: "Net Disbursement", value: "$1.31M", delta: "Funded", positive: true },
            { id: "pr-k3", label: "Taxes & Benefits", value: "$530K", delta: "Auto-remit", positive: true },
            { id: "pr-k4", label: "Pay Run Accuracy", value: "99.8%", delta: "1 exception", positive: true },
          ],
        },
        {
          id: `blk-table-pr-${ts}`,
          type: "data_table",
          title: "Multi-Entity Pay Run Queue",
          columns: ["Entity / Pay Cycle", "Employees", "Gross / Net Total", "Status"],
          rows: [
            {
              id: "pr-r1",
              cells: ["US Corp · Semi-Monthly", "214", "$962,000 / $684,500", "Approved"],
              status: "active",
              statusLabel: "Ready",
            },
            {
              id: "pr-r2",
              cells: ["NL BV · Monthly", "118", "$498,000 / $352,200", "Approved"],
              status: "active",
              statusLabel: "Ready",
            },
            {
              id: "pr-r3",
              cells: ["DE GmbH · Monthly", "64", "$272,000 / $189,400", "Tax Check"],
              status: "pending",
              statusLabel: "In Review",
            },
            {
              id: "pr-r4",
              cells: ["UK Ltd · Off-Cycle Bonus", "32", "$108,000 / $83,900", "1 IBAN Flag"],
              status: "risk",
              statusLabel: "Action Needed",
            },
          ],
        },
        {
          id: `blk-chk-pr-${ts}`,
          type: "checklist",
          title: "Pre-Disbursement Payroll Controls Checklist",
          filter: "all",
          items: [
            { id: "pr-c1", text: "Reconcile approved overtime, commissions, and PTO adjustments", tag: "Controls", done: true },
            { id: "pr-c2", text: "Verify UK Ltd new-hire IBAN routing exception", tag: "Treasury", done: false },
            { id: "pr-c3", text: "Obtain dual CFO + Payroll Lead release sign-off", tag: "Approval", done: false },
          ],
        },
      ],
    };
  }

  if (kind === "marketing") {
    return {
      pageId: `page-mkt-campaigns-${ts}`,
      title: "Marketing Performance & Attribution Dashboard",
      routeSlug: "marketing/campaigns",
      archetypeLabel: "Marketing Dashboard · Campaigns & Demand Gen",
      ...getLayoutForAppType("marketing"),
      blocks: [
        {
          id: `blk-kpi-mk-${ts}`,
          type: "kpi_grid",
          title: "Demand Gen & Attribution KPIs",
          items: [
            { id: "mk-k1", label: "Marketing Qualified Leads", value: "1,480", delta: "+19.2%", positive: true },
            { id: "mk-k2", label: "Blended CAC", value: "$342", delta: "-8.5%", positive: true },
            { id: "mk-k3", label: "Campaign ROAS", value: "4.6x", delta: "+0.5x", positive: true },
            { id: "mk-k4", label: "Pipeline Influenced", value: "$3.92M", delta: "+22.4%", positive: true },
          ],
        },
        {
          id: `blk-chart-mk-${ts}`,
          type: "chart",
          title: "6-Month Qualified Lead Volume (MQLs)",
          subtitle: "Multi-touch attributed MQLs across paid, organic, and events",
          unitPrefix: "",
          points: [
            { label: "Jul", value: 920 },
            { label: "Aug", value: 1040 },
            { label: "Sep", value: 1125 },
            { label: "Oct", value: 1260 },
            { label: "Nov", value: 1370 },
            { label: "Dec", value: 1480 },
          ],
        },
        {
          id: `blk-table-mk-${ts}`,
          type: "data_table",
          title: "Active Campaign Performance",
          columns: ["Campaign", "Channel", "Spend / MQLs", "Status"],
          rows: [
            {
              id: "mk-r1",
              cells: ["Q4 Enterprise AI Launch", "LinkedIn ABM", "$42,000 · 385 MQLs", "5.4x ROAS"],
              status: "active",
              statusLabel: "Outperforming",
            },
            {
              id: "mk-r2",
              cells: ["Interactive Architecture Guides", "Organic SEO", "$11,500 · 520 MQLs", "Evergreen"],
              status: "active",
              statusLabel: "Scaling",
            },
            {
              id: "mk-r3",
              cells: ["EMEA CTO Roundtable Series", "Field Events", "$28,000 · 142 MQLs", "Follow-up"],
              status: "pending",
              statusLabel: "In Progress",
            },
            {
              id: "mk-r4",
              cells: ["Generic Competitor Keywords", "Paid Search", "$36,400 · 98 MQLs", "High CPA"],
              status: "risk",
              statusLabel: "Optimize",
            },
          ],
        },
        {
          id: `blk-cards-mk-${ts}`,
          type: "card_grid",
          title: "Top Acquisition Channels",
          columns: 3,
          cards: [
            {
              id: "mk-c1",
              badge: "Lowest CAC",
              title: "Organic Search & Docs",
              description: "Technical benchmarks and interactive sandboxes converting high-intent buyers.",
              metric: "$118 CAC",
              footer: "35% of MQLs",
            },
            {
              id: "mk-c2",
              badge: "Enterprise",
              title: "LinkedIn Account-Based",
              description: "Targeted VP Engineering & CFO campaigns across Fortune 1000 accounts.",
              metric: "$1.8M Pipeline",
              footer: "5.4x ROAS",
            },
            {
              id: "mk-c3",
              badge: "Retention",
              title: "Product-Led Webinars",
              description: "Live build workshops with 41% attendee-to-demo conversion rate.",
              metric: "41% Demo Rate",
              footer: "6 sessions/qtr",
            },
          ],
        },
      ],
    };
  }

  return {
    pageId: `page-sales-pipeline-${ts}`,
    title: "Sales Pipeline & Revenue Attainment Dashboard",
    routeSlug: "sales/pipeline",
    archetypeLabel: "Sales Dashboard · Quota & Deal Pipeline",
    ...getLayoutForAppType("sales"),
    blocks: [
      {
        id: `blk-kpi-sl-${ts}`,
        type: "kpi_grid",
        title: "Quarter-to-Date Sales Attainment",
        items: [
          { id: "sl-k1", label: "Closed-Won ARR (QTD)", value: "$2.48M", delta: "+16.4% YoY", positive: true },
          { id: "sl-k2", label: "Quota Attainment", value: "106.4%", delta: "+6.4 pts", positive: true },
          { id: "sl-k3", label: "Weighted Pipeline", value: "$6.15M", delta: "3.2x Coverage", positive: true },
          { id: "sl-k4", label: "Enterprise Win Rate", value: "28.4%", delta: "+2.1 pts", positive: true },
        ],
      },
      {
        id: `blk-chart-sl-${ts}`,
        type: "chart",
        title: "6-Month Closed-Won ARR ($K)",
        subtitle: "New logo and expansion ARR booked by month",
        unitPrefix: "$",
        points: [
          { label: "Jul", value: 640 },
          { label: "Aug", value: 710 },
          { label: "Sep", value: 890 },
          { label: "Oct", value: 760 },
          { label: "Nov", value: 840 },
          { label: "Dec", value: 980 },
        ],
      },
      {
        id: `blk-table-sl-${ts}`,
        type: "data_table",
        title: "Late-Stage Enterprise Opportunities",
        columns: ["Account", "Stage", "ACV / Close Date", "Status"],
        rows: [
          {
            id: "sl-r1",
            cells: ["Helios Financial Group", "Contract Signature", "$420,000 · Dec 28", "Commit"],
            status: "active",
            statusLabel: "Commit",
          },
          {
            id: "sl-r2",
            cells: ["Nordic Telecom AB", "Security Review", "$285,000 · Jan 10", "Best Case"],
            status: "active",
            statusLabel: "On Track",
          },
          {
            id: "sl-r3",
            cells: ["Meridian Health Systems", "Procurement Redlines", "$340,000 · Jan 18", "Legal Review"],
            status: "pending",
            statusLabel: "Negotiation",
          },
          {
            id: "sl-r4",
            cells: ["Vanguard Freight Corp", "Pricing Approval", "$195,000 · Dec 31", "Discount Cap"],
            status: "risk",
            statusLabel: "Needs Deal Desk",
          },
        ],
      },
      {
        id: `blk-kanban-sl-${ts}`,
        type: "kanban",
        title: "Enterprise Deal Stage Board",
        columns: [
          {
            id: "sl-qual",
            label: "Qualified / Discovery",
            cards: [
              { id: "sl-c1", title: "Apex Manufacturing ($180K)", tag: "New Logo" },
              { id: "sl-c2", title: "Kestrel Robotics Expansion ($110K)", tag: "Upsell" },
            ],
          },
          {
            id: "sl-prop",
            label: "Proposal & Security",
            cards: [
              { id: "sl-c3", title: "Nordic Telecom AB ($285K)", tag: "EMEA" },
              { id: "sl-c4", title: "Meridian Health ($340K)", tag: "Enterprise" },
            ],
          },
          {
            id: "sl-commit",
            label: "Commit / Closing",
            cards: [
              { id: "sl-c5", title: "Helios Financial Group ($420K)", tag: "Commit" },
            ],
          },
        ],
      },
    ],
  };
}

function detectExplicitBlocks(prompt: string): DesignBlockType[] {
  const blocks: DesignBlockType[] = [];
  if (/\bhero\b|\blanding\b|\bheader\b|\btagline\b/i.test(prompt)) {
    blocks.push("hero");
  }
  if (/\bkpi|\bmetric|\bstat\b|\bstats\b|\bsummary cards?/i.test(prompt)) {
    blocks.push("kpi_grid");
  }
  if (/\bchart\b|\bgraph\b|\btrend\b|\bbar\b|\bgrowth\b/i.test(prompt)) {
    blocks.push("chart");
  }
  if (/\btable\b|\bcustomers\b|\borders\b|\btransactions\b|\bsignups\b|\bledger\b/i.test(prompt)) {
    blocks.push("data_table");
  }
  if (/\bslider|\bfilter|\bbudget|\boffsite/i.test(prompt)) {
    blocks.push("controls_bar");
  }
  if (/\bfeature|\bcards?\b|\bcompar|\bdirectory\b|\bvenues?\b/i.test(prompt)) {
    blocks.push("card_grid");
  }
  if (/\bpricing\b|\bplan|\btier|\bcalculator\b|\broi\b/i.test(prompt)) {
    blocks.push("pricing_tiers");
  }
  if (/\bkanban\b|\bsprint\b|\bpipeline\b|\bcolumns?\b/i.test(prompt)) {
    blocks.push("kanban");
  }
  if (/\bform\b|\brsvp\b|\bsetting|\bcontact\b|\bsignup\b|\bwaitlist\b|\bregister/i.test(prompt)) {
    blocks.push("form_card");
  }
  if (/\bchecklist\b|\btodo|\btasks?\b/i.test(prompt)) {
    blocks.push("checklist");
  }
  if (/\bfaq\b|\bquestions?\b|\baccordion/i.test(prompt)) {
    blocks.push("faq");
  }
  if (/\bcallout\b|\bbanner\b|\bnotice\b|\balert\b/i.test(prompt)) {
    blocks.push("callout");
  }
  return blocks;
}

export function interpretDesignStudioTurn(
  rawPrompt: string,
  currentSpec: ComposedPageSpec | null
): DesignTurnOutcome {
  const prompt = rawPrompt.trim();
  if (!prompt) {
    return {
      spec: currentSpec,
      assistantReply:
        "Describe any SaaS dashboard, landing page, form, or interactive board to compose its UI.",
      versionTitle: "Awaiting Prompt",
      versionMeta: "No changes applied",
      rejectedUnsafe: false,
    };
  }

  if (UNSAFE_PAYLOAD_RE.test(prompt)) {
    return {
      spec: null,
      assistantReply:
        "Blocked at Stage 1 Safety Boundary: executable script markup or authority-bypass directives cannot enter the UI block AST.",
      versionTitle: "Unsafe Prompt Blocked",
      versionMeta: "RPAS Stage 1 fail-closed",
      rejectedUnsafe: true,
    };
  }

  let suggestedProvider: SupportedProviderId | undefined;
  let darkSurface: boolean | undefined;
  let displayMode: CanvasDisplayMode | undefined;
  if (/\bshadcn\b/i.test(prompt)) {
    suggestedProvider = "shadcn-ui";
  } else if (/\badaptive\s*cards?\b/i.test(prompt)) {
    suggestedProvider = "adaptive-cards";
  } else if (/\bcarbon\b|\bibm\b/i.test(prompt)) {
    suggestedProvider = "carbon";
  } else if (/\bheadless\b/i.test(prompt)) {
    suggestedProvider = "headless-ui";
  } else if (/\bheroui\b|\bnextui\b/i.test(prompt)) {
    suggestedProvider = "heroui";
  } else if (/\bantd\b|\bant\s*design\b/i.test(prompt)) {
    suggestedProvider = "antd";
  } else if (/\bmantine\b/i.test(prompt)) {
    suggestedProvider = "mantine";
  } else if (/\bchakra\b/i.test(prompt)) {
    suggestedProvider = "chakra-ui";
  } else if (/\breact\s*aria\b/i.test(prompt)) {
    suggestedProvider = "react-aria";
  } else if (/\bradix\b|\bminimal\b/i.test(prompt)) {
    suggestedProvider = "radix-ui";
  } else if (/\bmui\b|\bmaterial\b/i.test(prompt)) {
    suggestedProvider = "mui";
  } else if (/\bfluent\b/i.test(prompt)) {
    suggestedProvider = "fluent-ui";
  }
  if (/\bdark\b/i.test(prompt)) {
    darkSurface = true;
  } else if (/\blight\b/i.test(prompt)) {
    darkSurface = false;
  }
  if (/\binline\b/i.test(prompt)) {
    displayMode = "inline";
  } else if (/\b320\s*px\b|\bcompact\s+column\b|\b1\/3\s*col|\bnarrow\s+reflow\b/i.test(prompt)) {
    displayMode = "compact_320";
  } else if (/\bfull\s*screen\b/i.test(prompt)) {
    displayMode = "fullscreen";
  }

  const topic = extractDomainTopic(prompt);
  const explicit = detectExplicitBlocks(prompt);
  const layoutOverride = detectExplicitLayoutOverride(prompt);

  // Check if user is iterating/refining existing page ("add X", "remove Y", "also include...", theme/display/layout switch)
  const isAddVerb = /^\s*(add|include|also|append|with|put)\b/i.test(prompt);
  const isRemoveVerb = /^\s*(remove|drop|hide|delete|without)\b/i.test(prompt);
  const isPureThemeEdit =
    currentSpec !== null &&
    explicit.length === 0 &&
    (suggestedProvider !== undefined ||
      darkSurface !== undefined ||
      displayMode !== undefined ||
      layoutOverride !== undefined);

  if (currentSpec && (isAddVerb || isRemoveVerb || isPureThemeEdit)) {
    let nextBlocks = [...currentSpec.blocks];
    if (isRemoveVerb) {
      const removeSet = new Set(explicit);
      nextBlocks = nextBlocks.filter((b) => !removeSet.has(b.type));
    } else if (isAddVerb && explicit.length > 0) {
      for (const blkType of explicit) {
        if (!nextBlocks.some((b) => b.type === blkType)) {
          nextBlocks.push(makeBlock(blkType, topic, prompt));
        }
      }
    }

    const updated = applyLayoutProfile(
      {
        ...currentSpec,
        blocks: nextBlocks,
      },
      layoutOverride
    );
    return {
      spec: updated,
      suggestedProvider,
      darkSurface,
      displayMode,
      assistantReply: `Updated "${updated.title}" cleanly (${updated.blocks.length} active blocks) while preserving your governance boundary.`,
      versionTitle: `Updated ${updated.title}`,
      versionMeta: `${updated.blocks.map((b) => b.type).join(", ")}`,
      rejectedUnsafe: false,
    };
  }

  // SharePoint Look Book presets take priority when matching domain templates
  if (
    /\bintranet\b|\borganization\s+home\b|\bcompany\s+home\b/i.test(prompt) ||
    (/\blook\s*book\b/i.test(prompt) && !/\bhelp\s*desk\b|\bonboard/i.test(prompt))
  ) {
    const spec = applyLayoutProfile(buildLookBookPreset("intranet"), layoutOverride);
    return {
      spec,
      suggestedProvider,
      darkSurface,
      displayMode,
      assistantReply: `Generated "${spec.title}" (${spec.archetypeLabel}) using a responsive 2/3 + 1/3 SharePoint section layout (${spec.blocks.length} blocks), backed silently by AXR + RPAS.`,
      versionTitle: spec.title,
      versionMeta: `${spec.blocks.length} blocks · Look Book`,
      rejectedUnsafe: false,
    };
  }

  if (/\bhelp\s*desk\b|\bit\s+support\b|\bticket\b|\bincident\b|\bservice\s+desk\b/i.test(prompt)) {
    const spec = applyLayoutProfile(buildLookBookPreset("helpdesk"), layoutOverride);
    return {
      spec,
      suggestedProvider,
      darkSurface,
      displayMode,
      assistantReply: `Generated "${spec.title}" (${spec.archetypeLabel}) with ticket queue, SLA KPIs, incident intake form, and self-service FAQ, backed silently by AXR + RPAS.`,
      versionTitle: spec.title,
      versionMeta: `${spec.blocks.length} blocks · Look Book`,
      rejectedUnsafe: false,
    };
  }

  if (/\bonboard|\bnew\s+hire\b|\bnew\s+employee\b|\bday[- ]?1\b/i.test(prompt)) {
    const spec = applyLayoutProfile(buildLookBookPreset("onboarding"), layoutOverride);
    return {
      spec,
      suggestedProvider,
      darkSurface,
      displayMode,
      assistantReply: `Generated "${spec.title}" (${spec.archetypeLabel}) with welcome hero, Day-1 checklist, team resources, and setup form, backed silently by AXR + RPAS.`,
      versionTitle: spec.title,
      versionMeta: `${spec.blocks.length} blocks · Look Book`,
      rejectedUnsafe: false,
    };
  }

  // Finance domain dashboard presets (ledger, reconciliations, cash flow, forecast, budget)
  if (/\breconcil/i.test(prompt)) {
    const spec = applyLayoutProfile(buildFinancePreset("reconciliations"), layoutOverride);
    return {
      spec,
      suggestedProvider,
      darkSurface,
      displayMode,
      assistantReply: `Generated "${spec.title}" (${spec.archetypeLabel}) with reconciliation KPIs, bank & sub-ledger variance queue, exception alert, and close checklist, backed silently by AXR + RPAS.`,
      versionTitle: spec.title,
      versionMeta: `${spec.blocks.length} blocks · Finance`,
      rejectedUnsafe: false,
    };
  }

  if (/\bcash\s*flow\b|\bliquidity\b|\btreasury\b/i.test(prompt)) {
    const spec = applyLayoutProfile(buildFinancePreset("cash_flow"), layoutOverride);
    return {
      spec,
      suggestedProvider,
      darkSurface,
      displayMode,
      assistantReply: `Generated "${spec.title}" (${spec.archetypeLabel}) with liquidity KPIs, 6-month operating cash flow chart, 30-day inflows/outflows table, and reserve notice, backed silently by AXR + RPAS.`,
      versionTitle: spec.title,
      versionMeta: `${spec.blocks.length} blocks · Finance`,
      rejectedUnsafe: false,
    };
  }

  if (/\bforecast|\bprojection|\bfp&a\b/i.test(prompt)) {
    const spec = applyLayoutProfile(buildFinancePreset("forecast"), layoutOverride);
    return {
      spec,
      suggestedProvider,
      darkSurface,
      displayMode,
      assistantReply: `Generated "${spec.title}" (${spec.archetypeLabel}) with rolling forecast KPIs, 6-month revenue trajectory, scenario cards, and department forecast vs. plan table, backed silently by AXR + RPAS.`,
      versionTitle: spec.title,
      versionMeta: `${spec.blocks.length} blocks · Finance`,
      rejectedUnsafe: false,
    };
  }

  if (/\bledger\b|\bgeneral\s+ledger\b|\bjournal\s+entr|\btrial\s+balance\b/i.test(prompt)) {
    const spec = applyLayoutProfile(buildFinancePreset("ledger"), layoutOverride);
    return {
      spec,
      suggestedProvider,
      darkSurface,
      displayMode,
      assistantReply: `Generated "${spec.title}" (${spec.archetypeLabel}) with trial balance status, debit/credit KPIs, journal entries table, and monthly posting volume chart, backed silently by AXR + RPAS.`,
      versionTitle: spec.title,
      versionMeta: `${spec.blocks.length} blocks · Finance`,
      rejectedUnsafe: false,
    };
  }

  if (
    /\bbudget/i.test(prompt) &&
    !/\boffsite|\btravel|\butrecht|\blisbon|\bmunich|\bcompar/i.test(prompt)
  ) {
    const spec = applyLayoutProfile(buildFinancePreset("budget"), layoutOverride);
    return {
      spec,
      suggestedProvider,
      darkSurface,
      displayMode,
      assistantReply: `Generated "${spec.title}" (${spec.archetypeLabel}) with operating budget KPIs, spend cap filter, monthly spend chart, and department budget vs. actuals table, backed silently by AXR + RPAS.`,
      versionTitle: spec.title,
      versionMeta: `${spec.blocks.length} blocks · Finance`,
      rejectedUnsafe: false,
    };
  }

  // Business domain dashboard presets (Project Management, HR, Payroll, Marketing, Sales)
  if (
    /\bproject\s+manag|\bpmo\b|\bmilestone|\broadmap\b|\bdeliverable|\bgantt\b|\bresource\s+allocation\b/i.test(
      prompt
    )
  ) {
    const spec = applyLayoutProfile(
      buildBusinessDomainPreset("project_management"),
      layoutOverride
    );
    return {
      spec,
      suggestedProvider,
      darkSurface,
      displayMode,
      assistantReply: `Generated "${spec.title}" (${spec.archetypeLabel}) with delivery KPIs, cross-team Kanban board, project portfolio table, and milestone gate checklist, backed silently by AXR + RPAS.`,
      versionTitle: spec.title,
      versionMeta: `${spec.blocks.length} blocks · Project Management`,
      rejectedUnsafe: false,
    };
  }

  if (
    /\bpayroll\b|\bpayslip|\bpay\s+run\b|\bcompensation\b|\bwithholding\b|\bdirect\s+deposit\b|\bnet\s+pay\b/i.test(
      prompt
    )
  ) {
    const spec = applyLayoutProfile(
      buildBusinessDomainPreset("payroll"),
      layoutOverride
    );
    return {
      spec,
      suggestedProvider,
      darkSurface,
      displayMode,
      assistantReply: `Generated "${spec.title}" (${spec.archetypeLabel}) with pay run cutoff alert, gross/net payroll KPIs, multi-entity disbursement queue, and pre-disbursement checklist, backed silently by AXR + RPAS.`,
      versionTitle: spec.title,
      versionMeta: `${spec.blocks.length} blocks · Payroll`,
      rejectedUnsafe: false,
    };
  }

  if (
    /\bhuman\s+resources\b|\bhr\b|\bpeople\s+ops\b|\bheadcount\b|\brecruit|\battrition\b|\bperformance\s+review|\bpto\b|\bleave\s+balance/i.test(
      prompt
    )
  ) {
    const spec = applyLayoutProfile(
      buildBusinessDomainPreset("hr"),
      layoutOverride
    );
    return {
      spec,
      suggestedProvider,
      darkSurface,
      displayMode,
      assistantReply: `Generated "${spec.title}" (${spec.archetypeLabel}) with workforce KPIs, 6-month headcount growth chart, department staffing table, and calibration notice, backed silently by AXR + RPAS.`,
      versionTitle: spec.title,
      versionMeta: `${spec.blocks.length} blocks · Human Resources`,
      rejectedUnsafe: false,
    };
  }

  if (
    /\bmarketing\b|\bcampaign|\battribution\b|\bconversion\s+funnel\b|\bad\s+spend\b|\bmqls?\b|\bcac\b/i.test(
      prompt
    ) &&
    !/\blanding\b|\bhomepage\b|\bwebsite\b/i.test(prompt)
  ) {
    const spec = applyLayoutProfile(
      buildBusinessDomainPreset("marketing"),
      layoutOverride
    );
    return {
      spec,
      suggestedProvider,
      darkSurface,
      displayMode,
      assistantReply: `Generated "${spec.title}" (${spec.archetypeLabel}) with MQL/CAC/ROAS KPIs, lead growth chart, active campaigns table, and top acquisition channels, backed silently by AXR + RPAS.`,
      versionTitle: spec.title,
      versionMeta: `${spec.blocks.length} blocks · Marketing`,
      rejectedUnsafe: false,
    };
  }

  if (
    /\bsales\b|\bcrm\b|\bdeal\s+desk\b|\bquota\b|\bwin\s+rate\b|\barr\b|\bopportunit|\baccount\s+executive/i.test(
      prompt
    )
  ) {
    const spec = applyLayoutProfile(
      buildBusinessDomainPreset("sales"),
      layoutOverride
    );
    return {
      spec,
      suggestedProvider,
      darkSurface,
      displayMode,
      assistantReply: `Generated "${spec.title}" (${spec.archetypeLabel}) with quota attainment KPIs, closed-won ARR chart, late-stage enterprise deals table, and deal stage Kanban board, backed silently by AXR + RPAS.`,
      versionTitle: spec.title,
      versionMeta: `${spec.blocks.length} blocks · Sales`,
      rejectedUnsafe: false,
    };
  }

  // Otherwise compose a cohesive page from archetype + explicitly named blocks!
  let selectedTypes: DesignBlockType[] = [];
  let title = `${topic} Workspace`;
  let routeSlug = topic.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "studio";
  let archetypeLabel = "Composable Multi-Block UI";
  let appType: AppTypeId = "custom_app";

  if (/\bdashboard\b|\banalytics\b|\bmetrics\b/i.test(prompt)) {
    appType = "analytics_dashboard";
    archetypeLabel = "SaaS Analytics Dashboard";
    title = `${topic} Analytics Dashboard`;
    routeSlug = "dashboard/analytics";
    selectedTypes =
      explicit.length >= 2
        ? explicit
        : ["kpi_grid", "chart", "data_table"];
  } else if (/\blanding\b|\bmarketing\b|\bhomepage\b|\bwebsite\b|\bportfolio\b/i.test(prompt)) {
    appType = "landing_page";
    archetypeLabel = "SaaS Landing Page";
    title = `${topic} Product Landing`;
    routeSlug = "landing/saas";
    selectedTypes =
      explicit.length >= 2
        ? explicit
        : ["hero", "card_grid", "pricing_tiers", "faq"];
  } else if (/\bsetting|\baccount|\bpreferences/i.test(prompt)) {
    appType = "settings_console";
    archetypeLabel = "Settings & Governance Console";
    title = `${topic} Settings`;
    routeSlug = "settings/workspace";
    selectedTypes = explicit.length >= 1 ? [...new Set([...explicit, "callout" as const])] : ["form_card", "callout"];
  } else if (/\boffsite\b|\bcompar/i.test(prompt) && !/\bpricing\b/i.test(prompt)) {
    appType = "comparison_matrix";
    archetypeLabel = "Interactive Comparison Matrix";
    title = "Team Offsite Comparison & Budget";
    routeSlug = "tools/comparison";
    selectedTypes = ["controls_bar", "card_grid"];
  } else if (/\brsvp\b|\bworkshop\b|\bevent\b/i.test(prompt)) {
    appType = "event_rsvp";
    archetypeLabel = "Event / Workshop RSVP";
    title = "Friday Product Workshop RSVP";
    routeSlug = "events/rsvp";
    selectedTypes = ["hero", "form_card"];
  } else if (/\bpricing\b|\bcalculator\b|\broi\b/i.test(prompt)) {
    appType = "pricing_calculator";
    archetypeLabel = "Pricing & ROI Calculator";
    title = "SaaS Team Pricing Calculator";
    routeSlug = "pricing/calculator";
    selectedTypes = explicit.includes("faq")
      ? ["pricing_tiers", "faq"]
      : ["pricing_tiers"];
  } else if (/\bkanban\b|\bsprint\b|\bboard\b/i.test(prompt)) {
    appType = "kanban_board";
    archetypeLabel = "Kanban Workflow Board";
    title = `${topic} Board`;
    routeSlug = "app/kanban";
    selectedTypes = ["kpi_grid", "kanban"];
  } else if (/\bwizard\b|\bstepper\b|\bmulti[- ]step\b|\bstep[- ]by[- ]step\b/i.test(prompt)) {
    appType = "guided_wizard";
    archetypeLabel = "Guided Multi-Step Wizard";
    title = `${topic} Guided Setup`;
    routeSlug = "workflow/wizard";
    selectedTypes =
      explicit.length >= 2
        ? explicit
        : ["hero", "form_card", "checklist", "callout"];
  } else if (explicit.length > 0) {
    appType = "custom_app";
    selectedTypes = Array.from(new Set(explicit));
    title = `${topic} Custom App`;
  } else {
    appType = "task_checklist";
    archetypeLabel = "Interactive Task App";
    selectedTypes = ["checklist"];
    title = `${topic} Tracker`;
  }

  const blocks = selectedTypes.map((t) => makeBlock(t, topic, prompt));
  const spec = applyLayoutProfile(
    {
      pageId: `page-${Date.now()}`,
      title,
      routeSlug,
      archetypeLabel,
      ...getLayoutForAppType(appType),
      blocks,
    },
    layoutOverride
  );

  return {
    spec,
    suggestedProvider,
    darkSurface,
    displayMode,
    assistantReply: `Generated "${spec.title}" (${spec.archetypeLabel}) using ${blocks.length} schema-validated blocks (${blocks.map((b) => b.type).join(", ")}), backed silently by AXR + RPAS.`,
    versionTitle: spec.title,
    versionMeta: `${blocks.length} blocks · ${spec.archetypeLabel}`,
    rejectedUnsafe: false,
  };
}
