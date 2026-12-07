import assert from "node:assert/strict";
import test from "node:test";
import { DefectRecord, TimelineEntry } from "../components/defect-records/DefectRecord.types";
import {
  buildTimelinePrintDocument,
  parseTimelineDate,
  sortTimeline,
  toDatetimeLocalValue,
} from "./timeline.ts";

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

test("datetime-local values round-trip through an ISO timestamp", () => {
  const iso = parseTimelineDate("2026-12-07T14:30");
  assert.ok(iso);
  assert.equal(toDatetimeLocalValue(iso as string), "2026-12-07T14:30");
  assert.equal(parseTimelineDate(""), null);
  assert.equal(parseTimelineDate("not-a-date"), null);
});
