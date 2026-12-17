import assert from "node:assert/strict";
import { test } from "node:test";
import { htmlToPlainText, outlookLaunchPlan, parseOutlookTemplate } from "./outlookTemplateMessage.ts";

const SECTOR = 512;
const MINI = 64;
const MINI_CUTOFF = 4096;
const ENDOFCHAIN = 0xfffffffe;
const FATSECT = 0xfffffffd;
const FREESECT = 0xffffffff;
const NOSTREAM = 0xffffffff;

test("a template opens as a mailto message for Outlook", () => {
  const parsed = parseOutlookTemplate(
    buildTemplate({
      subject: "Delay notice",
      normalizedSubject: "Delay notice",
      body: "Aircraft is delayed.\nNext update at 18:00.",
      to: "ops@example.com",
      cc: "crew@example.com",
      bcc: "log@example.com",
      attach: true,
    }),
  );
  assert.ok(parsed);
  assert.equal(parsed.subject, "Delay notice");
  assert.equal(parsed.body, "Aircraft is delayed.\nNext update at 18:00.");
  assert.deepEqual(parsed.to, ["ops@example.com"]);
  assert.deepEqual(parsed.cc, ["crew@example.com"]);
  assert.deepEqual(parsed.bcc, ["log@example.com"]);
  assert.equal(parsed.hasAttachments, true);
  const plan = outlookLaunchPlan(parsed);
  assert.ok(plan);
  assert.equal(plan.hasAttachments, true);
  assert.equal(
    plan.url,
    "mailto:ops@example.com?cc=crew@example.com&bcc=log@example.com&subject=Delay%20notice&body=Aircraft%20is%20delayed.%0D%0ANext%20update%20at%2018%3A00.",
  );
});

test("html templates become the message text and the sender is left off", () => {
  const parsed = parseOutlookTemplate(
    buildTemplate({
      subject: "Crew",
      html: "<p>Hello&nbsp;team</p><p>Bring the &lt;list&gt; &amp; tools.</p>",
      to: "Ops Desk <ops@example.com>",
      sender: "desk@example.com",
    }),
  );
  assert.ok(parsed);
  assert.equal(parsed.subject, "Crew");
  assert.equal(parsed.body, "Hello team\nBring the <list> & tools.");
  assert.deepEqual(parsed.to, ["ops@example.com"]);
  assert.deepEqual(parsed.cc, []);
  assert.equal(htmlToPlainText("<li>One</li><li>Two</li>"), "- One\n- Two");
});

test("ansi subjects and long bodies stored outside the mini stream are read", () => {
  const body = `${"A".repeat(5000)}\nEnd`;
  const parsed = parseOutlookTemplate(
    buildTemplate({
      ansiSubject: "Caf\u00e9 list",
      body,
    }),
  );
  assert.ok(parsed);
  assert.equal(parsed.subject, "Café list");
  assert.equal(parsed.body, body);
  const plan = outlookLaunchPlan(parsed);
  assert.ok(plan);
  assert.equal(plan.url.startsWith("mailto:?subject=Caf%C3%A9%20list&body=AAAA"), true);
});

test("a message that cannot fit in a mail link is left for the template file", () => {
  const parsed = parseOutlookTemplate(buildTemplate({ subject: "Long", body: "B".repeat(30_000) }));
  assert.ok(parsed);
  assert.equal(outlookLaunchPlan(parsed), null);
  assert.equal(outlookLaunchPlan({ subject: "", body: "", html: "", to: [], cc: [], bcc: [], hasAttachments: false }), null);
});

test("files that are not Outlook templates do not open as mail", () => {
  assert.equal(parseOutlookTemplate(new Uint8Array([1, 2, 3, 4])), null);
  assert.equal(parseOutlookTemplate(new Uint8Array(16)), null);
});

interface TemplateInput {
  subject?: string;
  normalizedSubject?: string;
  ansiSubject?: string;
  body?: string;
  html?: string;
  to?: string;
  cc?: string;
  bcc?: string;
  sender?: string;
  attach?: boolean;
}

function buildTemplate(input: TemplateInput): Uint8Array {
  const children: CompoundNode[] = [
    {
      name: "__properties_version1.0",
      data: propertyStream(32, [{ id: 0x3fde, type: 0x0003, value: input.ansiSubject ? 1252 : 65001 }]),
    },
  ];
  if (input.normalizedSubject) {
    children.push({ name: "__substg1.0_0E1D001F", data: utf16(input.normalizedSubject) });
  }
  if (input.subject) {
    children.push({ name: "__substg1.0_0037001F", data: utf16(input.subject) });
  }
  if (input.ansiSubject) {
    children.push({ name: "__substg1.0_0037001E", data: windows1252(input.ansiSubject) });
  }
  if (input.body) {
    children.push({ name: "__substg1.0_1000001F", data: utf16(input.body) });
  }
  if (input.html) {
    children.push({ name: "__substg1.0_10130102", data: ascii(input.html) });
  }
  if (input.sender) {
    children.push(recipient("__recip_version1.0_#00000000", 0, input.sender));
  }
  if (input.to) {
    children.push(recipient("__recip_version1.0_#00000001", 1, input.to));
  }
  if (input.cc) {
    children.push(recipient("__recip_version1.0_#00000002", 2, input.cc));
  }
  if (input.bcc) {
    children.push(recipient("__recip_version1.0_#00000003", 3, input.bcc));
  }
  if (input.attach) {
    children.push({ name: "__attach_version1.0_#00000000", storage: true, children: [] });
  }
  return writeCompound(children);
}

