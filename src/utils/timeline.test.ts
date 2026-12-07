import assert from "node:assert/strict";
import test from "node:test";
import { DefectRecord, TimelineEntry } from "../components/defect-records/DefectRecord.types";
import {
  buildRecordTimeline,
  buildTimelinePrintDocument,
  describeHistoryChange,
  parseTimelineDate,
  sortTimeline,
  timelineActorLabel,
  toDatetimeLocalValue,
} from "./timeline.ts";
import { RecordHistoryEntry } from "../components/defect-records/DefectRecord.types";

const record: DefectRecord = {
  id: "rec-1",
  date: "2026-12-07",
  time: "14:30",
  registration: "SX-ABC",
  station: "ATH",
  defect: "HYD LEAK",
  remarks: "MONITOR",
  eta: "16:00",
  std: "18:00",
  upd: "",
  nxs: false,
  rst: false,
  dly: false,
  sl: false,
  ok: false,
  pln: false,
  isPublic: true,
};

test("sortTimeline orders events from oldest to newest", () => {
  const entries: TimelineEntry[] = [
    {
      id: "b",
      occurredAt: "2026-12-07T16:00:00.000Z",
      note: "later",
      createdBy: "AAAA",
      createdAt: "2026-12-07T16:00:00.000Z",
    },
    {
      id: "a",
      occurredAt: "2026-12-07T12:00:00.000Z",
      note: "earlier",
      createdBy: "AAAA",
      createdAt: "2026-12-07T12:00:00.000Z",
    },
  ];

  const sorted = sortTimeline(entries);
  assert.deepEqual(
    sorted.map((entry) => entry.id),
    ["a", "b"]
  );
});

test("buildTimelinePrintDocument escapes notes and keeps chronological order", () => {
  const html = buildTimelinePrintDocument({
    record,
    printedBy: "ABCD",
    entries: [
      {
        id: "b",
        occurredAt: "2026-12-07T16:00:00.000Z",
        note: "<script>alert(1)</script>",
        createdBy: "BBBB",
        createdAt: "2026-12-07T16:00:00.000Z",
      },
      {
        id: "a",
        occurredAt: "2026-12-07T12:00:00.000Z",
        note: "Called maintenance",
        createdBy: "AAAA",
        createdAt: "2026-12-07T12:00:00.000Z",
      },
    ],
  });

  assert.equal(html.includes("<script>"), false);
  assert.match(html, /&lt;script&gt;/);
  assert.ok(html.indexOf("Called maintenance") < html.indexOf("&lt;script&gt;"));
  assert.match(html, /SX-ABC/);
  assert.match(html, /Printed by ABCD/);
});

test("timeline includes each record change with what changed and who", () => {
  const history: RecordHistoryEntry[] = [
    {
      id: "h-remarks",
      recordId: "rec-1",
      field: "remarks",
      oldValue: "MONITOR",
      newValue: "CLEARED",
      changedBy: "ABCD",
      changedAt: "2026-12-07T15:00:00.000Z",
      changeType: "update",
    },
    {
      id: "h-ok",
      recordId: "rec-1",
      field: "ok",
      oldValue: false,
      newValue: true,
      changedBy: "WXYZ",
      changedAt: "2026-12-07T11:00:00.000Z",
      changeType: "update",
    },
  ];
  const withHistory: DefectRecord = {
    ...record,
    history,
    timeline: [
      {
        id: "note-1",
        occurredAt: "2026-12-07T13:00:00.000Z",
        note: "Called maintenance",
        createdBy: "AAAA",
        createdAt: "2026-12-07T13:00:00.000Z",
      },
    ],
  };

  const items = buildRecordTimeline(withHistory);
  assert.deepEqual(
    items.map((item) => item.id),
    ["h-ok", "note-1", "h-remarks"]
  );
  assert.equal(
    describeHistoryChange(history[0]),
    "Changed Remarks from MONITOR to CLEARED"
  );
  assert.equal(items[0].text, "Changed OK from No to Yes");
  assert.equal(items[0].who, "WXYZ");

  const html = buildTimelinePrintDocument({
    record: withHistory,
    printedBy: "ABCD",
    entries: withHistory.timeline || [],
  });
  assert.match(html, /Changed OK from No to Yes/);
  assert.match(html, /By WXYZ/);
  assert.match(html, /Changed Remarks from MONITOR to CLEARED/);
  assert.match(html, /By ABCD/);
  assert.ok(
    html.indexOf("Changed OK from No to Yes") <
      html.indexOf("Called maintenance")
  );
  assert.ok(
    html.indexOf("Called maintenance") <
      html.indexOf("Changed Remarks from MONITOR to CLEARED")
  );
});

