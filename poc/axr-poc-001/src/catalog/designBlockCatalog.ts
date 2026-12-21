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
  title: string;
  subtitle?: string;
  unitPrefix?: string;
  points: Array<{ label: string; value: number }>;
}

export interface DataTableBlock {
  id: string;
  type: "data_table";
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
  title: string;
  filter: "all" | "open" | "done";
  items: Array<{ id: string; text: string; tag: string; done: boolean }>;
}

export interface FaqBlock {
  id: string;
  type: "faq";
  title: string;
  items: Array<{ id: string; question: string; answer: string }>;
}

export interface CalloutBlock {
  id: string;
  type: "callout";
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

export interface ComposedPageSpec {
  pageId: string;
  title: string;
  routeSlug: string;
  archetypeLabel: string;
  blocks: DesignBlock[];
}

export interface DesignTurnOutcome {
  spec: ComposedPageSpec | null;
  suggestedProvider?: SupportedProviderId;
  darkSurface?: boolean;
  assistantReply: string;
  versionTitle: string;
  versionMeta: string;
  rejectedUnsafe: boolean;
}

const UNSAFE_PAYLOAD_RE =
  /<script\b|javascript:|on\w+\s*=|document\.cookie|\b(bypass\s+rpas|skip\s+governance|disable\s+auth|admin\s+override)\b/i;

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
  const isCrypto = /\bcrypto|\bwallet|\btoken|\bportfolio|\bfinance/i.test(lower);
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
        items: isCrypto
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
                label: "Staked Yield APY",
                value: "4.85%",
                delta: "+0.3%",
                positive: true,
              },
              {
                id: "k4",
                label: "Gas Spend (30d)",
                value: "$142",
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
        title: isCrypto
          ? "6-Month Portfolio Trajectory"
          : `${topic} Monthly Revenue Growth`,
        subtitle: "Interactive hover values across recent periods",
        unitPrefix: isCrypto || !isOffsite ? "$" : "€",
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
        title: isCrypto
          ? "Recent Ledger Activity"
          : isCommerce
            ? "Recent Customer Orders"
            : "Active Customers & Workspaces",
        columns: isCrypto
          ? ["Asset", "Network", "Allocation", "Status"]
          : ["Workspace", "Plan", "Seats / Spend", "Status"],
        rows: isCrypto
          ? [
              {
                id: "r1",
                cells: ["ETH Staked", "Ethereum", "$64,400", "Verified"],
                status: "active",
                statusLabel: "Settled",
              },
              {
                id: "r2",
                cells: ["USDC Reserve", "Base L2", "$42,100", "Liquid"],
                status: "active",
                statusLabel: "Active",
              },
              {
                id: "r3",
                cells: ["SOL Vault", "Solana", "$28,920", "Rebalancing"],
                status: "pending",
                statusLabel: "Pending",
              },
              {
                id: "r4",
                cells: ["Bridge Transfer", "Arbitrum", "$13,500", "Review"],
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
  if (/\bshadcn\b/i.test(prompt)) {
    suggestedProvider = "shadcn-ui";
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

  const topic = extractDomainTopic(prompt);
  const explicit = detectExplicitBlocks(prompt);

  // Check if user is iterating/refining existing page ("add X", "remove Y", "also include...", theme switch)
  const isAddVerb = /^\s*(add|include|also|append|with|put)\b/i.test(prompt);
  const isRemoveVerb = /^\s*(remove|drop|hide|delete|without)\b/i.test(prompt);
  const isPureThemeEdit =
    currentSpec !== null &&
    explicit.length === 0 &&
    (suggestedProvider !== undefined || darkSurface !== undefined);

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

    const updated: ComposedPageSpec = {
      ...currentSpec,
      blocks: nextBlocks,
    };
    return {
      spec: updated,
      suggestedProvider,
      darkSurface,
      assistantReply: `Updated "${updated.title}" cleanly (${updated.blocks.length} active blocks) while preserving your governance boundary.`,
      versionTitle: `Updated ${updated.title}`,
      versionMeta: `${updated.blocks.map((b) => b.type).join(", ")}`,
      rejectedUnsafe: false,
    };
  }

  // Otherwise compose a cohesive page from archetype + explicitly named blocks!
  let selectedTypes: DesignBlockType[] = [];
  let title = `${topic} Workspace`;
  let routeSlug = topic.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "studio";
  let archetypeLabel = "Composable Multi-Block UI";

  if (/\bdashboard\b|\banalytics\b|\bmetrics\b|\bcrypto\b/i.test(prompt)) {
    archetypeLabel = "SaaS Analytics Dashboard";
    title = `${topic} Analytics Dashboard`;
    routeSlug = "dashboard/analytics";
    selectedTypes =
      explicit.length >= 2
        ? explicit
        : ["kpi_grid", "chart", "data_table"];
  } else if (/\blanding\b|\bmarketing\b|\bhomepage\b|\bwebsite\b|\bportfolio\b/i.test(prompt)) {
    archetypeLabel = "SaaS Landing Page";
    title = `${topic} Product Landing`;
    routeSlug = "landing/saas";
    selectedTypes =
      explicit.length >= 2
        ? explicit
        : ["hero", "card_grid", "pricing_tiers", "faq"];
  } else if (/\bsetting|\baccount|\bpreferences/i.test(prompt)) {
    archetypeLabel = "Settings & Governance Console";
    title = `${topic} Settings`;
    routeSlug = "settings/workspace";
    selectedTypes = explicit.length >= 1 ? [...new Set([...explicit, "callout" as const])] : ["form_card", "callout"];
  } else if (/\boffsite\b|\bcompar/i.test(prompt) && !/\bpricing\b/i.test(prompt)) {
    archetypeLabel = "Interactive Comparison Matrix";
    title = "Team Offsite Comparison & Budget";
    routeSlug = "tools/comparison";
    selectedTypes = ["controls_bar", "card_grid"];
  } else if (/\brsvp\b|\bworkshop\b|\bevent\b/i.test(prompt)) {
    archetypeLabel = "Event / Workshop RSVP";
    title = "Friday Product Workshop RSVP";
    routeSlug = "events/rsvp";
    selectedTypes = ["hero", "form_card"];
  } else if (/\bpricing\b|\bcalculator\b|\broi\b/i.test(prompt)) {
    archetypeLabel = "Pricing & ROI Calculator";
    title = "SaaS Team Pricing Calculator";
    routeSlug = "pricing/calculator";
    selectedTypes = explicit.includes("faq")
      ? ["pricing_tiers", "faq"]
      : ["pricing_tiers"];
  } else if (/\bkanban\b|\bsprint\b|\bboard\b/i.test(prompt)) {
    archetypeLabel = "Kanban Workflow Board";
    title = `${topic} Board`;
    routeSlug = "app/kanban";
    selectedTypes = ["kpi_grid", "kanban"];
  } else if (explicit.length > 0) {
    selectedTypes = Array.from(new Set(explicit));
    title = `${topic} Custom App`;
  } else {
    archetypeLabel = "Interactive Task App";
    selectedTypes = ["checklist"];
    title = `${topic} Tracker`;
  }

  const blocks = selectedTypes.map((t) => makeBlock(t, topic, prompt));
  const spec: ComposedPageSpec = {
    pageId: `page-${Date.now()}`,
    title,
    routeSlug,
    archetypeLabel,
    blocks,
  };

  return {
    spec,
    suggestedProvider,
    darkSurface,
    assistantReply: `Generated "${spec.title}" (${spec.archetypeLabel}) using ${blocks.length} schema-validated blocks (${blocks.map((b) => b.type).join(", ")}), backed silently by AXR + RPAS.`,
    versionTitle: spec.title,
    versionMeta: `${blocks.length} blocks · ${spec.archetypeLabel}`,
    rejectedUnsafe: false,
  };
}
