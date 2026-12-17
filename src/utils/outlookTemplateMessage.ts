// Chrome and Edge download an .oft instead of handing it to Outlook.
// The template is an Outlook message, so a mailto link opens the installed
// mail app — Outlook, when it is the default on this PC — with that message.

const COMPOUND_SIGNATURE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
const ENDOFCHAIN = 0xfffffffe;
const SPECIAL_SECTOR = 0xfffffffa;
const NOSTREAM = 0xffffffff;
const MAX_STREAM_BYTES = 8 * 1024 * 1024;
const MAX_MAILTO_URL_LENGTH = 20_000;

const SUBJECT_ID = 0x0037;
const NORMALIZED_SUBJECT_ID = 0x0e1d;
const BODY_ID = 0x1000;
const HTML_ID = 0x1013;
const CODEPAGE_ID = 0x3fde;
const SMTP_ID = 0x39fe;
const EMAIL_ID = 0x3003;
const DISPLAY_NAME_ID = 0x3001;
const ADDRESS_TYPE_ID = 0x3002;
const RECIPIENT_TYPE_ID = 0x0c15;
const UNICODE = 0x001f;
const STRING8 = 0x001e;
const BINARY = 0x0102;

export interface ParsedOutlookTemplate {
  subject: string;
  body: string;
  html: string;
  to: string[];
  cc: string[];
  bcc: string[];
  hasAttachments: boolean;
}

export interface OutlookLaunchPlan {
  url: string;
  hasAttachments: boolean;
}

interface DirectoryEntry {
  name: string;
  type: number;
  left: number;
  right: number;
  child: number;
  start: number;
  size: number;
}

export function parseOutlookTemplate(bytes: Uint8Array): ParsedOutlookTemplate | null {
  try {
    return readTemplate(bytes);
  } catch {
    return null;
  }
}

export function outlookLaunchPlan(message: ParsedOutlookTemplate): OutlookLaunchPlan | null {
  const subject = visibleText(message.subject);
  const body = message.body.replace(/\r\n/g, "\n").replace(/\r/g, "\n").replace(/\n/g, "\r\n").trim();
  if (!subject && !body && message.to.length === 0 && message.cc.length === 0 && message.bcc.length === 0) {
    return null;
  }
  const url = mailtoUrl({ to: message.to, cc: message.cc, bcc: message.bcc, subject, body });
  if (url.length > MAX_MAILTO_URL_LENGTH) {
    return null;
  }
  return { url, hasAttachments: message.hasAttachments };
}