function recipient(name: string, type: number, address: string): CompoundNode {
  const bracket = address.match(/<([^<>]+)>/);
  const email = (bracket?.[1] ?? address).trim();
  return {
    name,
    storage: true,
    children: [
      {
        name: "__properties_version1.0",
        data: propertyStream(8, [{ id: 0x0c15, type: 0x0003, value: type }]),
      },
      { name: "__substg1.0_39FE001F", data: utf16(email) },
      { name: "__substg1.0_3001001F", data: utf16(address) },
      { name: "__substg1.0_3002001F", data: utf16("SMTP") },
    ],
  };
}

function utf16(value: string): Uint8Array {
  const bytes = new Uint8Array((value.length + 1) * 2);
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    bytes[index * 2] = code & 0xff;
    bytes[index * 2 + 1] = code >> 8;
  }
  return bytes;
}

function ascii(value: string): Uint8Array {
  const bytes = new Uint8Array(value.length);
  for (let index = 0; index < value.length; index += 1) {
    bytes[index] = value.charCodeAt(index) & 0xff;
  }
  return bytes;
}

function windows1252(value: string): Uint8Array {
  const bytes = new Uint8Array(value.length + 1);
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code > 255) {
      throw new Error("Test string does not fit in windows-1252.");
    }
    bytes[index] = code;
  }
  return bytes;
}

function propertyStream(headerSize: number, properties: Array<{ id: number; type: number; value: number }>): Uint8Array {
  const bytes = new Uint8Array(headerSize + properties.length * 16);
  const view = new DataView(bytes.buffer);
  properties.forEach((property, index) => {
    const offset = headerSize + index * 16;
    view.setUint32(offset, (property.id << 16) | (property.type & 0xffff), true);
    view.setUint32(offset + 8, property.value >>> 0, true);
  });
  return bytes;
}

interface CompoundNode {
  name: string;
  storage?: boolean;
  data?: Uint8Array;
  children?: CompoundNode[];
}

interface FlatEntry {
  name: string;
  type: number;
  data: Uint8Array | null;
  childIds: number[];
  left: number;
  right: number;
  child: number;
  start: number;
  size: number;
}

function writeCompound(children: CompoundNode[]): Uint8Array {
  const entries: FlatEntry[] = [
    {
      name: "Root Entry",
      type: 5,
      data: null,
      childIds: [],
      left: NOSTREAM,
      right: NOSTREAM,
      child: NOSTREAM,
      start: ENDOFCHAIN,
      size: 0,
    },
  ];
  entries[0].childIds = flatten(children, entries);
  for (const entry of entries) {
    link(entries, entry.childIds);
    entry.child = entry.childIds[0] ?? NOSTREAM;
  }

  const miniParts: Uint8Array[] = [];
  const miniFat: number[] = [];
  const regular: Array<{ entry: FlatEntry; data: Uint8Array }> = [];
  for (const entry of entries.slice(1)) {
    if (entry.type !== 2 || !entry.data || entry.data.length === 0) {
      entry.start = 0;
      entry.size = 0;
      continue;
    }
    entry.size = entry.data.length;
    if (entry.data.length < MINI_CUTOFF) {
      const count = Math.ceil(entry.data.length / MINI);
      entry.start = miniFat.length;
      for (let index = 0; index < count; index += 1) {
        miniFat.push(index + 1 < count ? miniFat.length + 1 : ENDOFCHAIN);
      }
      const padded = new Uint8Array(count * MINI);
      padded.set(entry.data);
      miniParts.push(padded);
    } else {
      regular.push({ entry, data: entry.data });
    }
  }

  const miniBytes = new Uint8Array(miniParts.reduce((sum, part) => sum + part.length, 0));
  let miniOffset = 0;
  for (const part of miniParts) {
    miniBytes.set(part, miniOffset);
    miniOffset += part.length;
  }

  const fatSectors = 1;
  const directorySectors = Math.ceil((entries.length * 128) / SECTOR);
  const miniFatSectors = miniBytes.length === 0 ? 0 : Math.ceil(miniFat.length / (SECTOR / 4));
  const miniStreamSectors = miniBytes.length === 0 ? 0 : Math.ceil(miniBytes.length / SECTOR);
  let cursor = fatSectors;
  const directoryStart = cursor;
  cursor += directorySectors;
  const miniFatStart = miniFatSectors > 0 ? cursor : ENDOFCHAIN;
  cursor += miniFatSectors;
  const miniStreamStart = miniStreamSectors > 0 ? cursor : ENDOFCHAIN;
  cursor += miniStreamSectors;
  for (const item of regular) {
    const count = Math.ceil(item.data.length / SECTOR);
    item.entry.start = cursor;
    cursor += count;
  }
  const totalSectors = cursor;
  assert.ok(totalSectors < SECTOR / 4, "test template needs a single FAT sector");

  entries[0].start = miniStreamStart;
  entries[0].size = miniBytes.length;

  const fat = new Array<number>(fatSectors * (SECTOR / 4)).fill(FREESECT);
  for (let index = 0; index < fatSectors; index += 1) {
    fat[index] = FATSECT;
  }
  chain(fat, directoryStart, directorySectors);
  chain(fat, miniFatStart, miniFatSectors);
  chain(fat, miniStreamStart, miniStreamSectors);
  for (const item of regular) {
    chain(fat, item.entry.start, Math.ceil(item.data.length / SECTOR));
  }

  const file = new Uint8Array((totalSectors + 1) * SECTOR);
  const view = new DataView(file.buffer);
  file.set([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1], 0);
  view.setUint16(0x18, 0x003e, true);
  view.setUint16(0x1a, 0x0003, true);
  view.setUint16(0x1c, 0xfffe, true);
  view.setUint16(0x1e, 9, true);
  view.setUint16(0x20, 6, true);
  view.setUint32(0x2c, fatSectors, true);
  view.setUint32(0x30, directoryStart, true);
  view.setUint32(0x38, MINI_CUTOFF, true);
  view.setUint32(0x3c, miniFatStart, true);
  view.setUint32(0x40, miniFatSectors, true);
  view.setUint32(0x44, ENDOFCHAIN, true);
  for (let index = 0; index < 109; index += 1) {
    view.setUint32(0x4c + index * 4, index < fatSectors ? index : FREESECT, true);
  }

  writeNumbers(file, 0, 0, fat);
  writeDirectory(file, directoryStart, entries);
  if (miniFatSectors > 0) {
    const paddedMiniFat = miniFat.concat(new Array(miniFatSectors * (SECTOR / 4) - miniFat.length).fill(FREESECT));
    writeNumbers(file, miniFatStart, 0, paddedMiniFat);
  }
  if (miniStreamSectors > 0) {
    writeBytes(file, miniStreamStart, miniBytes);
  }
  for (const item of regular) {
    writeBytes(file, item.entry.start, item.data);
  }
  return file;
}

