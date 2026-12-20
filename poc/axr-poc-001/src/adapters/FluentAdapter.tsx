import {
  Badge,
  Button,
  Card,
  CardHeader,
  FluentProvider,
  MessageBar,
  MessageBarActions,
  MessageBarBody,
  MessageBarTitle,
  Text,
  webLightTheme,
} from "@fluentui/react-components";
import React from "react";
import type { ProviderRenderProps } from "./types";

export const FluentAdapter: React.FC<ProviderRenderProps> = ({
  slot,
  experience,
  onPrimaryAction,
  onTriggerFallbackReauth,
}) => {
  return (
    <FluentProvider theme={webLightTheme}>
      {slot.fallbackActive ? (
        <MessageBar
          intent="warning"
          role="status"
          data-provider="fluent-ui"
          data-slot={slot.capabilityId}
        >
          <MessageBarBody>
            <MessageBarTitle>
              Fluent UI Accessible Fallback ({slot.componentName})
            </MessageBarTitle>
            Protected governance details are withheld until RPAS verifies
            authorization. {slot.fallbackReason ?? ""}
          </MessageBarBody>
          <MessageBarActions>
            <Button size="small" onClick={onTriggerFallbackReauth}>
              Re-verify with RPAS
            </Button>
          </MessageBarActions>
        </MessageBar>
      ) : (
        <Card
          data-provider="fluent-ui"
          data-slot={slot.capabilityId}
          aria-label="Fluent UI Governance Review Surface"
          style={{ padding: 16 }}
        >
          <CardHeader
            header={
              <Text weight="semibold" size={400}>
                Fluent UI Governance Exception Review ({slot.componentName})
              </Text>
            }
            action={
              <Badge appearance="filled" color="brand">
                Action: {experience.intent.actionClass}
              </Badge>
            }
          />
          <Text block style={{ marginBottom: 12 }}>
            Objective: {experience.intent.goal} | RPAS Decision:{" "}
            <code>{experience.authorizationDecisionRef ?? "none"}</code>
          </Text>
          <div>
            <Button appearance="primary" onClick={onPrimaryAction}>
              {experience.intent.actionClass === "read"
                ? "Inspect Read-Only Exception"
                : "Execute Governed Approval"}
            </Button>
          </div>
        </Card>
      )}
    </FluentProvider>
  );
};

export default FluentAdapter;
