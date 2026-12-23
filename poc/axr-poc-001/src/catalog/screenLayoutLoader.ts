import {
  ContractValidationError,
  parseContractJson,
  validateAdaptiveCardInput,
  validateScreenLayout,
  type AdaptiveCardInput,
} from "../contracts/validators";
import type {
  DtcgColorToken,
  DtcgDimensionToken,
  ScreenLayout,
  W3CDtcgDesignTokens,
  WaiAriaMetadata,
} from "../generated/contracts";
import {
  resolveStudioPalette,
  type StudioPaletteTokens,
} from "../components/studio/studioKitTypes";
import type {
  CanvasDisplayMode,
  CanvasLayoutMode,
  ComposedPageSpec,
  DesignBlock,
} from "./designBlockCatalog";
import type { SupportedProviderId } from "./providerManifests";

export interface W3cTokenOverrides {
  surfaceBg: string;
  cardBg?: string;
  subtleBg?: string;
  border?: string;
  accent: string;
  accentText?: string;
  textPrimary: string;
  textMuted?: string;
  radius?: string;
  gap?: string;
  maxWidth?: string;
}

export interface LoadedScreenLayoutResult {
  sourceFormat: "fui-w3c-screen-layout" | "adaptive-card-v1.5";
  layout: ScreenLayout;
  spec: ComposedPageSpec;
  tokenOverrides: W3cTokenOverrides;
  waiAria: WaiAriaMetadata;
  displayMode?: CanvasDisplayMode;
  preferredProvider?: SupportedProviderId;
  darkSurface?: boolean;
}

export function resolveDtcgColor(token: DtcgColorToken): string {
  return typeof token.$value === "string" ? token.$value : token.$value.hex;
}

export function resolveDtcgDimension(
  token: DtcgDimensionToken | undefined
): string | undefined {
  if (!token) {
    return undefined;
  }
  return typeof token.$value === "string"
    ? token.$value
    : `${token.$value.value}${token.$value.unit}`;
}

export function extractTokenOverrides(
  tokens: W3CDtcgDesignTokens
): W3cTokenOverrides {
  const c = tokens.color;
  const d = tokens.dimension;
  return {
    surfaceBg: resolveDtcgColor(c.surface),
    cardBg: c.card ? resolveDtcgColor(c.card) : undefined,
    subtleBg: c.subtle ? resolveDtcgColor(c.subtle) : undefined,
    border: c.border ? resolveDtcgColor(c.border) : undefined,
    accent: resolveDtcgColor(c.accent),
    accentText: c.accentText ? resolveDtcgColor(c.accentText) : undefined,
    textPrimary: resolveDtcgColor(c.textPrimary),
    textMuted: c.textMuted ? resolveDtcgColor(c.textMuted) : undefined,
    radius: resolveDtcgDimension(d?.radius),
    gap: resolveDtcgDimension(d?.gap),
    maxWidth: resolveDtcgDimension(d?.maxWidth),
  };
}

export function applyW3cTokenOverrides(
  base: StudioPaletteTokens,
  overrides: W3cTokenOverrides | null | undefined
): StudioPaletteTokens {
  if (!overrides) {
    return base;
  }
  return {
    ...base,
    surfaceBg: overrides.surfaceBg || base.surfaceBg,
    cardBg: overrides.cardBg || base.cardBg,
    subtleBg: overrides.subtleBg || base.subtleBg,
    border: overrides.border || base.border,
    accent: overrides.accent || base.accent,
    accentText: overrides.accentText || base.accentText,
    textPrimary: overrides.textPrimary || base.textPrimary,
    textMuted: overrides.textMuted || base.textMuted,
  };
}

function buildDtcgTokensFromPalette(
  palette: StudioPaletteTokens,
  displayMode: CanvasDisplayMode
): W3CDtcgDesignTokens {
  return {
    $schema: "https://www.designtokens.org/schemas/2025.10/format.json",
    color: {
      surface: {
        $type: "color",
        $value: palette.surfaceBg,
        $description: "Canvas backdrop surface token",
      },
      card: {
        $type: "color",
        $value: palette.cardBg,
      },
      subtle: {
        $type: "color",
        $value: palette.subtleBg,
      },
      border: {
        $type: "color",
        $value: palette.border,
      },
      accent: {
        $type: "color",
        $value: palette.accent,
        $description: "Provider primary accent token",
      },
      accentText: {
        $type: "color",
        $value: palette.accentText,
      },
      textPrimary: {
        $type: "color",
        $value: palette.textPrimary,
      },
      textMuted: {
        $type: "color",
        $value: palette.textMuted,
      },
    },
    dimension: {
      radius: {
        $type: "dimension",
        $value: { value: 10, unit: "px" },
      },
      gap: {
        $type: "dimension",
        $value: { value: displayMode === "compact_320" ? 12 : 18, unit: "px" },
      },
      maxWidth: {
        $type: "dimension",
        $value: {
          value:
            displayMode === "compact_320"
              ? 320
              : displayMode === "inline"
                ? 440
                : 940,
          unit: "px",
        },
      },
    },
  };
}

