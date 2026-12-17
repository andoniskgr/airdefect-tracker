const PDF_EXTENSION = /\.pdf$/i;
const PDF_HEADER = "%PDF";

export const MAX_INSTRUCTION_PDF_BYTES = 8 * 1024 * 1024;

export function instructionPdfFileName(name: string): string {
  return name.replace(/^.*[/\\]/, "").replace(/[\r\n"]/g, "").trim();
}

export function instructionPdfDisplayName(fileName: string): string {
  const base = instructionPdfFileName(fileName).replace(PDF_EXTENSION, "").trim();
  return base || instructionPdfFileName(fileName);
}

function hasPdfHeader(bytes: Uint8Array): boolean {
  const limit = Math.min(bytes.byteLength, 1024);
  const header = PDF_HEADER.split("").map((char) => char.charCodeAt(0));
  for (let offset = 0; offset <= limit - header.length; offset += 1) {
    if (header.every((byte, index) => bytes[offset + index] === byte)) {
      return true;
    }
  }
  return false;
}

export function instructionPdfRejectReason(
  file: { name: string; size: number },
  bytes?: Uint8Array,
): string | null {
  const fileName = instructionPdfFileName(file.name);
  if (!PDF_EXTENSION.test(fileName)) {
    return "Only PDF instruction files (.pdf) can be uploaded.";
  }
  if (instructionPdfDisplayName(fileName).length >= 240) {
    return "That instruction file name is too long.";
  }
  if (file.size <= 0) {
    return "That instruction file is empty.";
  }
  if (file.size > MAX_INSTRUCTION_PDF_BYTES) {
    return "Instruction files must be 8 MB or smaller.";
  }
  if (bytes && !hasPdfHeader(bytes)) {
    return "That file is not a PDF.";
  }
  return null;
}
