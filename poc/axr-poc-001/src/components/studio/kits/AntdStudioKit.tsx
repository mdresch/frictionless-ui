import {
  Alert,
  Button,
  Card,
  Checkbox,
  Collapse,
  ConfigProvider,
  Input,
  Select,
  Slider,
  Switch,
  Table,
  Tag,
  theme,
} from "antd";
import React from "react";
import {
  StudioKitProvider,
  type StudioPaletteTokens,
  type StudioUiKit,
} from "../studioKitTypes";

const antdKit: StudioUiKit = {
  providerId: "antd",
  label: "Ant Design",

  RootProvider: ({ darkSurface, palette, children }) => (
    <ConfigProvider
      theme={{
        algorithm: darkSurface ? theme.darkAlgorithm : theme.defaultAlgorithm,
        token: {
          colorPrimary: palette.accent,
          borderRadius: 6,
        },
      }}
    >
      <div
        data-provider="antd"
        data-studio-kit="Ant Design"
        style={{
          fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
          color: palette.textPrimary,
        }}
      >
        {children}
      </div>
    </ConfigProvider>
  ),

  Panel: ({ subtle, highlighted, danger, palette, style, children }) => (
    <Card
      size="small"
      style={{
        borderRadius: 8,
        background: subtle ? palette.subtleBg : palette.cardBg,
        borderColor: danger ? "#ef4444" : highlighted ? palette.accent : palette.border,
        borderWidth: highlighted ? 2 : 1,
        ...style,
      }}
      styles={{ body: { padding: 14 } }}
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
      htmlType={type}
      type={variant === "primary" ? "primary" : variant === "ghost" ? "text" : "default"}
      size={size === "sm" ? "small" : "middle"}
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
      success: "green",
      warning: "gold",
      danger: "red",
      neutral: "default",
    };
    return <Tag color={colorMap[tone]}>{children}</Tag>;
  },

  TextInput: ({ value, onChange, placeholder, type = "text", ariaLabel, style }) => (
    <Input
      type={type}
      aria-label={ariaLabel}
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      style={style}
    />
  ),

  SelectInput: ({ value, onChange, options, ariaLabel }) => (
    <Select
      aria-label={ariaLabel}
      value={value}
      style={{ width: "100%" }}
      onChange={(val) => onChange(String(val))}
      options={options.map((opt) => ({ label: opt, value: opt }))}
    />
  ),

  CheckboxControl: ({ checked, onChange, label }) => (
    <Checkbox checked={checked} onChange={(e) => onChange(e.target.checked)}>
      {label}
    </Checkbox>
  ),

  SwitchControl: ({ checked, onChange, label }) => (
    <label
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 8,
        fontSize: 13,
        cursor: "pointer",
      }}
    >
      <Switch size="small" checked={checked} onChange={onChange} />
      <span>{label}</span>
    </label>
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
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(val) => onChange(Number(val))}
      />
    </div>
  ),

  DataTableView: ({ columns, rows }) => {
    const antColumns = columns.map((col, colIdx) => ({
      title: col,
      dataIndex: `c${colIdx}`,
      key: `col-${colIdx}`,
      render:
        colIdx === columns.length - 1
          ? (
              _val: string,
              record: { status: "active" | "pending" | "risk"; statusLabel: string }
            ) => {
              const color =
                record.status === "active"
                  ? "green"
                  : record.status === "pending"
                    ? "gold"
                    : "red";
              return <Tag color={color}>{record.statusLabel}</Tag>;
            }
          : undefined,
    }));

    const dataSource = rows.map((row) => {
      const entry: Record<string, string> & {
        id: string;
        status: "active" | "pending" | "risk";
        statusLabel: string;
      } = {
        id: row.id,
        status: row.status,
        statusLabel: row.statusLabel,
      };
      row.cells.forEach((cell, idx) => {
        entry[`c${idx}`] = cell;
      });
      return entry;
    });

    return (
      <Table
        size="small"
        pagination={false}
        rowKey="id"
        columns={antColumns}
        dataSource={dataSource}
      />
    );
  },

  AccordionView: ({ items }) => (
    <Collapse
      items={items.map((item) => ({
        key: item.id,
        label: item.question,
        children: <div style={{ fontSize: 12 }}>{item.answer}</div>,
      }))}
    />
  ),

  AlertBanner: ({ tone, title, body }) => (
    <Alert type={tone} showIcon message={title} description={body} />
  ),
};

export default function AntdStudioKitWrapper({
  darkSurface,
  palette,
  children,
}: {
  darkSurface: boolean;
  palette: StudioPaletteTokens;
  children: React.ReactNode;
}) {
  return (
    <StudioKitProvider kit={antdKit} darkSurface={darkSurface} palette={palette}>
      {children}
    </StudioKitProvider>
  );
}
