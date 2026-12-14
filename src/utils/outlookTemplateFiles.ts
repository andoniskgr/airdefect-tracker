const OFT_EXTENSION = /\.oft$/i;
export const MAX_OUTLOOK_TEMPLATE_BYTES = 8 * 1024 * 1024;

export function outlookTemplateFileName(name: string): string {
  return name.replace(/^.*[/\\]/, "").replace(/[\r\n"]/g, "").trim();
}

export function outlookTemplateDisplayName(fileName: string): string {
  const base = outlookTemplateFileName(fileName).replace(OFT_EXTENSION, "").trim();
  return base || outlookTemplateFileName(fileName);
}

export function outlookTemplateStoragePath(id: string): string {
  return `outlook-templates/${id}.oft`;
}

export function outlookTemplateRejectReason(file: { name: string; size: number }): string | null {
  const fileName = outlookTemplateFileName(file.name);
  if (!OFT_EXTENSION.test(fileName)) {
    return "Only Outlook template files (.oft) can be uploaded.";
  }
  if (outlookTemplateDisplayName(fileName).length >= 240) {
    return "That template file name is too long.";
  }
  if (file.size <= 0) {
    return "That template file is empty.";
  }
  if (file.size > MAX_OUTLOOK_TEMPLATE_BYTES) {
    return "Template files must be 8 MB or smaller.";
  }
  return null;
}
