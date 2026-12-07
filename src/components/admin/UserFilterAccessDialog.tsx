import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import {
  describeFilterButton,
  isRecordActionVisible,
  type FilterButtonConfig,
  type FilterButtonGroup,
  type RecordActionButton,
} from "@/utils/filterButtonLogic";
import {
  filterButtonErrorMessage,
  saveUserFilterAccess,
} from "@/utils/filterButtons";
import {
  HIDEABLE_RECORD_FIELDS,
  RECORD_CHECKBOX_FIELDS,
  RECORD_FIELD_LABELS,
  RECORD_TIME_FIELDS,
  isRecordFieldVisible,
  type HideableRecordField,
} from "@/utils/recordFieldVisibility";

export interface FilterAccessUser {
  id: string;
  email: string;
  userCode: string;
  allowedFilterButtonIds?: string[] | null;
  hiddenRecordActions?: RecordActionButton[];
  hiddenRecordFields?: HideableRecordField[];
}

interface UserFilterAccessDialogProps {
  user: FilterAccessUser | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  buttons: FilterButtonConfig[];
  onSaved: (
    userId: string,
    allowedIds: string[] | null,
    hiddenRecordActions: RecordActionButton[],
    hiddenRecordFields: HideableRecordField[]
  ) => void;
}

export function UserFilterAccessDialog({
  user,
  open,
  onOpenChange,
  buttons,
  onSaved,
}: UserFilterAccessDialogProps) {
  const [limited, setLimited] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [showExcel, setShowExcel] = useState(true);
  const [showPrint, setShowPrint] = useState(true);
  const [shownFields, setShownFields] = useState<HideableRecordField[]>([
    ...HIDEABLE_RECORD_FIELDS,
  ]);
  const [saving, setSaving] = useState(false);
  const [seededFor, setSeededFor] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setSeededFor(null);
      return;
    }
    if (!user || seededFor === user.id) return;
    const custom = Array.isArray(user.allowedFilterButtonIds);
    setLimited(custom);
    setSelected(
      custom
        ? user.allowedFilterButtonIds.filter((id) =>
            buttons.some((button) => button.id === id)
          )
        : buttons.map((button) => button.id)
    );
    setShowExcel(isRecordActionVisible(user.hiddenRecordActions, "excel"));
    setShowPrint(isRecordActionVisible(user.hiddenRecordActions, "print"));
    setShownFields(
      HIDEABLE_RECORD_FIELDS.filter((field) =>
        isRecordFieldVisible(user.hiddenRecordFields, field)
      )
    );
    setSeededFor(user.id);
  }, [open, user, buttons, seededFor]);

  const toggle = (id: string, checked: boolean) => {
    setSelected((current) =>
      checked ? [...current, id] : current.filter((item) => item !== id)
    );
  };

  const toggleField = (field: HideableRecordField, checked: boolean) => {
    setShownFields((current) =>
      checked
        ? [...current, field]
        : current.filter((item) => item !== field)
    );
  };

  const setFieldsShown = (
    fields: readonly HideableRecordField[],
    shown: boolean
  ) => {
    setShownFields((current) => {
      const rest = current.filter((field) => !fields.includes(field));
      return shown ? [...rest, ...fields] : rest;
    });
  };

  const setGroupSelected = (group: FilterButtonGroup, checked: boolean) => {
    const ids = buttons
      .filter((button) => button.group === group)
      .map((button) => button.id);
    setSelected((current) => {
      const rest = current.filter((id) => !ids.includes(id));
      return checked ? [...rest, ...ids] : rest;
    });
  };

  const handleSave = async () => {
    if (!user) return;
    const allowedIds = limited
      ? selected.filter((id) => buttons.some((button) => button.id === id))
      : null;
    const hiddenRecordActions: RecordActionButton[] = [
      ...(showExcel ? [] : ["excel" as const]),
      ...(showPrint ? [] : ["print" as const]),
    ];
    const hiddenRecordFields = HIDEABLE_RECORD_FIELDS.filter(
      (field) => !shownFields.includes(field)
    );

    try {
      setSaving(true);
      await saveUserFilterAccess(
        user.id,
        allowedIds,
        hiddenRecordActions,
        hiddenRecordFields
      );
      onSaved(user.id, allowedIds, hiddenRecordActions, hiddenRecordFields);
      toast.success(`Saved access for ${user.userCode}`);
      onOpenChange(false);
    } catch (error) {
      toast.error(filterButtonErrorMessage(error, "save this user's filters"));
    } finally {
      setSaving(false);
    }
  };

  const renderGroup = (group: FilterButtonGroup, title: string) => {
    const groupButtons = buttons.filter((button) => button.group === group);
    if (groupButtons.length === 0) {
      return (
        <p className="text-sm text-slate-500">No {title.toLowerCase()} buttons yet.</p>
      );
    }
    const selectedCount = groupButtons.filter((button) =>
      selected.includes(button.id)
    ).length;

    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-800">{title}</h3>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setGroupSelected(group, true)}
              disabled={selectedCount === groupButtons.length}
            >
              Select all
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setGroupSelected(group, false)}
              disabled={selectedCount === 0}
            >
              Clear
            </Button>
          </div>
        </div>
        <div className="space-y-2">
          {groupButtons.map((button) => {
            const checkboxId = `filter-access-${button.id}`;
            return (
              <label
                key={button.id}
                htmlFor={checkboxId}
                className="flex items-start gap-3 rounded-md border border-slate-200 px-3 py-2"
              >
                <Checkbox
                  id={checkboxId}
                  checked={selected.includes(button.id)}
                  onCheckedChange={(checked) =>
                    toggle(button.id, checked === true)
                  }
                  className="mt-0.5"
                />
                <span>
                  <span className="block text-sm font-medium text-slate-900">
                    {button.label}
                  </span>
                  <span className="block text-xs text-slate-500">
                    {describeFilterButton(button)}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      </div>
    );
  };

  const renderFieldGroup = (
    title: string,
    fields: readonly HideableRecordField[],
    description: string
  ) => {
    const selectedCount = fields.filter((field) =>
      shownFields.includes(field)
    ).length;

    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-800">{title}</h3>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setFieldsShown(fields, true)}
              disabled={selectedCount === fields.length}
            >
              Show all
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setFieldsShown(fields, false)}
              disabled={selectedCount === 0}
            >
              Hide all
            </Button>
          </div>
        </div>
        <p className="text-xs text-slate-500">{description}</p>
        <div className="grid grid-cols-2 gap-2">
          {fields.map((field) => {
            const checkboxId = `field-access-${field}`;
            return (
              <label
                key={field}
                htmlFor={checkboxId}
                className="flex items-center gap-3 rounded-md border border-slate-200 px-3 py-2"
              >
                <Checkbox
                  id={checkboxId}
                  checked={shownFields.includes(field)}
                  onCheckedChange={(checked) =>
                    toggleField(field, checked === true)
                  }
                />
                <span className="text-sm font-medium text-slate-900">
                  {RECORD_FIELD_LABELS[field]}
                </span>
              </label>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Access for {user?.userCode}</DialogTitle>
          <DialogDescription>
            Choose the filter buttons, Excel, Print, checkboxes, and time
            fields this user sees.
            {user?.email ? ` ${user.email}` : ""}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-4 rounded-md border border-slate-200 px-3 py-3">
            <div>
              <Label htmlFor="limit-filter-buttons" className="text-slate-900">
                Limit to selected buttons
              </Label>
              <p className="text-xs text-slate-500 mt-1">
                {limited
                  ? "New buttons stay hidden from this user until you turn them on here."
                  : "This user sees every filter button, including buttons you add later."}
              </p>
            </div>
            <Switch
              id="limit-filter-buttons"
              checked={limited}
              onCheckedChange={(checked) => {
                const nextLimited = checked === true;
                setLimited(nextLimited);
                if (
                  nextLimited &&
                  !Array.isArray(user?.allowedFilterButtonIds)
                ) {
                  setSelected(buttons.map((button) => button.id));
                }
              }}
            />
          </div>
          {limited && (
            <div className="space-y-4">
              {renderGroup("status", "Status")}
              {renderGroup("visibility", "Visibility")}
              {selected.length === 0 && (
                <p className="text-sm text-amber-700">
                  This user will have no filter buttons and will see every record.
                </p>
              )}
            </div>
          )}
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-800">Excel and Print</h3>
            <p className="text-xs text-slate-500">
              Uncheck a button to hide it from this user on Defect Records and
              Archive.
            </p>
            <label
              htmlFor="show-excel"
              className="flex items-center gap-3 rounded-md border border-slate-200 px-3 py-2"
            >
              <Checkbox
                id="show-excel"
                checked={showExcel}
                onCheckedChange={(checked) => setShowExcel(checked === true)}
              />
              <span className="text-sm font-medium text-slate-900">Excel</span>
            </label>
            <label
              htmlFor="show-print"
              className="flex items-center gap-3 rounded-md border border-slate-200 px-3 py-2"
            >
              <Checkbox
                id="show-print"
                checked={showPrint}
                onCheckedChange={(checked) => setShowPrint(checked === true)}
              />
              <span className="text-sm font-medium text-slate-900">Print</span>
            </label>
          </div>
          <div className="space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-800">
                Checkboxes and time fields
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Uncheck a field to hide it from this user on Defect Records,
                Archive, the edit form, print, and Excel. Hidden values stay
                on the record. This user cannot see or change them.
              </p>
            </div>
            {renderFieldGroup(
              "Time fields",
              RECORD_TIME_FIELDS,
              "Time, ETA, STD, and UPD."
            )}
            {renderFieldGroup(
              "Checkboxes",
              RECORD_CHECKBOX_FIELDS,
              "NXS, RST, DLY, PLN, SL, OK, and Public. Hiding Public also hides the lock icon on each row."
            )}
          </div>
        </div>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={saving}
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={handleSave}
            disabled={saving || !user}
            className="bg-slate-700 text-white hover:bg-slate-800"
          >
            {saving ? "Saving..." : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
