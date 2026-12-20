import radixManifestJson from "../../../../examples/axr-contract-001/valid-provider-manifest-radix.json";
import muiManifestJson from "../../../../examples/axr-contract-001/valid-provider-manifest-mui.json";
import fluentManifestJson from "../../../../examples/axr-contract-001/valid-provider-manifest-fluent.json";
import type { ProviderManifest } from "../generated/contracts";
import { validateProviderManifest } from "../contracts/validators";

export type SupportedProviderId = "radix-ui" | "mui" | "fluent-ui";

const RAW_MANIFESTS: Record<SupportedProviderId, unknown> = {
  "radix-ui": radixManifestJson,
  mui: muiManifestJson,
  "fluent-ui": fluentManifestJson,
};

export function getValidatedManifests(): Record<
  SupportedProviderId,
  ProviderManifest
> {
  return {
    "radix-ui": validateProviderManifest(RAW_MANIFESTS["radix-ui"]),
    mui: validateProviderManifest(RAW_MANIFESTS.mui),
    "fluent-ui": validateProviderManifest(RAW_MANIFESTS["fluent-ui"]),
  };
}
