import { randomUUID } from "node:crypto";
import type {
  MoaPayloadOptions,
  MoaResult,
  MriPayloadOptions,
  MriResult,
  MrrPayloadOptions,
  MrrResult,
  PostProtobufOptions,
  RawHttpResponse,
  RecaptchaConfig,
  RecaptchaResult,
  RecaptchaLogger,
  TelemetryField8Options,
  TelemetryInput,
} from "./types";
import { concatBytes, decodeProtoWire, encodeBytesField, encodeStringField, encodeVarintField } from "./wire";

export const BASE_ENDPOINT = "https://www.recaptcha.net/recaptcha/api3";

export const buildTelemetryField8 = ({ uuid, field7, field10 }: TelemetryField8Options): Uint8Array => {
  if (!uuid) throw new Error("telemetry UUID is required");
  if (!field7.length) throw new Error("telemetry field 7 is required");
  if (!field10.length) throw new Error("telemetry field 10 is required");

  return concatBytes(encodeStringField(1, uuid), encodeBytesField(7, field7), encodeBytesField(10, field10));
};

export const buildMriPayload = (options: MriPayloadOptions): Uint8Array =>
  concatBytes(
    encodeStringField(1, options.siteKey),
    encodeStringField(2, options.packageName),
    encodeStringField(3, options.sdkVersion),
    encodeVarintField(4, 3),
    encodeStringField(6, options.uuid),
    encodeStringField(7, options.iosVersion),
    encodeStringField(12, options.sessionId),
  );

export const buildMoaPayload = (options: MoaPayloadOptions): Uint8Array =>
  concatBytes(
    encodeStringField(1, options.sessionId),
    encodeStringField(2, options.sdkVersion),
    encodeStringField(3, options.siteKey),
    encodeStringField(4, options.mriToken),
  );

export const buildMrrPayload = (options: MrrPayloadOptions): Uint8Array =>
  concatBytes(
    encodeBytesField(1, new Uint8Array()),
    encodeStringField(2, options.mriToken),
    encodeStringField(3, options.siteKey),
    encodeStringField(4, options.action),
    encodeBytesField(8, options.telemetryBytes),
  );

const firstBytesField = (wire: Record<string, unknown>, field: string): Uint8Array | undefined => {
  const value = wire[field];
  if (value instanceof Uint8Array) return value;
  if (Array.isArray(value) && value[0] instanceof Uint8Array) return value[0];
  return undefined;
};

const asUtf8 = (value: unknown): string | undefined => {
  if (typeof value === "string") return value;
  if (value instanceof Uint8Array) return new TextDecoder().decode(value);
  return undefined;
};

export const parseMriResponse = (body: Uint8Array): MriResult => {
  const rawWire = decodeProtoWire(body);
  const token = asUtf8(rawWire["5"]);
  if (!token) throw new Error("MRI response did not contain field 5 token");
  return { token, rawWire };
};

export const parseMoaResponse = (body: Uint8Array): MoaResult => {
  const rawWire = decodeProtoWire(body);

  const field2 = firstBytesField(rawWire, "2");
  const field3 = firstBytesField(rawWire, "3");
  if (!field2 || !field3) throw new Error("MOA response did not contain fields 2 and 3");

  return { field2, field3, rawWire };
};

export const parseMrrResponse = (body: Uint8Array): MrrResult => {
  const rawWire = decodeProtoWire(body);

  const token = asUtf8(rawWire["1"]);
  if (!token) {
    const status = rawWire["4"];
    throw new Error(`MRR response did not contain a token (field 4: ${String(status ?? "unknown")})`);
  }

  return { token, rawWire };
};

export const postProtobuf = async (url: string, body: Uint8Array, options: PostProtobufOptions = {}): Promise<RawHttpResponse> => {
  const fetchImpl = options.fetchImpl ?? fetch;
  const headers = new Headers(options.headers);

  options.logger?.("protobuf request", { endpoint: url, requestBytes: body.length });

  !headers.has("accept") && headers.set("accept", "*/*");
  !headers.has("content-type") && headers.set("content-type", "application/x-protobuffer");

  const response = await fetchImpl(url, { method: "POST", headers, body });
  const responseBody = new Uint8Array(await response.arrayBuffer());

  options.logger?.("protobuf response", {
    endpoint: url,
    status: response.status,
    responseBytes: responseBody.length,
  });

  if (!response.ok) {
    const text = new TextDecoder().decode(responseBody);
    throw new Error(`HTTP ${response.status} on ${url}: ${text}`);
  }

  return {
    status: response.status,
    headers: Object.fromEntries(response.headers.entries()),
    body: responseBody,
  };
};

