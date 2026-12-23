import type {
  CalloutBlock,
  CanvasDisplayMode,
  CardGridBlock,
  ChartBlock,
  ChecklistBlock,
  ComposedPageSpec,
  ControlsBarBlock,
  DataTableBlock,
  DesignBlock,
  FaqBlock,
  FormCardBlock,
  HeroBlock,
  KanbanBlock,
  KpiGridBlock,
  PricingTiersBlock,
} from "./designBlockCatalog";

export interface AdaptiveCardDocument {
  $schema: string;
  type: "AdaptiveCard";
  version: "1.5";
  body: Array<Record<string, unknown>>;
  actions?: Array<Record<string, unknown>>;
  [k: string]: unknown;
}

function mapHeroBlock(
  block: HeroBlock,
  actions: Array<Record<string, unknown>>
): Record<string, unknown> {
  const items: Array<Record<string, unknown>> = [];
  if (block.eyebrow) {
    items.push({
      type: "TextBlock",
      text: block.eyebrow.toUpperCase(),
      size: "Small",
      weight: "Bolder",
      color: "Accent",
      wrap: true,
    });
  }
  items.push({
    type: "TextBlock",
    text: block.headline,
    size: "ExtraLarge",
    weight: "Bolder",
    wrap: true,
  });
  items.push({
    type: "TextBlock",
    text: block.subheadline,
    isSubtle: true,
    wrap: true,
  });

  if (block.highlights && block.highlights.length > 0) {
    items.push({
      type: "ColumnSet",
      separator: true,
      spacing: "Medium",
      columns: block.highlights.map((h) => ({
        type: "Column",
        width: "stretch",
        items: [
          { type: "TextBlock", text: h.label, size: "Small", isSubtle: true, wrap: true },
          {
            type: "TextBlock",
            text: h.value,
            weight: "Bolder",
            spacing: "None",
            wrap: true,
          },
        ],
      })),
    });
  }

  actions.push({
    type: "Action.Submit",
    title: block.primaryCta,
    style: "positive",
    data: { axrAction: "hero_primary_cta", label: block.primaryCta },
  });
  if (block.secondaryCta) {
    actions.push({
      type: "Action.Submit",
      title: block.secondaryCta,
      data: { axrAction: "hero_secondary_cta", label: block.secondaryCta },
    });
  }

  return {
    type: "Container",
    style: "emphasis",
    bleed: false,
    items,
  };
}

function mapKpiGridBlock(block: KpiGridBlock): Record<string, unknown> {
  const items: Array<Record<string, unknown>> = [];
  if (block.title) {
    items.push({
      type: "TextBlock",
      text: block.title,
      size: "Medium",
      weight: "Bolder",
      wrap: true,
    });
  }
  items.push({
    type: "ColumnSet",
    columns: block.items.map((kpi) => ({
      type: "Column",
      width: "stretch",
      style: "emphasis",
      items: [
        { type: "TextBlock", text: kpi.label, size: "Small", isSubtle: true, wrap: true },
        {
          type: "TextBlock",
          text: kpi.value,
          size: "Large",
          weight: "Bolder",
          spacing: "Small",
          wrap: true,
        },
        {
          type: "TextBlock",
          text: kpi.delta,
          size: "Small",
          weight: "Bolder",
          color: kpi.positive ? "Good" : "Attention",
          spacing: "None",
          wrap: true,
        },
      ],
    })),
  });
  return { type: "Container", separator: true, items };
}

function mapChartBlock(block: ChartBlock): Record<string, unknown> {
  const prefix = block.unitPrefix ?? "";
  const maxVal = Math.max(...block.points.map((p) => p.value), 1);
  return {
    type: "Container",
    separator: true,
    items: [
      {
        type: "TextBlock",
        text: block.title,
        size: "Medium",
        weight: "Bolder",
        wrap: true,
      },
      ...(block.subtitle
        ? [{ type: "TextBlock", text: block.subtitle, size: "Small", isSubtle: true, spacing: "None", wrap: true }]
        : []),
      {
        type: "FactSet",
        facts: block.points.map((p) => {
          const bars = Math.max(1, Math.round((p.value / maxVal) * 8));
          return {
            title: p.label,
            value: `${"█".repeat(bars)} ${prefix}${p.value.toLocaleString("en-US")}`,
          };
        }),
      },
    ],
  };
}

