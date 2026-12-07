import { format } from "date-fns";
import {
  DefectRecord,
  TimelineEntry,
} from "../components/defect-records/DefectRecord.types";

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
}): string {
  const { record, printedBy } = options;
  const ordered = sortTimeline(options.entries);
  const registration = escapeHtml(record.registration || "Record");
  const entriesHtml =
    ordered.length === 0
      ? `<p class="empty">No timeline entries.</p>`
      : `<ol class="timeline">${ordered
          .map((entry) => {
            const when = escapeHtml(
              formatWhen(entry.occurredAt, "dd/MM/yyyy HH:mm")
            );
            const note = escapeHtml(entry.note || "");
            const author = escapeHtml(entry.createdBy || "Unknown");
            const edited = entry.updatedAt
              ? `<div class="meta">Edited by ${escapeHtml(entry.updatedBy || author)} on ${escapeHtml(formatWhen(entry.updatedAt, "dd/MM/yyyy HH:mm"))}</div>`
              : "";
            return `<li><div class="when">${when}</div><div class="note">${note}</div><div class="meta">${author}</div>${edited}</li>`;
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
      <p><strong>Date / time:</strong> ${escapeHtml(formatWhen(record.date, "dd/MM/yyyy"))} ${escapeHtml(record.time || "")}</p>
      <p><strong>Station:</strong> ${escapeHtml(record.station || "")}</p>
      <p><strong>Defect:</strong> ${escapeHtml(record.defect || "")}</p>
      <p><strong>Remarks:</strong> ${escapeHtml(record.remarks || "")}</p>
      <p><strong>ETA / STD / UPD:</strong> ${escapeHtml(record.eta || "—")} / ${escapeHtml(record.std || "—")} / ${escapeHtml(record.upd || "—")}</p>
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
