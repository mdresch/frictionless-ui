import React, { Component, Suspense, lazy, useState } from "react";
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
} from "../catalog/designBlockCatalog";
import type { SupportedProviderId } from "../catalog/providerManifests";
import {
  applyW3cTokenOverrides,
  type W3cTokenOverrides,
} from "../catalog/screenLayoutLoader";
import type { WaiAriaMetadata } from "../generated/contracts";
import {
  resolveStudioPalette,
  useStudioKit,
  type StudioPaletteTokens,
} from "./studio/studioKitTypes";

const LazyFluentStudioKit = lazy(() => import("./studio/kits/FluentStudioKit"));
const LazyMuiStudioKit = lazy(() => import("./studio/kits/MuiStudioKit"));
const LazyRadixStudioKit = lazy(() => import("./studio/kits/RadixStudioKit"));
const LazyShadcnStudioKit = lazy(() => import("./studio/kits/ShadcnStudioKit"));
const LazyAntdStudioKit = lazy(() => import("./studio/kits/AntdStudioKit"));
const LazyMantineStudioKit = lazy(() => import("./studio/kits/MantineStudioKit"));
const LazyChakraStudioKit = lazy(() => import("./studio/kits/ChakraStudioKit"));
const LazyReactAriaStudioKit = lazy(
  () => import("./studio/kits/ReactAriaStudioKit")
);
const LazyCarbonStudioKit = lazy(() => import("./studio/kits/CarbonStudioKit"));
const LazyHeadlessStudioKit = lazy(
  () => import("./studio/kits/HeadlessStudioKit")
);
const LazyHeroUiStudioKit = lazy(() => import("./studio/kits/HeroUiStudioKit"));
const LazyAdaptiveCardsStudioKit = lazy(
  () => import("./studio/kits/AdaptiveCardsStudioKit")
);

export interface DesignBlockRendererProps {
  spec: ComposedPageSpec;
  providerId: SupportedProviderId;
  darkSurface: boolean;
  displayMode?: CanvasDisplayMode;
  waiAria?: WaiAriaMetadata | null;
  tokenOverrides?: W3cTokenOverrides | null;
  onUpdateBlock: (
    blockId: string,
    updater: (block: DesignBlock) => DesignBlock
  ) => void;
}

function parseEuroAmount(metric?: string): number | null {
  if (!metric || !metric.includes("€")) {
    return null;
  }
  const digits = metric.replace(/[^0-9]/g, "");
  if (!digits) {
    return null;
  }
  const parsed = Number(digits);
  return Number.isFinite(parsed) ? parsed : null;
}

const HeroView: React.FC<{ block: HeroBlock; palette: StudioPaletteTokens }> = ({
  block,
  palette,
}) => {
  const kit = useStudioKit();
  const [ctaMessage, setCtaMessage] = useState<string | null>(null);

  return (
    <kit.Panel
      palette={palette}
      style={{
        padding: "22px 20px",
        display: "grid",
        gap: 14,
      }}
    >
      {block.eyebrow && (
        <div style={{ justifySelf: "start" }}>
          <kit.Badge tone="accent" palette={palette}>
            {block.eyebrow}
          </kit.Badge>
        </div>
      )}

      <div style={{ display: "grid", gap: 6 }}>
        <h2 style={{ margin: 0, fontSize: 22, lineHeight: 1.25, color: palette.textPrimary }}>
          {block.headline}
        </h2>
        <p
          style={{
            margin: 0,
            fontSize: 14,
            lineHeight: 1.5,
            color: palette.textMuted,
            maxWidth: 680,
          }}
        >
          {block.subheadline}
        </p>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
        <kit.Button
          variant="primary"
          palette={palette}
          onClick={() => setCtaMessage(`Selected "${block.primaryCta}"`)}
        >
          {block.primaryCta}
        </kit.Button>
        {block.secondaryCta && (
          <kit.Button
            variant="secondary"
            palette={palette}
            onClick={() => setCtaMessage(`Opened "${block.secondaryCta}"`)}
          >
            {block.secondaryCta}
          </kit.Button>
        )}
        {ctaMessage && (
          <span
            role="status"
            style={{
              fontSize: 12,
              fontWeight: 600,
              color: palette.darkSurface ? "#4ade80" : "#15803d",
            }}
          >
            {ctaMessage}
          </span>
        )}
      </div>

      {block.highlights && block.highlights.length > 0 && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))",
            gap: 10,
            paddingTop: 10,
            borderTop: `1px solid ${palette.border}`,
          }}
        >
          {block.highlights.map((h) => (
            <div key={h.label}>
              <div style={{ fontSize: 11, color: palette.textMuted }}>{h.label}</div>
              <div style={{ fontSize: 14, fontWeight: 700, color: palette.textPrimary }}>
                {h.value}
              </div>
            </div>
          ))}
        </div>
      )}
    </kit.Panel>
  );
};

const KpiGridView: React.FC<{
  block: KpiGridBlock;
  palette: StudioPaletteTokens;
}> = ({ block, palette }) => {
  const kit = useStudioKit();

  return (
    <section style={{ display: "grid", gap: 10 }}>
      {block.title && (
        <h2 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: palette.textPrimary }}>
          {block.title}
        </h2>
      )}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
          gap: 12,
        }}
      >
        {block.items.map((item) => (
          <kit.Panel key={item.id} palette={palette} style={{ display: "grid", gap: 6 }}>
            <span style={{ fontSize: 12, color: palette.textMuted }}>{item.label}</span>
            <div
              style={{
                display: "flex",
                alignItems: "baseline",
                justifyContent: "space-between",
                gap: 8,
              }}
            >
              <strong style={{ fontSize: 20, color: palette.textPrimary }}>
                {item.value}
              </strong>
              <kit.Badge tone={item.positive ? "success" : "danger"} palette={palette}>
                {item.delta}
              </kit.Badge>
            </div>
          </kit.Panel>
        ))}
      </div>
    </section>
  );
};

