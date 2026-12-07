import assert from "node:assert/strict";
import { test } from "node:test";
import type { DefectRecord } from "../components/defect-records/DefectRecord.types.ts";
import {
  DEFAULT_FILTER_BUTTONS,
  buttonsForUser,
  buildFilterRole,
  describeRecordActions,
  describeUserFilterAccess,
  isRecordActionVisible,
  matchesFilterButton,
  moveFilterButton,
  parseFilterButtonCatalog,
  pickActiveButtonId,
  recordPassesFilters,
  removeFilterButton,
  upsertFilterButton,
  validateFilterButtonDraft,
  withUpdatedButtonAccess,
} from "./filterButtonLogic.ts";

const record = (fields: Partial<DefectRecord>): DefectRecord =>
  ({
    id: "1",
    date: "2026-01-01",
    time: "10:00",
    registration: "SX-ABC",
    station: "ATH",
    defect: "Leak",
    remarks: "",
    eta: "",
    std: "",
    upd: "",
    nxs: false,
    rst: false,
    dly: false,
    sl: false,
    ok: false,
    pln: false,
    isPublic: false,
    ...fields,
  }) as DefectRecord;

const byId = (id: string) => {
  const button = DEFAULT_FILTER_BUTTONS.find((item) => item.id === id);
  if (!button) throw new Error(`missing ${id}`);
  return button;
};

test("pending matches the previous not-solved rule", () => {
  const pending = byId("pending");
  const legacy = (sl: boolean, ok: boolean) =>
    (sl === true && ok === false) || (sl === false && ok === false);
  for (const sl of [true, false]) {
    for (const ok of [true, false]) {
      const item = record({ sl, ok });
      assert.equal(matchesFilterButton(item, pending), legacy(sl, ok));
    }
  }
});

test("default status and visibility buttons keep the old record sets", () => {
  const rows = [
    record({ ok: false, sl: true, pln: false, nxs: true, isPublic: true }),
    record({ ok: true, sl: false, pln: true, nxs: false, isPublic: false }),
    record({ ok: false, sl: false, pln: false, nxs: false, isPublic: false }),
  ];
  assert.equal(rows.filter((row) => matchesFilterButton(row, byId("all"))).length, 3);
  assert.equal(
    rows.filter((row) => matchesFilterButton(row, byId("pending"))).length,
    2
  );
  assert.equal(
    rows.filter((row) => matchesFilterButton(row, byId("solved"))).length,
    1
  );
  assert.equal(rows.filter((row) => matchesFilterButton(row, byId("pln"))).length, 1);
  assert.equal(rows.filter((row) => matchesFilterButton(row, byId("nxs"))).length, 1);
  assert.equal(
    rows.filter((row) => matchesFilterButton(row, byId("vis-public"))).length,
    1
  );
  assert.equal(
    rows.filter((row) => matchesFilterButton(row, byId("vis-private"))).length,
    2
  );
  assert.equal(
    rows.filter((row) =>
      recordPassesFilters(row, byId("pending"), byId("vis-public"))
    ).length,
    1
  );
});

test("a checked or unchecked flag is its own role", () => {
  const rstOn = {
    id: "rst",
    label: "RST",
    group: "status" as const,
    role: buildFilterRole("status", "flag-on", "rst")!,
    order: 0,
  };
  const rstOff = { ...rstOn, role: buildFilterRole("status", "flag-off", "rst")! };
  assert.equal(matchesFilterButton(record({ rst: true }), rstOn), true);
  assert.equal(matchesFilterButton(record({ rst: false }), rstOn), false);
  assert.equal(matchesFilterButton(record({ rst: false }), rstOff), true);
});

