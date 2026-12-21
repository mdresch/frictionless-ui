import "@mantine/core/styles.css";
import {
  Accordion,
  Alert,
  Badge,
  Button,
  Checkbox,
  MantineProvider,
  NativeSelect,
  Paper,
  Slider,
  Switch,
  Table,
  TextInput,
} from "@mantine/core";
import React from "react";
import {
  StudioKitProvider,
  type StudioPaletteTokens,
  type StudioUiKit,
} from "../studioKitTypes";

const mantineKit: StudioUiKit = {
  providerId: "mantine",
  label: "Mantine UI",

  RootProvider: ({ darkSurface, palette, children }) => (
    <MantineProvider forceColorScheme={darkSurface ? "dark" : "light"}>
      <div
        data-provider="mantine"
        data-studio-kit="Mantine UI"
        style={{
          fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
          color: palette.textPrimary,
        }}
      >
        {children}
      </div>
    </MantineProvider>
  ),

  Panel: ({ subtle, highlighted, danger, palette, style, children }) => (
    <Paper
      withBorder
      radius="md"
      p="md"
      shadow={subtle ? undefined : "xs"}
      style={{
        background: subtle ? palette.subtleBg : palette.cardBg,
        borderColor: danger ? "#ef4444" : highlighted ? palette.accent : palette.border,
        borderWidth: highlighted ? 2 : 1,
        ...style,
      }}
    >
      {children}
    </Paper>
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
      variant={variant === "primary" ? "filled" : variant === "ghost" ? "subtle" : "default"}
      size={size === "sm" ? "xs" : "sm"}
      radius="md"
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
      accent: "blue",
      success: "teal",
      warning: "yellow",
      danger: "red",
      neutral: "gray",
    };
    return (
      <Badge variant="light" color={colorMap[tone]} size="sm" radius="sm">
        {children}
      </Badge>
    );
  },

  TextInput: ({ value, onChange, placeholder, type = "text", ariaLabel, style }) => (
    <TextInput
      type={type}
      aria-label={ariaLabel}
      value={value}
      placeholder={placeholder}
      size="sm"
      radius="md"
      onChange={(e) => onChange(e.currentTarget.value)}
      style={{ width: "100%", ...style }}
    />
  ),

  SelectInput: ({ value, onChange, options, ariaLabel }) => (
    <NativeSelect
      aria-label={ariaLabel}
      value={value}
      data={options}
      size="sm"
      radius="md"
      onChange={(e) => onChange(e.currentTarget.value)}
    />
  ),

  CheckboxControl: ({ checked, onChange, label }) => (
    <Checkbox
      checked={checked}
      onChange={(e) => onChange(e.currentTarget.checked)}
      label={label}
      size="sm"
    />
  ),

  SwitchControl: ({ checked, onChange, label }) => (
    <Switch
      checked={checked}
      onChange={(e) => onChange(e.currentTarget.checked)}
      label={label}
      size="sm"
    />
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
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={onChange}
        size="sm"
      />
    </div>
  ),

  DataTableView: ({ columns, rows }) => (
    <Table.ScrollContainer minWidth={420}>
      <Table striped highlightOnHover verticalSpacing="xs">
        <Table.Thead>
          <Table.Tr>
            {columns.map((col) => (
              <Table.Th key={col}>{col}</Table.Th>
            ))}
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {rows.length === 0 ? (
            <Table.Tr>
              <Table.Td colSpan={columns.length}>No matching rows found.</Table.Td>
            </Table.Tr>
          ) : (
            rows.map((row) => {
              const color =
                row.status === "active"
                  ? "teal"
                  : row.status === "pending"
                    ? "yellow"
                    : "red";
              return (
                <Table.Tr key={row.id}>
                  {row.cells.map((cell, idx) => (
                    <Table.Td key={`${row.id}-${idx}`}>
                      {idx === row.cells.length - 1 ? (
                        <Badge color={color} variant="light" size="sm">
                          {row.statusLabel}
                        </Badge>
                      ) : (
                        cell
                      )}
                    </Table.Td>
                  ))}
                </Table.Tr>
              );
            })
          )}
        </Table.Tbody>
      </Table>
    </Table.ScrollContainer>
  ),

  AccordionView: ({ items, palette }) => (
    <Accordion multiple variant="separated" radius="md">
      {items.map((item) => (
        <Accordion.Item key={item.id} value={item.id}>
          <Accordion.Control>{item.question}</Accordion.Control>
          <Accordion.Panel>
            <div style={{ fontSize: 12, color: palette.textMuted }}>{item.answer}</div>
          </Accordion.Panel>
        </Accordion.Item>
      ))}
    </Accordion>
  ),

  AlertBanner: ({ tone, title, body }) => {
    const colorMap = {
      info: "blue",
      success: "teal",
      warning: "yellow",
      error: "red",
    };
    return (
      <Alert color={colorMap[tone]} title={title} radius="md" variant="light">
        {body}
      </Alert>
    );
  },
};

export default function MantineStudioKitWrapper({
  darkSurface,
  palette,
  children,
}: {
  darkSurface: boolean;
  palette: StudioPaletteTokens;
  children: React.ReactNode;
}) {
  return (
    <StudioKitProvider kit={mantineKit} darkSurface={darkSurface} palette={palette}>
      {children}
    </StudioKitProvider>
  );
}
