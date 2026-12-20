export declare class ContractValidationError extends Error {
  readonly objectType: string;
  readonly details: string[];
  constructor(objectType: string, details: string[]);
}

export declare function parseContractJson(rawJson: string): unknown;