const ChartView: React.FC<{ block: ChartBlock; palette: StudioPaletteTokens }> = ({
  block,
  palette,
}) => {
  const kit = useStudioKit();
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const maxValue = Math.max(...block.points.map((p) => p.value), 1);
  const prefix = block.unitPrefix ?? "";
  const activePoint = hoveredIdx !== null ? block.points[hoveredIdx] : null;

  return (
    <kit.Panel palette={palette} style={{ display: "grid", gap: 10 }}>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "baseline",
          gap: 8,
        }}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: palette.textPrimary }}>
            {block.title}
          </h2>
          {block.subtitle && (
            <div style={{ fontSize: 12, color: palette.textMuted, marginTop: 2 }}>
              {block.subtitle}
            </div>
          )}
        </div>
        <span style={{ fontSize: 12, fontWeight: 600, color: palette.accent }}>
          {activePoint
            ? `${activePoint.label}: ${prefix}${activePoint.value.toLocaleString("en-US")}`
            : `Peak: ${prefix}${maxValue.toLocaleString("en-US")}`}
        </span>
      </div>

      <svg
        role="img"
        aria-label={block.title}
        viewBox="0 0 540 175"
        style={{ width: "100%", height: 175, display: "block", overflow: "visible" }}
      >
        <line
          x1="12"
          y1="142"
          x2="528"
          y2="142"
          stroke={palette.border}
          strokeWidth="1"
        />
        {block.points.map((point, index) => {
          const slotWidth = 504 / Math.max(block.points.length, 1);
          const barWidth = Math.min(48, slotWidth * 0.56);
          const x = 18 + index * slotWidth + (slotWidth - barWidth) / 2;
          const barHeight = Math.max(10, Math.round((point.value / maxValue) * 108));
          const y = 140 - barHeight;
          const isHovered = hoveredIdx === index;

          return (
            <g
              key={point.label}
              onMouseEnter={() => setHoveredIdx(index)}
              onMouseLeave={() => setHoveredIdx(null)}
              style={{ cursor: "pointer" }}
            >
              <rect
                x={x}
                y={y}
                width={barWidth}
                height={barHeight}
                rx={4}
                fill={palette.accent}
                opacity={hoveredIdx === null || isHovered ? 0.92 : 0.48}
              />
              <text
                x={x + barWidth / 2}
                y={y - 6}
                textAnchor="middle"
                fontSize="11"
                fontWeight="600"
                fill={palette.textPrimary}
              >
                {`${prefix}${point.value.toLocaleString("en-US")}`}
              </text>
              <text
                x={x + barWidth / 2}
                y={162}
                textAnchor="middle"
                fontSize="11"
                fill={palette.textMuted}
              >
                {point.label}
              </text>
            </g>
          );
        })}
      </svg>
    </kit.Panel>
  );
};

const DataTableViewBlock: React.FC<{
  block: DataTableBlock;
  palette: StudioPaletteTokens;
}> = ({ block, palette }) => {
  const kit = useStudioKit();
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const filteredRows = needle
    ? block.rows.filter(
        (r) =>
          r.cells.some((c) => c.toLowerCase().includes(needle)) ||
          r.statusLabel.toLowerCase().includes(needle)
      )
    : block.rows;

  return (
    <kit.Panel palette={palette} style={{ display: "grid", gap: 12 }}>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 10,
        }}
      >
        <h2 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: palette.textPrimary }}>
          {block.title}
        </h2>
        <div style={{ minWidth: 200 }}>
          <kit.TextInput
            type="search"
            ariaLabel="Filter table rows"
            value={query}
            onChange={setQuery}
            placeholder="Filter table rows..."
            palette={palette}
          />
        </div>
      </div>
      <kit.DataTableView columns={block.columns} rows={filteredRows} palette={palette} />
    </kit.Panel>
  );
};

const ControlsBarView: React.FC<{
  block: ControlsBarBlock;
  palette: StudioPaletteTokens;
  onChange: (updater: (b: ControlsBarBlock) => ControlsBarBlock) => void;
}> = ({ block, palette, onChange }) => {
  const kit = useStudioKit();
  const prefix = block.sliderUnitPrefix ?? "";

  return (
    <kit.Panel
      subtle
      palette={palette}
      style={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 16,
      }}
    >
      <div style={{ minWidth: 230, flex: 1 }}>
        <kit.SliderControl
          label={block.sliderLabel}
          displayValue={`${block.sliderLabel}: ${prefix}${block.sliderValue.toLocaleString("en-US")}`}
          min={block.sliderMin}
          max={block.sliderMax}
          step={block.sliderStep}
          value={block.sliderValue}
          onChange={(nextVal) =>
            onChange((prev) => ({ ...prev, sliderValue: nextVal }))
          }
          palette={palette}
        />
      </div>

      <kit.CheckboxControl
        checked={block.toggleActive}
        onChange={(checked) =>
          onChange((prev) => ({ ...prev, toggleActive: checked }))
        }
        label={block.toggleLabel}
        palette={palette}
      />
    </kit.Panel>
  );
};

