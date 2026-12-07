import { Button } from "@/components/ui/button";
import { FileSpreadsheet, Plus, Filter, Printer } from "lucide-react";
import { DefectRecord } from "./DefectRecord.types";
import { useIsMobile } from "@/hooks/use-mobile";
import { useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { printDefectRecords } from "@/utils/printDefectRecords";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
  DrawerFooter,
  DrawerClose,
} from "@/components/ui/drawer";
import { SearchInput } from "./SearchInput";
import {
  describeFilterButton,
  isRecordActionVisible,
  type FilterButtonConfig,
} from "@/utils/filterButtonLogic";

interface FilterButtonsProps {
  statusButtons: FilterButtonConfig[];
  visibilityButtons: FilterButtonConfig[];
  filter: string | null;
  setFilter: (filter: string) => void;
  visibilityFilter: string | null;
  setVisibilityFilter: (visibilityFilter: string) => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  exportToExcel: () => void;
  onAddRecord: () => void;
  records: DefectRecord[];
}

const buttonClass = (active: boolean, extra = "") =>
  `uppercase font-semibold ${extra} ${
    active
      ? "bg-slate-700 text-white"
      : "bg-white text-slate-800 border-slate-300 hover:bg-slate-100"
  }`;

export const FilterButtons = ({
  statusButtons,
  visibilityButtons,
  filter,
  setFilter,
  visibilityFilter,
  setVisibilityFilter,
  searchQuery,
  setSearchQuery,
  exportToExcel,
  onAddRecord,
  records,
}: FilterButtonsProps) => {
  const isMobile = useIsMobile();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const { getUserData, userData } = useAuth();
  const showExcel = isRecordActionVisible(userData?.hiddenRecordActions, "excel");
  const showPrint = isRecordActionVisible(userData?.hiddenRecordActions, "print");

  const handlePrint = async () => {
    await printDefectRecords(records, {
      hiddenRecordFields: userData?.hiddenRecordFields,
      getUserCode: async () => {
        const userData = await getUserData();
        return userData?.userCode;
      },
    });
  };

  const renderChoice = (
    button: FilterButtonConfig,
    selected: boolean,
    onSelect: () => void,
    className: string,
    size?: "sm" | "default"
  ) => (
    <Button
      key={button.id}
      onClick={onSelect}
      size={size}
      variant={selected ? "default" : "outline"}
      title={describeFilterButton(button)}
      aria-pressed={selected}
      data-filter-id={button.id}
      className={buttonClass(selected, className)}
    >
      {button.label}
    </Button>
  );

  const renderMobileFilters = () => (
    <>
      <div className="mb-4 p-2 bg-slate-100 rounded-md shadow-md">
        <div className="mb-3">
          <SearchInput
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            placeholder="Search records..."
            className="w-full"
          />
        </div>
        <div className="flex justify-between items-center">
          <Button
            onClick={() => setFiltersOpen(true)}
            variant="outline"
            className="text-sm uppercase font-semibold bg-white text-slate-800 border-slate-300 hover:bg-slate-100"
          >
            <Filter className="mr-2 h-4 w-4" /> Filters
          </Button>

          <div className="flex gap-2">
            <Button
              onClick={onAddRecord}
              className="bg-slate-700 text-white hover:bg-slate-800"
            >
              <Plus className="h-4 w-4" />
              <span className="sr-only">Add Record</span>
            </Button>
          </div>
        </div>
      </div>

      <Drawer open={filtersOpen} onOpenChange={setFiltersOpen}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>Filter Records</DrawerTitle>
            <DrawerDescription>
              Select a filter to apply to your records
            </DrawerDescription>
          </DrawerHeader>
          <div className="grid gap-3 p-4">
            {statusButtons.map((button) =>
              renderChoice(
                button,
                filter === button.id,
                () => {
                  setFilter(button.id);
                  setFiltersOpen(false);
                },
                "text-sm w-full"
              )
            )}
          </div>
          {visibilityButtons.length > 0 && (
            <div className="border-t px-4 pt-4">
              <h3 className="text-sm font-semibold mb-3 text-slate-700">
                Visibility
              </h3>
              <div className="grid gap-2">
                {visibilityButtons.map((button) =>
                  renderChoice(
                    button,
                    visibilityFilter === button.id,
                    () => {
                      setVisibilityFilter(button.id);
                      setFiltersOpen(false);
                    },
                    "text-sm w-full"
                  )
                )}
              </div>
            </div>
          )}
          <DrawerFooter>
            <DrawerClose asChild>
              <Button variant="outline">Close</Button>
            </DrawerClose>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </>
  );

  const renderDesktopFilters = () => (
    <div className="mb-4 p-2 bg-slate-100 rounded-md shadow-md">
      <div className="mb-3">
        <SearchInput
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          placeholder="Search records..."
          className="max-w-md"
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2 items-center">
          {statusButtons.map((button) =>
            renderChoice(
              button,
              filter === button.id,
              () => setFilter(button.id),
              "text-sm"
            )
          )}
          {visibilityButtons.length > 0 && (
            <div className="flex flex-wrap items-center gap-1 border-l border-slate-300 pl-3 ml-1">
              <span className="text-xs text-slate-600 mr-1">Visibility:</span>
              {visibilityButtons.map((button) =>
                renderChoice(
                  button,
                  visibilityFilter === button.id,
                  () => setVisibilityFilter(button.id),
                  "text-xs",
                  "sm"
                )
              )}
            </div>
          )}
          {showExcel && (
            <Button
              onClick={exportToExcel}
              variant="outline"
              data-action="excel"
              className="text-sm uppercase ml-2 bg-white text-slate-800 border-slate-300 hover:bg-slate-100 font-semibold"
            >
              <FileSpreadsheet className="mr-2 h-4 w-4" /> Excel
            </Button>
          )}
          {showPrint && (
            <Button
              onClick={handlePrint}
              variant="outline"
              data-action="print"
              className="text-sm uppercase ml-2 bg-white text-slate-800 border-slate-300 hover:bg-slate-100 font-semibold"
            >
              <Printer className="mr-2 h-4 w-4" /> Print
            </Button>
          )}
        </div>

        <Button
          onClick={onAddRecord}
          className="bg-slate-700 text-white hover:bg-slate-800"
        >
          <Plus className="mr-2 h-4 w-4" />
          Add Record
        </Button>
      </div>
    </div>
  );

  return isMobile ? renderMobileFilters() : renderDesktopFilters();
};