/**
 * Exports an active Studio ComposedPageSpec as a schema-valid Draft 2020-12 ScreenLayout JSON
 * complete with WAI-ARIA metadata and W3C DTCG v2025.10 tokens.
 */
export function composedSpecToW3cScreenLayout(
  spec: ComposedPageSpec,
  options: {
    providerId: SupportedProviderId;
    darkSurface: boolean;
    displayMode: CanvasDisplayMode;
    customTokens?: W3cTokenOverrides | null;
    customAria?: WaiAriaMetadata | null;
  }
): ScreenLayout {
  const palette = applyW3cTokenOverrides(
    resolveStudioPalette(options.providerId, options.darkSurface),
    options.customTokens
  );

  const waiAria: WaiAriaMetadata = options.customAria ?? {
    landmarkRole:
      spec.layoutMode === "sharepoint_two_third" ? "region" : "main",
    label: spec.title || "Composed Screen",
    description: `${spec.archetypeLabel} accessible landmark`,
    wcagLevel: "AA",
    headingLevel: 1,
    liveRegionPoliteness: "polite",
  };

  const blocks = spec.blocks as [DesignBlock, ...DesignBlock[]];
  const candidate: ScreenLayout = {
    $schema:
      "https://fui.architecture/schemas/axr-contract-001/v0.2/screen-layout.schema.json",
    contractId: "AXR-CONTRACT-001",
    contractVersion: "0.2",
    objectType: "ScreenLayout",
    pageId: spec.pageId,
    title: spec.title,
    routeSlug: spec.routeSlug,
    archetypeLabel: spec.archetypeLabel,
    layoutMode: spec.layoutMode ?? "single",
    ...(spec.layoutTracks ? { layoutTracks: spec.layoutTracks } : {}),
    displayMode: options.displayMode,
    preferredProvider: options.providerId,
    darkSurface: options.darkSurface,
    waiAria,
    designTokens: buildDtcgTokensFromPalette(palette, options.displayMode),
    blocks: blocks as ScreenLayout["blocks"],
  };

  return validateScreenLayout(candidate);
}

function asObj(val: unknown): Record<string, unknown> {
  return val && typeof val === "object" && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : {};
}

function asArr(val: unknown): Array<Record<string, unknown>> {
  return Array.isArray(val)
    ? val.filter((v): v is Record<string, unknown> => Boolean(v && typeof v === "object"))
    : [];
}

function strVal(val: unknown, fallback = ""): string {
  return typeof val === "string" && val.trim().length > 0
    ? val.trim()
    : fallback;
}

function numVal(val: unknown, fallback: number): number {
  return typeof val === "number" && Number.isFinite(val) ? val : fallback;
}

function slugifyRoute(raw: string): string {
  return (
    raw
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "imported-card"
  );
}

function mapAdaptiveColorToStatus(
  color: unknown,
  label: string
): "active" | "pending" | "risk" {
  const lower = String(color ?? "").toLowerCase();
  if (lower === "good" || /active|healthy|resolved|ok|done/i.test(label)) {
    return "active";
  }
  if (lower === "attention" || /risk|error|fail|critical|blocked/i.test(label)) {
    return "risk";
  }
  return "pending";
}

const MAPPABLE_CONTAINER_CHILD_TYPES = new Set([
  "TextBlock",
  "ColumnSet",
  "Table",
  "FactSet",
  "ActionSet",
  "Input.Text",
  "Input.Number",
  "Input.Toggle",
  "Input.ChoiceSet",
]);

