import assert from "node:assert/strict";
import { test } from "node:test";
import {
  MAX_OUTLOOK_TEMPLATE_BYTES,
  base64ToBytes,
  bytesToBase64,
  joinTemplateChunks,
  outlookTemplateDisplayName,
  outlookTemplateFileName,
  outlookTemplateRejectReason,
  outlookTemplateRenamePlan,
  splitTemplateBytes,
} from "./outlookTemplateFiles.ts";

test("template names keep the file title and drop the oft extension", () => {
  assert.equal(outlookTemplateFileName("C:\\Mail\\Delay notice.oft"), "Delay notice.oft");
  assert.equal(outlookTemplateDisplayName("Delay notice.oft"), "Delay notice");
  assert.equal(outlookTemplateDisplayName("folder/Crew.OFT"), "Crew");
  assert.equal(outlookTemplateDisplayName("DD LIST.oft"), "DD LIST");
});

test("template bytes survive base64 chunks", () => {
  const bytes = Uint8Array.from([0, 1, 255, 10, 65, 0, 200]);
  const parts = splitTemplateBytes(bytes, 4);
  assert.equal(parts.length, 2);
  const restored = joinTemplateChunks(parts.map((part) => base64ToBytes(bytesToBase64(part))));
  assert.deepEqual([...restored], [...bytes]);
});

test("only non-empty oft files up to 8 MB are accepted", () => {
  assert.equal(outlookTemplateRejectReason({ name: "note.txt", size: 10 }), "Only Outlook template files (.oft) can be uploaded.");
  assert.equal(outlookTemplateRejectReason({ name: "blank.oft", size: 0 }), "That template file is empty.");
  assert.equal(
    outlookTemplateRejectReason({ name: "huge.oft", size: MAX_OUTLOOK_TEMPLATE_BYTES + 1 }),
    "Template files must be 8 MB or smaller.",
  );
  assert.equal(outlookTemplateRejectReason({ name: "Delay notice.oft", size: 1200 }), null);
});

test("renaming an email keeps the title and drops the oft extension", () => {
  assert.deepEqual(outlookTemplateRenamePlan("  Delay notice.oft  "), {
    name: "Delay notice",
    fileName: "Delay notice.oft",
  });
  assert.deepEqual(outlookTemplateRenamePlan("   "), { error: "Enter a name." });
  assert.equal("error" in outlookTemplateRenamePlan("bad/name"), true);
});
