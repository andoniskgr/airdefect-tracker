import { useEffect, useMemo, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { DefectRecord, TimelineEntry } from "./DefectRecord.types";
import { useAuth } from "@/context/AuthContext";
import { getUserByEmail } from "@/utils/firebaseDB";
import { toast } from "sonner";
import { format } from "date-fns";
import { Clock, Lock, Pencil, Plus, Printer, Trash2 } from "lucide-react";
import {
  TIMELINE_NOTE_MAX_LENGTH,
  buildRecordTimeline,
  buildTimelinePrintDocument,
  createTimelineId,
  looksLikeEmail,
  parseTimelineDate,
  printHtmlDocument,
  sortTimeline,
  timelineActorLabel,
  toDatetimeLocalValue,
} from "@/utils/timeline";
import { isRecordActionVisible } from "@/utils/filterButtonLogic";
import {
  isRecordFieldVisible,
  type HideableRecordField,
} from "@/utils/recordFieldVisibility";

interface TimelineModalProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  record: DefectRecord | null;
  onSave: (timeline: TimelineEntry[]) => Promise<void> | void;
  /** Overrides the signed-in role. Used when the caller already knows the role. */
  canEdit?: boolean;
}

const formatStamp = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value || "—";
  return format(date, "dd/MM/yyyy HH:mm");
};

const loadEmailCodes = async (emails: string[]) => {
  const pairs = await Promise.all(
    emails.map(async (email) => {
      let user = await getUserByEmail(email);
      if (!user && email.toLowerCase() !== email) {
        user = await getUserByEmail(email.toLowerCase());
      }
      const code =
        user && typeof (user as { userCode?: unknown }).userCode === "string"
          ? (user as { userCode: string }).userCode.trim()
          : "";
      return code && !looksLikeEmail(code)
        ? ([email.toLowerCase(), code] as const)
        : null;
    })
  );
  return new Map(
    pairs.filter((pair): pair is readonly [string, string] => !!pair)
  );
};

