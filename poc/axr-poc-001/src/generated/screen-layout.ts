/* eslint-disable */
// AUTO-GENERATED FROM schemas/**/*.schema.json via `npm run codegen`.
// Do not edit manually; re-run codegen after modifying contract schemas.

export type DesignBlock =
  | ScreenHeroBlock
  | ScreenKpiGridBlock
  | ScreenChartBlock
  | ScreenDataTableBlock
  | ScreenCardGridBlock
  | ScreenPricingTiersBlock
  | ScreenKanbanBlock
  | ScreenFormCardBlock
  | ScreenControlsBarBlock
  | ScreenChecklistBlock
  | ScreenFaqBlock
  | ScreenCalloutBlock;

/**
 * Strict Draft 2020-12 schema for Frictionless UI Studio screen layouts combining the 12 composable DesignBlock primitives, required WAI-ARIA landmark metadata, and W3C Design Tokens Format Module (v2025.10) theme tokens without any implicit execution authority.
 */
export interface ScreenLayout {
  $schema?: "https://fui.architecture/schemas/axr-contract-001/v0.2/screen-layout.schema.json";
  contractId: "AXR-CONTRACT-001";
  contractVersion: "0.2";
  objectType: "ScreenLayout";
  pageId: string;
  title: string;
  routeSlug: string;
  archetypeLabel: string;
  layoutMode?: "single" | "sharepoint_two_third" | "multi_column" | "tabbed" | "wizard";
  /**
   * @minItems 2
   * @maxItems 4
   */
  layoutTracks?: [string, string] | [string, string, string] | [string, string, string, string];
  displayMode?: "fullscreen" | "inline" | "compact_320";
  preferredProvider?:
    | "fluent-ui"
    | "mui"
    | "radix-ui"
    | "shadcn-ui"
    | "antd"
    | "mantine"
    | "chakra-ui"
    | "react-aria"
    | "carbon"
    | "headless-ui"
    | "heroui"
    | "adaptive-cards";
  darkSurface?: boolean;
  waiAria: WaiAriaMetadata;
  designTokens: W3CDtcgDesignTokens;
  /**
   * @minItems 1
   */
  blocks: [DesignBlock, ...DesignBlock[]];
}
export interface WaiAriaMetadata {
  landmarkRole: "main" | "region" | "application" | "form" | "complementary";
  label: string;
  description?: string;
  wcagLevel: "AA" | "AAA";
  headingLevel?: number;
  liveRegionPoliteness: "off" | "polite" | "assertive";
}
export interface W3CDtcgDesignTokens {
  $schema: "https://www.designtokens.org/schemas/2025.10/format.json";
  color: {
    surface: DtcgColorToken;
    card?: DtcgColorToken;
    subtle?: DtcgColorToken;
    border?: DtcgColorToken;
    accent: DtcgColorToken;
    accentText?: DtcgColorToken;
    textPrimary: DtcgColorToken;
    textMuted?: DtcgColorToken;
  };
  dimension?: {
    radius?: DtcgDimensionToken;
    gap?: DtcgDimensionToken;
    maxWidth?: DtcgDimensionToken;
  };
}
export interface DtcgColorToken {
  $type: "color";
  $description?: string;
  $value:
    | string
    | {
        colorSpace: "srgb" | "display-p3" | "oklch";
        /**
         * @minItems 3
         * @maxItems 4
         */
        components: [number, number, number] | [number, number, number, number];
        hex: string;
      };
}
export interface DtcgDimensionToken {
  $type: "dimension";
  $description?: string;
  $value:
    | string
    | {
        value: number;
        unit: "px" | "rem";
      };
}
export interface ScreenHeroBlock {
  id: string;
  type: "hero";
  ariaLabel?: string;
  eyebrow?: string;
  headline: string;
  subheadline: string;
  primaryCta: string;
  secondaryCta?: string;
  highlights?: {
    label: string;
    value: string;
  }[];
}
export interface ScreenKpiGridBlock {
  id: string;
  type: "kpi_grid";
  ariaLabel?: string;
  title?: string;
  /**
   * @minItems 1
   */
  items: [
    {
      id: string;
      label: string;
      value: string;
      delta: string;
      positive: boolean;
    },
    ...{
      id: string;
      label: string;
      value: string;
      delta: string;
      positive: boolean;
    }[]
  ];
}
export interface ScreenChartBlock {
  id: string;
  type: "chart";
  ariaLabel?: string;
  title: string;
  subtitle?: string;
  unitPrefix?: string;
  /**
   * @minItems 1
   */
  points: [
    {
      label: string;
      value: number;
    },
    ...{
      label: string;
      value: number;
    }[]
  ];
}
export interface ScreenDataTableBlock {
  id: string;
  type: "data_table";
  ariaLabel?: string;
  title: string;
  /**
   * @minItems 1
   */
  columns: [string, ...string[]];
  rows: {
    id: string;
    /**
     * @minItems 1
     */
    cells: [string, ...string[]];
    status: "active" | "pending" | "risk";
    statusLabel: string;
  }[];
}
export interface ScreenCardGridBlock {
  id: string;
  type: "card_grid";
  ariaLabel?: string;
  title?: string;
  columns: 2 | 3;
  /**
   * @minItems 1
   */
  cards: [
    {
      id: string;
      badge?: string;
      title: string;
      description: string;
      metric?: string;
      footer?: string;
    },
    ...{
      id: string;
      badge?: string;
      title: string;
      description: string;
      metric?: string;
      footer?: string;
    }[]
  ];
}
export interface ScreenPricingTiersBlock {
  id: string;
  type: "pricing_tiers";
  ariaLabel?: string;
  title: string;
  seatCount: number;
  annualBilling: boolean;
  /**
   * @minItems 1
   */
  tiers: [
    {
      id: string;
      name: string;
      monthlyPerSeatEur: number;
      description: string;
      features: string[];
      highlighted?: boolean;
    },
    ...{
      id: string;
      name: string;
      monthlyPerSeatEur: number;
      description: string;
      features: string[];
      highlighted?: boolean;
    }[]
  ];
}
export interface ScreenKanbanBlock {
  id: string;
  type: "kanban";
  ariaLabel?: string;
  title: string;
  /**
   * @minItems 1
   */
  columns: [
    {
      id: string;
      label: string;
      cards: {
        id: string;
        title: string;
        tag: string;
      }[];
    },
    ...{
      id: string;
      label: string;
      cards: {
        id: string;
        title: string;
        tag: string;
      }[];
    }[]
  ];
}
export interface ScreenFormCardBlock {
  id: string;
  type: "form_card";
  ariaLabel?: string;
  title: string;
  subtitle?: string;
  submitLabel: string;
  /**
   * @minItems 1
   */
  fields: [
    {
      id: string;
      label: string;
      kind: "text" | "email" | "select" | "toggle";
      placeholder?: string;
      options?: string[];
      value: string;
    },
    ...{
      id: string;
      label: string;
      kind: "text" | "email" | "select" | "toggle";
      placeholder?: string;
      options?: string[];
      value: string;
    }[]
  ];
}
export interface ScreenControlsBarBlock {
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
export interface ScreenChecklistBlock {
  id: string;
  type: "checklist";
  ariaLabel?: string;
  title: string;
  filter: "all" | "open" | "done";
  /**
   * @minItems 1
   */
  items: [
    {
      id: string;
      text: string;
      tag: string;
      done: boolean;
    },
    ...{
      id: string;
      text: string;
      tag: string;
      done: boolean;
    }[]
  ];
}
export interface ScreenFaqBlock {
  id: string;
  type: "faq";
  ariaLabel?: string;
  title: string;
  /**
   * @minItems 1
   */
  items: [
    {
      id: string;
      question: string;
      answer: string;
    },
    ...{
      id: string;
      question: string;
      answer: string;
    }[]
  ];
}
export interface ScreenCalloutBlock {
  id: string;
  type: "callout";
  ariaLabel?: string;
  tone: "info" | "success" | "warning" | "error";
  title: string;
  body: string;
}
