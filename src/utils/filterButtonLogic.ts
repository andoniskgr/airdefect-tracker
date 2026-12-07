import type { DefectRecord } from "@/components/defect-records/DefectRecord.types";

export const FILTER_FLAG_FIELDS = ["nxs", "rst", "dly", "pln", "sl", "ok"] as const;

export type FilterFlagField = (typeof FILTER_FLAG_FIELDS)[number];

export type FilterButtonGroup = "status" | "visibility";

export type FilterButtonRole =
  | { kind: "all" }
  | { kind: "pending" }
  | { kind: "flag"; field: FilterFlagField; value: boolean }
  | { kind: "public" }
  | { kind: "private" };

export interface FilterButtonConfig {
  id: string;
  label: string;
  group: FilterButtonGroup;
  role: FilterButtonRole;
  order: number;
}

export type FilterRoleKey =
  | "all"
  | "pending"
  | "flag-on"
  | "flag-off"
  | "public"
  | "private";

export const FILTER_FLAG_LABELS: Record<FilterFlagField, string> = {
  nxs: "NXS",
  rst: "RST",
  dly: "DLY",
  pln: "PLN",
  sl: "SL",
  ok: "OK",
};

export const DEFAULT_FILTER_BUTTONS: FilterButtonConfig[] = [
  {
    id: "all",
    label: "All",
    group: "status",
    role: { kind: "all" },
    order: 0,
  },
  {
    id: "pending",
    label: "PENDING",
    group: "status",
    role: { kind: "pending" },
    order: 1,
  },
  {
    id: "solved",
    label: "SOLVED",
    group: "status",
    role: { kind: "flag", field: "ok", value: true },
    order: 2,
  },
  {
    id: "pln",
    label: "PLN",
    group: "status",
    role: { kind: "flag", field: "pln", value: true },
    order: 3,
  },
  {
    id: "nxs",
    label: "NXS",
    group: "status",
    role: { kind: "flag", field: "nxs", value: true },
    order: 4,
  },
  {
    id: "vis-both",
    label: "BOTH",
    group: "visibility",
    role: { kind: "all" },
    order: 0,
  },
  {
    id: "vis-public",
    label: "PUBLIC",
    group: "visibility",
    role: { kind: "public" },
    order: 1,
  },
  {
    id: "vis-private",
    label: "PRIVATE",
    group: "visibility",
    role: { kind: "private" },
    order: 2,
  },
];

const GROUP_RANK: Record<FilterButtonGroup, number> = {
  status: 0,
  visibility: 1,
};

export function sortFilterButtons(
  buttons: FilterButtonConfig[]
): FilterButtonConfig[] {
  return [...buttons].sort((a, b) => {
    if (a.group !== b.group) return GROUP_RANK[a.group] - GROUP_RANK[b.group];
    if (a.order !== b.order) return a.order - b.order;
    const byLabel = a.label.localeCompare(b.label);
    if (byLabel !== 0) return byLabel;
    return a.id.localeCompare(b.id);
  });
}

export function normalizeFilterButtonOrders(
  buttons: FilterButtonConfig[]
): FilterButtonConfig[] {
  const next = buttons.map((button) => ({
    ...button,
    label: button.label.trim(),
    role: { ...button.role },
  }));

  (["status", "visibility"] as const).forEach((group) => {
    next
      .filter((button) => button.group === group)
      .sort(
        (a, b) =>
          a.order - b.order ||
          a.label.localeCompare(b.label) ||
          a.id.localeCompare(b.id)
      )
      .forEach((button, index) => {
        button.order = index;
      });
  });

  return sortFilterButtons(next);
}

export function buttonsForUser(
  buttons: FilterButtonConfig[],
  allowedIds: string[] | null | undefined
): FilterButtonConfig[] {
  const sorted = sortFilterButtons(buttons);
  if (!Array.isArray(allowedIds)) return sorted;
  const allow = new Set(allowedIds);
  return sorted.filter((button) => allow.has(button.id));
}

export function describeUserFilterAccess(
  allowedIds: string[] | null | undefined,
  buttons: FilterButtonConfig[]
): string {
  if (!Array.isArray(allowedIds)) return "All buttons";
  const visible = buttonsForUser(buttons, allowedIds);
  if (visible.length === 0) return "No buttons";
  const labels = visible.map((button) => button.label);
  if (labels.length <= 4) return labels.join(", ");
  return `${labels.slice(0, 4).join(", ")} +${labels.length - 4} more`;
}

export function describeFilterButton(button: FilterButtonConfig): string {
  switch (button.role.kind) {
    case "all":
      return button.group === "visibility"
        ? "Shows public and private records"
        : "Shows every record";
    case "pending":
      return "Shows records that are not solved (OK is off)";
    case "public":
      return "Shows public records only";
    case "private":
      return "Shows private records only";
    case "flag":
      return button.role.value
        ? `Shows records with ${FILTER_FLAG_LABELS[button.role.field]} checked`
        : `Shows records with ${FILTER_FLAG_LABELS[button.role.field]} unchecked`;
  }
}