function mapDataTableBlock(block: DataTableBlock): Record<string, unknown> {
  const items: Array<Record<string, unknown>> = [
    {
      type: "TextBlock",
      text: block.title,
      size: "Medium",
      weight: "Bolder",
      wrap: true,
    },
    {
      type: "Table",
      firstRowAsHeaders: true,
      showGridLines: true,
      columns: block.columns.map(() => ({ width: 1 })),
      rows: [
        {
          type: "TableRow",
          style: "accent",
          cells: block.columns.map((col) => ({
            type: "TableCell",
            items: [{ type: "TextBlock", text: col, weight: "Bolder", wrap: true }],
          })),
        },
        ...block.rows.map((row) => ({
          type: "TableRow",
          cells: row.cells.map((cell, idx) => ({
            type: "TableCell",
            items: [
              {
                type: "TextBlock",
                text: idx === row.cells.length - 1 ? row.statusLabel : cell,
                wrap: true,
                color:
                  idx === row.cells.length - 1
                    ? row.status === "active"
                      ? "Good"
                      : row.status === "pending"
                        ? "Warning"
                        : "Attention"
                    : "Default",
              },
            ],
          })),
        })),
      ],
    },
  ];
  return { type: "Container", separator: true, items };
}

function mapCardGridBlock(block: CardGridBlock): Record<string, unknown> {
  const items: Array<Record<string, unknown>> = [];
  if (block.title) {
    items.push({
      type: "TextBlock",
      text: block.title,
      size: "Medium",
      weight: "Bolder",
      wrap: true,
    });
  }
  items.push({
    type: "ColumnSet",
    columns: block.cards.map((c) => ({
      type: "Column",
      width: "stretch",
      style: "emphasis",
      items: [
        ...(c.badge
          ? [{ type: "TextBlock", text: c.badge, size: "Small", weight: "Bolder", color: "Accent", wrap: true }]
          : []),
        { type: "TextBlock", text: c.title, weight: "Bolder", wrap: true },
        { type: "TextBlock", text: c.description, size: "Small", isSubtle: true, wrap: true },
        ...(c.metric
          ? [{ type: "TextBlock", text: c.metric, weight: "Bolder", spacing: "Small", wrap: true }]
          : []),
      ],
    })),
  });
  return { type: "Container", separator: true, items };
}

function mapControlsBarBlock(block: ControlsBarBlock): Record<string, unknown> {
  const prefix = block.sliderUnitPrefix ?? "";
  return {
    type: "Container",
    style: "emphasis",
    separator: true,
    items: [
      {
        type: "TextBlock",
        text: `${block.title} · ${block.sliderLabel}: ${prefix}${block.sliderValue.toLocaleString("en-US")}`,
        weight: "Bolder",
        wrap: true,
      },
      {
        type: "Input.Number",
        id: `ctrl_val_${block.id}`,
        label: block.sliderLabel,
        min: block.sliderMin,
        max: block.sliderMax,
        value: block.sliderValue,
      },
      {
        type: "Input.Toggle",
        id: `ctrl_toggle_${block.id}`,
        title: block.toggleLabel,
        value: block.toggleActive ? "true" : "false",
        valueOn: "true",
        valueOff: "false",
      },
    ],
  };
}