function parseContainerToDesignBlock(
  container: Record<string, unknown>,
  idx: number,
  allActions: Array<Record<string, unknown>>,
  seedTs: number
): DesignBlock | null {
  const items = asArr(container.items);
  for (let childIdx = 0; childIdx < items.length; childIdx += 1) {
    const childType = String(items[childIdx]?.type ?? "");
    if (!MAPPABLE_CONTAINER_CHILD_TYPES.has(childType)) {
      throw new ContractValidationError("AdaptiveCardInput", [
        `Unmapped Adaptive Card child element '${childType || "unknown"}' at container[${idx}].items[${childIdx}]`,
      ]);
    }
  }
  const style = strVal(container.style).toLowerCase();
  const textBlocks = items.filter((it) => it.type === "TextBlock");
  const columnSet = items.find((it) => it.type === "ColumnSet");
  const tableEl = items.find((it) => it.type === "Table");
  const factSetEl = items.find((it) => it.type === "FactSet");
  const inputEls = items.filter(
    (it) => typeof it.type === "string" && it.type.startsWith("Input.")
  );

  // 1. Table -> data_table
  if (tableEl) {
    const rawRows = asArr(tableEl.rows);
    const hasHeaderRow =
      tableEl.firstRowAsHeaders !== false && rawRows.length > 0;
    const headerRow = hasHeaderRow ? rawRows[0] : null;
    const bodyRows = hasHeaderRow ? rawRows.slice(1) : rawRows;
    const headerCells = headerRow ? asArr(headerRow.cells) : [];
    const columns =
      headerCells.length > 0
        ? headerCells.map((cell, ci) => {
            const tb = asArr(cell.items).find((x) => x.type === "TextBlock");
            return strVal(tb?.text, `Column ${ci + 1}`);
          })
        : asArr(tableEl.columns).map((_, ci) => `Column ${ci + 1}`);
    const safeCols = columns.length > 0 ? columns : ["Name", "Status"];

    const rows = bodyRows.map((row, ri) => {
      const cells = asArr(row.cells);
      const cellTexts = safeCols.map((_, ci) => {
        const cell = cells[ci];
        const tb = cell
          ? asArr(cell.items).find((x) => x.type === "TextBlock")
          : undefined;
        return strVal(tb?.text, "-");
      });
      const lastCell = cells[safeCols.length - 1];
      const lastTb = lastCell
        ? asArr(lastCell.items).find((x) => x.type === "TextBlock")
        : undefined;
      const statusLabel = cellTexts[cellTexts.length - 1] || "Active";
      return {
        id: `ac-row-${idx}-${ri + 1}`,
        cells: cellTexts,
        status: mapAdaptiveColorToStatus(lastTb?.color, statusLabel),
        statusLabel,
      };
    });

    return {
      id: `ac-table-${seedTs}-${idx}`,
      type: "data_table",
      title: strVal(textBlocks[0]?.text, "Imported Table"),
      columns: safeCols,
      rows,
    };
  }

  // 2. Controls Bar (Input.Number + Input.Toggle with ctrl_* id or range)
  const numInput = inputEls.find((el) => el.type === "Input.Number");
  const toggleInputs = inputEls.filter((el) => el.type === "Input.Toggle");
  if (
    numInput &&
    toggleInputs.length === 1 &&
    (String(numInput.id ?? "").startsWith("ctrl_") || inputEls.length === 2)
  ) {
    const headerText = strVal(textBlocks[0]?.text, "Controls · Value: 0");
    const titlePart = headerText.includes(" · ")
      ? headerText.split(" · ")[0].trim()
      : headerText;
    const min = numVal(numInput.min, 0);
    const maxRaw = numVal(numInput.max, Math.max(min + 100, 100));
    const max = maxRaw > min ? maxRaw : min + 100;
    const val = numVal(numInput.value, min);
    const toggle = toggleInputs[0];
    return {
      id: `ac-ctrl-${seedTs}-${idx}`,
      type: "controls_bar",
      title: titlePart || "Filter Controls",
      sliderLabel: strVal(numInput.label, "Value"),
      sliderMin: min,
      sliderMax: max,
      sliderStep: Math.max(1, Math.round((max - min) / 20)),
      sliderValue: Math.min(max, Math.max(min, val)),
      sliderUnitPrefix: headerText.includes("€")
        ? "€"
        : headerText.includes("$")
          ? "$"
          : undefined,
      toggleLabel: strVal(toggle.title ?? toggle.label, "Enabled"),
      toggleActive: String(toggle.value) === "true",
    };
  }

  // 3. Checklist (multiple Input.Toggle with zero other inputs)
  if (toggleInputs.length > 0 && inputEls.length === toggleInputs.length) {
    const rawTitle = strVal(textBlocks[0]?.text, "Task Checklist");
    const cleanedTitle = rawTitle.replace(/\s*\(\d+\s*\/\s*\d+\s*done\)\s*$/i, "").trim();
    return {
      id: `ac-check-${seedTs}-${idx}`,
      type: "checklist",
      title: cleanedTitle || "Task Checklist",
      filter: "all",
      items: toggleInputs.map((tg, ti) => {
        const fullLabel = strVal(tg.title ?? tg.label, `Task ${ti + 1}`);
        const tagMatch = /^\[([^\]]+)\]\s*(.+)$/.exec(fullLabel);
        return {
          id: strVal(tg.id, `ac-chk-${idx}-${ti + 1}`),
          tag: tagMatch ? tagMatch[1].trim() : "Adaptive",
          text: tagMatch ? tagMatch[2].trim() : fullLabel,
          done: String(tg.value) === "true",
        };
      }),
    };
  }

  // 4. Form Card (Input.Text / Input.ChoiceSet / single Input)
  if (inputEls.length > 0) {
    const submitAction = allActions.find((act) => {
      const data = asObj(act.data);
      return (
        act.type === "Action.Submit" &&
        (data.axrAction === "submit_form" ||
          data.title === strVal(textBlocks[0]?.text))
      );
    }) ?? allActions.find((act) => act.type === "Action.Submit");

    return {
      id: `ac-form-${seedTs}-${idx}`,
      type: "form_card",
      title: strVal(textBlocks[0]?.text, "Adaptive Input Form"),
      subtitle: textBlocks[1] ? strVal(textBlocks[1].text) : undefined,
      submitLabel: strVal(submitAction?.title, "Submit Form"),
      fields: inputEls.map((el, fi) => {
        const kindRaw = String(el.type);
        const kind =
          kindRaw === "Input.Toggle"
            ? ("toggle" as const)
            : kindRaw === "Input.ChoiceSet"
              ? ("select" as const)
              : String(el.style ?? "").toLowerCase() === "email"
                ? ("email" as const)
                : ("text" as const);
        const options =
          kind === "select"
            ? asArr(el.choices).map((ch) =>
                strVal(ch.title ?? ch.value, "Option")
              )
            : undefined;
        return {
          id: strVal(el.id, `ac_field_${idx}_${fi + 1}`),
          label: strVal(el.label ?? el.title ?? el.id, `Field ${fi + 1}`),
          kind,
          placeholder:
            typeof el.placeholder === "string" ? el.placeholder : undefined,
          options: options && options.length > 0 ? options : undefined,
          value:
            typeof el.value === "string"
              ? el.value
              : kind === "toggle"
                ? "false"
                : options?.[0] ?? "",
        };
      }),
    };
  }

  // 5. FactSet -> Chart (bar glyph █) OR KPI Grid (external Adaptive FactSet)
  if (factSetEl) {
    const facts = asArr(factSetEl.facts);
    if (facts.length > 0) {
      const isChart = facts.some((f) => String(f.value ?? "").includes("█"));
      if (isChart) {
        const firstVal = String(facts[0]?.value ?? "");
        const prefixMatch = /^█+\s*([€$])/.exec(firstVal);
        return {
          id: `ac-chart-${seedTs}-${idx}`,
          type: "chart",
          title: strVal(textBlocks[0]?.text, "Metrics Trend"),
          subtitle: textBlocks[1] ? strVal(textBlocks[1].text) : undefined,
          unitPrefix: prefixMatch ? prefixMatch[1] : undefined,
          points: facts.map((f, fi) => {
            const raw = strVal(f.value, "0").replace(/^█+\s*/u, "");
            const digits = raw.replace(/[^0-9.-]/g, "");
            const num = Number(digits);
            return {
              label: strVal(f.title, `P${fi + 1}`),
              value: Number.isFinite(num) ? num : 0,
            };
          }),
        };
      }
      return {
        id: `ac-kpi-facts-${seedTs}-${idx}`,
        type: "kpi_grid",
        title: strVal(textBlocks[0]?.text, "Key Facts"),
        items: facts.map((f, fi) => ({
          id: `ac-fact-${idx}-${fi + 1}`,
          label: strVal(f.title, `Metric ${fi + 1}`),
          value: strVal(f.value, "-"),
          delta: "Adaptive FactSet",
          positive: true,
        })),
      };
    }
  }

  // 6. Hero (Container style=emphasis with ExtraLarge/Large TextBlock OR Hero CTA actions)
  const heroHeadline = textBlocks.find(
    (t) =>
      String(t.size ?? "").toLowerCase() === "extralarge" ||
      (style === "emphasis" && textBlocks.length >= 2 && !columnSet)
  );
  if (
    heroHeadline &&
    (!columnSet ||
      asArr(columnSet.columns).every((col) => {
        const colTbs = asArr(col.items).filter((x) => x.type === "TextBlock");
        return colTbs.length === 2 && !String(colTbs[0]?.text ?? "").startsWith("•");
      }))
  ) {
    const eyebrowTb = textBlocks.find(
      (t) => t !== heroHeadline && String(t.color ?? "").toLowerCase() === "accent"
    );
    const subheadlineTb = textBlocks.find(
      (t) => t !== heroHeadline && t !== eyebrowTb
    );
    const primaryAct =
      allActions.find((a) => asObj(a.data).axrAction === "hero_primary_cta") ??
      allActions[0];
    const secondaryAct =
      allActions.find((a) => asObj(a.data).axrAction === "hero_secondary_cta") ??
      allActions[1];
    const highlights = columnSet
      ? asArr(columnSet.columns).map((col, ci) => {
          const tbs = asArr(col.items).filter((x) => x.type === "TextBlock");
          return {
            label: strVal(tbs[0]?.text, `Highlight ${ci + 1}`),
            value: strVal(tbs[1]?.text, "-"),
          };
        })
      : undefined;

    return {
      id: `ac-hero-${seedTs}-${idx}`,
      type: "hero",
      eyebrow: eyebrowTb ? strVal(eyebrowTb.text) : undefined,
      headline: strVal(heroHeadline.text, "Imported Adaptive Card"),
      subheadline: strVal(subheadlineTb?.text, "Loaded from Adaptive Card v1.5 JSON"),
      primaryCta: strVal(primaryAct?.title, "Continue"),
      secondaryCta: secondaryAct ? strVal(secondaryAct.title) : undefined,
      highlights: highlights && highlights.length > 0 ? highlights : undefined,
    };
  }

  // 7. ColumnSet -> Pricing Tiers | Kanban | KPI Grid | Card Grid
  if (columnSet) {
    const cols = asArr(columnSet.columns);
    if (cols.length > 0) {
      const firstColItems = asArr(cols[0].items).filter(
        (x) => x.type === "TextBlock"
      );

      // 7a. Pricing Tiers (contains €/seat/mo)
      if (firstColItems.some((tb) => String(tb.text ?? "").includes("/seat/mo"))) {
        const quoteAct = allActions.find(
          (a) => asObj(a.data).axrAction === "request_quote"
        );
        const quoteData = asObj(quoteAct?.data);
        const seatTb = textBlocks.find((tb) =>
          /^Team Seats:\s*\d+/i.test(strVal(tb.text))
        );
        const seatCount =
          typeof quoteData.seatCount === "number" && quoteData.seatCount >= 1
            ? quoteData.seatCount
            : Math.max(
                1,
                Number(strVal(seatTb?.text, "25").replace(/[^0-9]/g, "")) || 25
              );
        const annualBilling = Boolean(quoteData.annualBilling);

        return {
          id: `ac-pricing-${seedTs}-${idx}`,
          type: "pricing_tiers",
          title: strVal(textBlocks[0]?.text, "Team Pricing"),
          seatCount,
          annualBilling,
          tiers: cols.map((col, ti) => {
            const tbs = asArr(col.items).filter((x) => x.type === "TextBlock");
            const perSeatRaw = strVal(tbs[2]?.text, "€0");
            const effective = Math.max(
              0,
              Number(perSeatRaw.replace(/[^0-9.]/g, "")) || 0
            );
            const monthlyPerSeatEur = annualBilling
              ? Math.round(effective / 0.8)
              : effective;
            const featuresRaw = strVal(tbs[3]?.text, "Included");
            return {
              id: `ac-tier-${idx}-${ti + 1}`,
              name: strVal(tbs[0]?.text, `Tier ${ti + 1}`),
              monthlyPerSeatEur,
              description: strVal(tbs[1]?.text, "Adaptive pricing tier"),
              features: featuresRaw
                .split(" · ")
                .map((s) => s.trim())
                .filter(Boolean),
              highlighted: strVal(col.style).toLowerCase() === "accent",
            };
          }),
        };
      }

      // 7b. Kanban (bulleted cards `• title [tag]`)
      if (
        cols.some((c) =>
          asArr(c.items).some((it) => String(it.text ?? "").startsWith("• "))
        )
      ) {
        return {
          id: `ac-kanban-${seedTs}-${idx}`,
          type: "kanban",
          title: strVal(textBlocks[0]?.text, "Workflow Board"),
          columns: cols.map((col, ci) => {
            const tbs = asArr(col.items).filter((x) => x.type === "TextBlock");
            const rawHeader = strVal(tbs[0]?.text, `Column ${ci + 1}`);
            const label = rawHeader.replace(/\s*\(\d+\)\s*$/, "").trim() || rawHeader;
            const cards = tbs.slice(1).map((cardTb, ki) => {
              const rawText = strVal(cardTb.text, "Task");
              const m = /^•\s*(.+?)\s*\[([^\]]+)\]\s*$/.exec(rawText);
              return {
                id: `ac-kcard-${idx}-${ci}-${ki + 1}`,
                title: m ? m[1].trim() : rawText.replace(/^•\s*/, ""),
                tag: m ? m[2].trim() : "Work",
              };
            });
            return {
              id: `ac-kcol-${idx}-${ci + 1}`,
              label,
              cards,
            };
          }),
        };
      }

      // 7c. KPI Grid (3 textBlocks with Large middle value + Good/Attention delta)
      if (
        firstColItems.length === 3 &&
        String(firstColItems[1]?.size ?? "").toLowerCase() === "large"
      ) {
        return {
          id: `ac-kpi-${seedTs}-${idx}`,
          type: "kpi_grid",
          title: textBlocks[0] ? strVal(textBlocks[0].text) : undefined,
          items: cols.map((col, ki) => {
            const tbs = asArr(col.items).filter((x) => x.type === "TextBlock");
            const deltaColor = strVal(tbs[2]?.color).toLowerCase();
            return {
              id: `ac-kpi-item-${idx}-${ki + 1}`,
              label: strVal(tbs[0]?.text, `KPI ${ki + 1}`),
              value: strVal(tbs[1]?.text, "0"),
              delta: strVal(tbs[2]?.text, ""),
              positive: deltaColor !== "attention",
            };
          }),
        };
      }

      // 7d. Default ColumnSet -> Card Grid
      return {
        id: `ac-cards-${seedTs}-${idx}`,
        type: "card_grid",
        title: textBlocks[0] ? strVal(textBlocks[0].text) : undefined,
        columns: cols.length >= 3 ? 3 : 2,
        cards: cols.map((col, ci) => {
          const tbs = asArr(col.items).filter((x) => x.type === "TextBlock");
          const hasAccentBadge =
            tbs.length >= 2 &&
            String(tbs[0]?.color ?? "").toLowerCase() === "accent" &&
            String(tbs[0]?.size ?? "").toLowerCase() === "small";
          const offset = hasAccentBadge ? 1 : 0;
          return {
            id: `ac-card-${idx}-${ci + 1}`,
            badge: hasAccentBadge ? strVal(tbs[0]?.text) : undefined,
            title: strVal(tbs[offset]?.text, `Card ${ci + 1}`),
            description: strVal(tbs[offset + 1]?.text, "Adaptive Column Card"),
            metric: tbs[offset + 2] ? strVal(tbs[offset + 2].text) : undefined,
          };
        }),
      };
    }
  }

  // 8. FAQ (pairs starting with Q:)
  const qTexts = textBlocks.filter((t) =>
    strVal(t.text).startsWith("Q: ")
  );
  if (qTexts.length > 0) {
    const itemsList: Array<{ id: string; question: string; answer: string }> = [];
    for (let i = 0; i < textBlocks.length; i += 1) {
      const txt = strVal(textBlocks[i].text);
      if (txt.startsWith("Q: ")) {
        const answer = strVal(textBlocks[i + 1]?.text, "Verified answer.");
        itemsList.push({
          id: `ac-faq-${idx}-${itemsList.length + 1}`,
          question: txt.slice(3).trim(),
          answer,
        });
      }
    }
    if (itemsList.length > 0) {
      return {
        id: `ac-faq-${seedTs}-${idx}`,
        type: "faq",
        title:
          textBlocks[0] && !strVal(textBlocks[0].text).startsWith("Q: ")
            ? strVal(textBlocks[0].text)
            : "Frequently Asked Questions",
        items: itemsList,
      };
    }
  }

  // 9. Callout / Text Container fallback
  if (textBlocks.length > 0) {
    const tone: "info" | "success" | "warning" | "error" =
      style === "good"
        ? "success"
        : style === "warning"
          ? "warning"
          : style === "attention"
            ? "error"
            : "info";
    return {
      id: `ac-callout-${seedTs}-${idx}`,
      type: "callout",
      tone,
      title: strVal(textBlocks[0]?.text, "Adaptive Card Section"),
      body: strVal(
        textBlocks
          .slice(1)
          .map((t) => strVal(t.text))
          .filter(Boolean)
          .join(" · "),
        strVal(textBlocks[0]?.text, "Imported from Adaptive Card v1.5")
      ),
    };
  }

  return null;
}