const packageTelemetry = (input: TelemetryInput, uuid: string): Uint8Array => {
  if (input instanceof Uint8Array) return input;
  return buildTelemetryField8({
    uuid: input.uuid ?? uuid,
    field7: input.field7,
    field10: input.field10,
  });
};

const makeLogger = (config: RecaptchaConfig): RecaptchaLogger | undefined => {
  if (config.logger) return config.logger;
  if (config.debug === false) return undefined;
  return (message, details) => console.log(`[rcp-proto] ${message}`, details ?? "");
};

const parseWithLogging = <T>(
  phase: "MRI" | "MOA" | "MRR",
  endpoint: string,
  response: RawHttpResponse,
  logger: RecaptchaLogger | undefined,
  parser: (body: Uint8Array) => T,
): T => {
  try {
    return parser(response.body);
  } catch (error) {
    logger?.(`[${phase}] protobuf parse error`, {
      endpoint,
      status: response.status,
      responseBytes: response.body.length,
      error: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
};

export const runRecaptcha = async (config: RecaptchaConfig): Promise<RecaptchaResult> => {
  if (!config.telemetry && !config.telemetryBytes) {
    throw new Error("Provide telemetry or telemetryBytes before starting MRI");
  }

  const endpointBase = (config.baseUrl ?? BASE_ENDPOINT).replace(/\/$/, "");
  const uuid = config.uuid ?? randomUUID().toUpperCase();
  const logger = makeLogger(config);
  const requestOptions: PostProtobufOptions = {
    fetchImpl: config.fetchImpl,
    headers: config.headers,
    logger,
  };

  let mriResponse: RawHttpResponse | undefined;
  let mri: MriResult;

  if (config.mriToken) {
    mri = {
      token: config.mriToken,
      rawWire: { "5": new TextEncoder().encode(config.mriToken) },
    };
  } else {
    mriResponse = await postProtobuf(
      `${endpointBase}/mri`,
      buildMriPayload({
        siteKey: config.siteKey,
        packageName: config.packageName,
        sdkVersion: config.sdkVersion,
        iosVersion: config.iosVersion,
        sessionId: config.sessionId,
        uuid,
      }),
      requestOptions,
    );
    mri = parseWithLogging("MRI", `${endpointBase}/mri`, mriResponse, logger, parseMriResponse);
  }

  if (config.telemetryMriToken && config.telemetryMriToken !== mri.token) throw new Error("telemetryMriToken does not match the MRI response. Telemetry must be generated for the same MRI session.");

  const moaResponse = await postProtobuf(
    `${endpointBase}/moa`,
    buildMoaPayload({
      sessionId: config.sessionId,
      sdkVersion: config.sdkVersion,
      siteKey: config.siteKey,
      mriToken: mri.token,
    }),
    requestOptions,
  );
  
  const moa = parseWithLogging("MOA", `${endpointBase}/moa`, moaResponse, logger, parseMoaResponse);

  const telemetryInput = config.telemetry ?? config.telemetryBytes;
  if (!telemetryInput) throw new Error("provide telemetry or telemetryBytes before starting MRR");

  const telemetryBytes = packageTelemetry(telemetryInput, uuid);
  if (!telemetryBytes.length) throw new Error("telemetry must not be empty");

  const telemetryContext = {
    uuid,
    mriToken: mri.token,
    mri,
    moa,
    action: config.action,
  };

  await config.saveTelemetry?.(telemetryBytes, telemetryContext);

  const mrrPayload = buildMrrPayload({ siteKey: config.siteKey, action: config.action, mriToken: mri.token, telemetryBytes });
  const mrrResponse = await postProtobuf(`${endpointBase}/mrr`, mrrPayload, requestOptions);
  const mrr = parseWithLogging("MRR", `${endpointBase}/mrr`, mrrResponse, logger, parseMrrResponse);

  return {
    uuid,
    mri,
    moa,
    mrr,
    mriResponse,
    moaResponse,
    mrrResponse,
    mrrPayload,
  };
};
