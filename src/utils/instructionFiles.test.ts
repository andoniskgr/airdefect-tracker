import assert from "node:assert/strict";
import { test } from "node:test";
import {
  MAX_INSTRUCTION_PDF_BYTES,
  instructionPdfDisplayName,
  instructionPdfFileName,
  instructionPdfRejectReason,
  instructionPdfRenamePlan,
} from "./instructionFiles.ts";

const pdfBytes = new TextEncoder().encode("%PDF-1.4\n");

test("instruction names keep the file title and drop the pdf extension", () => {
  assert.equal(instructionPdfFileName("C:\\Docs\\Ramp check.pdf"), "Ramp check.pdf");
  assert.equal(instructionPdfDisplayName("Ramp check.pdf"), "Ramp check");
  assert.equal(instructionPdfDisplayName("folder/MEL.PDF"), "MEL");
  assert.equal(instructionPdfDisplayName("Delay codes.pdf"), "Delay codes");
});

test("only non-empty pdf files up to 8 MB are accepted", () => {
  assert.equal(
    instructionPdfRejectReason({ name: "note.txt", size: 10 }),
    "Only PDF instruction files (.pdf) can be uploaded.",
  );
  assert.equal(instructionPdfRejectReason({ name: "blank.pdf", size: 0 }), "That instruction file is empty.");
  assert.equal(
    instructionPdfRejectReason({ name: "huge.pdf", size: MAX_INSTRUCTION_PDF_BYTES + 1 }),
    "Instruction files must be 8 MB or smaller.",
  );
  assert.equal(instructionPdfRejectReason({ name: "Ramp check.pdf", size: pdfBytes.byteLength }, pdfBytes), null);
  assert.equal(
    instructionPdfRejectReason({ name: "notes.pdf", size: 4 }, new TextEncoder().encode("text")),
    "That file is not a PDF.",
  );
});

test("renaming an instruction keeps the title and drops the pdf extension", () => {
  assert.deepEqual(instructionPdfRenamePlan("  Ramp check.pdf "), {
    name: "Ramp check",
    fileName: "Ramp check.pdf",
  });
  assert.deepEqual(instructionPdfRenamePlan("  .pdf "), { error: "Enter a name." });
  assert.equal("error" in instructionPdfRenamePlan("notes: today"), true);
});