export function htmlToPlainText(html: string): string {
  const withoutCode = html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "");
  const withBreaks = withoutCode
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|tr|h[1-6]|li|blockquote|table)>/gi, "\n")
    .replace(/<li[^>]*>/gi, "- ")
    .replace(/<[^>]+>/g, "");
  return decodeEntities(withBreaks)
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function readTemplate(bytes: Uint8Array): ParsedOutlookTemplate | null {
  if (bytes.length < 512 || !COMPOUND_SIGNATURE.every((byte, index) => bytes[index] === byte)) {
    return null;
  }
  const header = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (header.getUint16(0x1c, true) !== 0xfffe) {
    return null;
  }
  const sectorShift = header.getUint16(0x1e, true);
  if (sectorShift !== 9 && sectorShift !== 12) {
    return null;
  }
  const sectorSize = 1 << sectorShift;
  const miniSectorSize = 1 << header.getUint16(0x20, true);
  if (miniSectorSize <= 0 || miniSectorSize > sectorSize) {
    return null;
  }
  const fatSectorCount = header.getUint32(0x2c, true);
  const firstDirectorySector = header.getUint32(0x30, true);
  const miniCutoff = header.getUint32(0x38, true) || 4096;
  const firstMiniFatSector = header.getUint32(0x3c, true);
  const miniFatSectorCount = header.getUint32(0x40, true);
  const firstDifatSector = header.getUint32(0x44, true);
  const fat = readFat(bytes, header, sectorSize, fatSectorCount, firstDifatSector);
  const directoryBytes = readChain(bytes, fat, sectorSize, firstDirectorySector, MAX_STREAM_BYTES);
  const entries = readDirectory(directoryBytes);
  if (entries.length === 0) {
    return null;
  }
  const miniStreamSize = entries[0].size;
  const miniStream =
    miniStreamSize > 0 && entries[0].start < SPECIAL_SECTOR
      ? readChain(bytes, fat, sectorSize, entries[0].start, Math.min(miniStreamSize, MAX_STREAM_BYTES))
      : new Uint8Array();
  const miniFat = readMiniFat(bytes, fat, sectorSize, firstMiniFatSector, miniFatSectorCount);
  const readEntry = (entry: DirectoryEntry): Uint8Array => {
    if (entry.type !== 2 || entry.size <= 0) {
      return new Uint8Array();
    }
    const size = Math.min(entry.size, MAX_STREAM_BYTES);
    if (entry.size < miniCutoff) {
      return readMiniChain(miniStream, miniFat, miniSectorSize, entry.start, size);
    }
    return readChain(bytes, fat, sectorSize, entry.start, size);
  };

  const top = childEntries(entries, 0);
  const topStreams = streamMap(top, readEntry);
  const codepage = readProperties(topStreams.get("__properties_version1.0") ?? new Uint8Array(), 32).get(CODEPAGE_ID) ?? 1252;
  const subject = cleanSubject(
    readText(topStreams, NORMALIZED_SUBJECT_ID, codepage) || readText(topStreams, SUBJECT_ID, codepage),
  );
  const htmlBytes = topStreams.get(streamKey(HTML_ID, BINARY));
  const html = htmlBytes ? decodeHtml(htmlBytes, codepage) : "";
  const plain = readText(topStreams, BODY_ID, codepage);
  const body = plain || (html ? htmlToPlainText(html) : "");
  const recipients = top
    .filter((entry) => entry.name.startsWith("__recip_version1.0_"))
    .sort((left, right) => recipientOrder(left.name) - recipientOrder(right.name));
  const to: string[] = [];
  const cc: string[] = [];
  const bcc: string[] = [];
  for (const recipient of recipients) {
    const children = childEntries(entries, recipient.index);
    const streams = streamMap(children, readEntry);
    const recipientType = readProperties(streams.get("__properties_version1.0") ?? new Uint8Array(), 8).get(RECIPIENT_TYPE_ID);
    const address = recipientAddress(streams, codepage);
    if (!address) {
      continue;
    }
    if (recipientType === 2) {
      pushAddress(cc, address);
    } else if (recipientType === 3) {
      pushAddress(bcc, address);
    } else if (recipientType === 1 || recipientType === undefined) {
      pushAddress(to, address);
    }
  }
  return {
    subject,
    body,
    html,
    to,
    cc,
    bcc,
    hasAttachments: top.some((entry) => entry.name.startsWith("__attach_version1.0_")),
  };
}

function mailtoUrl(fields: { to: string[]; cc: string[]; bcc: string[]; subject: string; body: string }): string {
  const params: string[] = [];
  if (fields.cc.length > 0) {
    params.push(`cc=${encodeList(fields.cc)}`);
  }
  if (fields.bcc.length > 0) {
    params.push(`bcc=${encodeList(fields.bcc)}`);
  }
  if (fields.subject) {
    params.push(`subject=${encodeMailto(fields.subject)}`);
  }
  if (fields.body) {
    params.push(`body=${encodeMailto(fields.body)}`);
  }
  const query = params.join("&");
  return `mailto:${encodeList(fields.to)}${query ? `?${query}` : ""}`;
}

function encodeList(values: string[]): string {
  return values.map((value) => encodeMailto(value)).join(",");
}

function encodeMailto(value: string): string {
  return encodeURIComponent(value).replace(/%40/g, "@");
}

function cleanSubject(value: string): string {
  return visibleText(value);
}

function readText(streams: Map<string, Uint8Array>, id: number, codepage: number): string {
  const unicode = streams.get(streamKey(id, UNICODE));
  if (unicode) {
    const text = decodeUtf16(unicode);
    if (text) {
      return text;
    }
  }
  const ansi = streams.get(streamKey(id, STRING8));
  return ansi ? decodeCodepage(trimNulls(ansi), codepage).trim() : "";
}

function recipientAddress(streams: Map<string, Uint8Array>, codepage: number): string | null {
  const smtp = normalizeAddress(readText(streams, SMTP_ID, codepage));
  if (smtp) {
    return smtp;
  }
  const addressType = readText(streams, ADDRESS_TYPE_ID, codepage).toUpperCase();
  if (addressType === "" || addressType === "SMTP") {
    const email = normalizeAddress(readText(streams, EMAIL_ID, codepage));
    if (email) {
      return email;
    }
  }
  return normalizeAddress(readText(streams, DISPLAY_NAME_ID, codepage));
}

function normalizeAddress(value: string): string | null {
  const cleaned = visibleText(value);
  if (!cleaned) {
    return null;
  }
  const pieces = cleaned.split(/[;,]/);
  for (const piece of pieces) {
    const bracket = piece.match(/<([^<>]+)>/);
    const candidate = (bracket?.[1] ?? piece).trim();
    if (/^[^\s@]+@[^\s@]+$/.test(candidate)) {
      return candidate;
    }
  }
  return null;
}

