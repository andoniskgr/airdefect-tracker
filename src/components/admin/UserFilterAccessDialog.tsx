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
  type FilterButtonConfig,
  type FilterButtonGroup,
} from "@/utils/filterButtonLogic";
import {
  filterButtonErrorMessage,
  saveUserFilterAccess,
} from "@/utils/filterButtons";

export interface FilterAccessUser {
  id: string;
  email: string;
  userCode: string;
  allowedFilterButtonIds?: string[] | null;
}

interface UserFilterAccessDialogProps {
  user: FilterAccessUser | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  buttons: FilterButtonConfig[];
  onSaved: (userId: string, allowedIds: string[] | null) => void;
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
    setSeededFor(user.id);
  }, [open, user, buttons, seededFor]);

  const toggle = (id: string, checked: boolean) => {
    setSelected((current) =>
      checked ? [...current, id] : current.filter((item) => item !== id)
    );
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

    try {
      setSaving(true);
      await saveUserFilterAccess(user.id, allowedIds);
      onSaved(user.id, allowedIds);
      toast.success(
        allowedIds === null
          ? `${user.userCode} can use every filter button`
          : `Saved filter buttons for ${user.userCode}`
      );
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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Filter buttons for {user?.userCode}</DialogTitle>
          <DialogDescription>
            Choose which filter buttons this user sees on Defect Records.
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
