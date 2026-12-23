import "@carbon/styles/css/styles.min.css";
import {
  Accordion,
  AccordionItem,
  Button,
  Checkbox,
  InlineNotification,
  Select,
  SelectItem,
  Slider,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tag,
  TextInput,
  Theme,
  Tile,
  Toggle,
} from "@carbon/react";
import React, { useId } from "react";
import {
  StudioKitProvider,
  type StudioPaletteTokens,
  type StudioUiKit,
} from "../studioKitTypes";

const CarbonRootProvider: StudioUiKit["RootProvider"] = ({
  darkSurface,
  palette,
  children,
}) => (
  <Theme theme={darkSurface ? "g100" : "white"}>
    <div
      data-provider="carbon"
      data-studio-kit="IBM Carbon"
      style={{
        fontFamily: '"IBM Plex Sans", "Helvetica Neue", Arial, sans-serif',
        color: palette.textPrimary,
      }}
    >
      {children}
    </div>
  </Theme>
);

const carbonKit: StudioUiKit = {
  providerId: "carbon",
  label: "IBM Carbon",
  RootProvider: CarbonRootProvider,

  Panel: ({ subtle, highlighted, danger, palette, style, children }) => (
    <Tile
      style={{
        padding: 16,
        borderRadius: 0,
        background: subtle ? palette.subtleBg : palette.cardBg,
        border: `${highlighted ? 2 : 1}px solid ${
          danger ? "#da1e28" : highlighted ? palette.accent : palette.border
        }`,
        ...style,
      }}
    >
      {children}
    </Tile>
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
      kind={variant === "primary" ? "primary" : variant === "ghost" ? "ghost" : "tertiary"}
      size={size === "sm" ? "sm" : "md"}
      onClick={onClick}
      aria-label={ariaLabel}
      aria-expanded={ariaExpanded}
      style={{ minHeight: size === "sm" ? 32 : 40, ...style }}
    >
      {children}
    </Button>
  ),

  Badge: ({ tone = "neutral", children }) => {
    const typeMap = {
      accent: "blue" as const,
      success: "green" as const,
      warning: "warm-gray" as const,
      danger: "red" as const,
      neutral: "gray" as const,
    };
    return (
      <Tag type={typeMap[tone]} size="sm">
        {children}
      </Tag>
    );
  },

  TextInput: ({ value, onChange, placeholder, type = "text", ariaLabel, style }) => {
    const id = useId();
    return (
      <TextInput
        id={id}
        labelText={ariaLabel}
        hideLabel
        size="sm"
        type={type}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        style={style}
      />
    );
  },

  SelectInput: ({ value, onChange, options, ariaLabel }) => {
    const id = useId();
    return (
      <Select
        id={id}
        labelText={ariaLabel}
        hideLabel
        size="sm"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {options.map((opt) => (
          <SelectItem key={opt} value={opt} text={opt} />
        ))}
      </Select>
    );
  },

  CheckboxControl: ({ checked, onChange, label }) => {
    const id = useId();
    return (
      <Checkbox
        id={id}
        labelText={typeof label === "string" ? label : <span>{label}</span>}
        checked={checked}
        onChange={(_ev, data) => onChange(data.checked)}
      />
    );
  },

  SwitchControl: ({ checked, onChange, label, palette }) => {
    const id = useId();
    return (
      <div style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
        <Toggle
          id={id}
          size="sm"
          labelText={label}
          hideLabel
          toggled={checked}
          onToggle={(nextVal) => onChange(nextVal)}
        />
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
  }) => {
    const id = useId();
    return (
      <div style={{ display: "grid", gap: 4 }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
          <strong style={{ fontSize: 13, color: palette.textPrimary }}>{label}</strong>
          <span style={{ fontSize: 12, fontWeight: 700, color: palette.accent }}>
            {displayValue}
          </span>
        </div>
        <Slider
          id={id}
          labelText={label}
          hideLabel
          hideTextInput
          ariaLabelInput={label}
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={({ value: nextVal }) => onChange(Number(nextVal))}
        />
      </div>
    );
  },

  DataTableView: ({ columns, rows }) => (
    <div style={{ overflowX: "auto" }}>
      <Table size="md" aria-label="IBM Carbon Data Table">
        <TableHead>
          <TableRow>
            {columns.map((col) => (
              <TableHeader key={col}>{col}</TableHeader>
            ))}
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={columns.length}>No matching rows found.</TableCell>
            </TableRow>
          ) : (
            rows.map((row) => {
              const tagType =
                row.status === "active"
                  ? "green"
                  : row.status === "pending"
                    ? "warm-gray"
                    : "red";
              return (
                <TableRow key={row.id}>
                  {row.cells.map((cell, idx) => (
                    <TableCell key={`${row.id}-${idx}`}>
                      {idx === row.cells.length - 1 ? (
                        <Tag type={tagType} size="sm">
                          {row.statusLabel}
                        </Tag>
                      ) : (
                        cell
                      )}
                    </TableCell>
                  ))}
                </TableRow>
              );
            })
          )}
        </TableBody>
      </Table>
    </div>
  ),

  AccordionView: ({ items, palette }) => (
    <Accordion>
      {items.map((item) => (
        <AccordionItem key={item.id} title={item.question}>
          <p style={{ margin: 0, fontSize: 12, color: palette.textMuted }}>
            {item.answer}
          </p>
        </AccordionItem>
      ))}
    </Accordion>
  ),

  AlertBanner: ({ tone, title, body }) => {
    const kindMap = {
      info: "info" as const,
      success: "success" as const,
      warning: "warning" as const,
      error: "error" as const,
    };
    return (
      <InlineNotification
        kind={kindMap[tone]}
        title={title}
        subtitle={body}
        hideCloseButton
        lowContrast
      />
    );
  },
};

export default function CarbonStudioKitWrapper({
  darkSurface,
  palette,
  children,
}: {
  darkSurface: boolean;
  palette: StudioPaletteTokens;
  children: React.ReactNode;
}) {
  return (
    <StudioKitProvider kit={carbonKit} darkSurface={darkSurface} palette={palette}>
      {children}
    </StudioKitProvider>
  );
}