const CardGridView: React.FC<{
  block: CardGridBlock;
  controls?: ControlsBarBlock;
  palette: StudioPaletteTokens;
}> = ({ block, controls, palette }) => {
  const kit = useStudioKit();
  const railFilterActive =
    controls?.toggleActive && controls.toggleLabel === "Direct Rail Only";
  const visibleCards = railFilterActive
    ? block.cards.filter((c) =>
        (c.badge ?? "").toLowerCase().includes("direct rail")
      )
    : block.cards;

  return (
    <section style={{ display: "grid", gap: 10 }}>
      {block.title && (
        <h2 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: palette.textPrimary }}>
          {block.title}
        </h2>
      )}
      <div
        style={{
          display: "grid",
          gridTemplateColumns:
            block.columns === 2
              ? "repeat(auto-fit, minmax(240px, 1fr))"
              : "repeat(auto-fit, minmax(200px, 1fr))",
          gap: 12,
        }}
      >
        {visibleCards.map((card) => {
          const parsedPrice = parseEuroAmount(card.metric);
          const overCap =
            controls !== undefined &&
            parsedPrice !== null &&
            controls.sliderUnitPrefix === "€" &&
            parsedPrice > controls.sliderValue;

          return (
            <kit.Panel
              key={card.id}
              danger={overCap}
              palette={palette}
              style={{
                opacity: overCap ? 0.68 : 1,
                display: "grid",
                gap: 8,
                alignContent: "space-between",
              }}
            >
              <div style={{ display: "grid", gap: 6 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 6 }}>
                  {card.badge && (
                    <kit.Badge tone="accent" palette={palette}>
                      {card.badge}
                    </kit.Badge>
                  )}
                  {overCap && (
                    <kit.Badge tone="danger" palette={palette}>
                      Over Cap
                    </kit.Badge>
                  )}
                </div>
                <h3 style={{ margin: 0, fontSize: 14, color: palette.textPrimary }}>
                  {card.title}
                </h3>
                <p style={{ margin: 0, fontSize: 12, lineHeight: 1.45, color: palette.textMuted }}>
                  {card.description}
                </p>
              </div>
              {(card.metric || card.footer) && (
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    paddingTop: 8,
                    borderTop: `1px solid ${palette.border}`,
                    fontSize: 12,
                  }}
                >
                  <strong style={{ color: palette.textPrimary }}>{card.metric}</strong>
                  {card.footer && (
                    <span style={{ color: palette.textMuted }}>{card.footer}</span>
                  )}
                </div>
              )}
            </kit.Panel>
          );
        })}
      </div>
    </section>
  );
};

const PricingTiersView: React.FC<{
  block: PricingTiersBlock;
  palette: StudioPaletteTokens;
  onChange: (updater: (b: PricingTiersBlock) => PricingTiersBlock) => void;
}> = ({ block, palette, onChange }) => {
  const kit = useStudioKit();
  const [selectedTier, setSelectedTier] = useState<string | null>(null);

  return (
    <section style={{ display: "grid", gap: 14 }}>
      <kit.Panel
        subtle
        palette={palette}
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 14,
        }}
      >
        <div style={{ display: "grid", gap: 6, minWidth: 220, flex: 1 }}>
          <h2 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: palette.textPrimary }}>
            {block.title}
          </h2>
          <kit.SliderControl
            label="Team Seats"
            displayValue={`Team Seats: ${block.seatCount.toLocaleString("en-US")}`}
            min={5}
            max={250}
            step={5}
            value={block.seatCount}
            onChange={(seats) =>
              onChange((prev) => ({ ...prev, seatCount: seats }))
            }
            palette={palette}
          />
        </div>

        <kit.SwitchControl
          checked={block.annualBilling}
          onChange={(checked) =>
            onChange((prev) => ({ ...prev, annualBilling: checked }))
          }
          label="Annual Billing (-20% discount)"
          palette={palette}
        />
      </kit.Panel>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
          gap: 12,
        }}
      >
        {block.tiers.map((tier) => {
          const effectivePerSeat = block.annualBilling
            ? Math.round(tier.monthlyPerSeatEur * 0.8)
            : tier.monthlyPerSeatEur;
          const totalMonthly = effectivePerSeat * block.seatCount;
          const isChosen = selectedTier === tier.id;

          return (
            <kit.Panel
              key={tier.id}
              highlighted={Boolean(tier.highlighted)}
              palette={palette}
              style={{ display: "grid", gap: 10, alignContent: "space-between" }}
            >
              <div style={{ display: "grid", gap: 6 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 6 }}>
                  <h3 style={{ margin: 0, fontSize: 15, color: palette.textPrimary }}>
                    {tier.name}
                  </h3>
                  {tier.highlighted && (
                    <kit.Badge tone="accent" palette={palette}>
                      Popular
                    </kit.Badge>
                  )}
                </div>
                <div>
                  <strong style={{ fontSize: 22, color: palette.textPrimary }}>
                    {`€${totalMonthly.toLocaleString("en-US")}/mo`}
                  </strong>
                  <div style={{ fontSize: 11, color: palette.textMuted }}>
                    {`€${effectivePerSeat.toLocaleString("en-US")}/seat/mo`}
                  </div>
                </div>
                <p style={{ margin: 0, fontSize: 12, color: palette.textMuted }}>
                  {tier.description}
                </p>
                <ul
                  style={{
                    margin: "4px 0 0",
                    paddingLeft: 16,
                    fontSize: 12,
                    color: palette.textPrimary,
                    display: "grid",
                    gap: 4,
                  }}
                >
                  {tier.features.map((feat) => (
                    <li key={feat}>{feat}</li>
                  ))}
                </ul>
              </div>

              <kit.Button
                variant={tier.highlighted || isChosen ? "primary" : "secondary"}
                palette={palette}
                onClick={() => setSelectedTier(tier.id)}
              >
                {isChosen ? `Selected ${tier.name}` : `Choose ${tier.name}`}
              </kit.Button>
            </kit.Panel>
          );
        })}
      </div>
    </section>
  );
};

