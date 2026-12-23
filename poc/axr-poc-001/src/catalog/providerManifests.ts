import radixManifestJson from "../../../../examples/axr-contract-001/valid-provider-manifest-radix.json";
import muiManifestJson from "../../../../examples/axr-contract-001/valid-provider-manifest-mui.json";
import fluentManifestJson from "../../../../examples/axr-contract-001/valid-provider-manifest-fluent.json";
import shadcnManifestJson from "../../../../examples/axr-contract-001/valid-provider-manifest-shadcn.json";
import antdManifestJson from "../../../../examples/axr-contract-001/valid-provider-manifest-antd.json";
import mantineManifestJson from "../../../../examples/axr-contract-001/valid-provider-manifest-mantine.json";
import chakraManifestJson from "../../../../examples/axr-contract-001/valid-provider-manifest-chakra.json";
import reactAriaManifestJson from "../../../../examples/axr-contract-001/valid-provider-manifest-react-aria.json";
import carbonManifestJson from "../../../../examples/axr-contract-001/valid-provider-manifest-carbon.json";
import headlessUiManifestJson from "../../../../examples/axr-contract-001/valid-provider-manifest-headless-ui.json";
import herouiManifestJson from "../../../../examples/axr-contract-001/valid-provider-manifest-heroui.json";
import adaptiveCardsManifestJson from "../../../../examples/axr-contract-001/valid-provider-manifest-adaptive-cards.json";
import type { ProviderManifest } from "../generated/contracts";
import { validateProviderManifest } from "../contracts/validators";

export type SupportedProviderId =
  | "radix-ui"
  | "mui"
  | "fluent-ui"
  | "shadcn-ui"
  | "antd"
  | "mantine"
  | "chakra-ui"
  | "react-aria"
  | "carbon"
  | "headless-ui"
  | "heroui"
  | "adaptive-cards";

export interface ProviderMeta {
  id: SupportedProviderId;
  shortLabel: string;
  label: string;
}

export const STUDIO_PROVIDERS: readonly ProviderMeta[] = [
  { id: "fluent-ui", shortLabel: "Fluent", label: "Fluent UI" },
  { id: "mui", shortLabel: "MUI", label: "Material UI" },
  { id: "radix-ui", shortLabel: "Radix", label: "Radix UI" },
  { id: "shadcn-ui", shortLabel: "shadcn", label: "shadcn/ui" },
  { id: "antd", shortLabel: "AntD", label: "Ant Design" },
  { id: "mantine", shortLabel: "Mantine", label: "Mantine UI" },
  { id: "chakra-ui", shortLabel: "Chakra", label: "Chakra UI" },
  { id: "react-aria", shortLabel: "Aria", label: "React Aria" },
  { id: "carbon", shortLabel: "Carbon", label: "IBM Carbon" },
  { id: "headless-ui", shortLabel: "Headless", label: "Headless UI" },
  { id: "heroui", shortLabel: "HeroUI", label: "HeroUI" },
  { id: "adaptive-cards", shortLabel: "Adaptive", label: "Adaptive Cards" },
];

const RAW_MANIFESTS: Record<SupportedProviderId, unknown> = {
  "radix-ui": radixManifestJson,
  mui: muiManifestJson,
  "fluent-ui": fluentManifestJson,
  "shadcn-ui": shadcnManifestJson,
  antd: antdManifestJson,
  mantine: mantineManifestJson,
  "chakra-ui": chakraManifestJson,
  "react-aria": reactAriaManifestJson,
  carbon: carbonManifestJson,
  "headless-ui": headlessUiManifestJson,
  heroui: herouiManifestJson,
  "adaptive-cards": adaptiveCardsManifestJson,
};

export function getValidatedManifests(): Record<
  SupportedProviderId,
  ProviderManifest
> {
  return {
    "radix-ui": validateProviderManifest(RAW_MANIFESTS["radix-ui"]),
    mui: validateProviderManifest(RAW_MANIFESTS.mui),
    "fluent-ui": validateProviderManifest(RAW_MANIFESTS["fluent-ui"]),
    "shadcn-ui": validateProviderManifest(RAW_MANIFESTS["shadcn-ui"]),
    antd: validateProviderManifest(RAW_MANIFESTS.antd),
    mantine: validateProviderManifest(RAW_MANIFESTS.mantine),
    "chakra-ui": validateProviderManifest(RAW_MANIFESTS["chakra-ui"]),
    "react-aria": validateProviderManifest(RAW_MANIFESTS["react-aria"]),
    carbon: validateProviderManifest(RAW_MANIFESTS.carbon),
    "headless-ui": validateProviderManifest(RAW_MANIFESTS["headless-ui"]),
    heroui: validateProviderManifest(RAW_MANIFESTS.heroui),
    "adaptive-cards": validateProviderManifest(RAW_MANIFESTS["adaptive-cards"]),
  };
}
