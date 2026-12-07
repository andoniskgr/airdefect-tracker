/** Max characters for defect / remarks in the records table and add/edit forms. */
export const DEFECT_FIELD_MAX_LENGTH = 100;
export const REMARKS_FIELD_MAX_LENGTH = 100;

export interface RecordHistoryEntry {
  id: string;
  recordId: string;
  field: string;
  oldValue: any;
  newValue: any;
  changedBy: string;
  changedAt: string;
  changeType: 'create' | 'update' | 'delete';
}

/** A dated note on a defect record. Only administrators can change these. */
export interface TimelineEntry {
  id: string;
  /** When the event happened (ISO-8601). */
  occurredAt: string;
  note: string;
  createdBy: string;
  createdAt: string;
  updatedBy?: string;
  updatedAt?: string;
}

export interface DefectRecord {
  id: string;
  date: string;
  time: string;
  registration: string;
  station: string;
  defect: string;
  remarks: string;
  eta: string;
  std: string;
  upd: string;
  nxs: boolean;
  rst: boolean;
  dly: boolean;  // New DLY field
  sl: boolean;
  ok: boolean;
  pln: boolean;
  isPublic: boolean;  // New field for public/private visibility
  status?: string;
  createdBy?: string;
  createdAt?: string;
  updatedBy?: string;
  updatedAt?: string;
  history?: RecordHistoryEntry[];
  timeline?: TimelineEntry[];
}

export type ExportType = 'pdf' | 'excel';

// Field mapping for Excel export
export interface ExcelColumnMapping {
  header: string;
  field: keyof DefectRecord | ((record: DefectRecord) => string);
}
