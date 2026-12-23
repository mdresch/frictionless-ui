import {
  Button,
  Checkbox,
  Disclosure,
  DisclosureButton,
  DisclosurePanel,
  Field,
  Input,
  Label,
  Listbox,
  ListboxButton,
  ListboxOption,
  ListboxOptions,
  Switch,
} from "@headlessui/react";
import React from "react";
import {
  StudioKitProvider,
  badgeColors,
  type StudioPaletteTokens,
  type StudioUiKit,
} from "../studioKitTypes";

const headlessKit: StudioUiKit = {
  providerId: "headless-ui",
  label: "Headless UI",

  RootProvider: ({ palette, children }) => (
    <div
      data-provider="headless-ui"
      data-studio-kit="Headless UI"
      style={{
        fontFamily: '"Inter", system-ui, -apple-system, sans-serif',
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
        borderRadius: 12,
        background: subtle ? palette.subtleBg : palette.cardBg,
        border: `${highlighted ? 2 : 1}px solid ${
          danger ? "#ef4444" : highlighted ? palette.accent : palette.border
        }`,
        boxShadow: palette.darkSurface
          ? "0 4px 14px rgba(0,0,0,0.35)"
          : "0 1px 3px rgba(15, 23, 42, 0.06)",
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
      onClick={onClick}
      aria-label={ariaLabel}
      aria-expanded={ariaExpanded}
      style={{
        padding: size === "sm" ? "5px 11px" : "8px 16px",
        borderRadius: 8,
        border: `1px solid ${
          variant === "primary" ? palette.accent : palette.border
        }`,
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
          display: "inline-flex",
          alignItems: "center",
          fontSize: 11,
          fontWeight: 600,
          padding: "2px 8px",
          borderRadius: 6,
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
        border: `1px solid ${palette.border}`,
        background: palette.surfaceBg,
        color: palette.textPrimary,
        fontSize: 13,
        ...style,
      }}
    />
  ),

  SelectInput: ({ value, onChange, options, ariaLabel, palette }) => (
    <div style={{ position: "relative" }}>
      <Listbox value={value} onChange={onChange}>
        <ListboxButton
          aria-label={ariaLabel}
          style={{
            width: "100%",
            padding: "8px 11px",
            borderRadius: 8,
            border: `1px solid ${palette.border}`,
            background: palette.surfaceBg,
            color: palette.textPrimary,
            fontSize: 13,
            textAlign: "left",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            cursor: "pointer",
          }}
        >
          <span>{value}</span>
          <span style={{ color: palette.textMuted }}>⌄</span>
        </ListboxButton>
        <ListboxOptions
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            marginTop: 4,
            padding: 4,
            borderRadius: 8,
            border: `1px solid ${palette.border}`,
            background: palette.cardBg,
            boxShadow: "0 10px 25px rgba(0,0,0,0.18)",
            zIndex: 40,
            listStyle: "none",
          }}
        >
          {options.map((opt) => (
            <ListboxOption key={opt} value={opt} as={React.Fragment}>
              {({ focus, selected }) => (
                <li
                  style={{
                    padding: "6px 10px",
                    borderRadius: 6,
                    fontSize: 13,
                    cursor: "pointer",
                    background: focus ? palette.subtleBg : "transparent",
                    color: selected ? palette.accent : palette.textPrimary,
                    fontWeight: selected ? 600 : 400,
                  }}
                >
                  {opt}
                </li>
              )}
            </ListboxOption>
          ))}
        </ListboxOptions>
      </Listbox>
    </div>
  ),

  CheckboxControl: ({ checked, onChange, label, palette }) => (
    <Field
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 8,
        cursor: "pointer",
      }}
    >
      <Checkbox
        checked={checked}
        onChange={onChange}
        style={{
          width: 17,
          height: 17,
          borderRadius: 5,
          border: `1.5px solid ${checked ? palette.accent : palette.border}`,
          background: checked ? palette.accent : palette.surfaceBg,
          color: palette.accentText,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: 11,
          fontWeight: 700,
          cursor: "pointer",
        }}
      >
        {checked ? "✓" : ""}
      </Checkbox>
      <Label style={{ fontSize: 13, cursor: "pointer", color: palette.textPrimary }}>
        {label}
      </Label>
    </Field>
  ),

  SwitchControl: ({ checked, onChange, label, palette }) => (
    <Field
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 8,
        cursor: "pointer",
      }}
    >
      <Switch
        checked={checked}
        onChange={onChange}
        style={{
          width: 38,
          height: 22,
          borderRadius: 999,
          border: "none",
          background: checked ? palette.accent : palette.border,
          padding: 2,
          display: "inline-flex",
          alignItems: "center",
          cursor: "pointer",
        }}
      >
        <span
          aria-hidden="true"
          style={{
            width: 18,
            height: 18,
            borderRadius: "50%",
            background: checked ? palette.accentText : palette.surfaceBg,
            transform: checked ? "translateX(16px)" : "translateX(0px)",
            transition: "transform 120ms",
          }}
        />
      </Switch>
      <Label style={{ fontSize: 13, cursor: "pointer", color: palette.textPrimary }}>
        {label}
      </Label>
    </Field>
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
    <div style={{ display: "grid", gap: 4 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
        <strong style={{ fontSize: 13, color: palette.textPrimary }}>{label}</strong>
        <span style={{ fontSize: 12, fontWeight: 700, color: palette.accent }}>
          {displayValue}
        </span>
      </div>
      <input
        type="range"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ width: "100%", accentColor: palette.accent }}
      />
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
                  borderBottom: `1px solid ${palette.border}`,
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
                            fontWeight: 600,
                            padding: "2px 8px",
                            borderRadius: 6,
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
    <div style={{ display: "grid", gap: 8 }}>
      {items.map((item) => (
        <Disclosure
          key={item.id}
          as="div"
          style={{
            borderRadius: 10,
            border: `1px solid ${palette.border}`,
            background: palette.cardBg,
          }}
        >
          {({ open }) => (
            <>
              <DisclosureButton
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
                <span style={{ color: palette.accent }}>{open ? "−" : "+"}</span>
              </DisclosureButton>
              <DisclosurePanel
                style={{ padding: "0 14px 12px", fontSize: 12, color: palette.textMuted }}
              >
                {item.answer}
              </DisclosurePanel>
            </>
          )}
        </Disclosure>
      ))}
    </div>
  ),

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
          border: `1px solid ${c.border}`,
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

export default function HeadlessStudioKitWrapper({
  darkSurface,
  palette,
  children,
}: {
  darkSurface: boolean;
  palette: StudioPaletteTokens;
  children: React.ReactNode;
}) {
  return (
    <StudioKitProvider kit={headlessKit} darkSurface={darkSurface} palette={palette}>
      {children}
    </StudioKitProvider>
  );
}
