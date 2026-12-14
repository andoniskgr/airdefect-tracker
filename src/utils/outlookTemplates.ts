import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  type DocumentData,
} from "firebase/firestore";
import { deleteObject, getBlob, ref, uploadBytes } from "firebase/storage";
import { db, storage } from "./firebaseDB";
import {
  outlookTemplateDisplayName,
  outlookTemplateFileName,
  outlookTemplateRejectReason,
  outlookTemplateStoragePath,
} from "./outlookTemplateFiles";

const COLLECTION_NAME = "outlookTemplates";

export interface OutlookTemplate {
  id: string;
  name: string;
  fileName: string;
  storagePath: string;
  size: number;
  uploadedByUid: string;
  uploadedBy: string;
}

export interface OutlookTemplateActor {
  uid: string;
  label: string;
}

function mapTemplate(id: string, data: DocumentData): OutlookTemplate | null {
  if (typeof data.fileName !== "string" || typeof data.storagePath !== "string") {
    return null;
  }
  const fileName = outlookTemplateFileName(data.fileName);
  return {
    id,
    name:
      typeof data.name === "string" && data.name.trim()
        ? data.name.trim()
        : outlookTemplateDisplayName(fileName),
    fileName,
    storagePath: data.storagePath,
    size: typeof data.size === "number" ? data.size : 0,
    uploadedByUid: typeof data.uploadedByUid === "string" ? data.uploadedByUid : "",
    uploadedBy: typeof data.uploadedBy === "string" ? data.uploadedBy : "",
  };
}

export function subscribeOutlookTemplates(
  onChange: (templates: OutlookTemplate[]) => void,
  onError: (error: unknown) => void,
): () => void {
  return onSnapshot(
    collection(db, COLLECTION_NAME),
    (snapshot) => {
      const templates = snapshot.docs
        .map((entry) => mapTemplate(entry.id, entry.data()))
        .filter((entry): entry is OutlookTemplate => entry !== null)
        .sort((left, right) => left.name.localeCompare(right.name, undefined, { sensitivity: "base" }));
      onChange(templates);
    },
    onError,
  );
}

export async function uploadOutlookTemplate(file: File, actor: OutlookTemplateActor): Promise<OutlookTemplate> {
  const reason = outlookTemplateRejectReason(file);
  if (reason) {
    throw new Error(reason);
  }

  const fileName = outlookTemplateFileName(file.name);
  const existing = await getDocs(query(collection(db, COLLECTION_NAME), where("fileName", "==", fileName)));
  const templateId = existing.empty ? doc(collection(db, COLLECTION_NAME)).id : existing.docs[0].id;
  const storagePath = outlookTemplateStoragePath(templateId);
  const template: OutlookTemplate = {
    id: templateId,
    name: outlookTemplateDisplayName(fileName),
    fileName,
    storagePath,
    size: file.size,
    uploadedByUid: actor.uid,
    uploadedBy: actor.label,
  };

  await uploadBytes(ref(storage, storagePath), file, {
    contentType: "application/vnd.ms-outlook",
  });

  try {
    await setDoc(doc(db, COLLECTION_NAME, templateId), {
      name: template.name,
      fileName: template.fileName,
      storagePath: template.storagePath,
      size: template.size,
      uploadedByUid: template.uploadedByUid,
      uploadedBy: template.uploadedBy,
      uploadedAt: serverTimestamp(),
    });
  } catch (error) {
    await deleteObject(ref(storage, storagePath)).catch(() => undefined);
    throw error;
  }

  return template;
}

export async function deleteOutlookTemplate(template: OutlookTemplate): Promise<void> {
  await deleteObject(ref(storage, template.storagePath)).catch(() => undefined);
  await deleteDoc(doc(db, COLLECTION_NAME, template.id));
}

// Browsers cannot launch Outlook directly. An .oft download is the file Outlook
// opens as a new message when the person opens it.
export async function openOutlookTemplate(template: OutlookTemplate): Promise<void> {
  const blob = await getBlob(ref(storage, template.storagePath));
  const url = URL.createObjectURL(new Blob([blob], { type: "application/vnd.ms-outlook" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = template.fileName.toLowerCase().endsWith(".oft") ? template.fileName : `${template.fileName}.oft`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
