import assert from "node:assert/strict";
import { test } from "node:test";
import {
  describeHiddenRecordFields,
  effectiveSortKey,
  isHiddenRecordField,
  isRecordFieldVisible,
  parseHiddenRecordFields,
  withUpdatedHiddenFields,
} from "./recordFieldVisibility.ts";

test("checkboxes and time fields stay visible until an admin hides one", () => {
  assert.equal(isRecordFieldVisible(undefined, "eta"), true);
  assert.equal(isRecordFieldVisible(null, "nxs"), true);
  assert.equal(isRecordFieldVisible([], "ok"), true);
  assert.equal(isRecordFieldVisible(["eta", "nope"], "eta"), false);
  assert.equal(isRecordFieldVisible(["eta"], "std"), true);
  assert.equal(isRecordFieldVisible(["isPublic"], "isPublic"), false);
  assert.deepEqual(parseHiddenRecordFields(["upd", "not-a-field", "nxs", "upd"]), [
    "upd",
    "nxs",
  ]);
  assert.equal(isHiddenRecordField(["ok"], "ok"), true);
  assert.equal(isHiddenRecordField(["ok"], "defect"), false);
  assert.equal(
    describeHiddenRecordFields(["ok", "eta"]),
    "Hidden: ETA, OK"
  );
  assert.equal(
    describeHiddenRecordFields(undefined),
    "All checkboxes and time fields shown"
  );
});

test("clearing hidden fields removes the setting", () => {
  const updated = withUpdatedHiddenFields(
    { hiddenRecordFields: ["eta" as const] },
    []
  );
  assert.equal("hiddenRecordFields" in updated, false);

  const hidden = withUpdatedHiddenFields({}, ["time", "pln"]);
  assert.deepEqual(hidden.hiddenRecordFields, ["time", "pln"]);
});

test("a hidden column is not used as the sort key", () => {
  assert.equal(effectiveSortKey("time", undefined), "time");
  assert.equal(effectiveSortKey("eta", ["eta"]), "registration");
  assert.equal(effectiveSortKey("defect", ["eta"]), "defect");
});
