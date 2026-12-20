export interface RpasServerOptions {
  host?: string;
  port?: number;
  maxBodyBytes?: number;
  artificialDelayMs?: number;
  corruptedEvaluateBody?: string | null;
  sessionSecret?: string;
  decisionSecret?: string;
  policyMode?: "allow" | "deny" | "indeterminate_outage";
  forceExpiredDecision?: boolean;
  enableDevSessionEndpoint?: boolean;
  checkpointFilePath?: string | null;
}

export interface RpasServerHandle {
  url: string;
  close(): Promise<void>;
}

export declare const DEV_SESSION_SECRET: string;
export declare const DEV_DECISION_SECRET: string;

export declare function startRpasServer(
  options?: RpasServerOptions
): Promise<RpasServerHandle>;
