export type HeaderInput = Record<string, string> | Headers;

export type OpaqueTelemetryBlock = Uint8Array;

export type TelemetryField8Options = {
  uuid: string;
  field7: OpaqueTelemetryBlock;
  field10: OpaqueTelemetryBlock;
};

export type TelemetryBlocks = {
  uuid?: string;
  field7: OpaqueTelemetryBlock;
  field10: OpaqueTelemetryBlock;
};

export type TelemetryInput = Uint8Array | TelemetryBlocks;

export type RecaptchaConfig = {
  siteKey: string;
  packageName: string;
  sdkVersion: string;
  iosVersion: string;
  sessionId: string;
  action: string;
  telemetry?: TelemetryInput;
  telemetryBytes?: Uint8Array;
  saveTelemetry?: TelemetrySaver;
  telemetryMriToken?: string;
  mriToken?: string;
  uuid?: string;
  baseUrl?: string;
  headers?: HeaderInput;
  fetchImpl?: typeof fetch;
  debug?: boolean;
  logger?: RecaptchaLogger;
};

export type RawHttpResponse = {
  status: number;
  headers: Record<string, string>;
  body: Uint8Array;
};

export type MriPayloadOptions = {
  siteKey: string;
  packageName: string;
  sdkVersion: string;
  iosVersion: string;
  sessionId: string;
  uuid: string;
};

export type MoaPayloadOptions = {
  sessionId: string;
  sdkVersion: string;
  siteKey: string;
  mriToken: string;
};

export type MrrPayloadOptions = {
  siteKey: string;
  action: string;
  mriToken: string;
  telemetryBytes: Uint8Array;
};

export type PostProtobufOptions = {
  fetchImpl?: typeof fetch;
  headers?: HeaderInput;
  logger?: RecaptchaLogger;
};

export type MriResult = {
  token: string;
  rawWire: Record<string, unknown>;
};

export type MoaResult = {
  field2: Uint8Array;
  field3: Uint8Array;
  rawWire: Record<string, unknown>;
};

export type MrrResult = {
  token: string;
  rawWire: Record<string, unknown>;
};

export type RecaptchaResult = {
  uuid: string;
  mri: MriResult;
  moa: MoaResult;
  mrr: MrrResult;
  mriResponse?: RawHttpResponse;
  moaResponse: RawHttpResponse;
  mrrResponse: RawHttpResponse;
  mrrPayload: Uint8Array;
};

export type TelemetryContext = {
  uuid: string;
  mriToken: string;
  mri: MriResult;
  moa: MoaResult;
  action: string;
};

export type TelemetrySaver = (telemetryBytes: Uint8Array, context: TelemetryContext) => void | Promise<void>;

export type RecaptchaLogger = (message: string, details?: Record<string, unknown>) => void;