/**
 * Bidirectional converter: parses & decompiles a schema-validated Microsoft Adaptive Card v1.5
 * JSON document into a strict W3C ScreenLayout (Draft 2020-12 + WAI-ARIA + W3C DTCG v2025.10).
 */
export function decompileAdaptiveCardToScreenLayout(
  card: AdaptiveCardInput,
  options: {
    providerId: SupportedProviderId;
    darkSurface: boolean;
    displayMode: CanvasDisplayMode;
  }
): ScreenLayout {
  const seedTs = Date.now();
  const bodyEls = asArr(card.body);
  const cardActions = asArr(card.actions);

  let title = "Imported Adaptive Card";
  let archetypeLabel = "Microsoft Adaptive Card v1.5";
  let layoutMode: CanvasLayoutMode = "single";
  let detectedMode: CanvasDisplayMode = options.displayMode;
  let contentEls = bodyEls;

  // Detect standard Studio header container at body[0]
  if (bodyEls.length > 1 && bodyEls[0].type === "Container" && !bodyEls[0].separator) {
    const headerTbs = asArr(bodyEls[0].items).filter((x) => x.type === "TextBlock");
    const subtitleTxt = strVal(headerTbs[1]?.text);
    if (
      headerTbs.length >= 2 &&
      subtitleTxt.includes("Microsoft Adaptive Card v1.5")
    ) {
      title = strVal(headerTbs[0]?.text, title);
      const parts = subtitleTxt.split(" · ");
      if (parts[0]?.trim()) {
        archetypeLabel = parts[0].trim();
      }
      if (/Mode:\s*(fullscreen|inline|compact_320)/i.test(subtitleTxt)) {
        const match = /Mode:\s*(fullscreen|inline|compact_320)/i.exec(subtitleTxt);
        if (match) {
          detectedMode = match[1].toLowerCase() as CanvasDisplayMode;
        }
      }
      if (/Look Book/i.test(archetypeLabel)) {
        layoutMode = "sharepoint_two_third";
      }
      contentEls = bodyEls.slice(1);
    }
  } else if (bodyEls[0]?.type === "TextBlock") {
    title = strVal(bodyEls[0].text, title);
  }

  const parsedBlocks: DesignBlock[] = [];
  const looseTopItems: Array<Record<string, unknown>> = [];

  contentEls.forEach((el, idx) => {
    if (el.type === "Container") {
      const containerActions = [
        ...asArr(el.actions),
        ...asArr(el.items)
          .filter((sub) => sub.type === "ActionSet")
          .flatMap((as) => asArr(as.actions)),
        ...cardActions,
      ];
      const block = parseContainerToDesignBlock(
        el,
        idx,
        containerActions,
        seedTs
      );
      if (!block) {
        throw new ContractValidationError("AdaptiveCardInput", [
          `Unmapped empty or unsupported Container at body[${idx}] (fail-closed: partial silent drop prevented)`,
        ]);
      }
      parsedBlocks.push(block);
    } else if (el.type === "ActionSet") {
      looseTopItems.push(el);
    } else if (
      el.type === "Table" ||
      el.type === "FactSet" ||
      el.type === "ColumnSet" ||
      el.type === "TextBlock" ||
      String(el.type ?? "").startsWith("Input.")
    ) {
      looseTopItems.push(el);
    } else {
      throw new ContractValidationError("AdaptiveCardInput", [
        `Unmapped Adaptive Card element '${String(el.type)}' at body[${idx}]`,
      ]);
    }
  });

  if (looseTopItems.length > 0) {
    // Support external hand-authored flat Adaptive Cards (elements directly under card.body)
    const flatActions = [
      ...looseTopItems
        .filter((x) => x.type === "ActionSet")
        .flatMap((x) => asArr(x.actions)),
      ...cardActions,
    ];
    const nonActionItems = looseTopItems.filter((x) => x.type !== "ActionSet");
    const inputs = nonActionItems.filter((x) =>
      String(x.type ?? "").startsWith("Input.")
    );
    const tables = nonActionItems.filter((x) => x.type === "Table");
    const factSets = nonActionItems.filter((x) => x.type === "FactSet");
    const colSets = nonActionItems.filter((x) => x.type === "ColumnSet");
    const textEls = nonActionItems.filter((x) => x.type === "TextBlock");

    for (const [ti, tbl] of tables.entries()) {
      const blk = parseContainerToDesignBlock(
        { type: "Container", items: [tbl] },
        100 + ti,
        flatActions,
        seedTs
      );
      if (blk) parsedBlocks.push(blk);
    }
    for (const [fi, fsEl] of factSets.entries()) {
      const blk = parseContainerToDesignBlock(
        { type: "Container", items: [fsEl] },
        200 + fi,
        flatActions,
        seedTs
      );
      if (blk) parsedBlocks.push(blk);
    }
    for (const [ci, csEl] of colSets.entries()) {
      const blk = parseContainerToDesignBlock(
        { type: "Container", items: [csEl] },
        300 + ci,
        flatActions,
        seedTs
      );
      if (blk) parsedBlocks.push(blk);
    }
    if (inputs.length > 0) {
      const blk = parseContainerToDesignBlock(
        {
          type: "Container",
          items: [...textEls.slice(0, 2), ...inputs],
        },
        400,
        flatActions,
        seedTs
      );
      if (blk) parsedBlocks.push(blk);
    } else if (textEls.length > 0 && parsedBlocks.length === 0) {
      const blk = parseContainerToDesignBlock(
        { type: "Container", style: "emphasis", items: textEls },
        500,
        flatActions,
        seedTs
      );
      if (blk) parsedBlocks.push(blk);
    } else if (textEls.length > 1) {
      const blk = parseContainerToDesignBlock(
        { type: "Container", style: "default", items: textEls },
        600,
        flatActions,
        seedTs
      );
      if (blk) parsedBlocks.push(blk);
    }
  }

  if (parsedBlocks.length === 0) {
    throw new ContractValidationError("AdaptiveCardInput", [
      "Adaptive Card body contains no mappable UI blocks (fail-closed).",
    ]);
  }

  const palette = resolveStudioPalette(options.providerId, options.darkSurface);
  const candidate: ScreenLayout = {
    $schema:
      "https://fui.architecture/schemas/axr-contract-001/v0.2/screen-layout.schema.json",
    contractId: "AXR-CONTRACT-001",
    contractVersion: "0.2",
    objectType: "ScreenLayout",
    pageId: `ac-import-${seedTs}`,
    title,
    routeSlug: `imported/${slugifyRoute(title)}`,
    archetypeLabel,
    layoutMode,
    displayMode: detectedMode,
    preferredProvider: options.providerId,
    darkSurface: options.darkSurface,
    waiAria: {
      landmarkRole: "region",
      label: title,
      description: `Bidirectionally imported from Microsoft Adaptive Card v${card.version}`,
      wcagLevel: "AA",
      headingLevel: 1,
      liveRegionPoliteness: "polite",
    },
    designTokens: buildDtcgTokensFromPalette(palette, detectedMode),
    blocks: parsedBlocks as [DesignBlock, ...DesignBlock[]] as ScreenLayout["blocks"],
  };

  return validateScreenLayout(candidate);
}