const KanbanView: React.FC<{
  block: KanbanBlock;
  palette: StudioPaletteTokens;
  onChange: (updater: (b: KanbanBlock) => KanbanBlock) => void;
}> = ({ block, palette, onChange }) => {
  const kit = useStudioKit();
  const [newCardTitle, setNewCardTitle] = useState("");

  function handleAddCard(e: React.FormEvent) {
    e.preventDefault();
    const title = newCardTitle.trim();
    if (!title || block.columns.length === 0) {
      return;
    }
    const newCard = {
      id: `kb-${Date.now()}-${Math.random()}`,
      title,
      tag: "New",
    };
    onChange((prev) => ({
      ...prev,
      columns: prev.columns.map((col, idx) =>
        idx === 0 ? { ...col, cards: [newCard, ...col.cards] } : col
      ),
    }));
    setNewCardTitle("");
  }

  function handleMoveCard(fromIdx: number, cardId: string) {
    const toIdx = (fromIdx + 1) % block.columns.length;
    onChange((prev) => {
      const card = prev.columns[fromIdx]?.cards.find((c) => c.id === cardId);
      if (!card) {
        return prev;
      }
      return {
        ...prev,
        columns: prev.columns.map((col, idx) => {
          if (idx === fromIdx) {
            return { ...col, cards: col.cards.filter((c) => c.id !== cardId) };
          }
          if (idx === toIdx) {
            return { ...col, cards: [...col.cards, card] };
          }
          return col;
        }),
      };
    });
  }

  return (
    <section style={{ display: "grid", gap: 12 }}>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 10,
        }}
      >
        <h2 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: palette.textPrimary }}>
          {block.title}
        </h2>
        <form onSubmit={handleAddCard} style={{ display: "flex", gap: 6, alignItems: "center" }}>
          <kit.TextInput
            ariaLabel="New Kanban Card"
            value={newCardTitle}
            onChange={setNewCardTitle}
            placeholder="Add card title..."
            palette={palette}
          />
          <kit.Button type="submit" variant="primary" size="sm" palette={palette}>
            Add Card
          </kit.Button>
        </form>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
          gap: 12,
        }}
      >
        {block.columns.map((col, colIdx) => (
          <kit.Panel
            key={col.id}
            subtle
            palette={palette}
            style={{ display: "grid", gap: 8, alignContent: "start" }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <strong style={{ fontSize: 12, color: palette.textPrimary }}>{col.label}</strong>
              <kit.Badge tone="neutral" palette={palette}>
                {col.cards.length}
              </kit.Badge>
            </div>

            {col.cards.map((card) => (
              <kit.Panel key={card.id} palette={palette} style={{ padding: 10, display: "grid", gap: 6 }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: palette.textPrimary }}>
                  {card.title}
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <kit.Badge tone="neutral" palette={palette}>
                    {card.tag}
                  </kit.Badge>
                  <kit.Button
                    size="sm"
                    variant="secondary"
                    ariaLabel={`Move ${card.title}`}
                    palette={palette}
                    onClick={() => handleMoveCard(colIdx, card.id)}
                  >
                    {colIdx === block.columns.length - 1 ? "↺" : "→"}
                  </kit.Button>
                </div>
              </kit.Panel>
            ))}
          </kit.Panel>
        ))}
      </div>
    </section>
  );
};

const FormCardView: React.FC<{
  block: FormCardBlock;
  palette: StudioPaletteTokens;
  onChange: (updater: (b: FormCardBlock) => FormCardBlock) => void;
}> = ({ block, palette, onChange }) => {
  const kit = useStudioKit();
  const [submittedAt, setSubmittedAt] = useState<string | null>(null);

  return (
    <kit.Panel palette={palette} style={{ display: "grid", gap: 12 }}>
      <div>
        <h2 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: palette.textPrimary }}>
          {block.title}
        </h2>
        {block.subtitle && (
          <div style={{ fontSize: 12, color: palette.textMuted, marginTop: 2 }}>
            {block.subtitle}
          </div>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          setSubmittedAt(`Submitted "${block.title}" cleanly.`);
        }}
        style={{ display: "grid", gap: 10 }}
      >
        {block.fields.map((field) => {
          if (field.kind === "toggle") {
            return (
              <kit.SwitchControl
                key={field.id}
                checked={field.value === "true"}
                onChange={(checked) => {
                  const checkedStr = checked ? "true" : "false";
                  onChange((prev) => ({
                    ...prev,
                    fields: prev.fields.map((f) =>
                      f.id === field.id ? { ...f, value: checkedStr } : f
                    ),
                  }));
                }}
                label={field.label}
                palette={palette}
              />
            );
          }

          if (field.kind === "select") {
            return (
              <div key={field.id} style={{ display: "grid", gap: 4, fontSize: 12 }}>
                <span style={{ fontWeight: 600, color: palette.textPrimary }}>
                  {field.label}
                </span>
                <kit.SelectInput
                  ariaLabel={field.label}
                  value={field.value}
                  options={field.options ?? []}
                  onChange={(val) =>
                    onChange((prev) => ({
                      ...prev,
                      fields: prev.fields.map((f) =>
                        f.id === field.id ? { ...f, value: val } : f
                      ),
                    }))
                  }
                  palette={palette}
                />
              </div>
            );
          }

          return (
            <div key={field.id} style={{ display: "grid", gap: 4, fontSize: 12 }}>
              <span style={{ fontWeight: 600, color: palette.textPrimary }}>
                {field.label}
              </span>
              <kit.TextInput
                type={field.kind === "email" ? "email" : "text"}
                ariaLabel={field.label}
                value={field.value}
                placeholder={field.placeholder}
                onChange={(val) =>
                  onChange((prev) => ({
                    ...prev,
                    fields: prev.fields.map((f) =>
                      f.id === field.id ? { ...f, value: val } : f
                    ),
                  }))
                }
                palette={palette}
              />
            </div>
          );
        })}

        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <kit.Button type="submit" variant="primary" palette={palette}>
            {block.submitLabel}
          </kit.Button>
          {submittedAt && (
            <span
              role="status"
              style={{
                fontSize: 12,
                fontWeight: 600,
                color: palette.darkSurface ? "#4ade80" : "#15803d",
              }}
            >
              {submittedAt}
            </span>
          )}
        </div>
      </form>
    </kit.Panel>
  );
};

