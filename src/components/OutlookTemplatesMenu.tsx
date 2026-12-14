import { useEffect, useRef, useState } from "react";
import { ChevronDown, Mail, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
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
      error.message.startsWith("That template") ||
      error.message.startsWith("Template files")
    ) {
      return error.message;
    }
  }
  const code = typeof error === "object" && error && "code" in error ? String(error.code) : "";
  if (code.includes("permission") || code.includes("unauthorized")) {
    return `Could not upload ${fileName}. Template storage is not available yet.`;
  }
  return `Could not upload ${fileName}.`;
}

const OutlookTemplatesMenu = ({ variant = "nav" }: OutlookTemplatesMenuProps) => {
  const { currentUser, userData } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [templates, setTemplates] = useState<OutlookTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [unavailable, setUnavailable] = useState(false);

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

  const handleDelete = async (template: OutlookTemplate) => {
    if (!window.confirm(`Remove ${template.name}?`)) {
      return;
    }
    try {
      await deleteOutlookTemplate(template);
      toast.success(`Removed ${template.name}.`);
    } catch {
      toast.error(`Could not remove ${template.name}.`);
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
      <DropdownMenu>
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
            <DropdownMenuItem
              key={template.id}
              className="gap-2"
              onSelect={() => {
                void handleOpen(template);
              }}
            >
              <Mail className="h-4 w-4 shrink-0" />
              <span className="min-w-0 flex-1 truncate">{template.name}</span>
              <span
                role="button"
                tabIndex={0}
                aria-label={`Remove ${template.name}`}
                className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                onPointerDown={(event) => event.stopPropagation()}
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  void handleDelete(template);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    event.stopPropagation();
                    void handleDelete(template);
                  }
                }}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </span>
            </DropdownMenuItem>
          ))}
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
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
};

export default OutlookTemplatesMenu;
