import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
} from "firebase/firestore";
import { auth, db } from "./firebaseDB";
import {
  base64ToBytes,
  bytesToBase64,
  joinTemplateChunks,
  outlookTemplateDisplayName,
  outlookTemplateFileName,
  outlookTemplateRejectReason,
  outlookTemplateRenamePlan,
  splitTemplateBytes,
} from "./outlookTemplateFiles";
import { outlookLaunchPlan, parseOutlookTemplate } from "./outlookTemplateMessage";

// Signed-in users can already read and write archivedDates. Archive dates are
// stored under each person's email, so templates use their own document ids.
const COLLECTION_NAME = "archivedDates";
const TEMPLATE_KIND = "outlook-template";
const CHUNK_KIND = "outlook-template-chunk";

export interface OutlookTemplate {
  id: string;
  name: string;
  fileName: string;
  size: number;
  uploadedByUid: string;
  uploadedBy: string;
}

export interface OutlookTemplateActor {
  uid: string;
  label: string;
}

function mapTemplate(id: string, data: DocumentData): OutlookTemplate | null {
  if (data.kind !== TEMPLATE_KIND || typeof data.fileName !== "string") {
    return null;
  }
  const fileName = outlookTemplateFileName(data.fileName);
  return {
    id,
    name: outlookTemplateDisplayName(
      typeof data.name === "string" && data.name.trim() ? data.name : fileName,
    ),
    fileName,
    size: typeof data.size === "number" ? data.size : 0,
    uploadedByUid: typeof data.uploadedByUid === "string" ? data.uploadedByUid : "",
    uploadedBy: typeof data.uploadedBy === "string" ? data.uploadedBy : "",
  };
}

async function assertCurrentUserIsAdmin(): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error("Only an administrator can add, rename, or delete templates.");
  }
  const snapshot = await getDoc(doc(db, "users", uid));
  if (snapshot.data()?.role !== "admin") {
    throw new Error("Only an administrator can add, rename, or delete templates.");
  }
}

function templatesQuery() {
  return query(collection(db, COLLECTION_NAME), where("kind", "==", TEMPLATE_KIND));
}

