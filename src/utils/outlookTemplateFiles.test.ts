import assert from "node:assert/strict";
import { test } from "node:test";
import {
  MAX_OUTLOOK_TEMPLATE_BYTES,
  outlookTemplateDisplayName,
  outlookTemplateFileName,
  outlookTemplateRejectReason,
  outlookTemplateStoragePath,
} from "./outlookTemplateFiles.ts";

test("template names keep the file title and drop the oft extension", () => {
  assert.equal(outlookTemplateFileName("C:\\Mail\\Delay notice.oft"), "Delay notice.oft");
  assert.equal(outlookTemplateDisplayName("Delay notice.oft"), "Delay notice");
  assert.equal(outlookTemplateDisplayName("folder/Crew.OFT"), "Crew");
  assert.equal(outlookTemplateStoragePath("abc123"), "outlook-templates/abc123.oft");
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
