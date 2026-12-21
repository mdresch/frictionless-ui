import {
  Accordion,
  AccordionHeader,
  AccordionItem,
  AccordionPanel,
  Badge,
  Button,
  Card,
  Checkbox,
  FluentProvider,
  Input,
  MessageBar,
  MessageBarBody,
  MessageBarTitle,
  Select,
  Slider,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  webDarkTheme,
  webLightTheme,
} from "@fluentui/react-components";
import React, { useId } from "react";
import {
  StudioKitProvider,
  type StudioPaletteTokens,
  type StudioUiKit,
} from "../studioKitTypes";

const fluentKit: StudioUiKit = {
  providerId: "fluent-ui",
  label: "Fluent UI",

  RootProvider: ({ darkSurface, palette, children }) => (
    <FluentProvider
      theme={darkSurface ? webDarkTheme : webLightTheme}
      style={{ background: "transparent" }}
    >
      <div
        data-provider="fluent-ui"
        data-studio-kit="Fluent UI"
        style={{
          fontFamily: '"Segoe UI", system-ui, -apple-system, sans-serif',
          color: palette.textPrimary,
        }}
      >
        {children}
      </div>
    </FluentProvider>
  ),

  Panel: ({ subtle, highlighted, danger, palette, style, children }) => (
    <Card
      appearance={subtle ? "subtle" : "filled-alternative"}
      style={{
        padding: 14,
        borderRadius: 10,
        background: subtle ? palette.subtleBg : palette.cardBg,
        border: `${highlighted ? 2 : 1}px solid ${
          danger ? "#ef4444" : highlighted ? palette.accent : palette.border
        }`,
        color: palette.textPrimary,
        boxShadow: "0 2px 6px rgba(15, 23, 42, 0.06)",
        ...style,
      }}
    >
      {children}
    </Card>
  ),

  Button: ({
    variant = "secondary",
    size = "md",
    type = "button",
    onClick,
    ariaLabel,
    ariaExpanded,
    style,
    children,
  }) => (
    <Button
      type={type}
      appearance={variant === "primary" ? "primary" : variant === "ghost" ? "subtle" : "secondary"}
      size={size === "sm" ? "small" : "medium"}
      onClick={onClick}
      aria-label={ariaLabel}
      aria-expanded={ariaExpanded}
      style={style}
    >
      {children}
    </Button>
  ),

  Badge: ({ tone = "neutral", children }) => {
    const colorMap = {
      accent: "brand" as const,
      success: "success" as const,
      warning: "warning" as const,
      danger: "danger" as const,
      neutral: "subtle" as const,
    };
    return (
      <Badge appearance="tint" color={colorMap[tone]} size="small">
        {children}
      </Badge>
    );
  },

  TextInput: ({ value, onChange, placeholder, type = "text", ariaLabel, style }) => (
    <Input
      type={type}
      value={value}
      placeholder={placeholder}
      aria-label={ariaLabel}
      onChange={(_ev, data) => onChange(data.value)}
      style={{ width: "100%", ...style }}
    />
  ),

  SelectInput: ({ value, onChange, options, ariaLabel }) => (
    <Select
      aria-label={ariaLabel}
      value={value}
      onChange={(_ev, data) => onChange(data.value)}
    >
      {options.map((opt) => (
        <option key={opt} value={opt}>
          {opt}
        </option>
      ))}
    </Select>
  ),

  CheckboxControl: ({ checked, onChange, label }) => (
    <Checkbox
      checked={checked}
      onChange={(_ev, data) => onChange(Boolean(data.checked))}
      label={typeof label === "string" ? label : <span>{label}</span>}
    />
  ),

  SwitchControl: ({ checked, onChange, label }) => {
    const id = useId();
    return (
      <Switch
        id={id}
        checked={checked}
        onChange={(_ev, data) => onChange(data.checked)}
        label={label}
      />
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
    <div style={{ display: "grid", gap: 4 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
        <strong style={{ fontSize: 13, color: palette.textPrimary }}>{label}</strong>
        <span style={{ fontSize: 12, fontWeight: 700, color: palette.accent }}>
          {displayValue}
        </span>
      </div>
      <Slider
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(_ev, data) => onChange(data.value)}
      />
    </div>
  ),

  DataTableView: ({ columns, rows, palette }) => (
    <div style={{ overflowX: "auto" }}>
      <Table size="small" aria-label="Fluent Data Table">
        <TableHeader>
          <TableRow>
            {columns.map((col) => (
              <TableHeaderCell key={col} style={{ color: palette.textMuted, fontSize: 11 }}>
                {col}
              </TableHeaderCell>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={columns.length}>No matching rows found.</TableCell>
            </TableRow>
          ) : (
            rows.map((row) => (
              <TableRow key={row.id}>
                {row.cells.map((cell, idx) => {
                  const isLast = idx === row.cells.length - 1;
                  const tone =
                    row.status === "active"
                      ? "success"
                      : row.status === "pending"
                        ? "warning"
                        : "danger";
                  return (
                    <TableCell key={`${row.id}-${idx}`}>
                      {isLast ? (
                        <Badge appearance="tint" color={tone} size="small">
                          {row.statusLabel}
                        </Badge>
                      ) : (
                        cell
                      )}
                    </TableCell>
                  );
                })}
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  ),

  AccordionView: ({ items, palette }) => (
    <Accordion multiple collapsible>
      {items.map((item) => (
        <AccordionItem
          key={item.id}
          value={item.id}
          style={{
            border: `1px solid ${palette.border}`,
            borderRadius: 8,
            marginBottom: 8,
            background: palette.cardBg,
          }}
        >
          <AccordionHeader>{item.question}</AccordionHeader>
          <AccordionPanel style={{ fontSize: 12, color: palette.textMuted, paddingBottom: 10 }}>
            {item.answer}
          </AccordionPanel>
        </AccordionItem>
      ))}
    </Accordion>
  ),

  AlertBanner: ({ tone, title, body }) => {
    const intentMap = {
      info: "info" as const,
      success: "success" as const,
      warning: "warning" as const,
      error: "error" as const,
    };
    return (
      <MessageBar intent={intentMap[tone]}>
        <MessageBarBody>
          <MessageBarTitle>{title}</MessageBarTitle>
          {` ${body}`}
        </MessageBarBody>
      </MessageBar>
    );
  },
};

export default function FluentStudioKitWrapper({
  darkSurface,
  palette,
  children,
}: {
  darkSurface: boolean;
  palette: StudioPaletteTokens;
  children: React.ReactNode;
}) {
  return (
    <StudioKitProvider kit={fluentKit} darkSurface={darkSurface} palette={palette}>
      {children}
    </StudioKitProvider>
  );
}
