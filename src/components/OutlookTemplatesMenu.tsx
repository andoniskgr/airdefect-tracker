import { useEffect, useRef, useState } from "react";
import { ChevronDown, Mail, Trash2, Upload } from "lucide-react";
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
  deleteOutlookTemplate,
  openOutlookTemplate,
  subscribeOutlookTemplates,
  uploadOutlookTemplate,
  type OutlookTemplate,
} from "@/utils/outlookTemplates";

type OutlookTemplatesMenuProps = {
  variant?: "nav" | "mobile";
};

function uploadErrorMessage(error: unknown, fileName: string): string {
  if (error instanceof Error) {
    if (
      error.message.startsWith("Only Outlook") ||
      error.message.startsWith("Only an administrator") ||
      error.message.startsWith("That template") ||
      error.message.startsWith("Template files")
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

const OutlookTemplatesMenu = ({ variant = "nav" }: OutlookTemplatesMenuProps) => {
  const { currentUser, userData } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [templates, setTemplates] = useState<OutlookTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<OutlookTemplate | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!currentUser) {
      setTemplates([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    return subscribeOutlookTemplates(
      (next) => {
        setTemplates(next);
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

  const handleOpen = async (template: OutlookTemplate) => {
    try {
      await openOutlookTemplate(template);
      toast.success(`Opening ${template.name} in Outlook. Open the downloaded file if Outlook does not start.`);
    } catch {
      toast.error(`Could not open ${template.name}.`);
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) {
      return;
    }
    const template = pendingDelete;
    setDeleting(true);
    try {
      await deleteOutlookTemplate(template);
      toast.success(`Removed ${template.name}.`);
      setPendingDelete(null);
    } catch {
      toast.error(`Could not remove ${template.name}.`);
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
        await uploadOutlookTemplate(file, actor);
        uploaded += 1;
      } catch (error) {
        toast.error(uploadErrorMessage(error, file.name));
      }
    }
    if (uploaded === 1) {
      toast.success("Template uploaded.");
    } else if (uploaded > 1) {
      toast.success(`Uploaded ${uploaded} templates.`);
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
        accept=".oft,application/vnd.ms-outlook"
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
          <Mail className={variant === "mobile" ? "h-5 w-5" : "h-4 w-4"} />
          <span>Templates</span>
          <ChevronDown className="h-3.5 w-3.5" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="z-[60] max-h-80 w-72 overflow-y-auto">
          <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
            Opens the template in Outlook
          </DropdownMenuLabel>
          {loading ? <DropdownMenuItem disabled>Loading templates…</DropdownMenuItem> : null}
          {unavailable ? (
            <DropdownMenuItem disabled>Templates are unavailable.</DropdownMenuItem>
          ) : null}
          {!loading && !unavailable && templates.length === 0 ? (
            <DropdownMenuItem disabled>No templates yet</DropdownMenuItem>
          ) : null}
          {templates.map((template) => (
            <div key={template.id} className="flex items-center gap-1 rounded-sm pr-1 hover:bg-accent">
              <button
                type="button"
                className="flex min-w-0 flex-1 items-center gap-2 px-2 py-1.5 text-left text-sm outline-none"
                onClick={() => {
                  setMenuOpen(false);
                  void handleOpen(template);
                }}
              >
                <Mail className="h-4 w-4 shrink-0" />
                <span className="truncate">{template.name}</span>
              </button>
              {isAdmin ? (
                <button
                  type="button"
                  aria-label={`Delete ${template.name}`}
                  title={`Delete ${template.name}`}
                  className="rounded p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  onClick={() => {
                    setMenuOpen(false);
                    setPendingDelete(template);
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
                {uploading ? "Uploading…" : "Upload template"}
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
              This removes only this template. The other templates stay in the list.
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

export default OutlookTemplatesMenu;
