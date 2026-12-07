import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  FILTER_FLAG_FIELDS,
  FILTER_FLAG_LABELS,
  buildFilterRole,
  createFilterButtonId,
  describeFilterButton,
  nextFilterButtonOrder,
  roleKeyLabel,
  roleKeysForGroup,
  roleToForm,
  validateFilterButtonDraft,
  type FilterButtonConfig,
  type FilterButtonGroup,
  type FilterFlagField,
  type FilterRoleKey,
} from "@/utils/filterButtonLogic";

interface FilterButtonEditorDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  buttons: FilterButtonConfig[];
  editing: FilterButtonConfig | null;
  defaultGroup: FilterButtonGroup;
  busy?: boolean;
  onSubmit: (button: FilterButtonConfig) => void;
}

export function FilterButtonEditorDialog({
  open,
  onOpenChange,
  buttons,
  editing,
  defaultGroup,
  busy = false,
  onSubmit,
}: FilterButtonEditorDialogProps) {
  const [label, setLabel] = useState("");
  const [group, setGroup] = useState<FilterButtonGroup>("status");
  const [roleKey, setRoleKey] = useState<FilterRoleKey>("all");
  const [field, setField] = useState<FilterFlagField>("nxs");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      const form = roleToForm(editing.role);
      setLabel(editing.label);
      setGroup(editing.group);
      setRoleKey(form.key);
      setField(form.field);
    } else {
      setLabel("");
      setGroup(defaultGroup);
      setRoleKey(roleKeysForGroup(defaultGroup)[0]);
      setField("nxs");
    }
    setError(null);
  }, [open, editing, defaultGroup]);

  const role = useMemo(
    () => buildFilterRole(group, roleKey, field),
    [group, roleKey, field]
  );

  const preview = role
    ? describeFilterButton({
        id: "preview",
        label: label.trim() || "Button",
        group,
        role,
        order: 0,
      })
    : "";

  const handleGroupChange = (nextGroup: FilterButtonGroup) => {
    setGroup(nextGroup);
    const keys = roleKeysForGroup(nextGroup);
    if (!keys.includes(roleKey)) {
      setRoleKey(keys[0]);
    }
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const message = validateFilterButtonDraft(buttons, {
      id: editing?.id,
      label,
      group,
      role,
    });
    if (message || !role) {
      setError(message || "Choose what this button shows.");
      return;
    }

    const changingGroup = editing && editing.group !== group;
    onSubmit({
      id: editing?.id ?? createFilterButtonId(),
      label: label.trim(),
      group,
      role,
      order: changingGroup || !editing ? nextFilterButtonOrder(buttons, group) : editing.order,
    });
  };

  const needsFlag = roleKey === "flag-on" || roleKey === "flag-off";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>
              {editing ? "Edit filter button" : "New filter button"}
            </DialogTitle>
            <DialogDescription>
              The name is what people see. The role is which records the button
              shows.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="filter-button-name">Button name</Label>
              <Input
                id="filter-button-name"
                value={label}
                maxLength={32}
                onChange={(event) => setLabel(event.target.value)}
                placeholder="PENDING"
                autoComplete="off"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="filter-button-group">Group</Label>
              <Select
                value={group}
                onValueChange={(value) =>
                  handleGroupChange(value as FilterButtonGroup)
                }
              >
                <SelectTrigger id="filter-button-group">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="status">Status</SelectItem>
                  <SelectItem value="visibility">Visibility</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="filter-button-role">Role</Label>
              <Select
                value={roleKey}
                onValueChange={(value) => setRoleKey(value as FilterRoleKey)}
              >
                <SelectTrigger id="filter-button-role">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {roleKeysForGroup(group).map((key) => (
                    <SelectItem key={key} value={key}>
                      {roleKeyLabel(key, group)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {needsFlag && (
              <div className="space-y-2">
                <Label htmlFor="filter-button-flag">Flag</Label>
                <Select
                  value={field}
                  onValueChange={(value) => setField(value as FilterFlagField)}
                >
                  <SelectTrigger id="filter-button-flag">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {FILTER_FLAG_FIELDS.map((flag) => (
                      <SelectItem key={flag} value={flag}>
                        {FILTER_FLAG_LABELS[flag]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            {preview && (
              <p className="rounded-md bg-slate-100 px-3 py-2 text-sm text-slate-700">
                {preview}
              </p>
            )}
            {error && <p className="text-sm text-red-600">{error}</p>}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={busy}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={busy}
              className="bg-slate-700 text-white hover:bg-slate-800"
            >
              {busy ? "Saving..." : editing ? "Save button" : "Create button"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
