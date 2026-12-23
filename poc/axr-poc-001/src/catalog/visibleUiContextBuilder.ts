import {
  MAX_VISIBLE_UI_CONTEXT_BYTES,
  validateVisibleUiContext,
  type VisibleUiBlockSummary,
  type VisibleUiContext,
} from "../contracts/validators";
import type { WaiAriaMetadata } from "../generated/contracts";
import type {
  CanvasDisplayMode,
  ComposedPageSpec,
  DesignBlock,
} from "./designBlockCatalog";
import type { SupportedProviderId } from "./providerManifests";

export interface BuiltVisibleUiContext {
  context: VisibleUiContext;
  byteLength: number;
  maxContextBytes: number;
}

function summarizeDesignBlock(block: DesignBlock): VisibleUiBlockSummary {
  const baseAria = block.ariaLabel ? { ariaLabel: block.ariaLabel } : {};
  switch (block.type) {
    case "hero":
      return {
        blockId: block.id,
        blockType: block.type,
        heading: block.headline,
        ...baseAria,
        summaryText: `Hero CTA: ${block.primaryCta}${block.secondaryCta ? `, Secondary: ${block.secondaryCta}` : ""}`,
      };
    case "kpi_grid":
      return {
        blockId: block.id,
        blockType: block.type,
        heading: block.title || "KPI Metrics",
        ...baseAria,
        summaryText: block.items
          .map((it) => `${it.label}: ${it.value}`)
          .join("; "),
        activeFilters: { metricCount: block.items.length },
      };
    case "chart":
      return {
        blockId: block.id,
        blockType: block.type,
        heading: block.title,
        ...baseAria,
        summaryText: `${block.points.length} data points (${block.points[0]?.label ?? ""}..${block.points[block.points.length - 1]?.label ?? ""})`,
        activeFilters: { pointCount: block.points.length },
      };
    case "data_table":
      return {
        blockId: block.id,
        blockType: block.type,
        heading: block.title,
        ...baseAria,
        summaryText: `${block.rows.length} rows across columns [${block.columns.join(", ")}]`,
        activeFilters: {
          columnCount: block.columns.length,
          rowCount: block.rows.length,
        },
      };
    case "card_grid":
      return {
        blockId: block.id,
        blockType: block.type,
        heading: block.title || "Feature Cards",
        ...baseAria,
        summaryText: `${block.cards.length} cards (${block.columns} columns): ${block.cards.map((c) => c.title).join(", ")}`,
        activeFilters: { columns: block.columns, cardCount: block.cards.length },
      };
    case "pricing_tiers":
      return {
        blockId: block.id,
        blockType: block.type,
        heading: block.title,
        ...baseAria,
        summaryText: `${block.seatCount} seats, ${block.annualBilling ? "annual" : "monthly"} billing, ${block.tiers.length} tiers`,
        activeFilters: {
          seatCount: block.seatCount,
          annualBilling: block.annualBilling,
        },
      };
    case "kanban": {
      const cardCount = block.columns.reduce(
        (acc, col) => acc + col.cards.length,
        0
      );
      return {
        blockId: block.id,
        blockType: block.type,
        heading: block.title,
        ...baseAria,
        summaryText: `${block.columns.length} columns (${block.columns.map((c) => `${c.label}:${c.cards.length}`).join(", ")})`,
        activeFilters: { columnCount: block.columns.length, cardCount },
      };
    }
    case "form_card":
      return {
        blockId: block.id,
        blockType: block.type,
        heading: block.title,
        ...baseAria,
        summaryText: `Form '${block.submitLabel}' (${block.fields.length} fields: ${block.fields.map((f) => f.label).join(", ")})`,
        activeFilters: { fieldCount: block.fields.length },
      };
    case "controls_bar":
      return {
        blockId: block.id,
        blockType: block.type,
        heading: block.title,
        ...baseAria,
        summaryText: `${block.sliderLabel}: ${block.sliderUnitPrefix ?? ""}${block.sliderValue}, ${block.toggleLabel}: ${String(block.toggleActive)}`,
        activeFilters: {
          sliderValue: block.sliderValue,
          toggleActive: block.toggleActive,
        },
      };
    case "checklist": {
      const doneCount = block.items.filter((i) => i.done).length;
      return {
        blockId: block.id,
        blockType: block.type,
        heading: block.title,
        ...baseAria,
        summaryText: `${doneCount}/${block.items.length} done (filter=${block.filter})`,
        activeFilters: {
          checklistFilter: block.filter,
          doneCount,
          totalCount: block.items.length,
        },
      };
    }
    case "faq":
      return {
        blockId: block.id,
        blockType: block.type,
        heading: block.title,
        ...baseAria,
        summaryText: `${block.items.length} FAQ items`,
        activeFilters: { itemCount: block.items.length },
      };
    case "callout":
      return {
        blockId: block.id,
        blockType: block.type,
        heading: block.title,
        ...baseAria,
        summaryText: `[${block.tone}] ${block.body}`,
      };
  }
}

/**
 * Builds a deterministic, schema-validated active-screen context envelope strictly
 * bounded by `maxContextBytes` (default 10 KB, mirroring SPFx 1.24 createCopilotTextContent).
 * Fails closed without silently truncating oversized contexts or reading untrusted DOM HTML.
 */
export function buildVisibleUiContext(params: {
  spec: ComposedPageSpec;
  providerId: SupportedProviderId;
  displayMode: CanvasDisplayMode;
  waiAria?: WaiAriaMetadata | null;
  maxContextBytes?: number;
}): BuiltVisibleUiContext {
  const maxContextBytes = params.maxContextBytes ?? MAX_VISIBLE_UI_CONTEXT_BYTES;
  const candidate: VisibleUiContext = {
    contractVersion: "0.2",
    pageId: params.spec.pageId,
    title: params.spec.title,
    routeSlug: params.spec.routeSlug,
    activeProviderId: params.providerId,
    displayMode: params.displayMode,
    layoutMode: params.spec.layoutMode ?? "single",
    ...(params.waiAria?.label ? { waiAriaLabel: params.waiAria.label } : {}),
    blocks: params.spec.blocks.map(summarizeDesignBlock),
  };

  const validated = validateVisibleUiContext(candidate, maxContextBytes);
  const byteLength = new TextEncoder().encode(JSON.stringify(validated)).length;
  return {
    context: validated,
    byteLength,
    maxContextBytes,
  };
}