function pushAddress(list: string[], address: string): void {
  if (!list.some((entry) => entry.toLowerCase() === address.toLowerCase())) {
    list.push(address);
  }
}

function streamKey(id: number, type: number): string {
  return `__substg1.0_${id.toString(16).padStart(4, "0")}${type.toString(16).padStart(4, "0")}`;
}

function recipientOrder(name: string): number {
  const match = name.match(/#([0-9a-f]+)/i);
  return match ? Number.parseInt(match[1], 16) : 0;
}

function readProperties(bytes: Uint8Array, headerSize: number): Map<number, number> {
  const properties = new Map<number, number>();
  if (bytes.byteLength < headerSize + 16) {
    return properties;
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let offset = headerSize; offset + 16 <= bytes.byteLength; offset += 16) {
    const tag = view.getUint32(offset, true);
    const type = tag & 0xffff;
    if (type !== 0x0002 && type !== 0x0003 && type !== 0x000b) {
      continue;
    }
    properties.set(tag >>> 16, view.getUint32(offset + 8, true));
  }
  return properties;
}

interface IndexedEntry extends DirectoryEntry {
  index: number;
}

function childEntries(entries: DirectoryEntry[], parentIndex: number): IndexedEntry[] {
  const children: IndexedEntry[] = [];
  const seen = new Set<number>();
  const walk = (id: number) => {
    if (id === 0 || id >= entries.length || id >= SPECIAL_SECTOR || seen.has(id)) {
      return;
    }
    seen.add(id);
    const entry = entries[id];
    walk(entry.left);
    if (entry.type !== 0 && entry.name) {
      children.push({ ...entry, index: id });
    }
    walk(entry.right);
  };
  walk(entries[parentIndex]?.child ?? NOSTREAM);
  return children;
}

function streamMap(entries: IndexedEntry[], readEntry: (entry: DirectoryEntry) => Uint8Array): Map<string, Uint8Array> {
  const streams = new Map<string, Uint8Array>();
  for (const entry of entries) {
    if (entry.type !== 2) {
      continue;
    }
    const name = entry.name.toLowerCase();
    if (!streams.has(name)) {
      streams.set(name, readEntry(entry));
    }
  }
  return streams;
}

function readDirectory(bytes: Uint8Array): DirectoryEntry[] {
  const entries: DirectoryEntry[] = [];
  for (let offset = 0; offset + 128 <= bytes.length; offset += 128) {
    const view = new DataView(bytes.buffer, bytes.byteOffset + offset, 128);
    const nameLength = view.getUint16(0x40, true);
    const characterCount = nameLength >= 2 ? Math.floor(nameLength / 2) - 1 : 0;
    const name = decodeUtf16(bytes.subarray(offset, offset + Math.min(characterCount * 2, 64)));
    entries.push({
      name,
      type: view.getUint8(0x42),
      left: view.getUint32(0x44, true),
      right: view.getUint32(0x48, true),
      child: view.getUint32(0x4c, true),
      start: view.getUint32(0x74, true),
      size: view.getUint32(0x78, true),
    });
  }
  return entries;
}

function readFat(
  bytes: Uint8Array,
  header: DataView,
  sectorSize: number,
  fatSectorCount: number,
  firstDifatSector: number,
): number[] {
  const sectorIds: number[] = [];
  const capped = Math.min(fatSectorCount, 1024);
  for (let index = 0; index < 109 && sectorIds.length < capped; index += 1) {
    const id = header.getUint32(0x4c + index * 4, true);
    if (id >= SPECIAL_SECTOR) {
      break;
    }
    sectorIds.push(id);
  }
  let difatSector = firstDifatSector;
  const seen = new Set<number>();
  while (sectorIds.length < capped && difatSector < SPECIAL_SECTOR && !seen.has(difatSector)) {
    seen.add(difatSector);
    const sector = sectorBytes(bytes, sectorSize, difatSector);
    const view = new DataView(sector.buffer, sector.byteOffset, sector.byteLength);
    const slots = sectorSize / 4 - 1;
    for (let index = 0; index < slots && sectorIds.length < capped; index += 1) {
      const id = view.getUint32(index * 4, true);
      if (id < SPECIAL_SECTOR) {
        sectorIds.push(id);
      }
    }
    difatSector = view.getUint32(slots * 4, true);
  }
  const fat: number[] = [];
  for (const id of sectorIds) {
    const sector = sectorBytes(bytes, sectorSize, id);
    const view = new DataView(sector.buffer, sector.byteOffset, sector.byteLength);
    for (let offset = 0; offset + 4 <= sector.byteLength; offset += 4) {
      fat.push(view.getUint32(offset, true));
    }
  }
  return fat;
}

function readMiniFat(
  bytes: Uint8Array,
  fat: number[],
  sectorSize: number,
  start: number,
  sectorCount: number,
): number[] {
  if (sectorCount <= 0 || start >= SPECIAL_SECTOR) {
    return [];
  }
  const data = readChain(bytes, fat, sectorSize, start, Math.min(sectorCount, 1024) * sectorSize);
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const miniFat: number[] = [];
  for (let offset = 0; offset + 4 <= data.byteLength; offset += 4) {
    miniFat.push(view.getUint32(offset, true));
  }
  return miniFat;
}

function readChain(bytes: Uint8Array, fat: number[], sectorSize: number, start: number, size: number): Uint8Array {
  const out = new Uint8Array(size);
  let sector = start;
  let offset = 0;
  const seen = new Set<number>();
  while (offset < size && sector < SPECIAL_SECTOR && sector < fat.length && !seen.has(sector)) {
    seen.add(sector);
    const chunk = sectorBytes(bytes, sectorSize, sector);
    const take = Math.min(sectorSize, size - offset, chunk.byteLength);
    out.set(chunk.subarray(0, take), offset);
    offset += take;
    sector = fat[sector] ?? ENDOFCHAIN;
  }
  return out;
}

function readMiniChain(miniStream: Uint8Array, miniFat: number[], miniSectorSize: number, start: number, size: number): Uint8Array {
  const out = new Uint8Array(size);
  let sector = start;
  let offset = 0;
  const seen = new Set<number>();
  while (offset < size && sector < SPECIAL_SECTOR && !seen.has(sector)) {
    seen.add(sector);
    const begin = sector * miniSectorSize;
    if (begin >= miniStream.length) {
      break;
    }
    const take = Math.min(miniSectorSize, size - offset, miniStream.length - begin);
    out.set(miniStream.subarray(begin, begin + take), offset);
    offset += take;
    sector = miniFat[sector] ?? ENDOFCHAIN;
  }
  return out;
}

function sectorBytes(bytes: Uint8Array, sectorSize: number, id: number): Uint8Array {
  const start = (id + 1) * sectorSize;
  if (id >= SPECIAL_SECTOR || start < 0 || start >= bytes.length) {
    return new Uint8Array();
  }
  return bytes.subarray(start, Math.min(start + sectorSize, bytes.length));
}

function decodeUtf16(bytes: Uint8Array): string {
  const length = bytes.byteLength - (bytes.byteLength % 2);
  if (length <= 0) {
    return "";
  }
  return stripNullChars(new TextDecoder("utf-16le").decode(bytes.subarray(0, length)));
}

function visibleText(value: string): string {
  let out = "";
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code === 10 || code === 13) {
      out += " ";
    } else if (code >= 32) {
      out += value[index];
    }
  }
  return out.replace(/ {2,}/g, " ").trim();
}

