import { TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useIsMobile } from "@/hooks/use-mobile";
import { useAuth } from "@/context/AuthContext";
import {
  effectiveSortKey,
  isRecordFieldVisible,
  type HideableRecordField,
} from "@/utils/recordFieldVisibility";

interface TableHeaderProps {
  handleSort: (column: string) => void;
  sortConfig: { key: string; direction: "asc" | "desc" };
}

type HeaderColumn = {
  label: string;
  column: string;
  abbreviation?: string;
  center?: boolean;
  field?: HideableRecordField;
};

export const DefectTableHeader = ({
  handleSort,
  sortConfig,
}: TableHeaderProps) => {
  const isMobile = useIsMobile();
  const { userData } = useAuth();
  const hidden = userData?.hiddenRecordFields;
  const activeSortKey = effectiveSortKey(sortConfig.key, hidden);

  const getSortIndicator = (columnName: string) => {
    if (activeSortKey === columnName) {
      return (
        <span className="ml-1 text-white">
          {sortConfig.direction === "asc" ? "↑" : "↓"}
        </span>
      );
    }
    return null;
  };

  const renderSortableHeader = (
    label: string,
    column: string,
    abbreviation?: string,
    centerAlign = false
  ) => {
    const displayText = isMobile
      ? abbreviation || label
      : abbreviation || label;

    return (
      <TableHead
        key={column}
        className={`${
          isMobile ? "text-xs px-0 py-2" : "text-lg px-0 py-3"
        } uppercase cursor-pointer text-white font-bold ${
          centerAlign ? "text-center" : ""
        }`}
        onClick={() => handleSort(column)}
        style={{ textAlign: centerAlign ? "center" : "left" }}
      >
        <div
          className={`flex items-center ${centerAlign ? "justify-center" : ""}`}
        >
          {displayText}
          {getSortIndicator(column)}
        </div>
      </TableHead>
    );
  };

  const columns: HeaderColumn[] = isMobile
    ? [
        { label: "Time", column: "time", field: "time" },
        { label: "REG", column: "registration", abbreviation: "REG" },
        { label: "STA", column: "station", abbreviation: "STA" },
        { label: "Defect", column: "defect" },
        { label: "DLY", column: "dly", center: true, field: "dly" },
        { label: "SL", column: "sl", center: true, field: "sl" },
        { label: "OK", column: "ok", center: true, field: "ok" },
      ]
    : [
        { label: "Time", column: "time", field: "time" },
        { label: "Registration", column: "registration", abbreviation: "REG." },
        { label: "Station", column: "station", abbreviation: "STA." },
        { label: "Defect", column: "defect" },
        { label: "Remarks", column: "remarks" },
        { label: "ETA", column: "eta", field: "eta" },
        { label: "STD", column: "std", field: "std" },
        { label: "UPD", column: "upd", field: "upd" },
        { label: "NXS", column: "nxs", center: true, field: "nxs" },
        { label: "RST", column: "rst", center: true, field: "rst" },
        { label: "DLY", column: "dly", center: true, field: "dly" },
        { label: "SL", column: "sl", center: true, field: "sl" },
        { label: "PLN", column: "pln", center: true, field: "pln" },
        { label: "OK", column: "ok", center: true, field: "ok" },
      ];

  const visibleColumns = columns.filter(
    (column) => !column.field || isRecordFieldVisible(hidden, column.field)
  );

  return (
    <TableHeader className="bg-slate-800 border-b border-slate-600">
      <TableRow>
        {visibleColumns.map((column) =>
          renderSortableHeader(
            column.label,
            column.column,
            column.abbreviation,
            column.center
          )
        )}
        <TableHead
          className={`${
            isMobile ? "text-xs px-0 py-2" : "text-lg px-0 py-3"
          } uppercase text-white font-bold text-center`}
          style={{ textAlign: "center" }}
        >
          Actions
        </TableHead>
      </TableRow>
    </TableHeader>
  );
};