export const TimelineModal = ({
  isOpen,
  onOpenChange,
  record,
  onSave,
  canEdit: canEditProp,
}: TimelineModalProps) => {
  const { currentUser, userData } = useAuth();
  const canEdit = canEditProp ?? userData?.role === "admin";
  const showPrint = isRecordActionVisible(
    userData?.hiddenRecordActions,
    "print"
  );
  const showField = (field: HideableRecordField) =>
    isRecordFieldVisible(userData?.hiddenRecordFields, field);
  const actor = userData?.userCode || currentUser?.email || "Unknown";

  const [entries, setEntries] = useState<TimelineEntry[]>([]);
  const [occurredAt, setOccurredAt] = useState("");
  const [note, setNote] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editOccurredAt, setEditOccurredAt] = useState("");
  const [editNote, setEditNote] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [emailToCode, setEmailToCode] = useState<ReadonlyMap<string, string>>(
    () => new Map()
  );

  const actorEmails = useMemo(() => {
    const found = new Map<string, string>();
    const consider = (value?: string) => {
      const trimmed = value?.trim() ?? "";
      if (!looksLikeEmail(trimmed)) return;
      const key = trimmed.toLowerCase();
      if (!found.has(key)) found.set(key, trimmed);
    };
    for (const entry of entries) {
      consider(entry.createdBy);
      consider(entry.updatedBy);
    }
    for (const entry of record?.history ?? []) consider(entry.changedBy);
    return [...found.values()].sort().join("\n");
  }, [entries, record]);

  useEffect(() => {
    if (!isOpen || !actorEmails) {
      setEmailToCode(new Map());
      return;
    }
    let cancelled = false;
    loadEmailCodes(actorEmails.split("\n")).then((map) => {
      if (!cancelled) setEmailToCode(map);
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, actorEmails]);

  useEffect(() => {
    if (!isOpen) return;
    setOccurredAt(toDatetimeLocalValue(new Date().toISOString()));
    setNote("");
    setEditingId(null);
    setEditNote("");
  }, [isOpen, record?.id]);

  useEffect(() => {
    if (!record || isSaving || editingId) return;
    setEntries(sortTimeline(record.timeline));
  }, [record, isSaving, editingId]);

  const items = record
    ? buildRecordTimeline(
        { timeline: entries, history: record.history },
        emailToCode,
        userData?.hiddenRecordFields
      )
    : [];

  if (!record) return null;

  const persist = async (next: TimelineEntry[]) => {
    if (!canEdit) {
      toast.error("Only an administrator can edit the timeline");
      return false;
    }
    const sorted = sortTimeline(next);
    setIsSaving(true);
    try {
      await onSave(sorted);
      setEntries(sorted);
      toast.success("Timeline saved");
      return true;
    } catch (error) {
      setEntries(sortTimeline(record.timeline));
      toast.error(
        "Failed to save timeline: " +
          (error instanceof Error ? error.message : "Unknown error")
      );
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const handleAdd = async () => {
    const trimmed = note.trim();
    const iso = parseTimelineDate(occurredAt);
    if (!iso) {
      toast.error("Enter a valid date and time");
      return;
    }
    if (!trimmed) {
      toast.error("Enter a timeline note");
      return;
    }
    const entry: TimelineEntry = {
      id: createTimelineId(),
      occurredAt: iso,
      note: trimmed,
      createdBy: actor,
      createdAt: new Date().toISOString(),
    };
    const saved = await persist([...entries, entry]);
    if (saved) {
      setNote("");
      setOccurredAt(toDatetimeLocalValue(new Date().toISOString()));
    }
  };

  const startEdit = (entry: TimelineEntry) => {
    setEditingId(entry.id);
    setEditOccurredAt(toDatetimeLocalValue(entry.occurredAt));
    setEditNote(entry.note);
  };

  const handleSaveEdit = async () => {
    if (!editingId) return;
    const trimmed = editNote.trim();
    const iso = parseTimelineDate(editOccurredAt);
    if (!iso) {
      toast.error("Enter a valid date and time");
      return;
    }
    if (!trimmed) {
      toast.error("Enter a timeline note");
      return;
    }
    const next = entries.map((entry) =>
      entry.id === editingId
        ? {
            ...entry,
            occurredAt: iso,
            note: trimmed,
            updatedBy: actor,
            updatedAt: new Date().toISOString(),
          }
        : entry
    );
    const saved = await persist(next);
    if (saved) setEditingId(null);
  };

  const handleDelete = async (entry: TimelineEntry) => {
    if (!canEdit) {
      toast.error("Only an administrator can edit the timeline");
      return;
    }
    const confirmed = window.confirm("Delete this timeline entry?");
    if (!confirmed) return;
    const saved = await persist(entries.filter((item) => item.id !== entry.id));
    if (saved && editingId === entry.id) setEditingId(null);
  };

  const handlePrint = async () => {
    const codes = actorEmails
      ? await loadEmailCodes(actorEmails.split("\n"))
      : emailToCode;
    const html = buildTimelinePrintDocument({
      record,
      entries,
      printedBy: timelineActorLabel(actor, codes),
      emailToCode: codes,
      hiddenRecordFields: userData?.hiddenRecordFields,
    });
    const opened = printHtmlDocument(html);
    if (!opened) toast.error("Allow pop-ups to print this timeline");
  };

  const recordDate = (() => {
    const date = new Date(record.date);
    if (Number.isNaN(date.getTime())) return record.date;
    return format(date, "dd/MM/yyyy");
  })();

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent
        className={
          canEdit
            ? "flex max-h-[85vh] w-full flex-col gap-4 overflow-hidden sm:max-w-2xl"
            : "flex max-h-[85vh] w-full flex-col gap-4 overflow-y-auto sm:max-w-2xl"
        }
      >
        <div className="min-h-0 shrink space-y-3 overflow-y-auto overscroll-contain pr-3">
        <DialogHeader className="space-y-2 pr-8">
          <DialogTitle className="text-xl uppercase">
            Timeline — {record.registration || "Record"}
          </DialogTitle>
          <DialogDescription>
            Every change on this record, with the time, what changed, and who
            made it.
            {canEdit
              ? " Administrators can also add notes."
              : " Only an administrator can add notes."}
          </DialogDescription>
          {showPrint && (
            <div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handlePrint}
                className="flex items-center gap-2"
              >
                <Printer className="h-4 w-4" />
                Print
              </Button>
            </div>
          )}
        </DialogHeader>

        <div className="rounded-md bg-slate-100 px-3 py-2 text-sm text-slate-800">
          <p className="font-semibold uppercase">
            {recordDate}
            {showField("time") ? ` ${record.time}` : ""} · {record.registration} ·{" "}
            {record.station}
          </p>
          <p className="mt-1 uppercase whitespace-pre-wrap">{record.defect}</p>
          {record.remarks ? (
            <p className="mt-1 uppercase text-slate-600 whitespace-pre-wrap">
              {record.remarks}
            </p>
          ) : null}
        </div>

        {!canEdit && (
          <div className="flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600">
            <Lock className="h-4 w-4" />
            Notes can be added only by an administrator. Record changes are listed for everyone.
          </div>
        )}

          {items.length === 0 ? (
            <div className="py-8 text-center text-gray-500">
              <Clock className="mx-auto mb-3 h-10 w-10 text-gray-300" />
              <p>No timeline entries yet.</p>
            </div>
          ) : (
            <ol className="relative ml-3 border-l border-slate-300">
              {items.map((item) => (
                <li key={`${item.kind}-${item.id}`} className="relative mb-4 ml-6">
                  <span className="absolute -left-[31px] top-1.5 h-3 w-3 rounded-full border-2 border-white bg-slate-800" />
                  {item.kind === "note" && editingId === item.id ? (
                    <div className="space-y-2 rounded-md border bg-white p-3">
                      <Label htmlFor={`timeline-edit-when-${item.id}`}>
                        When
                      </Label>
                      <Input
                        id={`timeline-edit-when-${item.id}`}
                        type="datetime-local"
                        value={editOccurredAt}
                        onChange={(event) =>
                          setEditOccurredAt(event.target.value)
                        }
                      />
                      <Label htmlFor={`timeline-edit-note-${item.id}`}>
                        Note
                      </Label>
                      <Textarea
                        id={`timeline-edit-note-${item.id}`}
                        value={editNote}
                        maxLength={TIMELINE_NOTE_MAX_LENGTH}
                        onChange={(event) => setEditNote(event.target.value)}
                        className="min-h-[80px]"
                      />
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          size="sm"
                          onClick={handleSaveEdit}
                          disabled={isSaving}
                        >
                          Save
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setEditingId(null)}
                          disabled={isSaving}
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-md border bg-gray-50 p-3">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold text-slate-800">
                            {formatStamp(item.at)}
                          </p>
                          <p className="mt-1 text-xs font-medium uppercase tracking-wide text-slate-500">
                            {item.kind === "change" ? "Change" : "Note"}
                          </p>
                          <p className="mt-1 whitespace-pre-wrap text-sm text-slate-800">
                            {item.text}
                          </p>
                          <p className="mt-2 text-xs text-slate-500">
                            By {item.who}
                            {item.kind === "note" && item.entry.updatedAt
                              ? ` · edited ${formatStamp(item.entry.updatedAt)}`
                              : ""}
                          </p>
                        </div>
                        {canEdit && item.kind === "note" && (
                          <div className="flex shrink-0 gap-1">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => startEdit(item.entry)}
                              disabled={isSaving}
                            >
                              <Pencil className="h-3 w-3" />
                              Edit
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => handleDelete(item.entry)}
                              disabled={isSaving}
                              className="text-red-600"
                            >
                              <Trash2 className="h-3 w-3" />
                              Delete
                            </Button>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ol>
          )}
        </div>

        {canEdit && (
          <div className="shrink-0 space-y-2 border-t pt-4">
            <p className="text-sm font-semibold uppercase text-slate-800">
              Add entry
            </p>
            <Label htmlFor="timeline-when">When</Label>
            <Input
              id="timeline-when"
              type="datetime-local"
              value={occurredAt}
              onChange={(event) => setOccurredAt(event.target.value)}
            />
            <Label htmlFor="timeline-note">Note</Label>
            <Textarea
              id="timeline-note"
              value={note}
              maxLength={TIMELINE_NOTE_MAX_LENGTH}
              placeholder="What happened"
              onChange={(event) => setNote(event.target.value)}
              className="min-h-[80px]"
            />
            <Button
              type="button"
              onClick={handleAdd}
              disabled={isSaving}
              className="bg-slate-800 text-white hover:bg-slate-900"
            >
              <Plus className="h-4 w-4" />
              Add to timeline
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