const ChecklistView: React.FC<{
  block: ChecklistBlock;
  palette: StudioPaletteTokens;
  onChange: (updater: (b: ChecklistBlock) => ChecklistBlock) => void;
}> = ({ block, palette, onChange }) => {
  const kit = useStudioKit();
  const [newTask, setNewTask] = useState("");
  const doneCount = block.items.filter((it) => it.done).length;
  const visibleItems = block.items.filter((item) =>
    block.filter === "all"
      ? true
      : block.filter === "open"
        ? !item.done
        : item.done
  );

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    const text = newTask.trim();
    if (!text) {
      return;
    }
    onChange((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        { id: `chk-${Date.now()}-${Math.random()}`, text, tag: "Custom", done: false },
      ],
    }));
    setNewTask("");
  }

  return (
    <kit.Panel palette={palette} style={{ display: "grid", gap: 12 }}>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 10,
        }}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: palette.textPrimary }}>
            {block.title}
          </h2>
          <span style={{ fontSize: 12, color: palette.textMuted }}>
            {`${doneCount} / ${block.items.length} done`}
          </span>
        </div>

        <div style={{ display: "flex", gap: 4 }}>
          {(["all", "open", "done"] as const).map((filterKey) => (
            <kit.Button
              key={filterKey}
              size="sm"
              variant={block.filter === filterKey ? "primary" : "secondary"}
              palette={palette}
              onClick={() => onChange((prev) => ({ ...prev, filter: filterKey }))}
            >
              {filterKey.toUpperCase()}
            </kit.Button>
          ))}
        </div>
      </div>

      <form onSubmit={handleAdd} style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <div style={{ flex: 1 }}>
          <kit.TextInput
            ariaLabel="New Checklist Item"
            value={newTask}
            onChange={setNewTask}
            placeholder="Add checklist item..."
            palette={palette}
          />
        </div>
        <kit.Button type="submit" variant="primary" palette={palette}>
          Add
        </kit.Button>
      </form>

      <div style={{ display: "grid", gap: 8 }}>
        {visibleItems.map((item) => (
          <kit.Panel
            key={item.id}
            subtle
            palette={palette}
            style={{
              padding: "9px 12px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
            }}
          >
            <kit.CheckboxControl
              checked={item.done}
              onChange={() =>
                onChange((prev) => ({
                  ...prev,
                  items: prev.items.map((it) =>
                    it.id === item.id ? { ...it, done: !it.done } : it
                  ),
                }))
              }
              label={
                <span
                  style={{
                    textDecoration: item.done ? "line-through" : "none",
                    color: item.done ? palette.textMuted : palette.textPrimary,
                  }}
                >
                  {item.text}
                </span>
              }
              palette={palette}
            />
            <kit.Badge tone="neutral" palette={palette}>
              {item.tag}
            </kit.Badge>
          </kit.Panel>
        ))}
      </div>
    </kit.Panel>
  );
};

const FaqView: React.FC<{ block: FaqBlock; palette: StudioPaletteTokens }> = ({
  block,
  palette,
}) => {
  const kit = useStudioKit();
  return (
    <section style={{ display: "grid", gap: 10 }}>
      <h2 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: palette.textPrimary }}>
        {block.title}
      </h2>
      <kit.AccordionView items={block.items} palette={palette} />
    </section>
  );
};

const CalloutView: React.FC<{
  block: CalloutBlock;
  palette: StudioPaletteTokens;
}> = ({ block, palette }) => {
  const kit = useStudioKit();
  return (
    <kit.AlertBanner
      tone={block.tone}
      title={block.title}
      body={block.body}
      palette={palette}
    />
  );
};

