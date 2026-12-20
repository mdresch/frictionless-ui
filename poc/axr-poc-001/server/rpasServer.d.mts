export interface RpasServerOptions {
  host?: string;
  port?: number;
  maxBodyBytes?: number;
  artificialDelayMs?: number;
  corruptedEvaluateBody?: string | null;
}

export interface RpasServerHandle {
  url: string;
  close(): Promise<void>;
}

export declare function startRpasServer(
  options?: RpasServerOptions
): Promise<RpasServerHandle>;