/**
 * Parses and fail-closed validates an incoming layout JSON document (either a W3C ScreenLayout
 * conforming to `screen-layout.schema.json` or a Microsoft Adaptive Card v1.5 document).
 */
export function loadScreenLayoutFromParsed(
  parsed: unknown,
  options: {
    providerId: SupportedProviderId;
    darkSurface: boolean;
    displayMode: CanvasDisplayMode;
  }
): LoadedScreenLayoutResult {
  const record = asObj(parsed);

  if (record.type === "AdaptiveCard") {
    const validatedCard = validateAdaptiveCardInput(parsed);
    const layout = decompileAdaptiveCardToScreenLayout(validatedCard, options);
    const spec: ComposedPageSpec = {
      pageId: layout.pageId,
      title: layout.title,
      routeSlug: layout.routeSlug,
      archetypeLabel: layout.archetypeLabel,
      layoutMode: layout.layoutMode,
      layoutTracks: layout.layoutTracks,
      blocks: layout.blocks,
    };
    return {
      sourceFormat: "adaptive-card-v1.5",
      layout,
      spec,
      tokenOverrides: extractTokenOverrides(layout.designTokens),
      waiAria: layout.waiAria,
      displayMode: layout.displayMode,
      preferredProvider: layout.preferredProvider,
      darkSurface: layout.darkSurface,
    };
  }

  const layout = validateScreenLayout(parsed);
  const spec: ComposedPageSpec = {
    pageId: layout.pageId,
    title: layout.title,
    routeSlug: layout.routeSlug,
    archetypeLabel: layout.archetypeLabel,
    layoutMode: layout.layoutMode,
    layoutTracks: layout.layoutTracks,
    blocks: layout.blocks,
  };
  return {
    sourceFormat: "fui-w3c-screen-layout",
    layout,
    spec,
    tokenOverrides: extractTokenOverrides(layout.designTokens),
    waiAria: layout.waiAria,
    displayMode: layout.displayMode,
    preferredProvider: layout.preferredProvider,
    darkSurface: layout.darkSurface,
  };
}

/**
 * Parses and fail-closed validates an incoming layout JSON document (either a W3C ScreenLayout
 * conforming to `screen-layout.schema.json` or a Microsoft Adaptive Card v1.5 document).
 */
export function loadScreenLayoutFromJson(
  rawJson: string,
  options: {
    providerId: SupportedProviderId;
    darkSurface: boolean;
    displayMode: CanvasDisplayMode;
  }
): LoadedScreenLayoutResult {
  const parsed = parseContractJson(rawJson);
  return loadScreenLayoutFromParsed(parsed, options);
}