function mapPricingBlock(
  block: PricingTiersBlock,
  actions: Array<Record<string, unknown>>
): Record<string, unknown> {
  const items: Array<Record<string, unknown>> = [
    {
      type: "TextBlock",
      text: block.title,
      size: "Medium",
      weight: "Bolder",
      wrap: true,
    },
    {
      type: "TextBlock",
      text: `Team Seats: ${block.seatCount.toLocaleString("en-US")}`,
      size: "Small",
      weight: "Bolder",
      spacing: "None",
      wrap: true,
    },
    {
      type: "ColumnSet",
      columns: block.tiers.map((tier) => {
        const effective = block.annualBilling
          ? Math.round(tier.monthlyPerSeatEur * 0.8)
          : tier.monthlyPerSeatEur;
        const total = effective * block.seatCount;
        return {
          type: "Column",
          width: "stretch",
          style: tier.highlighted ? "accent" : "emphasis",
          items: [
            { type: "TextBlock", text: tier.name, weight: "Bolder", wrap: true },
            {
              type: "TextBlock",
              text: `€${total.toLocaleString("en-US")}/mo`,
              size: "Large",
              weight: "Bolder",
              wrap: true,
            },
            {
              type: "TextBlock",
              text: `€${effective.toLocaleString("en-US")}/seat/mo`,
              size: "Small",
              isSubtle: true,
              spacing: "None",
              wrap: true,
            },
            {
              type: "TextBlock",
              text: tier.features.join(" · "),
              size: "Small",
              wrap: true,
            },
          ],
        };
      }),
    },
  ];
  actions.push({
    type: "Action.Submit",
    title: "Request Pricing Quote",
    data: {
      axrAction: "request_quote",
      seatCount: block.seatCount,
      annualBilling: block.annualBilling,
    },
  });
  return { type: "Container", separator: true, items };
}

function mapKanbanBlock(block: KanbanBlock): Record<string, unknown> {
  return {
    type: "Container",
    separator: true,
    items: [
      {
        type: "TextBlock",
        text: block.title,
        size: "Medium",
        weight: "Bolder",
        wrap: true,
      },
      {
        type: "ColumnSet",
        columns: block.columns.map((col) => ({
          type: "Column",
          width: "stretch",
          style: "emphasis",
          items: [
            {
              type: "TextBlock",
              text: `${col.label} (${col.cards.length})`,
              weight: "Bolder",
              wrap: true,
            },
            ...col.cards.map((card) => ({
              type: "TextBlock",
              text: `• ${card.title} [${card.tag}]`,
              size: "Small",
              wrap: true,
            })),
          ],
        })),
      },
    ],
  };
}

function mapFormCardBlock(
  block: FormCardBlock,
  actions: Array<Record<string, unknown>>
): Record<string, unknown> {
  const items: Array<Record<string, unknown>> = [
    {
      type: "TextBlock",
      text: block.title,
      size: "Medium",
      weight: "Bolder",
      wrap: true,
    },
  ];
  if (block.subtitle) {
    items.push({
      type: "TextBlock",
      text: block.subtitle,
      size: "Small",
      isSubtle: true,
      spacing: "None",
      wrap: true,
    });
  }

  for (const field of block.fields) {
    if (field.kind === "toggle") {
      items.push({
        type: "Input.Toggle",
        id: field.id,
        title: field.label,
        value: field.value === "true" ? "true" : "false",
        valueOn: "true",
        valueOff: "false",
      });
    } else if (field.kind === "select") {
      items.push({
        type: "Input.ChoiceSet",
        id: field.id,
        label: field.label,
        style: "compact",
        value: field.value,
        choices: (field.options ?? []).map((opt) => ({
          title: opt,
          value: opt,
        })),
      });
    } else {
      items.push({
        type: "Input.Text",
        id: field.id,
        label: field.label,
        style: field.kind === "email" ? "Email" : "Text",
        placeholder: field.placeholder ?? "",
        value: field.value,
      });
    }
  }

  actions.push({
    type: "Action.Submit",
    title: block.submitLabel,
    style: "positive",
    data: { axrAction: "submit_form", blockId: block.id, title: block.title },
  });

  return { type: "Container", separator: true, items };
}