function stripNullChars(value: string): string {
  let out = "";
  for (let index = 0; index < value.length; index += 1) {
    if (value.charCodeAt(index) !== 0) {
      out += value[index];
    }
  }
  return out;
}

function decodeHtml(bytes: Uint8Array, codepage: number): string {
  const trimmed = trimNulls(bytes);
  if (trimmed.length >= 2 && trimmed[0] === 0xff && trimmed[1] === 0xfe) {
    return decodeUtf16(trimmed).trim();
  }
  return decodeCodepage(trimmed, codepage === 0 ? 65001 : codepage).replace(/^\uFEFF/, "").trim();
}

function decodeCodepage(bytes: Uint8Array, codepage: number): string {
  const label =
    codepage === 65001 || codepage === 0
      ? "utf-8"
      : codepage === 1200
        ? "utf-16le"
        : codepage === 1201
          ? "utf-16be"
          : codepage === 28591
            ? "iso-8859-1"
            : codepage >= 1250 && codepage <= 1258
              ? `windows-${codepage}`
              : "windows-1252";
  try {
    return new TextDecoder(label).decode(bytes);
  } catch {
    return new TextDecoder("utf-8").decode(bytes);
  }
}

function trimNulls(bytes: Uint8Array): Uint8Array {
  let end = bytes.length;
  while (end > 0 && bytes[end - 1] === 0) {
    end -= 1;
  }
  return bytes.subarray(0, end);
}

function decodeEntities(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => codePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, num: string) => codePoint(Number.parseInt(num, 10)))
    .replace(/&nbsp;/gi, " ")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, "\"")
    .replace(/&apos;/gi, "'")
    .replace(/&amp;/gi, "&");
}

function codePoint(value: number): string {
  if (!Number.isFinite(value) || value < 0 || value > 0x10ffff) {
    return "";
  }
  try {
    return String.fromCodePoint(value);
  } catch {
    return "";
  }
}
