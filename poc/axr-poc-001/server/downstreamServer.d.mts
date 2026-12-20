export interface DownstreamServerOptions {
  host?: string;
  port?: number;
  maxBodyBytes?: number;
  decisionSecret?: string;
  erpHoldActive?: boolean;
}

export interface DownstreamServerHandle {
  url: string;
  close(): Promise<void>;
}

export declare function startDownstreamServer(
  options?: DownstreamServerOptions
): Promise<DownstreamServerHandle>;
