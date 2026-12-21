import React, { Component, Suspense, lazy } from "react";
import {
  EagerAccessibleFallback,
  type EagerAccessibleFallbackProps,
} from "./EagerAccessibleFallback";
import type { ProviderRenderProps } from "./types";

const LazyRadixAdapter = lazy(() => import("./RadixAdapter"));
const LazyMuiAdapter = lazy(() => import("./MuiAdapter"));
const LazyFluentAdapter = lazy(() => import("./FluentAdapter"));

interface AdapterErrorBoundaryProps {
  slot: EagerAccessibleFallbackProps["slot"];
  onTriggerFallbackReauth?: () => void;
  children: React.ReactNode;
}

interface AdapterErrorBoundaryState {
  loadError: Error | null;
}

class AdapterLoadErrorBoundary extends Component<
  AdapterErrorBoundaryProps,
  AdapterErrorBoundaryState
> {
  state: AdapterErrorBoundaryState = { loadError: null };

  static getDerivedStateFromError(error: Error): AdapterErrorBoundaryState {
    return { loadError: error };
  }

  componentDidUpdate(prevProps: AdapterErrorBoundaryProps): void {
    if (
      prevProps.slot.providerId !== this.props.slot.providerId ||
      prevProps.slot.capabilityId !== this.props.slot.capabilityId
    ) {
      if (this.state.loadError !== null) {
        this.setState({ loadError: null });
      }
    }
  }

  render(): React.ReactNode {
    if (this.state.loadError) {
      return (
        <EagerAccessibleFallback
          slot={{
            ...this.props.slot,
            fallbackActive: true,
            fallbackReason: `Provider chunk failed closed: ${this.state.loadError.message}`,
          }}
          onTriggerFallbackReauth={this.props.onTriggerFallbackReauth}
        />
      );
    }
    return this.props.children;
  }
}

export const ProviderSurfaceRenderer: React.FC<ProviderRenderProps> = (
  props
) => {
  // Eagerly render accessible fallback with zero lazy chunk dependency whenever fail-closed.
  if (props.slot.fallbackActive) {
    return (
      <EagerAccessibleFallback
        slot={props.slot}
        onTriggerFallbackReauth={props.onTriggerFallbackReauth}
      />
    );
  }

  const renderLazyProvider = () => {
    switch (props.slot.providerId) {
      case "radix-ui":
        return <LazyRadixAdapter {...props} />;
      case "mui":
        return <LazyMuiAdapter {...props} />;
      case "fluent-ui":
        return <LazyFluentAdapter {...props} />;
      default:
        return (
          <EagerAccessibleFallback
            slot={props.slot}
            onTriggerFallbackReauth={props.onTriggerFallbackReauth}
          />
        );
    }
  };

  return (
    <AdapterLoadErrorBoundary
      slot={props.slot}
      onTriggerFallbackReauth={props.onTriggerFallbackReauth}
    >
      <Suspense
        fallback={
          <EagerAccessibleFallback
            slot={props.slot}
            loadingProvider
            onTriggerFallbackReauth={props.onTriggerFallbackReauth}
          />
        }
      >
        {renderLazyProvider()}
      </Suspense>
    </AdapterLoadErrorBoundary>
  );
};
