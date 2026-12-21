import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  AlertTitle,
  Button,
  Checkbox,
  Chip,
  FormControlLabel,
  MenuItem,
  Paper,
  Select,
  Slider,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  ThemeProvider,
  Typography,
  createTheme,
} from "@mui/material";
import React, { useMemo } from "react";
import {
  StudioKitProvider,
  type StudioPaletteTokens,
  type StudioUiKit,
} from "../studioKitTypes";

const MuiRootProvider: StudioUiKit["RootProvider"] = ({
  darkSurface,
  palette,
  children,
}) => {
  const theme = useMemo(
    () =>
      createTheme({
        palette: {
          mode: darkSurface ? "dark" : "light",
          primary: { main: palette.accent },
        },
        shape: { borderRadius: 10 },
      }),
    [darkSurface, palette.accent]
  );

  return (
    <ThemeProvider theme={theme}>
      <div
        data-provider="mui"
        data-studio-kit="Material UI"
        style={{
          fontFamily: '"Roboto", "Inter", system-ui, sans-serif',
          color: palette.textPrimary,
        }}
      >
        {children}
      </div>
    </ThemeProvider>
  );
};

const muiKit: StudioUiKit = {
  providerId: "mui",
  label: "Material UI",
  RootProvider: MuiRootProvider,

  Panel: ({ subtle, highlighted, danger, palette, style, children }) => (
    <Paper
      variant={subtle ? "outlined" : "elevation"}
      elevation={subtle ? 0 : 2}
      style={{
        padding: 15,
        borderRadius: 14,
        background: subtle ? palette.subtleBg : palette.cardBg,
        border: `${highlighted ? 2 : 1}px solid ${
          danger ? "#ef4444" : highlighted ? palette.accent : palette.border
        }`,
        color: palette.textPrimary,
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
      variant={
        variant === "primary"
          ? "contained"
          : variant === "ghost"
            ? "text"
            : "outlined"
      }
      size={size === "sm" ? "small" : "medium"}
      onClick={onClick}
      aria-label={ariaLabel}
      aria-expanded={ariaExpanded}
      style={{ textTransform: "none", fontWeight: 600, ...style }}
    >
      {children}
    </Button>
  ),

  Badge: ({ tone = "neutral", children }) => {
    const colorMap = {
      accent: "primary" as const,
      success: "success" as const,
      warning: "warning" as const,
      danger: "error" as const,
      neutral: "default" as const,
    };
    return <Chip label={children} size="small" color={colorMap[tone]} variant="outlined" />;
  },

  TextInput: ({ value, onChange, placeholder, type = "text", ariaLabel, style }) => (
    <TextField
      size="small"
      fullWidth
      type={type}
      value={value}
      placeholder={placeholder}
      inputProps={{ "aria-label": ariaLabel }}
      onChange={(e) => onChange(e.target.value)}
      style={style}
    />
  ),

  SelectInput: ({ value, onChange, options, ariaLabel }) => (
    <Select
      size="small"
      fullWidth
      value={value}
      inputProps={{ "aria-label": ariaLabel }}
      onChange={(e) => onChange(String(e.target.value))}
    >
      {options.map((opt) => (
        <MenuItem key={opt} value={opt}>
          {opt}
        </MenuItem>
      ))}
    </Select>
  ),

  CheckboxControl: ({ checked, onChange, label }) => (
    <FormControlLabel
      control={
        <Checkbox
          size="small"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
        />
      }
      label={label}
    />
  ),

  SwitchControl: ({ checked, onChange, label }) => (
    <FormControlLabel
      control={
        <Switch
          size="small"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
        />
      }
      label={label}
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
    <div style={{ display: "grid", gap: 4 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
        <strong style={{ fontSize: 13, color: palette.textPrimary }}>{label}</strong>
        <span style={{ fontSize: 12, fontWeight: 700, color: palette.accent }}>
          {displayValue}
        </span>
      </div>
      <Slider
        aria-label={label}
        size="small"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(_e, val) => onChange(Number(val))}
      />
    </div>
  ),

  DataTableView: ({ columns, rows }) => (
    <TableContainer component={Paper} variant="outlined">
      <Table size="small" aria-label="MUI Data Table">
        <TableHead>
          <TableRow>
            {columns.map((col) => (
              <TableCell key={col} sx={{ fontWeight: 700, fontSize: 11 }}>
                {col}
              </TableCell>
            ))}
          </TableRow>
        </TableHead>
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
                  const color =
                    row.status === "active"
                      ? "success"
                      : row.status === "pending"
                        ? "warning"
                        : "error";
                  return (
                    <TableCell key={`${row.id}-${idx}`}>
                      {isLast ? (
                        <Chip label={row.statusLabel} size="small" color={color} />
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
    </TableContainer>
  ),

  AccordionView: ({ items, palette }) => (
    <div style={{ display: "grid", gap: 6 }}>
      {items.map((item) => (
        <Accordion key={item.id} variant="outlined" disableGutters>
          <AccordionSummary expandIcon={<span>▾</span>}>
            <Typography variant="body2" fontWeight={600}>
              {item.question}
            </Typography>
          </AccordionSummary>
          <AccordionDetails>
            <Typography variant="body2" style={{ color: palette.textMuted, fontSize: 12 }}>
              {item.answer}
            </Typography>
          </AccordionDetails>
        </Accordion>
      ))}
    </div>
  ),

  AlertBanner: ({ tone, title, body }) => (
    <Alert severity={tone}>
      <AlertTitle>{title}</AlertTitle>
      {body}
    </Alert>
  ),
};

export default function MuiStudioKitWrapper({
  darkSurface,
  palette,
  children,
}: {
  darkSurface: boolean;
  palette: StudioPaletteTokens;
  children: React.ReactNode;
}) {
  return (
    <StudioKitProvider kit={muiKit} darkSurface={darkSurface} palette={palette}>
      {children}
    </StudioKitProvider>
  );
}
