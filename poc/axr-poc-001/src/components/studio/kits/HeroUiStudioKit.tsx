import "./heroui.generated.css";
import {
  Accordion,
  AccordionItem,
  Alert,
  Button,
  Card,
  CardBody,
  Checkbox,
  Chip,
  HeroUIProvider,
  Input,
  Select,
  SelectItem,
  Slider,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableColumn,
  TableHeader,
  TableRow,
} from "@heroui/react";
import React from "react";
import {
  StudioKitProvider,
  type StudioPaletteTokens,
  type StudioUiKit,
} from "../studioKitTypes";

const herouiKit: StudioUiKit = {
  providerId: "heroui",
  label: "HeroUI",

  RootProvider: ({ darkSurface, palette, children }) => (
    <HeroUIProvider>
      <div
        data-provider="heroui"
        data-studio-kit="HeroUI"
        className={
          darkSurface
            ? "dark text-foreground bg-background"
            : "light text-foreground"
        }
        style={{
          fontFamily: '"Inter", system-ui, -apple-system, sans-serif',
          color: palette.textPrimary,
          borderRadius: 12,
        }}
      >
        {children}
      </div>
    </HeroUIProvider>
  ),

  Panel: ({ subtle, highlighted, danger, palette, style, children }) => (
    <Card
      shadow={subtle ? "none" : "sm"}
      radius="lg"
      style={{
        background: subtle ? palette.subtleBg : palette.cardBg,
        border: `${highlighted ? 2 : 1}px solid ${
          danger ? "#f31260" : highlighted ? palette.accent : palette.border
        }`,
        ...style,
      }}
    >
      <CardBody style={{ padding: style?.padding ?? 14 }}>{children}</CardBody>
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
      color="primary"
      variant={variant === "primary" ? "solid" : variant === "ghost" ? "light" : "bordered"}
      size={size === "sm" ? "sm" : "md"}
      radius="md"
      onPress={onClick}
      aria-label={ariaLabel}
      aria-expanded={ariaExpanded}
      style={style}
    >
      {children}
    </Button>
  ),

  Badge: ({ tone = "neutral", children }) => {
    const colorMap = {
      accent: "primary" as const,
      success: "success" as const,
      warning: "warning" as const,
      danger: "danger" as const,
      neutral: "default" as const,
    };
    return (
      <Chip color={colorMap[tone]} variant="flat" size="sm">
        {children}
      </Chip>
    );
  },

  TextInput: ({ value, onChange, placeholder, type = "text", ariaLabel, style }) => (
    <Input
      type={type}
      aria-label={ariaLabel}
      value={value}
      placeholder={placeholder}
      size="sm"
      variant="bordered"
      onValueChange={onChange}
      style={style}
    />
  ),

  SelectInput: ({ value, onChange, options, ariaLabel }) => (
    <Select
      aria-label={ariaLabel}
      size="sm"
      variant="bordered"
      selectedKeys={[value]}
      onSelectionChange={(keys) => {
        const first = Array.from(keys)[0];
        if (first !== undefined) {
          onChange(String(first));
        }
      }}
    >
      {options.map((opt) => (
        <SelectItem key={opt}>{opt}</SelectItem>
      ))}
    </Select>
  ),

  CheckboxControl: ({ checked, onChange, label }) => (
    <Checkbox isSelected={checked} onValueChange={onChange} size="sm" color="primary">
      {label}
    </Checkbox>
  ),

  SwitchControl: ({ checked, onChange, label }) => (
    <Switch isSelected={checked} onValueChange={onChange} size="sm" color="primary">
      {label}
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
    <div style={{ display: "grid", gap: 4 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
        <strong style={{ fontSize: 13, color: palette.textPrimary }}>{label}</strong>
        <span style={{ fontSize: 12, fontWeight: 700, color: palette.accent }}>
          {displayValue}
        </span>
      </div>
      <Slider
        aria-label={label}
        size="sm"
        color="primary"
        minValue={min}
        maxValue={max}
        step={step}
        value={value}
        onChange={(v) => onChange(Array.isArray(v) ? Number(v[0]) : Number(v))}
      />
    </div>
  ),

  DataTableView: ({ columns, rows }) => (
    <Table aria-label="HeroUI Data Table" removeWrapper>
      <TableHeader>
        {columns.map((col) => (
          <TableColumn key={col}>{col}</TableColumn>
        ))}
      </TableHeader>
      <TableBody emptyContent="No matching rows found.">
        {rows.map((row) => {
          const color =
            row.status === "active"
              ? "success"
              : row.status === "pending"
                ? "warning"
                : "danger";
          return (
            <TableRow key={row.id}>
              {row.cells.map((cell, idx) => (
                <TableCell key={`${row.id}-${idx}`}>
                  {idx === row.cells.length - 1 ? (
                    <Chip color={color} variant="flat" size="sm">
                      {row.statusLabel}
                    </Chip>
                  ) : (
                    cell
                  )}
                </TableCell>
              ))}
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  ),

  AccordionView: ({ items, palette }) => (
    <Accordion selectionMode="multiple" variant="splitted">
      {items.map((item) => (
        <AccordionItem key={item.id} aria-label={item.question} title={item.question}>
          <div style={{ fontSize: 12, color: palette.textMuted }}>{item.answer}</div>
        </AccordionItem>
      ))}
    </Accordion>
  ),

  AlertBanner: ({ tone, title, body }) => {
    const colorMap = {
      info: "primary" as const,
      success: "success" as const,
      warning: "warning" as const,
      error: "danger" as const,
    };
    return <Alert color={colorMap[tone]} title={title} description={body} variant="flat" />;
  },
};

export default function HeroUiStudioKitWrapper({
  darkSurface,
  palette,
  children,
}: {
  darkSurface: boolean;
  palette: StudioPaletteTokens;
  children: React.ReactNode;
}) {
  return (
    <StudioKitProvider kit={herouiKit} darkSurface={darkSurface} palette={palette}>
      {children}
    </StudioKitProvider>
  );
}