test("timeline shows a 4-letter code instead of an email", () => {
  const emailToCode = new Map([
    ["tech@example.com", "TECH"],
    ["lead@example.com", "LEAD"],
  ]);
  assert.equal(timelineActorLabel("TECH", emailToCode), "TECH");
  assert.equal(timelineActorLabel("tech@example.com", emailToCode), "TECH");
  assert.equal(timelineActorLabel("  ", emailToCode), "Unknown");

  const history: RecordHistoryEntry[] = [
    {
      id: "h-email",
      recordId: "rec-1",
      field: "ok",
      oldValue: false,
      newValue: true,
      changedBy: "tech@example.com",
      changedAt: "2026-12-07T11:00:00.000Z",
      changeType: "update",
    },
  ];
  const withEmail: DefectRecord = {
    ...record,
    history,
    timeline: [
      {
        id: "note-email",
        occurredAt: "2026-12-07T13:00:00.000Z",
        note: "Called maintenance",
        createdBy: "lead@example.com",
        createdAt: "2026-12-07T13:00:00.000Z",
        updatedBy: "tech@example.com",
        updatedAt: "2026-12-07T14:00:00.000Z",
      },
    ],
  };

  const items = buildRecordTimeline(withEmail, emailToCode);
  assert.equal(items[0].who, "TECH");
  assert.equal(items[1].who, "LEAD");

  const html = buildTimelinePrintDocument({
    record: withEmail,
    entries: withEmail.timeline || [],
    printedBy: "LEAD",
    emailToCode,
  });
  assert.match(html, /By TECH/);
  assert.match(html, /By LEAD/);
  assert.match(html, /Edited by TECH/);
  assert.equal(html.includes("tech@example.com"), false);
  assert.equal(html.includes("lead@example.com"), false);
});

test("hidden checkboxes and time fields stay out of the timeline", () => {
  const history: RecordHistoryEntry[] = [
    {
      id: "h-ok",
      recordId: "rec-1",
      field: "ok",
      oldValue: false,
      newValue: true,
      changedBy: "WXYZ",
      changedAt: "2026-12-07T11:00:00.000Z",
      changeType: "update",
    },
    {
      id: "h-remarks",
      recordId: "rec-1",
      field: "remarks",
      oldValue: "MONITOR",
      newValue: "CLEARED",
      changedBy: "ABCD",
      changedAt: "2026-12-07T15:00:00.000Z",
      changeType: "update",
    },
  ];
  const withHistory: DefectRecord = { ...record, history };
  const items = buildRecordTimeline(
    withHistory,
    undefined,
    ["ok", "eta", "std", "upd", "time"]
  );
  assert.deepEqual(
    items.map((item) => item.id),
    ["h-remarks"]
  );

  const html = buildTimelinePrintDocument({
    record: withHistory,
    printedBy: "ABCD",
    entries: [],
    hiddenRecordFields: ["ok", "eta", "std", "upd", "time"],
  });
  assert.equal(html.includes("Changed OK"), false);
  assert.equal(html.includes("ETA"), false);
  assert.match(html, /<strong>Date:<\/strong>/);
  assert.match(html, /Changed Remarks from MONITOR to CLEARED/);
});

test("datetime-local values round-trip through an ISO timestamp", () => {
  const iso = parseTimelineDate("2026-12-07T14:30");
  assert.ok(iso);
  assert.equal(toDatetimeLocalValue(iso as string), "2026-12-07T14:30");
  assert.equal(parseTimelineDate(""), null);
  assert.equal(parseTimelineDate("not-a-date"), null);
});
