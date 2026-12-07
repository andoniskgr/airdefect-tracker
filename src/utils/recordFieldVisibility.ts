export const RECORD_TIME_FIELDS = ["time", "eta", "std", "upd"] as const;

export const RECORD_CHECKBOX_FIELDS = [
  "nxs",
  "rst",
  "dly",
  "pln",
  "sl",
  "ok",
  "isPublic",
] as const;

export const HIDEABLE_RECORD_FIELDS = [
  ...RECORD_TIME_FIELDS,
  ...RECORD_CHECKBOX_FIELDS,
] as const;

export type HideableRecordField = (typeof HIDEABLE_RECORD_FIELDS)[number];

export const RECORD_FIELD_LABELS: Record<HideableRecordField, string> = {
  time: "Time",
  eta: "ETA",
  std: "STD",
  upd: "UPD",
  nxs: "NXS",
  rst: "RST",
  dly: "DLY",
  pln: "PLN",
  sl: "SL",
  ok: "OK",
  isPublic: "Public",
};

export function isHideableRecordField(
  field: string
): field is HideableRecordField {
  return (HIDEABLE_RECORD_FIELDS as readonly string[]).includes(field);
}

/** Absent or empty means every checkbox and time field is shown. */
export function parseHiddenRecordFields(value: unknown): HideableRecordField[] {
  if (!Array.isArray(value)) return [];
  return HIDEABLE_RECORD_FIELDS.filter((field) => value.includes(field));
}

export function isRecordFieldVisible(
  hidden: unknown,
  field: HideableRecordField
): boolean {
  return !parseHiddenRecordFields(hidden).includes(field);
}

export function isHiddenRecordField(hidden: unknown, field: string): boolean {
  return isHideableRecordField(field) && !isRecordFieldVisible(hidden, field);
}

export function describeHiddenRecordFields(hidden: unknown): string {
  const hiddenFields = parseHiddenRecordFields(hidden);
  if (hiddenFields.length === 0) return "All checkboxes and time fields shown";
  return `Hidden: ${hiddenFields
    .map((field) => RECORD_FIELD_LABELS[field])
    .join(", ")}`;
}

export function withUpdatedHiddenFields<T extends object>(
  user: T,
  hiddenRecordFields: HideableRecordField[]
): Omit<T, "hiddenRecordFields"> & {
  hiddenRecordFields?: HideableRecordField[];
} {
  const next: Omit<T, "hiddenRecordFields"> & {
    hiddenRecordFields?: HideableRecordField[];
  } = { ...user };
  if (hiddenRecordFields.length === 0) delete next.hiddenRecordFields;
  else next.hiddenRecordFields = hiddenRecordFields;
  return next;
}

/** Sorting by a hidden column would reveal its order, so fall back. */
export function effectiveSortKey(key: string, hidden: unknown): string {
  if (isHiddenRecordField(hidden, key)) return "registration";
  return key;
}
