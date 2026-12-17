import { useEffect, useRef, useState } from "react";
import { BookOpen, ChevronDown, Trash2, Upload } from "lucide-react";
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
import { buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import {
  deleteInstructionPdf,
  openInstructionPdf,
  subscribeInstructionPdfs,
  uploadInstructionPdf,
  type InstructionPdf,
} from "@/utils/instructionPdfs";

type InstructionsMenuProps = {
  variant?: "nav" | "mobile";
};

function uploadErrorMessage(error: unknown, fileName: string): string {
  if (error instanceof Error) {
    if (
      error.message.startsWith("Only PDF") ||
      error.message.startsWith("Only an administrator") ||
      error.message.startsWith("That instruction") ||
      error.message.startsWith("That file") ||
      error.message.startsWith("Instruction files")
    ) {
      return error.message;
    }
  }
  const code = typeof error === "object" && error && "code" in error ? String(error.code) : "";
  if (code.includes("permission") || code.includes("unauthorized")) {
    return `Could not upload ${fileName}. Sign in and try again.`;
  }
  return `Could not upload ${fileName}.`;
}

const InstructionsMenu = ({ variant = "nav" }: InstructionsMenuProps) => {
  const { currentUser, userData } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [instructions, setInstructions] = useState<InstructionPdf[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<InstructionPdf | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!currentUser) {
      setInstructions([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    return subscribeInstructionPdfs(
      (next) => {
        setInstructions(next);
        setLoading(false);
        setUnavailable(false);
      },
      () => {
        setLoading(false);
        setUnavailable(true);
      },
    );
  }, [currentUser]);

  if (!currentUser) {
    return null;
  }

  const isAdmin = userData?.role === "admin";
  const actor = {
    uid: currentUser.uid,
    label: userData?.userCode || currentUser.email || "User",
  };

  const handleOpen = async (instruction: InstructionPdf) => {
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
    const instruction = pendingDelete;
    setDeleting(true);
    try {
      await deleteInstructionPdf(instruction);
      toast.success(`Removed ${instruction.name}.`);
      setPendingDelete(null);
    } catch {
      toast.error(`Could not remove ${instruction.name}.`);
    } finally {
      setDeleting(false);
    }
  };

  const handleFiles = async (files: FileList | null) => {
    if (!files?.length) {
      return;
    }
    setUploading(true);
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
    setUploading(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,application/pdf"
        multiple
        className="hidden"
        onChange={(event) => {
          void handleFiles(event.target.files);
        }}
      />
      <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
        <DropdownMenuTrigger
          className={cn(
            "flex items-center text-blue-600 outline-none transition-colors hover:text-blue-800",
            variant === "mobile" ? "w-full gap-3 py-2 text-base" : "gap-2",
          )}
        >
          <BookOpen className={variant === "mobile" ? "h-5 w-5" : "h-4 w-4"} />
          <span>Instructions</span>
          <ChevronDown className="h-3.5 w-3.5" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="z-[60] max-h-80 w-72 overflow-y-auto">
          <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
            Opens the instruction PDF
          </DropdownMenuLabel>
          {loading ? <DropdownMenuItem disabled>Loading instructions…</DropdownMenuItem> : null}
          {unavailable ? (
            <DropdownMenuItem disabled>Instructions are unavailable.</DropdownMenuItem>
          ) : null}
          {!loading && !unavailable && instructions.length === 0 ? (
            <DropdownMenuItem disabled>No instructions yet</DropdownMenuItem>
          ) : null}
          {instructions.map((instruction) => (
            <div key={instruction.id} className="flex items-center gap-1 rounded-sm pr-1 hover:bg-accent">
              <button
                type="button"
                className="flex min-w-0 flex-1 items-center gap-2 px-2 py-1.5 text-left text-sm outline-none"
                onClick={() => {
                  setMenuOpen(false);
                  void handleOpen(instruction);
                }}
              >
                <BookOpen className="h-4 w-4 shrink-0" />
                <span className="truncate">{instruction.name}</span>
              </button>
              {isAdmin ? (
                <button
                  type="button"
                  aria-label={`Delete ${instruction.name}`}
                  title={`Delete ${instruction.name}`}
                  className="rounded p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  onClick={() => {
                    setMenuOpen(false);
                    setPendingDelete(instruction);
                  }}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              ) : null}
            </div>
          ))}
          {isAdmin ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                disabled={uploading}
                onSelect={(event) => {
                  event.preventDefault();
                  fileInputRef.current?.click();
                }}
              >
                <Upload className="mr-2 h-4 w-4" />
                {uploading ? "Uploading…" : "Upload instruction"}
              </DropdownMenuItem>
            </>
          ) : null}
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
            <AlertDialogTitle>Delete {pendingDelete?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes only this instruction. The other instructions stay in the list.
            </AlertDialogDescription>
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
    </>
  );
};

export default InstructionsMenu;
