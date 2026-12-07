import { Checkbox } from "@/components/ui/checkbox";
import { useAuth } from "@/context/AuthContext";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";
import {
  isRecordFieldVisible,
  RECORD_FIELD_LABELS,
} from "@/utils/recordFieldVisibility";

interface CheckboxGroupProps {
  values: {
    nxs: boolean;
    rst: boolean;
    dly: boolean; // Added DLY field
    pln: boolean;
    sl: boolean;
    ok: boolean;
    isPublic: boolean; // Added isPublic field
  };
  onCheckedChange: (
    field: "nxs" | "rst" | "dly" | "pln" | "sl" | "ok" | "isPublic",
    checked: boolean
  ) => void;
}

export const CheckboxGroup = ({
  values,
  onCheckedChange,
}: CheckboxGroupProps) => {
  const isMobile = useIsMobile();
  const { userData } = useAuth();
  const hidden = userData?.hiddenRecordFields;
  const flags: Array<{
    field: "nxs" | "rst" | "dly" | "pln" | "sl" | "ok";
    desktopOnly: boolean;
  }> = [
    { field: "nxs", desktopOnly: true },
    { field: "rst", desktopOnly: false },
    { field: "dly", desktopOnly: true },
    { field: "pln", desktopOnly: true },
    { field: "sl", desktopOnly: false },
    { field: "ok", desktopOnly: false },
  ];
  const visibleFlags = flags.filter(
    (item) =>
      isRecordFieldVisible(hidden, item.field) &&
      (!item.desktopOnly || !isMobile)
  );
  const showPublic = isRecordFieldVisible(hidden, "isPublic");

  if (visibleFlags.length === 0 && !showPublic) return null;

  return (
    <div>
      {visibleFlags.length > 0 && (
        <div
          className={cn(
            "flex justify-center mt-2",
            isMobile ? "flex-wrap gap-4" : "space-x-6"
          )}
        >
          {visibleFlags.map((item) => (
            <div
              key={item.field}
              className="flex flex-col items-center space-y-1"
            >
              <Checkbox
                id={item.field}
                checked={values[item.field]}
                onCheckedChange={(checked) =>
                  onCheckedChange(item.field, checked as boolean)
                }
                className={cn(isMobile ? "h-6 w-6" : "h-5 w-5")}
              />
              <label
                htmlFor={item.field}
                className={cn(
                  "font-medium uppercase",
                  isMobile ? "text-base" : "text-lg"
                )}
              >
                {RECORD_FIELD_LABELS[item.field]}
              </label>
            </div>
          ))}
        </div>
      )}
      {showPublic && (
        <div className="flex justify-center mt-4">
          <div className="flex flex-col items-center space-y-1">
            <Checkbox
              id="isPublic"
              checked={values.isPublic}
              onCheckedChange={(checked) =>
                onCheckedChange("isPublic", checked as boolean)
              }
              className={cn(isMobile ? "h-6 w-6" : "h-5 w-5")}
            />
            <label
              htmlFor="isPublic"
              className={cn("font-medium", isMobile ? "text-base" : "text-lg")}
            >
              Public
            </label>
            <span className="text-gray-500 text-center text-xs">
              Visible to other users
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
