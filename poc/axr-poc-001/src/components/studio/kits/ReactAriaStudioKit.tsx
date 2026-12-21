import {
  Button,
  Checkbox,
  Input,
  ListBox,
  ListBoxItem,
  Popover,
  Select,
  SelectValue,
  Slider,
  SliderThumb,
  SliderTrack,
  Switch,
} from "react-aria-components";
import React, { useState } from "react";
import {
  StudioKitProvider,
  badgeColors,
  type StudioPaletteTokens,
  type StudioUiKit,
} from "../studioKitTypes";

const ReactAriaAccordion: StudioUiKit["AccordionView"] = ({ items, palette }) => {
  const [openMap, setOpenMap] = useState<Record<string, boolean>>({});
  return (
    <div style={{ display: "grid", gap: 8 }}>
      {items.map((item) => {
        const isOpen = Boolean(openMap[item.id]);
        return (
          <div
            key={item.id}
            style={{
              borderRadius: 8,
              border: `1.5px solid ${palette.border}`,
              background: palette.cardBg,
              overflow: "hidden",
            }}
          >
            <Button
              aria-expanded={isOpen}
              onPress={() =>
                setOpenMap((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
              }
              style={{
                width: "100%",
                textAlign: "left",
                padding: "11px 14px",
                border: "none",
                background: "transparent",
                color: palette.textPrimary,
                fontSize: 13,
                fontWeight: 600,
                cursor: "pointer",
                display: "flex",
                justifyContent: "space-between",
              }}
            >
              <span>{item.question}</span>
              <span style={{ color: palette.accent }}>{isOpen ? "−" : "+"}</span>
            </Button>
            {isOpen && (
              <div style={{ padding: "0 14px 12px", fontSize: 12, color: palette.textMuted }}>
                {item.answer}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};

const reactAriaKit: StudioUiKit = {
  providerId: "react-aria",
  label: "React Aria",

  RootProvider: ({ palette, children }) => (
    <div
      data-provider="react-aria"
      data-studio-kit="React Aria"
      style={{
        fontFamily: '"Adobe Clean", "Inter", system-ui, sans-serif',
        color: palette.textPrimary,
      }}
    >
      {children}
    </div>
  ),

  Panel: ({ subtle, highlighted, danger, palette, style, children }) => (
    <div
      style={{
        padding: 15,
        borderRadius: 10,
        background: subtle ? palette.subtleBg : palette.cardBg,
        border: `1.5px solid ${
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
    <Button
      type={type}
      onPress={onClick}
      aria-label={ariaLabel}
      aria-expanded={ariaExpanded}
      style={{
        padding: size === "sm" ? "5px 11px" : "8px 16px",
        borderRadius: 999,
        border: `1.5px solid ${variant === "primary" ? palette.accent : palette.border}`,
        background:
          variant === "primary"
            ? palette.accent
            : variant === "ghost"
              ? "transparent"
              : palette.cardBg,
        color: variant === "primary" ? palette.accentText : palette.textPrimary,
        fontWeight: 600,
        fontSize: size === "sm" ? 12 : 13,
        cursor: "pointer",
        ...style,
      }}
    >
      {children}
    </Button>
  ),

  Badge: ({ tone, palette, children }) => {
    const c = badgeColors(tone, palette);
    return (
      <span
        style={{
          display: "inline-block",
          fontSize: 11,
          fontWeight: 700,
          padding: "2px 9px",
          borderRadius: 999,
          background: c.bg,
          border: `1px solid ${c.border}`,
          color: c.fg,
        }}
      >
        {children}
      </span>
    );
  },

  TextInput: ({ value, onChange, placeholder, type = "text", ariaLabel, palette, style }) => (
    <Input
      type={type}
      aria-label={ariaLabel}
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      style={{
        width: "100%",
        padding: "8px 11px",
        borderRadius: 8,
        border: `1.5px solid ${palette.border}`,
        background: palette.surfaceBg,
        color: palette.textPrimary,
        fontSize: 13,
        ...style,
      }}
    />
  ),

  SelectInput: ({ value, onChange, options, ariaLabel, palette }) => (
    <Select
      aria-label={ariaLabel}
      selectedKey={value}
      onSelectionChange={(k) => {
        if (k !== null) {
          onChange(String(k));
        }
      }}
    >
      <Button
        style={{
          width: "100%",
          padding: "8px 11px",
          borderRadius: 8,
          border: `1.5px solid ${palette.border}`,
          background: palette.surfaceBg,
          color: palette.textPrimary,
          fontSize: 13,
          textAlign: "left",
          display: "flex",
          justifyContent: "space-between",
          cursor: "pointer",
        }}
      >
        <SelectValue />
        <span>▾</span>
      </Button>
      <Popover
        style={{
          background: palette.cardBg,
          border: `1px solid ${palette.border}`,
          borderRadius: 8,
          padding: 4,
          boxShadow: "0 8px 24px rgba(0,0,0,0.18)",
          zIndex: 50,
        }}
      >
        <ListBox>
          {options.map((opt) => (
            <ListBoxItem
              key={opt}
              id={opt}
              style={{
                padding: "6px 10px",
                borderRadius: 6,
                fontSize: 13,
                color: palette.textPrimary,
                cursor: "pointer",
              }}
            >
              {opt}
            </ListBoxItem>
          ))}
        </ListBox>
      </Popover>
    </Select>
  ),

  CheckboxControl: ({ checked, onChange, label, palette }) => (
    <Checkbox
      isSelected={checked}
      onChange={onChange}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 8,
        fontSize: 13,
        color: palette.textPrimary,
        cursor: "pointer",
      }}
    >
      <div
        style={{
          width: 18,
          height: 18,
          borderRadius: 5,
          border: `2px solid ${palette.accent}`,
          background: checked ? palette.accent : palette.surfaceBg,
          color: palette.accentText,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: 11,
          fontWeight: 700,
        }}
      >
        {checked ? "✓" : ""}
      </div>
      <span>{label}</span>
    </Checkbox>
  ),

  SwitchControl: ({ checked, onChange, label, palette }) => (
    <Switch
      isSelected={checked}
      onChange={onChange}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 8,
        fontSize: 13,
        color: palette.textPrimary,
        cursor: "pointer",
      }}
    >
      <div
        style={{
          width: 38,
          height: 20,
          borderRadius: 999,
          background: checked ? palette.accent : palette.border,
          padding: 2,
          display: "inline-flex",
          alignItems: "center",
        }}
      >
        <div
          style={{
            width: 16,
            height: 16,
            borderRadius: "50%",
            background: checked ? palette.accentText : palette.surfaceBg,
            transform: checked ? "translateX(18px)" : "translateX(0px)",
            transition: "transform 120ms",
          }}
        />
      </div>
      <span>{label}</span>
    </Switch>
  ),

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
      <Slider
        aria-label={label}
        minValue={min}
        maxValue={max}
        step={step}
        value={value}
        onChange={(v) => onChange(Array.isArray(v) ? Number(v[0]) : Number(v))}
        style={{ width: "100%" }}
      >
        <SliderTrack
          style={{
            position: "relative",
            width: "100%",
            height: 6,
            borderRadius: 999,
            background: palette.border,
          }}
        >
          <SliderThumb
            style={{
              width: 18,
              height: 18,
              borderRadius: "50%",
              background: palette.accent,
              border: `2px solid ${palette.surfaceBg}`,
              top: "50%",
              cursor: "pointer",
            }}
          />
        </SliderTrack>
      </Slider>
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
                  borderBottom: `1.5px solid ${palette.border}`,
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
                            padding: "2px 8px",
                            borderRadius: 999,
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

  AccordionView: ReactAriaAccordion,

  AlertBanner: ({ tone, title, body, palette }) => {
    const c = badgeColors(
      tone === "error" ? "danger" : tone === "info" ? "accent" : tone,
      palette
    );
    return (
      <aside
        style={{
          padding: "12px 14px",
          borderRadius: 10,
          border: `1.5px solid ${c.border}`,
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

export default function ReactAriaStudioKitWrapper({
  darkSurface,
  palette,
  children,
}: {
  darkSurface: boolean;
  palette: StudioPaletteTokens;
  children: React.ReactNode;
}) {
  return (
    <StudioKitProvider kit={reactAriaKit} darkSurface={darkSurface} palette={palette}>
      {children}
    </StudioKitProvider>
  );
}