function mapChecklistBlock(block: ChecklistBlock): Record<string, unknown> {
  const doneCount = block.items.filter((i) => i.done).length;
  return {
    type: "Container",
    separator: true,
    items: [
      {
        type: "TextBlock",
        text: `${block.title} (${doneCount} / ${block.items.length} done)`,
        size: "Medium",
        weight: "Bolder",
        wrap: true,
      },
      ...block.items.map((item) => ({
        type: "Input.Toggle",
        id: item.id,
        title: `[${item.tag}] ${item.text}`,
        value: item.done ? "true" : "false",
        valueOn: "true",
        valueOff: "false",
      })),
    ],
  };
}

function mapFaqBlock(block: FaqBlock): Record<string, unknown> {
  return {
    type: "Container",
    separator: true,
    items: [
      {
        type: "TextBlock",
        text: block.title,
        size: "Medium",
        weight: "Bolder",
        wrap: true,
      },
      ...block.items.flatMap((it) => [
        { type: "TextBlock", text: `Q: ${it.question}`, weight: "Bolder", wrap: true },
        {
          type: "TextBlock",
          text: it.answer,
          size: "Small",
          isSubtle: true,
          spacing: "None",
          wrap: true,
        },
      ]),
    ],
  };
}

function mapCalloutBlock(block: CalloutBlock): Record<string, unknown> {
  const styleMap: Record<CalloutBlock["tone"], string> = {
    info: "accent",
    success: "good",
    warning: "warning",
    error: "attention",
  };
  return {
    type: "Container",
    style: styleMap[block.tone],
    bleed: false,
    items: [
      { type: "TextBlock", text: block.title, weight: "Bolder", wrap: true },
      { type: "TextBlock", text: block.body, size: "Small", spacing: "None", wrap: true },
    ],
  };
}

function compileSingleBlock(
  block: DesignBlock,
  actions: Array<Record<string, unknown>>
): Record<string, unknown> {
  switch (block.type) {
    case "hero":
      return mapHeroBlock(block, actions);
    case "kpi_grid":
      return mapKpiGridBlock(block);
    case "chart":
      return mapChartBlock(block);
    case "data_table":
      return mapDataTableBlock(block);
    case "card_grid":
      return mapCardGridBlock(block);
    case "controls_bar":
      return mapControlsBarBlock(block);
    case "pricing_tiers":
      return mapPricingBlock(block, actions);
    case "kanban":
      return mapKanbanBlock(block);
    case "form_card":
      return mapFormCardBlock(block, actions);
    case "checklist":
      return mapChecklistBlock(block);
    case "faq":
      return mapFaqBlock(block);
    case "callout":
      return mapCalloutBlock(block);
  }
}

/**
 * Compiles any declarative 12-block ComposedPageSpec into a Microsoft Adaptive Card v1.5
 * JSON payload ready for Microsoft Teams, Outlook, Viva Connections ACEs, or M365 Copilot.
 */
export function compileSpecToAdaptiveCard(
  spec: ComposedPageSpec,
  displayMode: CanvasDisplayMode = "fullscreen"
): AdaptiveCardDocument {
  const actions: Array<Record<string, unknown>> = [];
  const headerContainer: Record<string, unknown> = {
    type: "Container",
    items: [
      {
        type: "TextBlock",
        text: spec.title,
        size: "Large",
        weight: "Bolder",
        wrap: true,
      },
      {
        type: "TextBlock",
        text: `${spec.archetypeLabel} · Microsoft Adaptive Card v1.5 · Mode: ${displayMode}`,
        size: "Small",
        isSubtle: true,
        spacing: "None",
        wrap: true,
      },
    ],
  };

  const body: Array<Record<string, unknown>> = [
    headerContainer,
    ...spec.blocks.map((block) => compileSingleBlock(block, actions)),
  ];

  const card: AdaptiveCardDocument = {
    $schema: "http://adaptivecards.io/schemas/adaptive-card.json",
    type: "AdaptiveCard",
    version: "1.5",
    body,
  };
  if (actions.length > 0) {
    card.actions = actions;
  }
  return card;
}
