const OFT_EXTENSION = /\.oft$/i;
export const MAX_OUTLOOK_TEMPLATE_BYTES = 8 * 1024 * 1024;

export function outlookTemplateFileName(name: string): string {
  return name.replace(/^.*[/\\]/, "").replace(/[\r\n"]/g, "").trim();
}

export function outlookTemplateDisplayName(fileName: string): string {
  const base = outlookTemplateFileName(fileName).replace(OFT_EXTENSION, "").trim();
  return base || outlookTemplateFileName(fileName);
}

const INVALID_DISPLAY_NAME = /[\\/:*?"<>|]/;

export function outlookTemplateRenamePlan(
  input: string,
): { name: string; fileName: string } | { error: string } {
  const name = input.replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim().replace(OFT_EXTENSION, "").trim();
  if (!name) {
    return { error: "Enter a name." };
  }
  if (name.length >= 240) {
    return { error: "That name is too long." };
  }
  if (INVALID_DISPLAY_NAME.test(name)) {
    return { error: "That name cannot include \\ / : * ? \" < > |." };
  }
  return { name, fileName: `${name}.oft` };
}

export const TEMPLATE_CHUNK_BYTES = 480_000;

export function splitTemplateBytes(bytes: Uint8Array, chunkBytes = TEMPLATE_CHUNK_BYTES): Uint8Array[] {
  if (bytes.byteLength === 0) {
    return [];
  }
  const parts: Uint8Array[] = [];
  for (let offset = 0; offset < bytes.byteLength; offset += chunkBytes) {
    parts.push(bytes.subarray(offset, Math.min(offset + chunkBytes, bytes.byteLength)));
  }
  return parts;
}

export function joinTemplateChunks(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const step = 4096;
  for (let offset = 0; offset < bytes.byteLength; offset += step) {
    const slice = bytes.subarray(offset, Math.min(offset + step, bytes.byteLength));
    let block = "";
    for (let index = 0; index < slice.length; index += 1) {
      block += String.fromCharCode(slice[index]);
    }
    binary += block;
  }
  return btoa(binary);
}

export function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

export function outlookTemplateRejectReason(file: { name: string; size: number }): string | null {
  const fileName = outlookTemplateFileName(file.name);
  if (!OFT_EXTENSION.test(fileName)) {
    return "Only Outlook template files (.oft) can be uploaded.";
  }
  if (outlookTemplateDisplayName(fileName).length >= 240) {
    return "That template file name is too long.";
  }
  if (file.size <= 0) {
    return "That template file is empty.";
  }
  if (file.size > MAX_OUTLOOK_TEMPLATE_BYTES) {
    return "Template files must be 8 MB or smaller.";
  }
  return null;
}