const StudioBlocksBody: React.FC<{
  spec: ComposedPageSpec;
  palette: StudioPaletteTokens;
  displayMode: CanvasDisplayMode;
  waiAria?: WaiAriaMetadata | null;
  tokenOverrides?: W3cTokenOverrides | null;
  onUpdateBlock: DesignBlockRendererProps["onUpdateBlock"];
}> = ({
  spec,
  palette,
  displayMode,
  waiAria,
  tokenOverrides,
  onUpdateBlock,
}) => {
  const kit = useStudioKit();
  const [activeTabIdx, setActiveTabIdx] = useState(0);
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [wizardCompleted, setWizardCompleted] = useState(false);
  const [lastPageId, setLastPageId] = useState(spec.pageId);

  if (spec.pageId !== lastPageId) {
    setLastPageId(spec.pageId);
    setActiveTabIdx(0);
    setActiveStepIdx(0);
    setWizardCompleted(false);
  }

  const controls = spec.blocks.find(
    (b): b is ControlsBarBlock => b.type === "controls_bar"
  );

  const isInline = displayMode === "inline";
  const isCompact320 = displayMode === "compact_320";
  const useTwoThirdGrid =
    displayMode === "fullscreen" && spec.layoutMode === "sharepoint_two_third";
  const useTabbedLayout =
    spec.layoutMode === "tabbed" && spec.blocks.length > 1;
  const useWizardLayout =
    spec.layoutMode === "wizard" && spec.blocks.length > 1;

  const getBlockNavLabel = (block: DesignBlock, index: number): string => {
    switch (block.type) {
      case "hero":
        return block.eyebrow ?? "Overview";
      case "kpi_grid":
        return block.title ?? "Key Metrics";
      case "chart":
        return block.title;
      case "data_table":
        return block.title;
      case "card_grid":
        return block.title ?? "Highlights";
      case "pricing_tiers":
        return block.title;
      case "kanban":
        return block.title;
      case "form_card":
        return block.title;
      case "controls_bar":
        return block.title;
      case "checklist":
        return block.title;
      case "faq":
        return block.title;
      case "callout":
        return block.title;
      default:
        return `Section ${index + 1}`;
    }
  };

  const topBlocks: DesignBlock[] = [];
  const mainBlocks: DesignBlock[] = [];
  const sidebarBlocks: DesignBlock[] = [];

  if (useTwoThirdGrid) {
    let pastTopBand = false;
    for (const blk of spec.blocks) {
      if (!pastTopBand && (blk.type === "callout" || blk.type === "hero")) {
        topBlocks.push(blk);
        continue;
      }
      pastTopBand = true;
      if (blk.type === "kpi_grid" || blk.type === "form_card" || blk.type === "faq") {
        sidebarBlocks.push(blk);
      } else {
        mainBlocks.push(blk);
      }
    }
  }

  const showTwoColumn =
    useTwoThirdGrid && mainBlocks.length > 0 && sidebarBlocks.length > 0;
  const useMultiColumnTracks =
    displayMode === "fullscreen" &&
    spec.layoutMode === "multi_column" &&
    Array.isArray(spec.layoutTracks) &&
    spec.layoutTracks.length >= 2;

  // In multi_column dashboards with more blocks than columns, span leading hero/callout/kpi_grid blocks full-width across the top band.
  const multiColumnTopBandIds = new Set<string>();
  if (useMultiColumnTracks && spec.blocks.length > spec.layoutTracks!.length) {
    for (const blk of spec.blocks) {
      if (blk.type === "hero" || blk.type === "callout" || blk.type === "kpi_grid") {
        multiColumnTopBandIds.add(blk.id);
      } else {
        break;
      }
    }
  }

  const safeTabIdx = Math.min(activeTabIdx, Math.max(spec.blocks.length - 1, 0));
  const safeStepIdx = Math.min(activeStepIdx, Math.max(spec.blocks.length - 1, 0));

  const renderSingleBlock = (block: DesignBlock): React.ReactNode => {
    switch (block.type) {
          case "hero":
            return <HeroView key={block.id} block={block} palette={palette} />;
          case "kpi_grid":
            return <KpiGridView key={block.id} block={block} palette={palette} />;
          case "chart":
            return <ChartView key={block.id} block={block} palette={palette} />;
          case "data_table":
            return (
              <DataTableViewBlock key={block.id} block={block} palette={palette} />
            );
          case "controls_bar":
            return (
              <ControlsBarView
                key={block.id}
                block={block}
                palette={palette}
                onChange={(updater) =>
                  onUpdateBlock(block.id, (b) =>
                    b.type === "controls_bar" ? updater(b) : b
                  )
                }
              />
            );
          case "card_grid":
            return (
              <CardGridView
                key={block.id}
                block={block}
                controls={controls}
                palette={palette}
              />
            );
          case "pricing_tiers":
            return (
              <PricingTiersView
                key={block.id}
                block={block}
                palette={palette}
                onChange={(updater) =>
                  onUpdateBlock(block.id, (b) =>
                    b.type === "pricing_tiers" ? updater(b) : b
                  )
                }
              />
            );
          case "kanban":
            return (
              <KanbanView
                key={block.id}
                block={block}
                palette={palette}
                onChange={(updater) =>
                  onUpdateBlock(block.id, (b) =>
                    b.type === "kanban" ? updater(b) : b
                  )
                }
              />
            );
          case "form_card":
            return (
              <FormCardView
                key={block.id}
                block={block}
                palette={palette}
                onChange={(updater) =>
                  onUpdateBlock(block.id, (b) =>
                    b.type === "form_card" ? updater(b) : b
                  )
                }
              />
            );
          case "checklist":
            return (
              <ChecklistView
                key={block.id}
                block={block}
                palette={palette}
                onChange={(updater) =>
                  onUpdateBlock(block.id, (b) =>
                    b.type === "checklist" ? updater(b) : b
                  )
                }
              />
            );
          case "faq":
            return <FaqView key={block.id} block={block} palette={palette} />;
          case "callout":
            return <CalloutView key={block.id} block={block} palette={palette} />;
    }
  };

  const renderAnnotatedBlock = (block: DesignBlock): React.ReactNode => {
    const rendered = renderSingleBlock(block);
    if (!block.ariaLabel) {
      return rendered;
    }
    return (
      <div
        key={`${block.id}-aria`}
        role="region"
        aria-label={block.ariaLabel}
        style={{ display: "grid" }}
      >
        {rendered}
      </div>
    );
  };

  const HeadingTag =
    waiAria?.headingLevel === 2
      ? "h2"
      : waiAria?.headingLevel === 3
        ? "h3"
        : "h1";

  return (
    <div
      role={waiAria?.landmarkRole}
      aria-label={waiAria?.label ?? spec.title}
      aria-live={waiAria?.liveRegionPoliteness}
      data-wcag-level={waiAria?.wcagLevel}
      data-w3c-tokens={tokenOverrides ? "active" : undefined}
      data-canvas-display-mode={displayMode}
      data-layout-mode={spec.layoutMode ?? "single"}
      style={{
        display: "grid",
        gap: tokenOverrides?.gap ?? (isCompact320 ? 12 : 18),
        maxWidth:
          isCompact320 || isInline
            ? isCompact320
              ? 320
              : 440
            : tokenOverrides?.maxWidth ?? 940,
        margin: "0 auto",
        padding: isCompact320 ? 10 : isInline ? 14 : 0,
        borderRadius:
          tokenOverrides?.radius ?? (isCompact320 ? 10 : isInline ? 14 : 0),
        border: isCompact320
          ? `1.5px dashed ${palette.accent}`
          : isInline
            ? `1px solid ${palette.border}`
            : "none",
        boxShadow: isInline ? "0 10px 28px rgba(9, 9, 11, 0.1)" : "none",
      }}
    >
      <header
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 10,
          paddingBottom: 12,
          borderBottom: `1px solid ${palette.border}`,
        }}
      >
        <div style={{ display: "grid", gap: 4 }}>
          <HeadingTag
            style={{
              margin: 0,
              fontSize: isCompact320 ? 17 : 20,
              fontWeight: 700,
              color: palette.textPrimary,
            }}
          >
            {spec.title}
          </HeadingTag>
          <span style={{ fontSize: 12, color: palette.textMuted }}>
            {`${spec.archetypeLabel} · Rendered with real ${kit.label}`}
          </span>
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
          {waiAria && (
            <kit.Badge tone="success" palette={palette}>
              {`WAI-ARIA · WCAG ${waiAria.wcagLevel}`}
            </kit.Badge>
          )}
          {tokenOverrides && (
            <kit.Badge tone="neutral" palette={palette}>
              W3C DTCG v2025.10
            </kit.Badge>
          )}
          {isInline && (
            <kit.Badge tone="neutral" palette={palette}>
              Copilot UX · Inline (440px)
            </kit.Badge>
          )}
          {isCompact320 && (
            <kit.Badge tone="warning" palette={palette}>
              SPFx 1/3 Column · 320px Reflow
            </kit.Badge>
          )}
          <kit.Badge tone="accent" palette={palette}>
            {`${spec.blocks.length} Composed Blocks`}
          </kit.Badge>
        </div>
      </header>

      {showTwoColumn ? (
        <>
          {topBlocks.map(renderAnnotatedBlock)}
          <div
            data-spfx-sections="two-third-one-third"
            style={{
              display: "grid",
              gridTemplateColumns: "minmax(0, 2fr) minmax(250px, 1fr)",
              gap: 18,
              alignItems: "start",
            }}
          >
            <div style={{ display: "grid", gap: 16, minWidth: 0 }}>
              {mainBlocks.map(renderAnnotatedBlock)}
            </div>
            <aside
              aria-label="1/3 Column Sidebar"
              style={{ display: "grid", gap: 14, minWidth: 0 }}
            >
              {sidebarBlocks.map(renderAnnotatedBlock)}
            </aside>
          </div>
        </>
      ) : useTabbedLayout ? (
        <div data-tabbed-layout="true" style={{ display: "grid", gap: 14 }}>
          <div
            role="tablist"
            aria-label={`${spec.title} sections`}
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: 8,
              paddingBottom: 10,
              borderBottom: `1px solid ${palette.border}`,
            }}
          >
            {spec.blocks.map((blk, idx) => {
              const isSelected = idx === safeTabIdx;
              const label = getBlockNavLabel(blk, idx);
              return (
                <button
                  key={blk.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setActiveTabIdx(idx)}
                  style={{
                    padding: "7px 14px",
                    borderRadius: 8,
                    fontSize: 13,
                    fontWeight: 600,
                    cursor: "pointer",
                    border: `1px solid ${isSelected ? palette.accent : palette.border}`,
                    background: isSelected ? palette.accent : palette.subtleBg,
                    color: isSelected ? palette.accentText : palette.textPrimary,
                  }}
                >
                  {label}
                </button>
              );
            })}
          </div>
          <div
            role="tabpanel"
            aria-label={getBlockNavLabel(spec.blocks[safeTabIdx], safeTabIdx)}
            style={{ display: "grid", minWidth: 0 }}
          >
            {renderAnnotatedBlock(spec.blocks[safeTabIdx])}
          </div>
        </div>
      ) : useWizardLayout ? (
        <div data-wizard-layout="true" style={{ display: "grid", gap: 16 }}>
          <nav
            aria-label={`${spec.title} wizard steps`}
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: 8,
              alignItems: "center",
              paddingBottom: 10,
              borderBottom: `1px solid ${palette.border}`,
            }}
          >
            {spec.blocks.map((blk, idx) => {
              const isCurrent = idx === safeStepIdx;
              const isDone = idx < safeStepIdx || wizardCompleted;
              return (
                <button
                  key={blk.id}
                  type="button"
                  aria-current={isCurrent ? "step" : undefined}
                  onClick={() => {
                    setActiveStepIdx(idx);
                    setWizardCompleted(false);
                  }}
                  style={{
                    padding: "7px 14px",
                    borderRadius: 999,
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: "pointer",
                    border: `1px solid ${isCurrent ? palette.accent : palette.border}`,
                    background: isCurrent ? palette.accent : palette.subtleBg,
                    color: isCurrent ? palette.accentText : palette.textPrimary,
                  }}
                >
                  {`${isDone && !isCurrent ? "✓" : idx + 1}. ${getBlockNavLabel(blk, idx)}`}
                </button>
              );
            })}
          </nav>

          <section
            aria-label={`Step ${safeStepIdx + 1} of ${spec.blocks.length}`}
            style={{ display: "grid", minWidth: 0 }}
          >
            {renderAnnotatedBlock(spec.blocks[safeStepIdx])}
          </section>

          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 10,
              paddingTop: 10,
              borderTop: `1px solid ${palette.border}`,
            }}
          >
            <span style={{ fontSize: 12, color: palette.textMuted }}>
              {`Step ${safeStepIdx + 1} of ${spec.blocks.length}`}
            </span>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <button
                type="button"
                disabled={safeStepIdx === 0}
                onClick={() => {
                  setActiveStepIdx((prev) => Math.max(0, prev - 1));
                  setWizardCompleted(false);
                }}
                style={{
                  padding: "7px 14px",
                  borderRadius: 8,
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: safeStepIdx === 0 ? "not-allowed" : "pointer",
                  opacity: safeStepIdx === 0 ? 0.5 : 1,
                  border: `1px solid ${palette.border}`,
                  background: palette.subtleBg,
                  color: palette.textPrimary,
                }}
              >
                Back
              </button>
              {safeStepIdx < spec.blocks.length - 1 ? (
                <kit.Button
                  variant="primary"
                  palette={palette}
                  onClick={() =>
                    setActiveStepIdx((prev) =>
                      Math.min(spec.blocks.length - 1, prev + 1)
                    )
                  }
                >
                  Next Step
                </kit.Button>
              ) : (
                <kit.Button
                  variant="primary"
                  palette={palette}
                  onClick={() => setWizardCompleted(true)}
                >
                  Complete Wizard
                </kit.Button>
              )}
            </div>
          </div>
          {wizardCompleted && (
            <div
              role="status"
              style={{
                fontSize: 13,
                fontWeight: 600,
                color: palette.darkSurface ? "#4ade80" : "#15803d",
              }}
            >
              {`Completed "${spec.title}" (${spec.blocks.length} steps).`}
            </div>
          )}
        </div>
      ) : useMultiColumnTracks ? (
        <div
          data-multi-column-tracks={spec.layoutTracks!.join(" ")}
          style={{
            display: "grid",
            gridTemplateColumns: spec.layoutTracks!.join(" "),
            gap: tokenOverrides?.gap ?? 18,
            alignItems: "start",
          }}
        >
          {spec.blocks.map((blk) =>
            multiColumnTopBandIds.has(blk.id) ? (
              <div
                key={`${blk.id}-top-band`}
                data-top-band="true"
                style={{ gridColumn: "1 / -1", minWidth: 0 }}
              >
                {renderAnnotatedBlock(blk)}
              </div>
            ) : (
              <div key={`${blk.id}-cell`} style={{ minWidth: 0 }}>
                {renderAnnotatedBlock(blk)}
              </div>
            )
          )}
        </div>
      ) : (
        spec.blocks.map(renderAnnotatedBlock)
      )}
    </div>
  );
};

