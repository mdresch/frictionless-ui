import React from "react";
import { FluentAdapter } from "./FluentAdapter";
import { MuiAdapter } from "./MuiAdapter";
import { RadixAdapter, type ProviderRenderProps } from "./RadixAdapter";

export const ProviderSurfaceRenderer: React.FC<ProviderRenderProps> = (
  props
) => {
  switch (props.slot.providerId) {
    case "radix-ui":
      return <RadixAdapter {...props} />;
    case "mui":
      return <MuiAdapter {...props} />;
    case "fluent-ui":
      return <FluentAdapter {...props} />;
  }
};
