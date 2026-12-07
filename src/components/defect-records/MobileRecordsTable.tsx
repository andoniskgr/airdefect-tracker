import React, { useState } from "react";
import { DefectRecord, TimelineEntry } from "./DefectRecord.types";
import { format } from "date-fns";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";
import { MobileEditDefectModal } from "./MobileEditDefectModal";
import { HistoryModal } from "./HistoryModal";
import { TimelineModal } from "./TimelineModal";
import { RegistrationContextMenu } from "./RegistrationContextMenu";
import { printDefectRecords } from "@/utils/printDefectRecords";
import { useAuth } from "@/context/AuthContext";
import { isRecordActionVisible } from "@/utils/filterButtonLogic";
import {
  isRecordFieldVisible,
  type HideableRecordField,
} from "@/utils/recordFieldVisibility";
import { toast } from "sonner";

interface MobileRecordsTableProps {
  records: DefectRecord[];
  handleEditRecord: (record: DefectRecord) => void;
  handleDeleteRecord: (id: string) => void;
  handleUpdateRecord: (
    id: string,
    updates: Partial<DefectRecord>,
    oldRecord?: DefectRecord
  ) => void | Promise<void>;
  handleToggleVisibility: (record: DefectRecord) => void;
  currentUserEmail?: string | null;
  isArchiveView?: boolean;
}