export function matchesFilterButton(
  record: DefectRecord,
  button: FilterButtonConfig
): boolean {
  switch (button.role.kind) {
    case "all":
      return true;
    case "pending":
      return record.ok === false;
    case "public":
      return record.isPublic === true;
    case "private":
      return record.isPublic === false;
    case "flag":
      return button.role.value
        ? record[button.role.field] === true
        : record[button.role.field] !== true;
  }
}

export function recordPassesFilters(
  record: DefectRecord,
  statusButton: FilterButtonConfig | null,
  visibilityButton: FilterButtonConfig | null
): boolean {
  if (statusButton && !matchesFilterButton(record, statusButton)) return false;
  if (visibilityButton && !matchesFilterButton(record, visibilityButton)) {
    return false;
  }
  return true;
}

export function pickActiveButtonId(
  current: string | null,
  buttons: FilterButtonConfig[],
  preferredId?: string
): string | null {
  if (current && buttons.some((button) => button.id === current)) return current;
  if (preferredId) {
    const preferred = buttons.find((button) => button.id === preferredId);
    if (preferred) return preferred.id;
  }
  const showAll = buttons.find((button) => button.role.kind === "all");
  if (showAll) return showAll.id;
  return buttons[0]?.id ?? null;
}

export function roleKeysForGroup(group: FilterButtonGroup): FilterRoleKey[] {
  return group === "status"
    ? ["all", "pending", "flag-on", "flag-off"]
    : ["all", "public", "private"];
}

export function roleKeyLabel(
  key: FilterRoleKey,
  group: FilterButtonGroup
): string {
  switch (key) {
    case "all":
      return group === "visibility"
        ? "Both (public and private)"
        : "All records";
    case "pending":
      return "Pending (not solved)";
    case "flag-on":
      return "Flag is checked";
    case "flag-off":
      return "Flag is unchecked";
    case "public":
      return "Public only";
    case "private":
      return "Private only";
  }
}

export function buildFilterRole(
  group: FilterButtonGroup,
  key: FilterRoleKey,
  field: FilterFlagField
): FilterButtonRole | null {
  if (!roleKeysForGroup(group).includes(key)) return null;
  if (key === "all") return { kind: "all" };
  if (key === "pending") return { kind: "pending" };
  if (key === "public") return { kind: "public" };
  if (key === "private") return { kind: "private" };
  if (!FILTER_FLAG_FIELDS.includes(field)) return null;
  return { kind: "flag", field, value: key === "flag-on" };
}

export function roleToForm(role: FilterButtonRole): {
  key: FilterRoleKey;
  field: FilterFlagField;
} {
  if (role.kind === "flag") {
    return { key: role.value ? "flag-on" : "flag-off", field: role.field };
  }
  if (role.kind === "pending") return { key: "pending", field: "ok" };
  if (role.kind === "public") return { key: "public", field: "ok" };
  if (role.kind === "private") return { key: "private", field: "ok" };
  return { key: "all", field: "ok" };
}

export function hasDuplicateLabel(
  buttons: FilterButtonConfig[],
  label: string,
  group: FilterButtonGroup,
  ignoreId?: string
): boolean {
  const normalized = label.trim().toLowerCase();
  return buttons.some(
    (button) =>
      button.id !== ignoreId &&
      button.group === group &&
      button.label.trim().toLowerCase() === normalized
  );
}

export function validateFilterButtonDraft(
  buttons: FilterButtonConfig[],
  draft: {
    id?: string;
    label: string;
    group: FilterButtonGroup;
    role: FilterButtonRole | null;
  }
): string | null {
  const label = draft.label.trim();
  if (!label) return "Enter a name for the button.";
  if (label.length > 32) return "Use 32 characters or fewer.";
  if (!draft.role) return "Choose what this button shows.";
  if (hasDuplicateLabel(buttons, label, draft.group, draft.id)) {
    return "A button in this group already uses that name.";
  }
  return null;
}

