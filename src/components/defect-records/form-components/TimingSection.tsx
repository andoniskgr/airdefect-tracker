import React from "react";
import { TimePicker } from "@/components/ui/time-picker";
import { useAuth } from "@/context/AuthContext";
import { useIsMobile } from "@/hooks/use-mobile";
import { isRecordFieldVisible } from "@/utils/recordFieldVisibility";

interface TimingSectionProps {
  eta: string;
  std: string;
  upd: string;
  onEtaChange: (value: string) => void;
  onStdChange: (value: string) => void;
  onUpdChange: (value: string) => void;
  onEnterPressEta?: () => void;
  onEnterPressStd?: () => void;
  onEnterPressUpd?: () => void;
}

export const TimingSection = ({
  eta,
  std,
  upd,
  onEtaChange,
  onStdChange,
  onUpdChange,
  onEnterPressEta,
  onEnterPressStd,
  onEnterPressUpd,
}: TimingSectionProps) => {
  const isMobile = useIsMobile();
  const { userData } = useAuth();
  const hidden = userData?.hiddenRecordFields;
  const fields = [
    {
      key: "eta" as const,
      label: "ETA",
      value: eta,
      onChange: onEtaChange,
      onEnter: onEnterPressEta,
    },
    {
      key: "std" as const,
      label: "STD",
      value: std,
      onChange: onStdChange,
      onEnter: onEnterPressStd,
    },
    {
      key: "upd" as const,
      label: "UPD",
      value: upd,
      onChange: onUpdChange,
      onEnter: onEnterPressUpd,
    },
  ].filter((field) => isRecordFieldVisible(hidden, field.key));

  if (fields.length === 0) return null;

  const columns =
    fields.length === 1
      ? "grid-cols-1"
      : fields.length === 2
        ? "grid-cols-2"
        : "grid-cols-3";

  return (
    <div className={`grid ${columns} gap-4`}>
      {fields.map((field) => (
        <div key={field.key}>
          <label className="text-lg font-medium mb-1 block uppercase">
            {field.label}
          </label>
          <TimePicker
            value={field.value}
            onChange={field.onChange}
            onEnterPress={field.onEnter}
            hideCurrentTimeButton={isMobile}
          />
        </div>
      ))}
    </div>
  );
};
