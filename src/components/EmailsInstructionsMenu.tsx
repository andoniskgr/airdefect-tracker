import { useEffect, useRef, useState, type ComponentType } from "react";
import { BookOpen, ChevronDown, Files, Mail, Pencil, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import {
  deleteInstructionPdf,
  openInstructionPdf,
  renameInstructionPdf,
  subscribeInstructionPdfs,
  uploadInstructionPdf,
  type InstructionPdf,
} from "@/utils/instructionPdfs";
import {
  deleteOutlookTemplate,
  downloadOutlookTemplate,
  openOutlookTemplate,
  renameOutlookTemplate,
  subscribeOutlookTemplates,
  uploadOutlookTemplate,
  type OutlookTemplate,
} from "@/utils/outlookTemplates";

type EmailsInstructionsMenuProps = {
  variant?: "nav" | "mobile";
};

type NamedFile = {
  id: string;
  name: string;
};

type PendingDelete =
  | { kind: "email"; item: OutlookTemplate }
  | { kind: "instruction"; item: InstructionPdf };

function passedThrough(message: string): boolean {
  return (
    message.startsWith("Only Outlook") ||
    message.startsWith("Only PDF") ||
    message.startsWith("Only an administrator") ||
    message.startsWith("That template") ||
    message.startsWith("That instruction") ||
    message.startsWith("That file") ||
    message.startsWith("Template files") ||
    message.startsWith("Instruction files") ||
    message.startsWith("Enter a name") ||
    message.startsWith("That name") ||
    message.startsWith("An email") ||
    message.startsWith("An instruction")
  );
}

function uploadErrorMessage(error: unknown, fileName: string): string {
  if (error instanceof Error && passedThrough(error.message)) {
    return error.message;
  }
  const code = typeof error === "object" && error && "code" in error ? String(error.code) : "";
  if (code.includes("permission") || code.includes("unauthorized")) {
    return `Could not upload ${fileName}. Sign in and try again.`;
  }
  return `Could not upload ${fileName}.`;
}

function FileRows({
  items,
  icon: Icon,
  isAdmin,
  onOpen,
  onRename,
  onDelete,
}: {
  items: NamedFile[];
  icon: ComponentType<{ className?: string }>;
  isAdmin: boolean;
  onOpen: (item: NamedFile) => void;
  onRename: (item: NamedFile) => void;
  onDelete: (item: NamedFile) => void;
}) {
  return (
    <>
      {items.map((item) => (
        <div key={item.id} className="flex items-start gap-1 rounded-sm pr-1 hover:bg-accent">
          <button
            type="button"
            title={item.name}
            className="flex min-w-0 flex-1 items-start gap-2 px-2 py-1.5 text-left text-sm outline-none"
            onClick={() => onOpen(item)}
          >
            <Icon className="mt-0.5 h-4 w-4 shrink-0" />
            <span className="whitespace-normal break-words">{item.name}</span>
          </button>
          {isAdmin ? (
            <div className="flex shrink-0">
              <button
                type="button"
                aria-label={`Rename ${item.name}`}
                title={`Rename ${item.name}`}
                className="rounded p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                onClick={() => onRename(item)}
              >
                <Pencil className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label={`Delete ${item.name}`}
                title={`Delete ${item.name}`}
                className="rounded p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                onClick={() => onDelete(item)}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ) : null}
        </div>
      ))}
    </>
  );
}

const EmailsInstructionsMenu = ({ variant = "nav" }: EmailsInstructionsMenuProps) => {
  const { currentUser, userData } = useAuth();
  const emailInputRef = useRef<HTMLInputElement>(null);
  const instructionInputRef = useRef<HTMLInputElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [templates, setTemplates] = useState<OutlookTemplate[]>([]);
  const [instructions, setInstructions] = useState<InstructionPdf[]>([]);
  const [emailsLoading, setEmailsLoading] = useState(true);
  const [instructionsLoading, setInstructionsLoading] = useState(true);
  const [emailsUnavailable, setEmailsUnavailable] = useState(false);
  const [instructionsUnavailable, setInstructionsUnavailable] = useState(false);
  const [uploadingEmails, setUploadingEmails] = useState(false);
  const [uploadingInstructions, setUploadingInstructions] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [pendingRename, setPendingRename] = useState<PendingDelete | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [renaming, setRenaming] = useState(false);

  useEffect(() => {
    if (!currentUser) {
      setTemplates([]);
      setInstructions([]);
      setEmailsLoading(false);
      setInstructionsLoading(false);
      return;
    }
    setEmailsLoading(true);
    setInstructionsLoading(true);
    const unsubscribeEmails = subscribeOutlookTemplates(
      (next) => {
        setTemplates(next);
        setEmailsLoading(false);
        setEmailsUnavailable(false);
      },
      () => {
        setEmailsLoading(false);
        setEmailsUnavailable(true);
      },
    );
    const unsubscribeInstructions = subscribeInstructionPdfs(
      (next) => {
        setInstructions(next);
        setInstructionsLoading(false);
        setInstructionsUnavailable(false);
      },
      () => {
        setInstructionsLoading(false);
        setInstructionsUnavailable(true);
      },
    );
    return () => {
      unsubscribeEmails();
      unsubscribeInstructions();
    };
  }, [currentUser]);

  if (!currentUser) {
    return null;
  }

  const isAdmin = userData?.role === "admin";
  const actor = {
    uid: currentUser.uid,
    label: userData?.userCode || currentUser.email || "User",
  };

  const closeMenu = () => setMenuOpen(false);

  const handleOpenEmail = async (template: OutlookTemplate) => {
    try {
      const result = await openOutlookTemplate(template);
      if (result.mode === "download") {
        toast.success(`Downloaded ${template.name}. Open it to start the message in Outlook.`);
        return;
      }
      toast.success(
        result.hasAttachments
          ? `Opening ${template.name} in Outlook. Download the template if pictures or files are missing.`
          : `Opening ${template.name} in Outlook.`,
        result.hasAttachments
          ? {
              action: {
                label: "Download",
                onClick: () => {
                  void downloadOutlookTemplate(template).catch(() => {
                    toast.error(`Could not download ${template.name}.`);
                  });
                },
              },
            }
          : undefined,
      );
    } catch {
      toast.error(`Could not open ${template.name}.`);
    }
  };

  const handleOpenInstruction = async (instruction: InstructionPdf) => {
    try {
      await openInstructionPdf(instruction);
      toast.success(`Opening ${instruction.name}.`);
    } catch {
      toast.error(`Could not open ${instruction.name}.`);
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) {
      return;
    }
    const target = pendingDelete;
    setDeleting(true);
    try {
      if (target.kind === "email") {
        await deleteOutlookTemplate(target.item);
      } else {
        await deleteInstructionPdf(target.item);
      }
      toast.success(`Removed ${target.item.name}.`);
      setPendingDelete(null);
    } catch {
      toast.error(`Could not remove ${target.item.name}.`);
    } finally {
      setDeleting(false);
    }
  };

  const handleEmailFiles = async (files: FileList | null) => {
    if (!files?.length) {
      return;
    }
    setUploadingEmails(true);
    let uploaded = 0;
    for (const file of Array.from(files)) {
      try {
        await uploadOutlookTemplate(file, actor);
        uploaded += 1;
      } catch (error) {
        toast.error(uploadErrorMessage(error, file.name));
      }
    }
    if (uploaded === 1) {
      toast.success("Email uploaded.");
    } else if (uploaded > 1) {
      toast.success(`Uploaded ${uploaded} emails.`);
    }
    setUploadingEmails(false);
    if (emailInputRef.current) {
      emailInputRef.current.value = "";
    }
  };

  const handleInstructionFiles = async (files: FileList | null) => {
    if (!files?.length) {
      return;
    }
    setUploadingInstructions(true);
    let uploaded = 0;
    for (const file of Array.from(files)) {
      try {
        await uploadInstructionPdf(file, actor);
        uploaded += 1;
      } catch (error) {
        toast.error(uploadErrorMessage(error, file.name));
      }
    }
    if (uploaded === 1) {
      toast.success("Instruction uploaded.");
    } else if (uploaded > 1) {
      toast.success(`Uploaded ${uploaded} instructions.`);
    }
    setUploadingInstructions(false);
    if (instructionInputRef.current) {
      instructionInputRef.current.value = "";
    }
  };

  const beginRename = (target: PendingDelete) => {
    closeMenu();
    setRenameValue(target.item.name);
    setPendingRename(target);
  };

  const confirmRename = async () => {
    if (!pendingRename) {
      return;
    }
    const target = pendingRename;
    setRenaming(true);
    try {
      const renamed =
        target.kind === "email"
          ? await renameOutlookTemplate(target.item, renameValue)
          : await renameInstructionPdf(target.item, renameValue);
      toast.success(`Renamed to ${renamed.name}.`);
      setPendingRename(null);
    } catch (error) {
      const message = error instanceof Error && passedThrough(error.message) ? error.message : "";
      toast.error(message || `Could not rename ${target.item.name}.`);
    } finally {
      setRenaming(false);
    }
  };

  const deleteDescription =
    pendingDelete?.kind === "email"
      ? "This removes only this email. The other emails stay in the list."
      : "This removes only this instruction. The other instructions stay in the list.";

  return (
    <>
      <input
        ref={emailInputRef}
        type="file"
        accept=".oft,application/vnd.ms-outlook"
        multiple
        className="hidden"
        onChange={(event) => {
          void handleEmailFiles(event.target.files);
        }}
      />
      <input
        ref={instructionInputRef}
        type="file"
        accept=".pdf,application/pdf"
        multiple
        className="hidden"
        onChange={(event) => {
          void handleInstructionFiles(event.target.files);
        }}
      />
      <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
        <DropdownMenuTrigger
          className={cn(
            "flex items-center text-blue-600 outline-none transition-colors hover:text-blue-800",
            variant === "mobile" ? "w-full gap-3 py-2 text-base" : "gap-2",
          )}
        >
          <Files className={variant === "mobile" ? "h-5 w-5" : "h-4 w-4"} />
          <span>Files</span>
          <ChevronDown className="h-3.5 w-3.5" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="z-[60] w-52">
          <DropdownMenuSub>
            <DropdownMenuSubTrigger className="gap-2">
              <Mail className="h-4 w-4" />
              Emails
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="z-[70] max-h-80 w-96 max-w-[calc(100vw-1.5rem)] overflow-y-auto overflow-x-hidden">
              <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
                Opens a new message in Outlook
              </DropdownMenuLabel>
              {emailsLoading ? <DropdownMenuItem disabled>Loading emails…</DropdownMenuItem> : null}
              {emailsUnavailable ? <DropdownMenuItem disabled>Emails are unavailable.</DropdownMenuItem> : null}
              {!emailsLoading && !emailsUnavailable && templates.length === 0 ? (
                <DropdownMenuItem disabled>No emails yet</DropdownMenuItem>
              ) : null}
              <FileRows
                items={templates}
                icon={Mail}
                isAdmin={isAdmin}
                onOpen={(item) => {
                  const template = templates.find((entry) => entry.id === item.id);
                  if (!template) {
                    return;
                  }
                  closeMenu();
                  void handleOpenEmail(template);
                }}
                onRename={(item) => {
                  const template = templates.find((entry) => entry.id === item.id);
                  if (!template) {
                    return;
                  }
                  beginRename({ kind: "email", item: template });
                }}
                onDelete={(item) => {
                  const template = templates.find((entry) => entry.id === item.id);
                  if (!template) {
                    return;
                  }
                  closeMenu();
                  setPendingDelete({ kind: "email", item: template });
                }}
              />
              {isAdmin ? (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    disabled={uploadingEmails}
                    onSelect={(event) => {
                      event.preventDefault();
                      emailInputRef.current?.click();
                    }}
                  >
                    <Upload className="mr-2 h-4 w-4" />
                    {uploadingEmails ? "Uploading…" : "Upload email"}
                  </DropdownMenuItem>
                </>
              ) : null}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger className="gap-2">
              <BookOpen className="h-4 w-4" />
              Instructions
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="z-[70] max-h-80 w-96 max-w-[calc(100vw-1.5rem)] overflow-y-auto overflow-x-hidden">
              <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
                Opens the instruction PDF
              </DropdownMenuLabel>
              {instructionsLoading ? <DropdownMenuItem disabled>Loading instructions…</DropdownMenuItem> : null}
              {instructionsUnavailable ? (
                <DropdownMenuItem disabled>Instructions are unavailable.</DropdownMenuItem>
              ) : null}
              {!instructionsLoading && !instructionsUnavailable && instructions.length === 0 ? (
                <DropdownMenuItem disabled>No instructions yet</DropdownMenuItem>
              ) : null}
              <FileRows
                items={instructions}
                icon={BookOpen}
                isAdmin={isAdmin}
                onOpen={(item) => {
                  const instruction = instructions.find((entry) => entry.id === item.id);
                  if (!instruction) {
                    return;
                  }
                  closeMenu();
                  void handleOpenInstruction(instruction);
                }}
                onRename={(item) => {
                  const instruction = instructions.find((entry) => entry.id === item.id);
                  if (!instruction) {
                    return;
                  }
                  beginRename({ kind: "instruction", item: instruction });
                }}
                onDelete={(item) => {
                  const instruction = instructions.find((entry) => entry.id === item.id);
                  if (!instruction) {
                    return;
                  }
                  closeMenu();
                  setPendingDelete({ kind: "instruction", item: instruction });
                }}
              />
              {isAdmin ? (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    disabled={uploadingInstructions}
                    onSelect={(event) => {
                      event.preventDefault();
                      instructionInputRef.current?.click();
                    }}
                  >
                    <Upload className="mr-2 h-4 w-4" />
                    {uploadingInstructions ? "Uploading…" : "Upload instruction"}
                  </DropdownMenuItem>
                </>
              ) : null}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        </DropdownMenuContent>
      </DropdownMenu>
      <AlertDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => {
          if (!open && !deleting) {
            setPendingDelete(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {pendingDelete?.item.name}?</AlertDialogTitle>
            <AlertDialogDescription>{deleteDescription}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className={buttonVariants({ variant: "destructive" })}
              disabled={deleting}
              onClick={(event) => {
                event.preventDefault();
                void confirmDelete();
              }}
            >
              {deleting ? "Deleting…" : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <Dialog
        open={pendingRename !== null}
        onOpenChange={(open) => {
          if (!open && !renaming) {
            setPendingRename(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename {pendingRename?.kind === "email" ? "email" : "instruction"}</DialogTitle>
            <DialogDescription>The name is shown without the file extension.</DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void confirmRename();
            }}
          >
            <Input
              value={renameValue}
              onChange={(event) => setRenameValue(event.target.value)}
              autoFocus
              disabled={renaming}
              aria-label="File name"
            />
            <DialogFooter className="mt-4">
              <Button type="button" variant="outline" disabled={renaming} onClick={() => setPendingRename(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={renaming || !renameValue.trim()}>
                {renaming ? "Saving…" : "Save"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default EmailsInstructionsMenu;