export function createFilterButtonId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `btn-${crypto.randomUUID()}`;
  }
  return `btn-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function nextFilterButtonOrder(
  buttons: FilterButtonConfig[],
  group: FilterButtonGroup
): number {
  const orders = buttons
    .filter((button) => button.group === group)
    .map((button) => button.order);
  if (orders.length === 0) return 0;
  return Math.max(...orders) + 1;
}

export function upsertFilterButton(
  buttons: FilterButtonConfig[],
  button: FilterButtonConfig
): FilterButtonConfig[] {
  const exists = buttons.some((item) => item.id === button.id);
  const next = exists
    ? buttons.map((item) => (item.id === button.id ? button : item))
    : [...buttons, button];
  return normalizeFilterButtonOrders(next);
}

export function removeFilterButton(
  buttons: FilterButtonConfig[],
  id: string
): FilterButtonConfig[] {
  return normalizeFilterButtonOrders(buttons.filter((button) => button.id !== id));
}

export function moveFilterButton(
  buttons: FilterButtonConfig[],
  id: string,
  direction: -1 | 1
): FilterButtonConfig[] {
  const normalized = normalizeFilterButtonOrders(buttons);
  const current = normalized.find((button) => button.id === id);
  if (!current) return normalized;
  const siblings = normalized
    .filter((button) => button.group === current.group)
    .sort((a, b) => a.order - b.order);
  const index = siblings.findIndex((button) => button.id === id);
  const target = siblings[index + direction];
  if (!target) return normalized;
  return normalizeFilterButtonOrders(
    normalized.map((button) => {
      if (button.id === current.id) return { ...button, order: target.order };
      if (button.id === target.id) return { ...button, order: current.order };
      return button;
    })
  );
}

function isFlagField(value: unknown): value is FilterFlagField {
  return (
    typeof value === "string" &&
    (FILTER_FLAG_FIELDS as readonly string[]).includes(value)
  );
}

function parseRole(
  raw: unknown,
  group: FilterButtonGroup
): FilterButtonRole | null {
  if (!raw || typeof raw !== "object") return null;
  const kind = (raw as { kind?: unknown }).kind;
  if (kind === "all") return { kind: "all" };
  if (kind === "pending" && group === "status") return { kind: "pending" };
  if (kind === "public" && group === "visibility") return { kind: "public" };
  if (kind === "private" && group === "visibility") return { kind: "private" };
  if (kind === "flag" && group === "status") {
    const field = (raw as { field?: unknown }).field;
    const value = (raw as { value?: unknown }).value;
    if (!isFlagField(field) || typeof value !== "boolean") return null;
    return { kind: "flag", field, value };
  }
  return null;
}

export function parseFilterButtonCatalog(data: unknown): {
  buttons: FilterButtonConfig[];
  recognized: boolean;
} {
  if (!data || typeof data !== "object" || !("buttons" in data)) {
    return { buttons: DEFAULT_FILTER_BUTTONS, recognized: false };
  }
  const rawButtons = (data as { buttons?: unknown }).buttons;
  if (!Array.isArray(rawButtons)) {
    return { buttons: DEFAULT_FILTER_BUTTONS, recognized: false };
  }

  const seen = new Set<string>();
  const parsed: FilterButtonConfig[] = [];
  rawButtons.forEach((item) => {
    if (!item || typeof item !== "object") return;
    const candidate = item as {
      id?: unknown;
      label?: unknown;
      group?: unknown;
      role?: unknown;
      order?: unknown;
    };
    if (typeof candidate.id !== "string" || candidate.id.trim() === "") return;
    if (seen.has(candidate.id)) return;
    if (candidate.group !== "status" && candidate.group !== "visibility") return;
    if (typeof candidate.label !== "string" || candidate.label.trim() === "") {
      return;
    }
    const role = parseRole(candidate.role, candidate.group);
    if (!role) return;
    seen.add(candidate.id);
    parsed.push({
      id: candidate.id,
      label: candidate.label.trim(),
      group: candidate.group,
      role,
      order:
        typeof candidate.order === "number" && Number.isFinite(candidate.order)
          ? candidate.order
          : parsed.length,
    });
  });

  if (rawButtons.length > 0 && parsed.length === 0) {
    return { buttons: DEFAULT_FILTER_BUTTONS, recognized: false };
  }

  return { buttons: normalizeFilterButtonOrders(parsed), recognized: true };
}

export const RECORD_ACTION_BUTTONS = ["excel", "print"] as const;

export type RecordActionButton = (typeof RECORD_ACTION_BUTTONS)[number];

const RECORD_ACTION_LABELS: Record<RecordActionButton, string> = {
  excel: "Excel",
  print: "Print",
};

export function parseHiddenRecordActions(value: unknown): RecordActionButton[] {
  if (!Array.isArray(value)) return [];
  return RECORD_ACTION_BUTTONS.filter((action) => value.includes(action));
}

export function isRecordActionVisible(
  hidden: unknown,
  action: RecordActionButton
): boolean {
  return !parseHiddenRecordActions(hidden).includes(action);
}

export function describeRecordActions(hidden: unknown): string {
  const hiddenActions = parseHiddenRecordActions(hidden);
  if (hiddenActions.length === 0) return "Excel and Print shown";
  const visible = RECORD_ACTION_BUTTONS.filter(
    (action) => !hiddenActions.includes(action)
  );
  if (visible.length === 0) return "Excel and Print hidden";
  return `${visible.map((action) => RECORD_ACTION_LABELS[action]).join(" and ")} only`;
}

export function withUpdatedButtonAccess<
  T extends {
    allowedFilterButtonIds?: string[] | null;
    hiddenRecordActions?: RecordActionButton[];
  },
>(
  user: T,
  allowedIds: string[] | null,
  hiddenRecordActions: RecordActionButton[]
): T {
  const next = { ...user };
  if (allowedIds === null) delete next.allowedFilterButtonIds;
  else next.allowedFilterButtonIds = allowedIds;
  if (hiddenRecordActions.length === 0) delete next.hiddenRecordActions;
  else next.hiddenRecordActions = hiddenRecordActions;
  return next;
}
