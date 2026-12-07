import { format } from "date-fns";
import {
  DefectRecord,
  RecordHistoryEntry,
  TimelineEntry,
} from "../components/defect-records/DefectRecord.types";
import {
  isHiddenRecordField,
  isRecordFieldVisible,
  RECORD_FIELD_LABELS,
} from "./recordFieldVisibility";

export const TIMELINE_NOTE_MAX_LENGTH = 500;

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function createTimelineId(): string {
  return `tl_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

/** Value for an `<input type="datetime-local">` in the browser's local zone. */
export function toDatetimeLocalValue(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Parses a datetime-local value into an ISO string, or null when it is invalid. */
export function parseTimelineDate(localValue: string): string | null {
  if (!localValue.trim()) return null;
  const date = new Date(localValue);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

export function sortTimeline(
  entries: TimelineEntry[] | null | undefined
): TimelineEntry[] {
  const list = Array.isArray(entries) ? entries.filter(Boolean) : [];
  return [...list].sort((a, b) => {
    const aTime = new Date(a.occurredAt).getTime();
    const bTime = new Date(b.occurredAt).getTime();
    const aValid = Number.isNaN(aTime) ? Number.POSITIVE_INFINITY : aTime;
    const bValid = Number.isNaN(bTime) ? Number.POSITIVE_INFINITY : bTime;
    if (aValid !== bValid) return aValid - bValid;
    return (a.createdAt || "").localeCompare(b.createdAt || "");
  });
}

const FIELD_LABELS: Record<string, string> = {
  date: "Date",
  time: "Time",
  registration: "Registration",
  station: "Station",
  defect: "Defect",
  remarks: "Remarks",
  eta: "ETA",
  std: "STD",
  upd: "UPD",
  nxs: "NXS",
  rst: "RST",
  dly: "DLY",
  sl: "SL",
  ok: "OK",
  pln: "PLN",
  isPublic: "Visibility",
  status: "Status",
};

export function fieldLabel(field: string): string {
  if (FIELD_LABELS[field]) return FIELD_LABELS[field];
  const spaced = field.replace(/([A-Z])/g, " $1").trim();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

export function formatHistoryValue(field: string, value: unknown): string {
  if (field === "isPublic") {
    if (value === true) return "Public";
    if (value === false) return "Private";
  }
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (value === "" || value === null || value === undefined) return "Empty";
  return String(value);
}

export function describeHistoryChange(entry: RecordHistoryEntry): string {
  const label = fieldLabel(entry.field);
  const next = formatHistoryValue(entry.field, entry.newValue);
  const previous = formatHistoryValue(entry.field, entry.oldValue);
  if (entry.changeType === "create") return `Set ${label} to ${next}`;
  if (entry.changeType === "delete") return `Cleared ${label} (was ${previous})`;
  return `Changed ${label} from ${previous} to ${next}`;
}

export type RecordTimelineItem =
  | {
      kind: "note";
      id: string;
      at: string;
      who: string;
      text: string;
      entry: TimelineEntry;
    }
  | {
      kind: "change";
      id: string;
      at: string;
      who: string;
      text: string;
    };

function eventTime(value: string): number {
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? Number.POSITIVE_INFINITY : time;
}

export function looksLikeEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

/** Shows a 4-letter user code when the stored actor is an email we can match. */
export function timelineActorLabel(
  stored: string | null | undefined,
  emailToCode?: ReadonlyMap<string, string>
): string {
  const value = (stored ?? "").trim();
  if (!value) return "Unknown";
  if (!emailToCode || !looksLikeEmail(value)) return value;
  const code = emailToCode.get(value.toLowerCase())?.trim();
  if (code && !looksLikeEmail(code)) return code;
  return value;
}

/** Notes and every stored field change, oldest first. */
export function buildRecordTimeline(
  record: Pick<DefectRecord, "timeline" | "history">,
  emailToCode?: ReadonlyMap<string, string>,
  hiddenRecordFields?: unknown
): RecordTimelineItem[] {
  const notes: RecordTimelineItem[] = sortTimeline(record.timeline).map(
    (entry) => ({
      kind: "note",
      id: entry.id,
      at: entry.occurredAt,
      who: timelineActorLabel(entry.createdBy, emailToCode),
      text: entry.note,
      entry,
    })
  );
  const changes: RecordTimelineItem[] = (
    Array.isArray(record.history) ? record.history : []
  )
    .filter(
      (entry) =>
        entry &&
        entry.changedAt &&
        !isHiddenRecordField(hiddenRecordFields, entry.field)
    )
    .map((entry) => ({
      kind: "change" as const,
      id: entry.id,
      at: entry.changedAt,
      who: timelineActorLabel(entry.changedBy, emailToCode),
      text: describeHistoryChange(entry),
    }));

  return [...notes, ...changes].sort((a, b) => {
    const diff = eventTime(a.at) - eventTime(b.at);
    if (diff !== 0) return diff;
    if (a.kind !== b.kind) return a.kind === "change" ? -1 : 1;
    return a.id.localeCompare(b.id);
  });
}

function formatWhen(value: string, pattern: string): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return format(date, pattern);
}

export function buildTimelinePrintDocument(options: {
  record: DefectRecord;
  entries: TimelineEntry[];
  printedBy: string;
  hiddenRecordFields?: unknown;
  emailToCode?: ReadonlyMap<string, string>;
}): string {
  const { record, printedBy, emailToCode } = options;
  const ordered = buildRecordTimeline(
    {
      timeline: options.entries,
      history: record.history,
    },
    emailToCode,
    options.hiddenRecordFields
  );
  const showTime = isRecordFieldVisible(options.hiddenRecordFields, "time");
  const timingFields = (["eta", "std", "upd"] as const).filter((field) =>
    isRecordFieldVisible(options.hiddenRecordFields, field)
  );
  const registration = escapeHtml(record.registration || "Record");
  const entriesHtml =
    ordered.length === 0
      ? `<p class="empty">No timeline entries.</p>`
      : `<ol class="timeline">${ordered
          .map((item) => {
            const when = escapeHtml(formatWhen(item.at, "dd/MM/yyyy HH:mm"));
            const text = escapeHtml(item.text || "");
            const who = escapeHtml(item.who || "Unknown");
            const editor = escapeHtml(
              item.kind === "note" && item.entry.updatedBy
                ? timelineActorLabel(item.entry.updatedBy, emailToCode)
                : item.who || "Unknown"
            );
            const edited =
              item.kind === "note" && item.entry.updatedAt
                ? `<div class="meta">Edited by ${editor} on ${escapeHtml(formatWhen(item.entry.updatedAt, "dd/MM/yyyy HH:mm"))}</div>`
                : "";
            const label = item.kind === "change" ? "Change" : "Note";
            return `<li><div class="when">${when}</div><div class="kind">${label}</div><div class="note">${text}</div><div class="meta">By ${who}</div>${edited}</li>`;
          })
          .join("")}</ol>`;

  return `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>Timeline - ${registration}</title>
    <style>
      @page { margin: 0.5in; }
      body { font-family: Arial, sans-serif; color: #111; margin: 0; padding: 16px; }
      h1 { margin: 0; font-size: 22px; text-transform: uppercase; }
      .sub { margin: 4px 0 0; color: #444; font-size: 12px; }
      .record { background: #f3f3f3; border: 1px solid #111; padding: 12px; margin: 16px 0; }
      .record p { margin: 4px 0; }
      .timeline { list-style: none; margin: 0; padding: 0; }
      .timeline li { border-left: 3px solid #111; padding: 0 0 16px 14px; }
      .when { font-weight: bold; }
      .note { white-space: pre-wrap; margin-top: 4px; }
      .meta { color: #444; font-size: 12px; margin-top: 4px; }
      .empty { color: #444; }
    </style>
  </head>
  <body>
    <h1>Timeline — ${registration}</h1>
    <p class="sub">Printed by ${escapeHtml(printedBy || "USER")} on ${escapeHtml(format(new Date(), "dd/MM/yyyy HH:mm"))}</p>
    <div class="record">
      <p><strong>${showTime ? "Date / time" : "Date"}:</strong> ${escapeHtml(formatWhen(record.date, "dd/MM/yyyy"))}${showTime ? ` ${escapeHtml(record.time || "")}` : ""}</p>
      <p><strong>Station:</strong> ${escapeHtml(record.station || "")}</p>
      <p><strong>Defect:</strong> ${escapeHtml(record.defect || "")}</p>
      <p><strong>Remarks:</strong> ${escapeHtml(record.remarks || "")}</p>
      ${
        timingFields.length > 0
          ? `<p><strong>${timingFields.map((field) => RECORD_FIELD_LABELS[field]).join(" / ")}:</strong> ${timingFields.map((field) => escapeHtml(record[field] || "—")).join(" / ")}</p>`
          : ""
      }
    </div>
    ${entriesHtml}
  </body>
</html>`;
}

export function printHtmlDocument(html: string): boolean {
  const printWindow = window.open("", "_blank", "width=800,height=600");
  if (!printWindow) return false;

  printWindow.document.write(html);
  printWindow.document.close();
  printWindow.focus();

  window.setTimeout(() => {
    printWindow.print();
    const closeWindow = () => {
      window.setTimeout(() => {
        if (!printWindow.closed) printWindow.close();
      }, 500);
    };
    printWindow.addEventListener("afterprint", closeWindow);
  }, 400);

  return true;
}
