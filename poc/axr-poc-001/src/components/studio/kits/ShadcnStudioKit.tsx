import * as Accordion from "@radix-ui/react-accordion";
import * as Checkbox from "@radix-ui/react-checkbox";
import * as Slider from "@radix-ui/react-slider";
import * as Switch from "@radix-ui/react-switch";
import React, { useId } from "react";
import {
  StudioKitProvider,
  badgeColors,
  type StudioPaletteTokens,
  type StudioUiKit,
} from "../studioKitTypes";

const shadcnKit: StudioUiKit = {
  providerId: "shadcn-ui",
  label: "shadcn/ui",

  RootProvider: ({ palette, children }) => (
    <div
      data-provider="shadcn-ui"
      data-studio-kit="shadcn/ui"
      style={{
        fontFamily: '"Inter", ui-sans-serif, system-ui, sans-serif',
        fontVariantNumeric: "tabular-nums",
        color: palette.textPrimary,
      }}
    >
      {children}
    </div>
  ),

  Panel: ({ subtle, highlighted, danger, palette, style, children }) => (
    <div
      style={{
        padding: 16,
        borderRadius: 12,
        background: subtle ? palette.subtleBg : palette.cardBg,
        border: `${highlighted ? 2 : 1}px solid ${
          danger ? "#ef4444" : highlighted ? palette.accent : palette.border
        }`,
        boxShadow: palette.darkSurface
          ? "0 1px 2px rgba(0,0,0,0.4)"
          : "0 1px 3px rgba(9,9,11,0.05)",
        ...style,
      }}
    >
      {children}
    </div>
  ),

  Button: ({
    variant = "secondary",
    size = "md",
    type = "button",
    onClick,
    ariaLabel,
    ariaExpanded,
    palette,
    style,
    children,
  }) => (
    <button
      type={type}
      onClick={onClick}
      aria-label={ariaLabel}
      aria-expanded={ariaExpanded}
      style={{
        padding: size === "sm" ? "6px 11px" : "8px 16px",
        borderRadius: 8,
        border:
          variant === "primary" || variant === "ghost"
            ? "1px solid transparent"
            : `1px solid ${palette.border}`,
        background:
          variant === "primary"
            ? palette.accent
            : variant === "ghost"
              ? "transparent"
              : palette.cardBg,
        color: variant === "primary" ? palette.accentText : palette.textPrimary,
        fontWeight: 500,
        fontSize: size === "sm" ? 12 : 13,
        cursor: "pointer",
        boxShadow:
          variant === "ghost" ? "none" : "0 1px 2px rgba(0,0,0,0.04)",
        ...style,
      }}
    >
      {children}
    </button>
  ),

  Badge: ({ tone, palette, children }) => {
    const c = badgeColors(tone, palette);
    return (
      <span
        style={{
          display: "inline-flex",
          alignItems: "center",
          fontSize: 11,
          fontWeight: 600,
          padding: "2px 9px",
          borderRadius: 9999,
          border: `1px solid ${c.border}`,
          background: c.bg,
          color: c.fg,
        }}
      >
        {children}
      </span>
    );
  },

  TextInput: ({ value, onChange, placeholder, type = "text", ariaLabel, palette, style }) => (
    <input
      type={type}
      aria-label={ariaLabel}
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      style={{
        width: "100%",
        padding: "8px 12px",
        borderRadius: 8,
        border: `1px solid ${palette.border}`,
        background: palette.surfaceBg,
        color: palette.textPrimary,
        fontSize: 13,
        boxShadow: "0 1px 2px rgba(0,0,0,0.03)",
        ...style,
      }}
    />
  ),

  SelectInput: ({ value, onChange, options, ariaLabel, palette }) => (
    <select
      aria-label={ariaLabel}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      style={{
        width: "100%",
        padding: "8px 12px",
        borderRadius: 8,
        border: `1px solid ${palette.border}`,
        background: palette.surfaceBg,
        color: palette.textPrimary,
        fontSize: 13,
      }}
    >
      {options.map((opt) => (
        <option key={opt} value={opt}>
          {opt}
        </option>
      ))}
    </select>
  ),

  CheckboxControl: ({ checked, onChange, label, palette }) => {
    const id = useId();
    return (
      <div style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
        <Checkbox.Root
          id={id}
          checked={checked}
          onCheckedChange={(v) => onChange(v === true)}
          style={{
            width: 16,
            height: 16,
            borderRadius: 4,
            border: `1px solid ${checked ? palette.accent : palette.border}`,
            background: checked ? palette.accent : palette.surfaceBg,
            color: palette.accentText,
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "pointer",
            padding: 0,
            fontSize: 11,
          }}
        >
          <Checkbox.Indicator>✓</Checkbox.Indicator>
        </Checkbox.Root>
        <label htmlFor={id} style={{ fontSize: 13, fontWeight: 500, cursor: "pointer", color: palette.textPrimary }}>
          {label}
        </label>
      </div>
    );
  },

  SwitchControl: ({ checked, onChange, label, palette }) => {
    const id = useId();
    return (
      <div style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
        <Switch.Root
          id={id}
          checked={checked}
          onCheckedChange={onChange}
          style={{
            width: 36,
            height: 20,
            borderRadius: 9999,
            border: "none",
            background: checked ? palette.accent : palette.border,
            position: "relative",
            cursor: "pointer",
            padding: 0,
          }}
        >
          <Switch.Thumb
            style={{
              display: "block",
              width: 16,
              height: 16,
              borderRadius: 9999,
              background: checked ? palette.accentText : palette.surfaceBg,
              transform: checked ? "translateX(18px)" : "translateX(2px)",
              transition: "transform 120ms",
              boxShadow: "0 1px 3px rgba(0,0,0,0.2)",
            }}
          />
        </Switch.Root>
        <label htmlFor={id} style={{ fontSize: 13, fontWeight: 500, cursor: "pointer", color: palette.textPrimary }}>
          {label}
        </label>
      </div>
    );
  },

  SliderControl: ({
    label,
    displayValue,
    min,
    max,
    step,
    value,
    onChange,
    palette,
  }) => (
    <div style={{ display: "grid", gap: 6 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
        <strong style={{ fontSize: 13, fontWeight: 500, color: palette.textPrimary }}>
          {label}
        </strong>
        <span style={{ fontSize: 12, fontWeight: 600, color: palette.textMuted }}>
          {displayValue}
        </span>
      </div>
      <Slider.Root
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={[value]}
        onValueChange={(vals) => {
          if (typeof vals[0] === "number") {
            onChange(vals[0]);
          }
        }}
        style={{
          position: "relative",
          display: "flex",
          alignItems: "center",
          width: "100%",
          height: 18,
          touchAction: "none",
        }}
      >
        <Slider.Track
          style={{
            background: palette.border,
            position: "relative",
            flexGrow: 1,
            borderRadius: 9999,
            height: 6,
          }}
        >
          <Slider.Range
            style={{
              position: "absolute",
              background: palette.accent,
              borderRadius: 9999,
              height: "100%",
            }}
          />
        </Slider.Track>
        <Slider.Thumb
          aria-label={label}
          style={{
            display: "block",
            width: 16,
            height: 16,
            borderRadius: 9999,
            background: palette.surfaceBg,
            border: `2px solid ${palette.accent}`,
            cursor: "pointer",
          }}
        />
      </Slider.Root>
    </div>
  ),

  DataTableView: ({ columns, rows, palette }) => (
    <div style={{ overflowX: "auto", borderRadius: 8, border: `1px solid ${palette.border}` }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
        <thead style={{ background: palette.subtleBg }}>
          <tr>
            {columns.map((col) => (
              <th
                key={col}
                style={{
                  textAlign: "left",
                  padding: "9px 12px",
                  borderBottom: `1px solid ${palette.border}`,
                  color: palette.textMuted,
                  fontSize: 12,
                  fontWeight: 500,
                }}
              >
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} style={{ padding: "14px 12px", color: palette.textMuted }}>
                No matching rows found.
              </td>
            </tr>
          ) : (
            rows.map((row) => {
              const tone =
                row.status === "active"
                  ? "success"
                  : row.status === "pending"
                    ? "warning"
                    : "danger";
              const c = badgeColors(tone, palette);
              return (
                <tr key={row.id}>
                  {row.cells.map((cell, idx) => (
                    <td
                      key={`${row.id}-${idx}`}
                      style={{
                        padding: "10px 12px",
                        borderBottom: `1px solid ${palette.border}`,
                      }}
                    >
                      {idx === row.cells.length - 1 ? (
                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 600,
                            padding: "2px 8px",
                            borderRadius: 9999,
                            background: c.bg,
                            color: c.fg,
                          }}
                        >
                          {row.statusLabel}
                        </span>
                      ) : (
                        cell
                      )}
                    </td>
                  ))}
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  ),

  AccordionView: ({ items, palette }) => (
    <Accordion.Root type="multiple" style={{ display: "grid" }}>
      {items.map((item) => (
        <Accordion.Item
          key={item.id}
          value={item.id}
          style={{ borderBottom: `1px solid ${palette.border}` }}
        >
          <Accordion.Header style={{ margin: 0 }}>
            <Accordion.Trigger
              style={{
                width: "100%",
                textAlign: "left",
                padding: "12px 4px",
                background: "transparent",
                border: "none",
                color: palette.textPrimary,
                fontSize: 13,
                fontWeight: 500,
                cursor: "pointer",
                display: "flex",
                justifyContent: "space-between",
              }}
            >
              <span>{item.question}</span>
              <span style={{ color: palette.textMuted }}>⌄</span>
            </Accordion.Trigger>
          </Accordion.Header>
          <Accordion.Content
            style={{ padding: "0 4px 12px", fontSize: 12, color: palette.textMuted }}
          >
            {item.answer}
          </Accordion.Content>
        </Accordion.Item>
      ))}
    </Accordion.Root>
  ),

  AlertBanner: ({ tone, title, body, palette }) => {
    const c = badgeColors(
      tone === "error" ? "danger" : tone === "info" ? "neutral" : tone,
      palette
    );
    return (
      <aside
        style={{
          padding: "12px 16px",
          borderRadius: 8,
          border: `1px solid ${c.border}`,
          background: palette.surfaceBg,
          color: palette.textPrimary,
          display: "grid",
          gap: 3,
        }}
      >
        <strong style={{ fontSize: 13 }}>{title}</strong>
        <span style={{ fontSize: 12, color: palette.textMuted }}>{body}</span>
      </aside>
    );
  },
};

export default function ShadcnStudioKitWrapper({
  darkSurface,
  palette,
  children,
}: {
  darkSurface: boolean;
  palette: StudioPaletteTokens;
  children: React.ReactNode;
}) {
  return (
    <StudioKitProvider kit={shadcnKit} darkSurface={darkSurface} palette={palette}>
      {children}
    </StudioKitProvider>
  );
}