export function subscribeOutlookTemplates(
  onChange: (templates: OutlookTemplate[]) => void,
  onError: (error: unknown) => void,
): () => void {
  return onSnapshot(
    templatesQuery(),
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

async function readTemplateBytes(templateId: string, chunkCount: number): Promise<Uint8Array> {
  const chunks = await Promise.all(
    Array.from({ length: chunkCount }, async (_, index) => {
      const snapshot = await getDoc(doc(db, COLLECTION_NAME, `${templateId}_${index}`));
      const data = snapshot.data()?.data;
      if (!snapshot.exists() || typeof data !== "string") {
        throw new Error("That template file is incomplete.");
      }
      return base64ToBytes(data);
    }),
  );
  return joinTemplateChunks(chunks);
}

export async function uploadOutlookTemplate(file: File, actor: OutlookTemplateActor): Promise<OutlookTemplate> {
  await assertCurrentUserIsAdmin();
  const reason = outlookTemplateRejectReason(file);
  if (reason) {
    throw new Error(reason);
  }

  const fileName = outlookTemplateFileName(file.name);
  const encoded = splitTemplateBytes(new Uint8Array(await file.arrayBuffer())).map((part) => bytesToBase64(part));
  const existingSnap = await getDocs(templatesQuery());
  const existing = existingSnap.docs.find((entry) => entry.data().fileName === fileName);
  const templateId = existing?.id ?? `oft_${doc(collection(db, COLLECTION_NAME)).id}`;
  const previousChunkCount = existing?.data()?.chunkCount;
  const previousChunks = typeof previousChunkCount === "number" ? previousChunkCount : 0;
  const template: OutlookTemplate = {
    id: templateId,
    name: outlookTemplateDisplayName(fileName),
    fileName,
    size: file.size,
    uploadedByUid: actor.uid,
    uploadedBy: actor.label,
  };

  const batch = writeBatch(db);
  encoded.forEach((data, index) => {
    batch.set(doc(db, COLLECTION_NAME, `${templateId}_${index}`), {
      kind: CHUNK_KIND,
      templateId,
      index,
      data,
    });
  });
  for (let index = encoded.length; index < previousChunks; index += 1) {
    batch.delete(doc(db, COLLECTION_NAME, `${templateId}_${index}`));
  }
  batch.set(doc(db, COLLECTION_NAME, templateId), {
    kind: TEMPLATE_KIND,
    name: template.name,
    fileName: template.fileName,
    size: template.size,
    chunkCount: encoded.length,
    uploadedByUid: template.uploadedByUid,
    uploadedBy: template.uploadedBy,
    uploadedAt: serverTimestamp(),
  });
  await batch.commit();
  return template;
}

export async function renameOutlookTemplate(template: OutlookTemplate, nextName: string): Promise<OutlookTemplate> {
  await assertCurrentUserIsAdmin();
  const plan = outlookTemplateRenamePlan(nextName);
  if ("error" in plan) {
    throw new Error(plan.error);
  }
  if (plan.name === template.name && plan.fileName === template.fileName) {
    return template;
  }
  const existingSnap = await getDocs(templatesQuery());
  const clash = existingSnap.docs.some((entry) => {
    if (entry.id === template.id) {
      return false;
    }
    const label = outlookTemplateDisplayName(
      typeof entry.data().name === "string" && entry.data().name.trim() ? entry.data().name : String(entry.data().fileName ?? ""),
    );
    return label.toLowerCase() === plan.name.toLowerCase();
  });
  if (clash) {
    throw new Error("An email with that name already exists.");
  }
  await updateDoc(doc(db, COLLECTION_NAME, template.id), {
    name: plan.name,
    fileName: plan.fileName,
  });
  return { ...template, name: plan.name, fileName: plan.fileName };
}

export async function deleteOutlookTemplate(template: OutlookTemplate): Promise<void> {
  await assertCurrentUserIsAdmin();
  const snapshot = await getDoc(doc(db, COLLECTION_NAME, template.id));
  const chunkCount = typeof snapshot.data()?.chunkCount === "number" ? snapshot.data().chunkCount : 0;
  const batch = writeBatch(db);
  for (let index = 0; index < chunkCount; index += 1) {
    batch.delete(doc(db, COLLECTION_NAME, `${template.id}_${index}`));
  }
  batch.delete(doc(db, COLLECTION_NAME, template.id));
  await batch.commit();
}

export interface OutlookTemplateOpenResult {
  mode: "outlook" | "download";
  hasAttachments: boolean;
}

// The .oft file is opened in Outlook when the message fits in a mail link.
// A link the mail app cannot accept is downloaded so the full template is kept.
export async function openOutlookTemplate(template: OutlookTemplate): Promise<OutlookTemplateOpenResult> {
  const bytes = await loadTemplateBytes(template);
  const parsed = parseOutlookTemplate(bytes);
  const plan = parsed ? outlookLaunchPlan(parsed) : null;
  if (!plan) {
    downloadTemplateBytes(bytes, template.fileName);
    return { mode: "download", hasAttachments: parsed?.hasAttachments ?? false };
  }
  launchMailClient(plan.url);
  return { mode: "outlook", hasAttachments: plan.hasAttachments };
}

export async function downloadOutlookTemplate(template: OutlookTemplate): Promise<void> {
  downloadTemplateBytes(await loadTemplateBytes(template), template.fileName);
}

async function loadTemplateBytes(template: OutlookTemplate): Promise<Uint8Array> {
  const snapshot = await getDoc(doc(db, COLLECTION_NAME, template.id));
  const chunkCount = snapshot.data()?.chunkCount;
  if (!snapshot.exists() || typeof chunkCount !== "number" || chunkCount < 1) {
    throw new Error("That template file is incomplete.");
  }
  return readTemplateBytes(template.id, chunkCount);
}

function launchMailClient(url: string): void {
  const anchor = document.createElement("a");
  anchor.href = url;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

function downloadTemplateBytes(bytes: Uint8Array, fileName: string): void {
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/vnd.ms-outlook" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName.toLowerCase().endsWith(".oft") ? fileName : `${fileName}.oft`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