function flatten(nodes: CompoundNode[], into: FlatEntry[]): number[] {
  const ids: number[] = [];
  for (const node of nodes) {
    const entry: FlatEntry = {
      name: node.name,
      type: node.storage ? 1 : 2,
      data: node.storage ? null : (node.data ?? new Uint8Array()),
      childIds: [],
      left: NOSTREAM,
      right: NOSTREAM,
      child: NOSTREAM,
      start: 0,
      size: node.data?.length ?? 0,
    };
    const id = into.length;
    into.push(entry);
    ids.push(id);
    if (node.children && node.children.length > 0) {
      entry.childIds = flatten(node.children, into);
    }
  }
  return ids;
}

function link(entries: FlatEntry[], ids: number[]): void {
  ids.forEach((id, index) => {
    entries[id].left = NOSTREAM;
    entries[id].right = index + 1 < ids.length ? ids[index + 1] : NOSTREAM;
  });
}

function chain(fat: number[], start: number, count: number): void {
  if (count <= 0 || start >= ENDOFCHAIN) {
    return;
  }
  for (let index = 0; index < count; index += 1) {
    fat[start + index] = index + 1 < count ? start + index + 1 : ENDOFCHAIN;
  }
}

function writeNumbers(file: Uint8Array, sector: number, sectorOffset: number, values: number[]): void {
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  values.forEach((value, index) => {
    const position = (sector + sectorOffset + Math.floor(index / (SECTOR / 4)) + 1) * SECTOR + (index % (SECTOR / 4)) * 4;
    view.setUint32(position, value >>> 0, true);
  });
}

function writeBytes(file: Uint8Array, sector: number, data: Uint8Array): void {
  let offset = 0;
  let current = sector;
  while (offset < data.length) {
    const start = (current + 1) * SECTOR;
    const take = Math.min(SECTOR, data.length - offset);
    file.set(data.subarray(offset, offset + take), start);
    offset += take;
    current += 1;
  }
}

function writeDirectory(file: Uint8Array, sector: number, entries: FlatEntry[]): void {
  const bytes = new Uint8Array(Math.ceil((entries.length * 128) / SECTOR) * SECTOR);
  const view = new DataView(bytes.buffer);
  entries.forEach((entry, index) => {
    const offset = index * 128;
    const encoded = utf16(entry.name);
    bytes.set(encoded.subarray(0, Math.min(encoded.length, 64)), offset);
    view.setUint16(offset + 0x40, Math.min(encoded.length, 64), true);
    view.setUint8(offset + 0x42, entry.type);
    view.setUint8(offset + 0x43, 1);
    view.setUint32(offset + 0x44, entry.left, true);
    view.setUint32(offset + 0x48, entry.right, true);
    view.setUint32(offset + 0x4c, entry.child, true);
    view.setUint32(offset + 0x74, entry.start, true);
    view.setUint32(offset + 0x78, entry.size, true);
  });
  writeBytes(file, sector, bytes);
}
