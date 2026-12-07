import { format } from "date-fns";
import { toast } from "sonner";
import { deleteRecord, deleteRecordsByDate, deleteRecordsByDates, deleteAllRecords, saveArchivedDate, saveArchivedDates, removeArchivedDate, removeArchivedDates, getUserArchivedDates, saveRecord } from "../../utils/firebaseDB";
import { notifyDefectRecordChange } from "../../utils/defectNotifications";
import { DefectRecord } from "../../components/defect-records/DefectRecord.types";
import { trackFieldChanges, createInitialHistory } from "../../utils/historyUtils";
import {
  isRecordFieldVisible,
  type HideableRecordField,
} from "../../utils/recordFieldVisibility";
import { Dispatch, SetStateAction, useEffect, useState } from "react";
import { useAuth } from "../../context/AuthContext";

export const useRecordOperations = (
  userEmail: string | null | undefined,
  setArchivedDates?: Dispatch<SetStateAction<string[]>>
) => {
  const { userData } = useAuth();
  const changedBy = userData?.userCode || userEmail || "unknown";
  const [archivedDatesLoaded, setArchivedDatesLoaded] = useState(false);

  useEffect(() => {
    if (userEmail && setArchivedDates) {
      setArchivedDatesLoaded(false);

      const loadArchivedDates = async () => {
        try {
          const dates = await getUserArchivedDates(userEmail);
          setArchivedDates(dates);
          localStorage.setItem('archivedDates', JSON.stringify(dates));
        } catch (error) {
        } finally {
          setArchivedDatesLoaded(true);
        }
      };

      loadArchivedDates();
    } else {
      setArchivedDatesLoaded(false);
    }
  }, [userEmail, setArchivedDates]);

  const handleDeleteRecord = async (id: string) => {
    try {
      await deleteRecord(id, userEmail);
      toast.success("Record deleted successfully!");
    } catch (error) {
      toast.error("Failed to delete record: " + (error instanceof Error ? error.message : "Unknown error"));
    }
  };

  const handleToggleVisibility = async (record: DefectRecord) => {
    try {
      // Security check: Only allow the record creator to toggle visibility
      if (record.createdBy !== userEmail) {
        toast.error("You can only change visibility of records you created");
        return;
      }

      // Handle existing records that might not have isPublic field (default to false)
      const currentVisibility = record.isPublic ?? false;
      const newVisibility = !currentVisibility;
      
      // Create a clean updates object with only the fields we want to update
      const updates = { 
        isPublic: newVisibility,
        updatedBy: userEmail || 'unknown',
        updatedAt: new Date().toISOString()
      };
      
      // Create a complete record object by merging old record with updates
      const updatedRecord: DefectRecord = {
        ...record,
        ...updates
      } as DefectRecord;

      // Track the field change for history
      const changes = trackFieldChanges(record, updatedRecord, changedBy);
      if (changes.length > 0) {
        updatedRecord.history = [...(record.history || []), ...changes];
      }

      await saveRecord(updatedRecord);
      notifyDefectRecordChange(updatedRecord, updatedRecord.id, "updated");
      
      const visibilityText = newVisibility ? 'public' : 'private';
      toast.success(`Record is now ${visibilityText}!`);
    } catch (error) {
      toast.error("Failed to update visibility: " + (error instanceof Error ? error.message : "Unknown error"));
    }
  };

  const handleUpdateRecord = async (id: string, updates: Partial<DefectRecord>, oldRecord?: DefectRecord) => {
    try {
      // Create a complete record object by merging old record with updates
      const updatedRecord: DefectRecord = {
        ...oldRecord, // Start with the old record to ensure all fields are present
        ...updates,   // Apply the updates
        id,           // Ensure ID is correct
        updatedBy: userEmail || undefined,
        updatedAt: new Date().toISOString()
      } as DefectRecord;

      // Track changes if old record is provided
      if (oldRecord) {
        const changes = trackFieldChanges(oldRecord, updatedRecord, changedBy);
        if (changes.length > 0) {
          updatedRecord.history = [...(oldRecord.history || []), ...changes];
        }
      }
      
      await saveRecord(updatedRecord);
      notifyDefectRecordChange(updatedRecord, updatedRecord.id, "updated");
      // Toast messages are handled by the calling component
    } catch (error) {
      throw error; // Re-throw to let the calling component handle the error
    }
  };
  
  const handleDeleteAllByDate = async (date: string) => {
    try {
      await deleteRecordsByDate(date, userEmail);
      toast.success(`All records for ${format(new Date(date), 'dd/MM/yyyy')} deleted successfully!`);
    } catch (error) {
      toast.error("Failed to delete records: " + (error instanceof Error ? error.message : "Unknown error"));
    }
  };

  const archiveDate = async (date: string) => {
    if (!userEmail) {
      toast.error("You must be logged in to archive dates");
      return false;
    }
    
    try {
      // Save to Firebase
      await saveArchivedDate(userEmail, date);
      
      // Update localStorage as a backup
      const archivedDatesJSON = localStorage.getItem('archivedDates') || '[]';
      const archivedDates = JSON.parse(archivedDatesJSON) as string[];
      
      if (!archivedDates.includes(date)) {
        archivedDates.push(date);
        localStorage.setItem('archivedDates', JSON.stringify(archivedDates));
      }
      
      toast.success(`Date ${format(new Date(date), 'dd/MM/yyyy')} archived successfully!`);
      return true;
    } catch (error) {
      toast.error("Failed to archive date");
      return false;
    }
  };

  const archiveDatesSilent = async (dates: string[]) => {
    if (!userEmail || dates.length === 0) return false;

    try {
      await saveArchivedDates(userEmail, dates);

      const archivedDatesJSON = localStorage.getItem('archivedDates') || '[]';
      const storedDates = JSON.parse(archivedDatesJSON) as string[];
      const merged = [...new Set([...storedDates, ...dates])];
      localStorage.setItem('archivedDates', JSON.stringify(merged));

      return true;
    } catch (error) {
      return false;
    }
  };

  const unarchiveDateSilent = async (date: string) => {
    if (!userEmail) return false;

    try {
      await removeArchivedDate(userEmail, date);

      const archivedDatesJSON = localStorage.getItem('archivedDates') || '[]';
      const storedDates = JSON.parse(archivedDatesJSON) as string[];
      const updatedDates = storedDates.filter((d) => d !== date);
      localStorage.setItem('archivedDates', JSON.stringify(updatedDates));

      return true;
    } catch (error) {
      return false;
    }
  };

  const unarchiveDate = async (date: string) => {
    if (!userEmail) {
      toast.error("You must be logged in to unarchive dates");
      return false;
    }
    
    try {
      // Remove from Firebase
      await removeArchivedDate(userEmail, date);
      
      // Update localStorage as a backup
      const archivedDatesJSON = localStorage.getItem('archivedDates') || '[]';
      const archivedDates = JSON.parse(archivedDatesJSON) as string[];
      const updatedDates = archivedDates.filter(d => d !== date);
      localStorage.setItem('archivedDates', JSON.stringify(updatedDates));
      
      // Update state if setter provided
      if (setArchivedDates) {
        setArchivedDates(updatedDates);
      }
      
      toast.success(`Date ${format(new Date(date), 'dd/MM/yyyy')} unarchived successfully!`);
      return true;
    } catch (error) {
      toast.error("Failed to unarchive date");
      return false;
    }
  };

  const unarchiveMultipleDates = async (dates: string[]) => {
    if (!userEmail) {
      toast.error("You must be logged in to unarchive dates");
      return false;
    }

    if (dates.length === 0) {
      toast.error("Please select at least one date to unarchive");
      return false;
    }

    try {
      await removeArchivedDates(userEmail, dates);

      const archivedDatesJSON = localStorage.getItem('archivedDates') || '[]';
      const archivedDates = JSON.parse(archivedDatesJSON) as string[];
      const datesSet = new Set(dates);
      const updatedDates = archivedDates.filter((d) => !datesSet.has(d));
      localStorage.setItem('archivedDates', JSON.stringify(updatedDates));

      if (setArchivedDates) {
        setArchivedDates(updatedDates);
      }

      toast.success(`Successfully unarchived ${dates.length} date(s)!`);
      return true;
    } catch (error) {
      toast.error("Failed to unarchive dates");
      return false;
    }
  };

  const exportToExcel = (getRecords: () => DefectRecord[]) => {
    try {
      const recordsToExport = getRecords();
      
      if (recordsToExport.length === 0) {
        toast.error("No records to export");
        return;
      }
      
      const columns: {
        header: string;
        field?: HideableRecordField;
        value: (record: DefectRecord) => string;
      }[] = [
        { header: "TIME", field: "time", value: (record) => record.time },
        { header: "A/C", value: (record) => record.registration },
        { header: "STAND", value: (record) => record.station },
        { header: "REPORTED DEFECT", value: (record) => record.defect },
        { header: "ACTION TAKEN", value: (record) => record.remarks },
        {
          header: "RESET",
          field: "rst",
          value: (record) => (record.rst ? "YES" : "NO"),
        },
        {
          header: "DELAY",
          field: "dly",
          value: (record) => (record.dly ? "YES" : "NO"),
        },
        {
          header: "OK",
          field: "ok",
          value: (record) => (record.ok ? "YES" : "NO"),
        },
      ];
      const visibleColumns = columns.filter(
        (column) =>
          !column.field ||
          isRecordFieldVisible(userData?.hiddenRecordFields, column.field)
      );
      const headers = visibleColumns.map((column) => column.header);
      const data = recordsToExport.map((record) =>
        visibleColumns.map((column) => column.value(record))
      );
      
      let csvContent = headers.join(',') + '\n';
      data.forEach(row => {
        const formattedRow = row.map(cell => {
          if (typeof cell === 'string' && (cell.includes(',') || cell.includes('"'))) {
            return `"${cell.replace(/"/g, '""')}"`;
          }
          return cell;
        });
        csvContent += formattedRow.join(',') + '\n';
      });
      
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      
      const link = document.createElement('a');
      const url = URL.createObjectURL(blob);
      link.setAttribute('href', url);
      link.setAttribute('download', `defect-records-${format(new Date(), 'yyyy-MM-dd')}.csv`);
      link.style.visibility = 'hidden';
      
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      
      toast.success("Excel export completed successfully");
    } catch (error) {
      toast.error("Failed to export to Excel");
    }
  };

  const handleDeleteMultipleDates = async (dates: string[]) => {
    try {
      await deleteRecordsByDates(dates, userEmail);
      toast.success(`Successfully deleted records from ${dates.length} date(s)!`);
    } catch (error) {
      toast.error("Failed to delete records: " + (error instanceof Error ? error.message : "Unknown error"));
    }
  };

  const handleDeleteAllRecords = async () => {
    try {
      await deleteAllRecords(userEmail);
      toast.success("All records deleted successfully!");
    } catch (error) {
      toast.error("Failed to delete all records: " + (error instanceof Error ? error.message : "Unknown error"));
    }
  };

  return {
    handleDeleteRecord,
    handleUpdateRecord,
    handleToggleVisibility,
    handleDeleteAllByDate,
    handleDeleteMultipleDates,
    handleDeleteAllRecords,
    archiveDate,
    archiveDatesSilent,
    unarchiveDate,
    unarchiveMultipleDates,
    unarchiveDateSilent,
    archivedDatesLoaded,
    exportToExcel
  };
};
