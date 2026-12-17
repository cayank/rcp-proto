import path from "node:path";
import { decodeProtoWire } from "./wire";

const OUTPUT_FILE = "req.bin";

const TELEMETRY_FIELD = "8";
const OFFSET_PREFIX = /^\s*[0-9a-fA-F]{8}\s+/;
const HEX_BYTE = /^[0-9a-fA-F]{2}$/;
const HEX_BYTE_GLOBAL = /[0-9a-fA-F]{2}/g;
const HEX_COLUMNS = { start: 10, end: 58 };

const USAGE_MESSAGE = "usage: bun src/telemetry.ts <hexdump file>";

const lineTokens = (line: string): string[] =>
  OFFSET_PREFIX.test(line) ? (line.slice(HEX_COLUMNS.start, HEX_COLUMNS.end).match(HEX_BYTE_GLOBAL) ?? []) : line.trim().split(/\s+/);

export const parseHexDump = (text: string, source: string): Uint8Array => {
  const bytes: number[] = [];

  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;

    const tokens = lineTokens(line);
    if (!tokens.length || !tokens.every((token) => HEX_BYTE.test(token))) continue;

    for (const token of tokens) {
      bytes.push(Number.parseInt(token, 16));
    }
  }

  if (!bytes.length) throw new Error(`no hex-dump bytes found in ${source}`);
  return Uint8Array.from(bytes);
};

const REQ_PATH = path.join(path.resolve(), OUTPUT_FILE);

// read the saved telemetry (req.bin)
// used as the session on outgoing requests
export const loadTelemetry = async (): Promise<Uint8Array> => {
  const file = Bun.file(REQ_PATH);
  if (!(await file.exists())) {
    throw new Error(`${OUTPUT_FILE} not found, ${USAGE_MESSAGE}`);
  }
  return new Uint8Array(await file.arrayBuffer());
};

// pull field 8 out of a captured MRR request hex dump and overwrite req.bin
export const extractTelemetryBytes = async (inputPath: string) => {
  const request = parseHexDump(await Bun.file(inputPath).text(), inputPath);
  const telemetry = decodeProtoWire(request)[TELEMETRY_FIELD];
  if (!(telemetry instanceof Uint8Array)) {
    throw new Error(`MRR request in ${inputPath} has no field ${TELEMETRY_FIELD} telemetry`);
  }

  await Bun.write(REQ_PATH, telemetry);
  console.log({ inputPath, outputPath: REQ_PATH, requestBytes: request.length, telemetryBytes: telemetry.length });
  return telemetry;
};

if (import.meta.main) {
  const inputPath = Bun.argv[2];
  if (!inputPath) throw new Error("input file is missing, ${USAGE_MESSAGE}");
  await extractTelemetryBytes(inputPath);
}
