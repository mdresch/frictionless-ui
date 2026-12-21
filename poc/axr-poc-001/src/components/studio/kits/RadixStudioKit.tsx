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

const radixKit: StudioUiKit = {
  providerId: "radix-ui",
  label: "Radix UI",

  RootProvider: ({ palette, children }) => (
    <div
      data-provider="radix-ui"
      data-studio-kit="Radix UI"
      style={{
        fontFamily: '"Inter", ui-sans-serif, system-ui, sans-serif',
        color: palette.textPrimary,
      }}
    >
      {children}
    </div>
  ),

  Panel: ({ subtle, highlighted, danger, palette, style, children }) => (
    <div
      style={{
        padding: 14,
        borderRadius: 4,
        background: subtle ? palette.subtleBg : palette.cardBg,
        border: `2px solid ${
          danger ? "#ef4444" : highlighted ? palette.accent : palette.border
        }`,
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
        padding: size === "sm" ? "5px 10px" : "8px 14px",
        borderRadius: 4,
        border: `2px solid ${variant === "primary" ? palette.accent : palette.border}`,
        background:
          variant === "primary"
            ? palette.accent
            : variant === "ghost"
              ? "transparent"
              : palette.cardBg,
        color: variant === "primary" ? palette.accentText : palette.textPrimary,
        fontWeight: 700,
        fontSize: size === "sm" ? 11 : 13,
        cursor: "pointer",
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
          display: "inline-block",
          fontSize: 11,
          fontWeight: 700,
          padding: "2px 7px",
          borderRadius: 4,
          border: `1.5px solid ${c.border}`,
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
        padding: "7px 10px",
        borderRadius: 4,
        border: `2px solid ${palette.border}`,
        background: palette.cardBg,
        color: palette.textPrimary,
        fontSize: 13,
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
        padding: "7px 10px",
        borderRadius: 4,
        border: `2px solid ${palette.border}`,
        background: palette.cardBg,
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
            width: 18,
            height: 18,
            borderRadius: 3,
            border: `2px solid ${palette.accent}`,
            background: checked ? palette.accent : palette.cardBg,
            color: palette.accentText,
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "pointer",
            padding: 0,
            fontSize: 11,
            fontWeight: 800,
          }}
        >
          <Checkbox.Indicator>✓</Checkbox.Indicator>
        </Checkbox.Root>
        <label htmlFor={id} style={{ fontSize: 13, cursor: "pointer", color: palette.textPrimary }}>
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
            width: 38,
            height: 20,
            borderRadius: 999,
            border: `2px solid ${palette.border}`,
            background: checked ? palette.accent : palette.subtleBg,
            position: "relative",
            cursor: "pointer",
            padding: 0,
          }}
        >
          <Switch.Thumb
            style={{
              display: "block",
              width: 14,
              height: 14,
              borderRadius: "50%",
              background: checked ? palette.accentText : palette.textPrimary,
              transform: checked ? "translateX(18px)" : "translateX(2px)",
              transition: "transform 120ms",
            }}
          />
        </Switch.Root>
        <label htmlFor={id} style={{ fontSize: 13, cursor: "pointer", color: palette.textPrimary }}>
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
        <strong style={{ fontSize: 13, color: palette.textPrimary }}>{label}</strong>
        <span style={{ fontSize: 12, fontWeight: 700, color: palette.accent }}>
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
          height: 20,
          touchAction: "none",
        }}
      >
        <Slider.Track
          style={{
            background: palette.border,
            position: "relative",
            flexGrow: 1,
            borderRadius: 4,
            height: 6,
          }}
        >
          <Slider.Range
            style={{
              position: "absolute",
              background: palette.accent,
              borderRadius: 4,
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
            borderRadius: 4,
            background: palette.accent,
            border: `2px solid ${palette.surfaceBg}`,
            cursor: "grab",
          }}
        />
      </Slider.Root>
    </div>
  ),

  DataTableView: ({ columns, rows, palette }) => (
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
        <thead>
          <tr>
            {columns.map((col) => (
              <th
                key={col}
                style={{
                  textAlign: "left",
                  padding: "8px 10px",
                  borderBottom: `2px solid ${palette.border}`,
                  color: palette.textMuted,
                  fontSize: 11,
                  textTransform: "uppercase",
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
              <td colSpan={columns.length} style={{ padding: "12px 10px", color: palette.textMuted }}>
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
                        padding: "9px 10px",
                        borderBottom: `1px solid ${palette.border}`,
                      }}
                    >
                      {idx === row.cells.length - 1 ? (
                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 700,
                            padding: "2px 6px",
                            borderRadius: 3,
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
    <Accordion.Root type="multiple" style={{ display: "grid", gap: 8 }}>
      {items.map((item) => (
        <Accordion.Item
          key={item.id}
          value={item.id}
          style={{
            border: `2px solid ${palette.border}`,
            borderRadius: 4,
            background: palette.cardBg,
          }}
        >
          <Accordion.Header style={{ margin: 0 }}>
            <Accordion.Trigger
              style={{
                width: "100%",
                textAlign: "left",
                padding: "10px 12px",
                background: "transparent",
                border: "none",
                color: palette.textPrimary,
                fontSize: 13,
                fontWeight: 700,
                cursor: "pointer",
                display: "flex",
                justifyContent: "space-between",
              }}
            >
              <span>{item.question}</span>
              <span>↕</span>
            </Accordion.Trigger>
          </Accordion.Header>
          <Accordion.Content
            style={{ padding: "0 12px 12px", fontSize: 12, color: palette.textMuted }}
          >
            {item.answer}
          </Accordion.Content>
        </Accordion.Item>
      ))}
    </Accordion.Root>
  ),

  AlertBanner: ({ tone, title, body, palette }) => {
    const c = badgeColors(
      tone === "error" ? "danger" : tone === "info" ? "accent" : tone,
      palette
    );
    return (
      <aside
        style={{
          padding: "11px 14px",
          borderRadius: 4,
          border: `2px solid ${c.border}`,
          background: c.bg,
          color: c.fg,
          display: "grid",
          gap: 3,
        }}
      >
        <strong style={{ fontSize: 13 }}>{title}</strong>
        <span style={{ fontSize: 12 }}>{body}</span>
      </aside>
    );
  },
};

export default function RadixStudioKitWrapper({
  darkSurface,
  palette,
  children,
}: {
  darkSurface: boolean;
  palette: StudioPaletteTokens;
  children: React.ReactNode;
}) {
  return (
    <StudioKitProvider kit={radixKit} darkSurface={darkSurface} palette={palette}>
      {children}
    </StudioKitProvider>
  );
}
