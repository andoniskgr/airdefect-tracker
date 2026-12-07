import { useState } from "react";
import { DefectRecord } from "../../components/defect-records/DefectRecord.types";
import {
  pickActiveButtonId,
  recordPassesFilters,
  type FilterButtonConfig,
} from "../../utils/filterButtonLogic";
import {
  effectiveSortKey,
  isHiddenRecordField,
} from "../../utils/recordFieldVisibility";

export const useFilterAndSort = (
  buttons: FilterButtonConfig[],
  hiddenRecordFields?: unknown
) => {
  const statusButtons = buttons.filter((button) => button.group === "status");
  const visibilityButtons = buttons.filter(
    (button) => button.group === "visibility"
  );
  const [filter, setFilter] = useState<string | null>(null);
  const [visibilityFilter, setVisibilityFilter] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [sortConfig, setSortConfig] = useState<{
    key: string;
    direction: "asc" | "desc";
  }>({
    key: "time",
    direction: "desc",
  });

  const resolvedFilter = pickActiveButtonId(filter, statusButtons, "all");
  const resolvedVisibility = pickActiveButtonId(
    visibilityFilter,
    visibilityButtons,
    "vis-both"
  );
  if (resolvedFilter !== filter) setFilter(resolvedFilter);
  if (resolvedVisibility !== visibilityFilter) {
    setVisibilityFilter(resolvedVisibility);
  }

  const handleSort = (column: string) => {
    setSortConfig((prevConfig) => ({
      key: column,
      direction:
        prevConfig.key === column && prevConfig.direction === "asc"
          ? "desc"
          : "asc",
    }));
  };

  const getFilteredRecords = (defectRecords: DefectRecord[]) => {
    let records = [...defectRecords];

    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase().trim();
      records = records.filter((record) => {
        const searchableFields = [
          record.registration,
          record.station,
          record.defect,
          record.remarks,
          ...(isHiddenRecordField(hiddenRecordFields, "eta") ? [] : [record.eta]),
          ...(isHiddenRecordField(hiddenRecordFields, "std") ? [] : [record.std]),
          ...(isHiddenRecordField(hiddenRecordFields, "upd") ? [] : [record.upd]),
          ...(isHiddenRecordField(hiddenRecordFields, "time")
            ? []
            : [record.time]),
        ];

        return searchableFields.some(
          (field) => field && field.toString().toLowerCase().includes(query)
        );
      });
    }

    const statusButton =
      statusButtons.find((button) => button.id === resolvedFilter) ?? null;
    const visibilityButton =
      visibilityButtons.find((button) => button.id === resolvedVisibility) ??
      null;
    records = records.filter((record) =>
      recordPassesFilters(record, statusButton, visibilityButton)
    );

    const sortKey = effectiveSortKey(sortConfig.key, hiddenRecordFields);
    if (sortKey) {
      records.sort((a, b) => {
        let aValue = a[sortKey as keyof DefectRecord];
        let bValue = b[sortKey as keyof DefectRecord];

        if (typeof aValue === "boolean" && typeof bValue === "boolean") {
          return sortConfig.direction === "asc"
            ? Number(aValue) - Number(bValue)
            : Number(bValue) - Number(aValue);
        }

        if (aValue === null || aValue === undefined) aValue = "";
        if (bValue === null || bValue === undefined) bValue = "";

        const aString = String(aValue);
        const bString = String(bValue);

        return sortConfig.direction === "asc"
          ? aString.localeCompare(bString)
          : bString.localeCompare(aString);
      });
    }

    return records;
  };

  return {
    filter: resolvedFilter,
    setFilter,
    visibilityFilter: resolvedVisibility,
    setVisibilityFilter,
    statusButtons,
    visibilityButtons,
    searchQuery,
    setSearchQuery,
    sortConfig,
    handleSort,
    getFilteredRecords,
  };
};
