import React, { createContext, useContext } from "react";
import type { SupportedProviderId } from "../../catalog/providerManifests";

export interface StudioPaletteTokens {
  darkSurface: boolean;
  accent: string;
  accentText: string;
  surfaceBg: string;
  cardBg: string;
  subtleBg: string;
  border: string;
  textPrimary: string;
  textMuted: string;
}

export interface StudioUiKit {
  providerId: SupportedProviderId;
  label: string;
  RootProvider: React.FC<{
    darkSurface: boolean;
    palette: StudioPaletteTokens;
    children: React.ReactNode;
  }>;
  Panel: React.FC<{
    subtle?: boolean;
    highlighted?: boolean;
    danger?: boolean;
    palette: StudioPaletteTokens;
    style?: React.CSSProperties;
    children: React.ReactNode;
  }>;
  Button: React.FC<{
    variant?: "primary" | "secondary" | "ghost";
    size?: "sm" | "md";
    type?: "button" | "submit";
    onClick?: () => void;
    ariaLabel?: string;
    ariaExpanded?: boolean;
    palette: StudioPaletteTokens;
    style?: React.CSSProperties;
    children: React.ReactNode;
  }>;
  Badge: React.FC<{
    tone?: "accent" | "success" | "warning" | "danger" | "neutral";
    palette: StudioPaletteTokens;
    children: React.ReactNode;
  }>;
  TextInput: React.FC<{
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    type?: "text" | "email" | "search";
    ariaLabel: string;
    palette: StudioPaletteTokens;
    style?: React.CSSProperties;
  }>;
  SelectInput: React.FC<{
    value: string;
    onChange: (value: string) => void;
    options: string[];
    ariaLabel: string;
    palette: StudioPaletteTokens;
  }>;
  CheckboxControl: React.FC<{
    checked: boolean;
    onChange: (checked: boolean) => void;
    label: React.ReactNode;
    palette: StudioPaletteTokens;
  }>;
  SwitchControl: React.FC<{
    checked: boolean;
    onChange: (checked: boolean) => void;
    label: string;
    palette: StudioPaletteTokens;
  }>;
  SliderControl: React.FC<{
    label: string;
    displayValue: string;
    min: number;
    max: number;
    step: number;
    value: number;
    onChange: (value: number) => void;
    palette: StudioPaletteTokens;
  }>;
  DataTableView: React.FC<{
    columns: string[];
    rows: Array<{
      id: string;
      cells: string[];
      status: "active" | "pending" | "risk";
      statusLabel: string;
    }>;
    palette: StudioPaletteTokens;
  }>;
  AccordionView: React.FC<{
    items: Array<{ id: string; question: string; answer: string }>;
    palette: StudioPaletteTokens;
  }>;
  AlertBanner: React.FC<{
    tone: "info" | "success" | "warning" | "error";
    title: string;
    body: string;
    palette: StudioPaletteTokens;
  }>;
}

const ACCENT_MAP: Record<SupportedProviderId, { light: string; dark: string }> = {
  "fluent-ui": { light: "#0f4c81", dark: "#38bdf8" },
  mui: { light: "#1976d2", dark: "#60a5fa" },
  "radix-ui": { light: "#09090b", dark: "#fafafa" },
  "shadcn-ui": { light: "#18181b", dark: "#f4f4f5" },
  antd: { light: "#1677ff", dark: "#3b82f6" },
  mantine: { light: "#228be6", dark: "#4dabf7" },
  "chakra-ui": { light: "#319795", dark: "#4fd1c5" },
  "react-aria": { light: "#5b21b6", dark: "#a78bfa" },
  carbon: { light: "#0f62fe", dark: "#78a9ff" },
  "headless-ui": { light: "#047857", dark: "#34d399" },
  heroui: { light: "#006fee", dark: "#338ef7" },
  "adaptive-cards": { light: "#0078d4", dark: "#479ef5" },
};

export function resolveStudioPalette(
  providerId: SupportedProviderId,
  darkSurface: boolean
): StudioPaletteTokens {
  const accentEntry = ACCENT_MAP[providerId];
  const accent = darkSurface ? accentEntry.dark : accentEntry.light;
  const accentText =
    darkSurface &&
    (providerId === "radix-ui" ||
      providerId === "shadcn-ui" ||
      providerId === "fluent-ui" ||
      providerId === "chakra-ui" ||
      providerId === "headless-ui")
      ? "#09090b"
      : "#ffffff";

  return {
    darkSurface,
    accent,
    accentText,
    surfaceBg: darkSurface ? "#09090b" : "#ffffff",
    cardBg: darkSurface ? "#18181b" : "#ffffff",
    subtleBg: darkSurface ? "#111114" : "#f8fafc",
    border: darkSurface ? "#27272a" : "#e4e4e7",
    textPrimary: darkSurface ? "#fafafa" : "#09090b",
    textMuted: darkSurface ? "#a1a1aa" : "#71717a",
  };
}

export function badgeColors(
  tone: "accent" | "success" | "warning" | "danger" | "neutral" | undefined,
  palette: StudioPaletteTokens
): { bg: string; fg: string; border: string } {
  switch (tone) {
    case "success":
      return {
        bg: palette.darkSurface ? "#052e16" : "#dcfce7",
        fg: palette.darkSurface ? "#86efac" : "#166534",
        border: palette.darkSurface ? "#16a34a" : "#bbf7d0",
      };
    case "warning":
      return {
        bg: palette.darkSurface ? "#451a03" : "#fef3c7",
        fg: palette.darkSurface ? "#fcd34d" : "#92400e",
        border: palette.darkSurface ? "#d97706" : "#fde68a",
      };
    case "danger":
      return {
        bg: palette.darkSurface ? "#450a0a" : "#fee2e2",
        fg: palette.darkSurface ? "#fca5a5" : "#991b1b",
        border: palette.darkSurface ? "#dc2626" : "#fecaca",
      };
    case "accent":
      return {
        bg: palette.accent,
        fg: palette.accentText,
        border: palette.accent,
      };
    default:
      return {
        bg: palette.subtleBg,
        fg: palette.textMuted,
        border: palette.border,
      };
  }
}

const StudioKitContext = createContext<StudioUiKit | null>(null);

export const StudioKitProvider: React.FC<{
  kit: StudioUiKit;
  darkSurface: boolean;
  palette: StudioPaletteTokens;
  children: React.ReactNode;
}> = ({ kit, darkSurface, palette, children }) => (
  <StudioKitContext.Provider value={kit}>
    <kit.RootProvider darkSurface={darkSurface} palette={palette}>
      {children}
    </kit.RootProvider>
  </StudioKitContext.Provider>
);

export function useStudioKit(): StudioUiKit {
  const ctx = useContext(StudioKitContext);
  if (!ctx) {
    throw new Error("useStudioKit must be rendered inside StudioKitProvider");
  }
  return ctx;
}