class KitLoadErrorBoundary extends Component<
  { providerId: SupportedProviderId; children: React.ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidUpdate(prevProps: { providerId: SupportedProviderId }) {
    if (prevProps.providerId !== this.props.providerId && this.state.error) {
      this.setState({ error: null });
    }
  }

  render() {
    if (this.state.error) {
      return (
        <div
          role="alert"
          style={{
            padding: 16,
            borderRadius: 10,
            border: "1px solid #fecaca",
            background: "#fef2f2",
            color: "#991b1b",
            fontSize: 13,
          }}
        >
          {`Provider '${this.props.providerId}' failed closed while loading component chunk: ${this.state.error.message}`}
        </div>
      );
    }
    return this.props.children;
  }
}

export const DesignBlockRenderer: React.FC<DesignBlockRendererProps> = ({
  spec,
  providerId,
  darkSurface,
  displayMode = "fullscreen",
  waiAria,
  tokenOverrides,
  onUpdateBlock,
}) => {
  const palette = applyW3cTokenOverrides(
    resolveStudioPalette(providerId, darkSurface),
    tokenOverrides
  );
  const body = (
    <StudioBlocksBody
      spec={spec}
      palette={palette}
      displayMode={displayMode}
      waiAria={waiAria}
      tokenOverrides={tokenOverrides}
      onUpdateBlock={onUpdateBlock}
    />
  );

  const renderWithKit = () => {
    switch (providerId) {
      case "fluent-ui":
        return (
          <LazyFluentStudioKit darkSurface={darkSurface} palette={palette}>
            {body}
          </LazyFluentStudioKit>
        );
      case "mui":
        return (
          <LazyMuiStudioKit darkSurface={darkSurface} palette={palette}>
            {body}
          </LazyMuiStudioKit>
        );
      case "radix-ui":
        return (
          <LazyRadixStudioKit darkSurface={darkSurface} palette={palette}>
            {body}
          </LazyRadixStudioKit>
        );
      case "shadcn-ui":
        return (
          <LazyShadcnStudioKit darkSurface={darkSurface} palette={palette}>
            {body}
          </LazyShadcnStudioKit>
        );
      case "antd":
        return (
          <LazyAntdStudioKit darkSurface={darkSurface} palette={palette}>
            {body}
          </LazyAntdStudioKit>
        );
      case "mantine":
        return (
          <LazyMantineStudioKit darkSurface={darkSurface} palette={palette}>
            {body}
          </LazyMantineStudioKit>
        );
      case "chakra-ui":
        return (
          <LazyChakraStudioKit darkSurface={darkSurface} palette={palette}>
            {body}
          </LazyChakraStudioKit>
        );
      case "react-aria":
        return (
          <LazyReactAriaStudioKit darkSurface={darkSurface} palette={palette}>
            {body}
          </LazyReactAriaStudioKit>
        );
      case "carbon":
        return (
          <LazyCarbonStudioKit darkSurface={darkSurface} palette={palette}>
            {body}
          </LazyCarbonStudioKit>
        );
      case "headless-ui":
        return (
          <LazyHeadlessStudioKit darkSurface={darkSurface} palette={palette}>
            {body}
          </LazyHeadlessStudioKit>
        );
      case "heroui":
        return (
          <LazyHeroUiStudioKit darkSurface={darkSurface} palette={palette}>
            {body}
          </LazyHeroUiStudioKit>
        );
      case "adaptive-cards":
        return (
          <LazyAdaptiveCardsStudioKit
            spec={spec}
            darkSurface={darkSurface}
            displayMode={displayMode}
            palette={palette}
            waiAria={waiAria}
            tokenOverrides={tokenOverrides}
          />
        );
    }
  };

  return (
    <KitLoadErrorBoundary providerId={providerId}>
      <Suspense
        fallback={
          <div
            role="status"
            style={{
              padding: 20,
              fontSize: 13,
              color: palette.textMuted,
              textAlign: "center",
            }}
          >
            {`Loading real ${providerId} component kit...`}
          </div>
        }
      >
        {renderWithKit()}
      </Suspense>
    </KitLoadErrorBoundary>
  );
};
