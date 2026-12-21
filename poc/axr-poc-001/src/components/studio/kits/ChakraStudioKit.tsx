import {
  Accordion,
  AccordionButton,
  AccordionIcon,
  AccordionItem,
  AccordionPanel,
  Alert,
  AlertDescription,
  AlertIcon,
  AlertTitle,
  Badge,
  Box,
  Button,
  ChakraProvider,
  Checkbox,
  Input,
  Select,
  Slider,
  SliderFilledTrack,
  SliderThumb,
  SliderTrack,
  Switch,
  Table,
  TableContainer,
  Tbody,
  Td,
  Th,
  Thead,
  Tr,
} from "@chakra-ui/react";
import React, { useId } from "react";
import {
  StudioKitProvider,
  type StudioPaletteTokens,
  type StudioUiKit,
} from "../studioKitTypes";

const chakraKit: StudioUiKit = {
  providerId: "chakra-ui",
  label: "Chakra UI",

  RootProvider: ({ palette, children }) => (
    <ChakraProvider resetCSS={false}>
      <Box
        data-provider="chakra-ui"
        data-studio-kit="Chakra UI"
        fontFamily='"Inter", system-ui, sans-serif'
        color={palette.textPrimary}
      >
        {children}
      </Box>
    </ChakraProvider>
  ),

  Panel: ({ subtle, highlighted, danger, palette, style, children }) => (
    <Box
      p={4}
      borderRadius="xl"
      bg={subtle ? palette.subtleBg : palette.cardBg}
      borderWidth={highlighted ? "2px" : "1px"}
      borderColor={danger ? "red.400" : highlighted ? palette.accent : palette.border}
      boxShadow="sm"
      style={style}
    >
      {children}
    </Box>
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
      colorScheme="teal"
      variant={variant === "primary" ? "solid" : variant === "ghost" ? "ghost" : "outline"}
      size={size === "sm" ? "sm" : "md"}
      onClick={onClick}
      aria-label={ariaLabel}
      aria-expanded={ariaExpanded}
      style={style}
    >
      {children}
    </Button>
  ),

  Badge: ({ tone = "neutral", children }) => {
    const schemeMap = {
      accent: "teal",
      success: "green",
      warning: "orange",
      danger: "red",
      neutral: "gray",
    };
    return (
      <Badge colorScheme={schemeMap[tone]} variant="subtle" borderRadius="md" px={2} py={0.5}>
        {children}
      </Badge>
    );
  },

  TextInput: ({ value, onChange, placeholder, type = "text", ariaLabel, palette, style }) => (
    <Input
      size="sm"
      borderRadius="md"
      type={type}
      aria-label={ariaLabel}
      value={value}
      placeholder={placeholder}
      bg={palette.surfaceBg}
      color={palette.textPrimary}
      borderColor={palette.border}
      onChange={(e) => onChange(e.target.value)}
      style={style}
    />
  ),

  SelectInput: ({ value, onChange, options, ariaLabel, palette }) => (
    <Select
      size="sm"
      borderRadius="md"
      aria-label={ariaLabel}
      value={value}
      bg={palette.surfaceBg}
      color={palette.textPrimary}
      borderColor={palette.border}
      onChange={(e) => onChange(e.target.value)}
    >
      {options.map((opt) => (
        <option key={opt} value={opt} style={{ color: "#09090b" }}>
          {opt}
        </option>
      ))}
    </Select>
  ),

  CheckboxControl: ({ checked, onChange, label }) => (
    <Checkbox
      colorScheme="teal"
      isChecked={checked}
      onChange={(e) => onChange(e.target.checked)}
    >
      {label}
    </Checkbox>
  ),

  SwitchControl: ({ checked, onChange, label, palette }) => {
    const id = useId();
    return (
      <Box display="inline-flex" alignItems="center" gap={2}>
        <Switch
          id={id}
          colorScheme="teal"
          isChecked={checked}
          onChange={(e) => onChange(e.target.checked)}
        />
        <label htmlFor={id} style={{ fontSize: 13, cursor: "pointer", color: palette.textPrimary }}>
          {label}
        </label>
      </Box>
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
      <Slider
        aria-label={label}
        colorScheme="teal"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={onChange}
      >
        <SliderTrack>
          <SliderFilledTrack />
        </SliderTrack>
        <SliderThumb />
      </Slider>
    </div>
  ),

  DataTableView: ({ columns, rows, palette }) => (
    <TableContainer>
      <Table size="sm" variant="simple">
        <Thead>
          <Tr>
            {columns.map((col) => (
              <Th key={col} color={palette.textMuted}>
                {col}
              </Th>
            ))}
          </Tr>
        </Thead>
        <Tbody>
          {rows.length === 0 ? (
            <Tr>
              <Td colSpan={columns.length}>No matching rows found.</Td>
            </Tr>
          ) : (
            rows.map((row) => {
              const scheme =
                row.status === "active"
                  ? "green"
                  : row.status === "pending"
                    ? "orange"
                    : "red";
              return (
                <Tr key={row.id}>
                  {row.cells.map((cell, idx) => (
                    <Td key={`${row.id}-${idx}`} borderColor={palette.border}>
                      {idx === row.cells.length - 1 ? (
                        <Badge colorScheme={scheme}>{row.statusLabel}</Badge>
                      ) : (
                        cell
                      )}
                    </Td>
                  ))}
                </Tr>
              );
            })
          )}
        </Tbody>
      </Table>
    </TableContainer>
  ),

  AccordionView: ({ items, palette }) => (
    <Accordion allowMultiple>
      {items.map((item) => (
        <AccordionItem key={item.id} borderColor={palette.border}>
          <AccordionButton px={2} py={3}>
            <Box flex="1" textAlign="left" fontSize="sm" fontWeight="semibold">
              {item.question}
            </Box>
            <AccordionIcon />
          </AccordionButton>
          <AccordionPanel pb={3} px={2} fontSize="xs" color={palette.textMuted}>
            {item.answer}
          </AccordionPanel>
        </AccordionItem>
      ))}
    </Accordion>
  ),

  AlertBanner: ({ tone, title, body }) => (
    <Alert status={tone} borderRadius="lg" variant="left-accent">
      <AlertIcon />
      <Box>
        <AlertTitle fontSize="sm">{title}</AlertTitle>
        <AlertDescription fontSize="xs">{body}</AlertDescription>
      </Box>
    </Alert>
  ),
};

export default function ChakraStudioKitWrapper({
  darkSurface,
  palette,
  children,
}: {
  darkSurface: boolean;
  palette: StudioPaletteTokens;
  children: React.ReactNode;
}) {
  return (
    <StudioKitProvider kit={chakraKit} darkSurface={darkSurface} palette={palette}>
      {children}
    </StudioKitProvider>
  );
}