export const MobileRecordsTable = ({
  records,
  handleEditRecord,
  handleDeleteRecord,
  handleUpdateRecord,
  handleToggleVisibility,
  currentUserEmail,
  isArchiveView = false,
}: MobileRecordsTableProps) => {
  const [selectedRecord, setSelectedRecord] = useState<DefectRecord | null>(
    null
  );
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [timelineRecordId, setTimelineRecordId] = useState<string | null>(null);
  const [historyRecordId, setHistoryRecordId] = useState<string | null>(null);
  const isMobile = useIsMobile();
  const { getUserData, userData } = useAuth();
  const showPrint = isRecordActionVisible(
    userData?.hiddenRecordActions,
    "print"
  );
  const showField = (field: HideableRecordField) =>
    isRecordFieldVisible(userData?.hiddenRecordFields, field);

  const groupRecordsByDate = () => {
    const groups: { [key: string]: DefectRecord[] } = {};

    records.forEach((record) => {
      const dateKey = format(new Date(record.date), "yyyy-MM-dd");
      if (!groups[dateKey]) {
        groups[dateKey] = [];
      }
      groups[dateKey].push(record);
    });

    return Object.keys(groups)
      .sort((a, b) => new Date(b).getTime() - new Date(a).getTime())
      .map((dateKey) => ({
        date: dateKey,
        formattedDate: format(new Date(dateKey), "dd/MM/yyyy"),
        records: groups[dateKey].sort((a, b) => a.time.localeCompare(b.time)),
      }));
  };

  const groupedRecords = groupRecordsByDate();

  const handleRecordClick = (record: DefectRecord) => {
    setSelectedRecord(record);
    setIsEditModalOpen(true);
  };

  const handleEditSubmit = (updatedRecord: DefectRecord) => {
    // Pass the original record as the third parameter for change tracking
    handleUpdateRecord(updatedRecord.id, updatedRecord, selectedRecord);
    setIsEditModalOpen(false);
    setSelectedRecord(null);
  };

  const handleEditCancel = () => {
    setIsEditModalOpen(false);
    setSelectedRecord(null);
  };

  const openServiceOrder = (
    registration: string,
    type?: "defect" | "mel"
  ) => {
    const params = new URLSearchParams({ aircraft: registration });
    if (type) params.set("type", type);
    window.open(`/service-order?${params.toString()}`, "_blank");
  };

  const handlePrintRecord = async (record: DefectRecord) => {
    const opened = await printDefectRecords([record], {
      title: `Defect Record - ${record.registration || "Record"}`,
      hiddenRecordFields: userData?.hiddenRecordFields,
      getUserCode: async () => {
        const data = await getUserData();
        return data?.userCode;
      },
    });
    if (!opened) {
      toast.error("Allow pop-ups to print this record");
    }
  };

  const handleSaveTimeline = async (
    record: DefectRecord,
    timeline: TimelineEntry[]
  ) => {
    await handleUpdateRecord(record.id, { timeline }, record);
  };

  const timelineRecord =
    records.find((record) => record.id === timelineRecordId) ?? null;
  const historyRecord =
    records.find((record) => record.id === historyRecordId) ?? null;

  const getRowColorClass = (record: DefectRecord) => {
    if (showField("nxs") && record.nxs) return "bg-cyan-200 text-slate-800";
    if (showField("ok") && record.ok) return "bg-green-200 text-slate-800";
    if (showField("sl") && record.sl) return "bg-yellow-200 text-slate-800";
    return "bg-white text-slate-800";
  };

  if (!isMobile) {
    return null; // Only show on mobile
  }

  return (
    <div className="w-full">
      {records.length === 0 ? (
        <div className="text-center py-8 text-lg text-gray-500 bg-white rounded-lg">
          No records found
        </div>
      ) : (
        <div className="space-y-4">
          {groupedRecords.map((group) => (
            <div
              key={group.date}
              className="bg-white rounded-lg shadow-sm border"
            >
              {/* Date Header */}
              <div className="bg-gray-50 px-4 py-3 border-b">
                <h3 className="text-lg font-semibold text-gray-800">
                  {group.formattedDate}
                </h3>
                <p className="text-sm text-gray-600">
                  {group.records.length} record
                  {group.records.length !== 1 ? "s" : ""}
                </p>
              </div>

              {/* Records List */}
              <div className="divide-y divide-gray-200">
                {group.records.map((record) => (
                  <div
                    key={record.id}
                    className={cn(
                      "p-4 cursor-pointer transition-colors mobile-record-card",
                      getRowColorClass(record),
                      "hover:opacity-80"
                    )}
                    onClick={() => handleRecordClick(record)}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center space-x-3 mb-2">
                          {showField("time") && (
                            <span className="text-sm font-medium text-gray-900 bg-blue-100 px-2 py-1 rounded shadow-sm">
                              {record.time}
                            </span>
                          )}
                          <RegistrationContextMenu
                            onDefectServiceOrder={() =>
                              openServiceOrder(record.registration, "defect")
                            }
                            onMelServiceOrder={() =>
                              openServiceOrder(record.registration, "mel")
                            }
                            onTimeline={() => setTimelineRecordId(record.id)}
                            onPrint={() => {
                              void handlePrintRecord(record);
                            }}
                            showPrint={showPrint}
                            onHistory={() => setHistoryRecordId(record.id)}
                            onManagerial={() =>
                              toast.info("Managerial functionality coming soon!")
                            }
                          >
                            <span
                              className="text-sm font-medium text-gray-900 bg-green-100 px-2 py-1 rounded shadow-sm cursor-context-menu"
                              title="Right-click for timeline, print, and more"
                              onClick={(event) => event.stopPropagation()}
                            >
                              {record.registration}
                            </span>
                          </RegistrationContextMenu>
                          <span className="text-sm font-medium text-gray-900 bg-yellow-100 px-2 py-1 rounded shadow-sm">
                            {record.station}
                          </span>
                        </div>
                        <p className="text-sm text-gray-700 line-clamp-2">
                          {record.defect}
                        </p>
                        {record.remarks && (
                          <p className="text-xs text-gray-500 mt-1 line-clamp-1">
                            {record.remarks}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center space-x-2 ml-4">
                        {/* Color coding is handled by getRowColorClass - no labels needed */}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Edit Modal */}
      {selectedRecord && (
        <MobileEditDefectModal
          isOpen={isEditModalOpen}
          onOpenChange={setIsEditModalOpen}
          record={selectedRecord}
          onUpdate={handleEditSubmit}
          onCancel={handleEditCancel}
        />
      )}
      <HistoryModal
        isOpen={historyRecord !== null}
        onOpenChange={(open) => {
          if (!open) setHistoryRecordId(null);
        }}
        record={historyRecord}
      />
      <TimelineModal
        isOpen={timelineRecord !== null}
        onOpenChange={(open) => {
          if (!open) setTimelineRecordId(null);
        }}
        record={timelineRecord}
        onSave={(timeline) => {
          if (!timelineRecord) return;
          return handleSaveTimeline(timelineRecord, timeline);
        }}
      />
    </div>
  );
};
