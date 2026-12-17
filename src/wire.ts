export const readVarint = (bytes: Uint8Array, offset: number): { value: number; nextOffset: number } | null => {
  let value = 0,
    shift = 0,
    position = offset;

  while (position < bytes.length && shift <= 35) {
    const byte = bytes[position++];
    if (byte === undefined) return null;

    value += (byte & 0x7f) * 2 ** shift;
    if ((byte & 0x80) === 0) return { value, nextOffset: position };
    shift += 7;
  }

  return null;
};

export const writeVarint = (value: number): Uint8Array => {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error(`invalid protobuf varint value: ${value}`);

  const output: number[] = [];
  let remaining = value;

  while (remaining >= 0x80) {
    output.push((remaining & 0x7f) | 0x80);
    remaining = Math.floor(remaining / 128);
  }

  output.push(remaining);
  return Uint8Array.from(output);
};

export const concatBytes = (...chunks: Uint8Array[]): Uint8Array => {
  const result = new Uint8Array(chunks.reduce((total, chunk) => total + chunk.length, 0));
  let offset = 0;

  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.length;
  }

  return result;
};

export const encodeBytesField = (fieldNumber: number, value: Uint8Array): Uint8Array => concatBytes(writeVarint(fieldNumber * 8 + 2), writeVarint(value.length), value);
export const encodeStringField = (fieldNumber: number, value: string): Uint8Array => encodeBytesField(fieldNumber, new TextEncoder().encode(value));
export const encodeVarintField = (fieldNumber: number, value: number): Uint8Array => concatBytes(writeVarint(fieldNumber * 8), writeVarint(value));

export const decodeProtoWire = (bytes: Uint8Array): Record<string, unknown> => {
  const result: Record<string, unknown> = {};
  let offset = 0;

  const addField = (field: string, value: unknown): void => {
    const existing = result[field];
    if (existing === undefined) {
      result[field] = value;
      return;
    }

    if (Array.isArray(existing)) {
      existing.push(value);
      return;
    }

    result[field] = [existing, value];
  };

  while (offset < bytes.length) {
    const tag = readVarint(bytes, offset);
    if (!tag) throw new Error(`truncated protobuf tag at byte ${offset}`);
    offset = tag.nextOffset;

    const fieldNumber = Math.floor(tag.value / 8);
    const wireType = tag.value % 8;

    if (wireType === 0) {
      const value = readVarint(bytes, offset);
      if (!value) throw new Error(`truncated varint on field ${fieldNumber}`);

      offset = value.nextOffset;
      addField(String(fieldNumber), value.value);
      
      continue;
    }

    if (wireType === 1) {
      if (offset + 8 > bytes.length) throw new Error(`truncated 64-bit field ${fieldNumber}`);
      addField(String(fieldNumber), bytes.slice(offset, offset + 8));
      offset += 8;
      continue;
    }

    if (wireType === 2) {
      const length = readVarint(bytes, offset);
      if (!length || length.nextOffset + length.value > bytes.length) {
        throw new Error(`truncated bytes field ${fieldNumber}`);
      }

      offset = length.nextOffset;
      addField(String(fieldNumber), bytes.slice(offset, offset + length.value));
      offset += length.value;
      continue;
    }

    if (wireType === 5) {
      if (offset + 4 > bytes.length) throw new Error(`truncated 32-bit field ${fieldNumber}`);
      addField(String(fieldNumber), bytes.slice(offset, offset + 4));
      offset += 4;
      continue;
    }

    throw new Error(`unsupported protobuf wire type ${wireType}`);
  }

  return result;
};