test("missing access means every button, and a list is per user", () => {
  assert.equal(buttonsForUser(DEFAULT_FILTER_BUTTONS, null).length, 8);
  assert.equal(buttonsForUser(DEFAULT_FILTER_BUTTONS, undefined).length, 8);
  const limited = buttonsForUser(DEFAULT_FILTER_BUTTONS, ["pending", "vis-private"]);
  assert.deepEqual(
    limited.map((button) => button.id),
    ["pending", "vis-private"]
  );
  assert.equal(buttonsForUser(DEFAULT_FILTER_BUTTONS, []).length, 0);
  assert.equal(
    describeUserFilterAccess(["pending", "solved"], DEFAULT_FILTER_BUTTONS),
    "PENDING, SOLVED"
  );
  assert.equal(describeUserFilterAccess(null, DEFAULT_FILTER_BUTTONS), "All buttons");
});

test("the active button stays put, otherwise falls back to All or Both", () => {
  const status = DEFAULT_FILTER_BUTTONS.filter((button) => button.group === "status");
  assert.equal(pickActiveButtonId("pln", status, "all"), "pln");
  assert.equal(pickActiveButtonId("missing", status, "all"), "all");
  const withoutAll = status.filter((button) => button.id !== "all");
  assert.equal(pickActiveButtonId(null, withoutAll), "pending");
});

test("create, rename, reorder, and remove keep a stable catalog", () => {
  const created = upsertFilterButton(DEFAULT_FILTER_BUTTONS, {
    id: "rst",
    label: "RST",
    group: "status",
    role: { kind: "flag", field: "rst", value: true },
    order: 99,
  });
  assert.equal(created.filter((button) => button.group === "status").at(-1)?.id, "rst");
  assert.equal(
    validateFilterButtonDraft(created, {
      label: "rst",
      group: "status",
      role: { kind: "all" },
    }),
    "A button in this group already uses that name."
  );
  const moved = moveFilterButton(created, "rst", -1);
  const status = moved.filter((button) => button.group === "status");
  assert.equal(status.at(-1)?.id, "nxs");
  assert.equal(status.at(-2)?.id, "rst");
  const removed = removeFilterButton(moved, "rst");
  assert.equal(removed.some((button) => button.id === "rst"), false);
  assert.deepEqual(
    removed.filter((button) => button.group === "status").map((button) => button.order),
    [0, 1, 2, 3, 4]
  );
});

test("a saved catalog drops broken buttons and keeps an explicit empty list", () => {
  const parsed = parseFilterButtonCatalog({
    buttons: [
      { id: "all", label: " Everything ", group: "status", role: { kind: "all" }, order: 3 },
      { id: "bad", label: "Bad", group: "status", role: { kind: "nope" } },
      { id: "dly", label: "DLY", group: "status", role: { kind: "flag", field: "dly", value: true }, order: 0 },
    ],
  });
  assert.equal(parsed.recognized, true);
  assert.deepEqual(
    parsed.buttons.map((button) => button.label),
    ["DLY", "Everything"]
  );
  const empty = parseFilterButtonCatalog({ buttons: [] });
  assert.equal(empty.recognized, true);
  assert.equal(empty.buttons.length, 0);
  const corrupt = parseFilterButtonCatalog({ buttons: [{ id: "x" }] });
  assert.equal(corrupt.recognized, false);
  assert.equal(corrupt.buttons.length, DEFAULT_FILTER_BUTTONS.length);
});

test("excel and print stay visible until an admin hides one", () => {
  assert.equal(isRecordActionVisible(undefined, "excel"), true);
  assert.equal(isRecordActionVisible(undefined, "print"), true);
  assert.equal(isRecordActionVisible(["excel"], "excel"), false);
  assert.equal(isRecordActionVisible(["excel"], "print"), true);
  assert.equal(isRecordActionVisible(["print", "other"], "print"), false);
  assert.equal(isRecordActionVisible(["excel", "print"], "excel"), false);
  assert.equal(describeRecordActions(["print"]), "Excel only");
  assert.equal(describeRecordActions(["excel", "print"]), "Excel and Print hidden");

  const updated = withUpdatedButtonAccess(
    {
      id: "u",
      allowedFilterButtonIds: ["pending"],
      hiddenRecordActions: ["excel"],
    },
    null,
    []
  );
  assert.equal("allowedFilterButtonIds" in updated, false);
  assert.equal("hiddenRecordActions" in updated, false);
});
