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
  instructionPdfDisplayName,
  instructionPdfFileName,
  instructionPdfRejectReason,
  instructionPdfRenamePlan,
} from "./instructionFiles";
import {
  base64ToBytes,
  bytesToBase64,
  joinTemplateChunks,
  splitTemplateBytes,
} from "./outlookTemplateFiles";

// Signed-in users can already read archivedDates. Archive dates are stored
// under each person's email, so instruction PDFs use their own document ids.
// Documents with a kind field can be created, replaced, or deleted only by an
// administrator. See firestore.rules.
const COLLECTION_NAME = "archivedDates";
const INSTRUCTION_KIND = "instruction-pdf";
const CHUNK_KIND = "instruction-pdf-chunk";

export interface InstructionPdf {
  id: string;
  name: string;
  fileName: string;
  size: number;
  uploadedByUid: string;
  uploadedBy: string;
}

export interface InstructionPdfActor {
  uid: string;
  label: string;
}

function mapInstruction(id: string, data: DocumentData): InstructionPdf | null {
  if (data.kind !== INSTRUCTION_KIND || typeof data.fileName !== "string") {
    return null;
  }
  const fileName = instructionPdfFileName(data.fileName);
  return {
    id,
    name: instructionPdfDisplayName(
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
    throw new Error("Only an administrator can add, rename, or delete instructions.");
  }
  const snapshot = await getDoc(doc(db, "users", uid));
  if (snapshot.data()?.role !== "admin") {
    throw new Error("Only an administrator can add, rename, or delete instructions.");
  }
}

function instructionsQuery() {
  return query(collection(db, COLLECTION_NAME), where("kind", "==", INSTRUCTION_KIND));
}

export function subscribeInstructionPdfs(
  onChange: (instructions: InstructionPdf[]) => void,
  onError: (error: unknown) => void,
): () => void {
  return onSnapshot(
    instructionsQuery(),
    (snapshot) => {
      const instructions = snapshot.docs
        .map((entry) => mapInstruction(entry.id, entry.data()))
        .filter((entry): entry is InstructionPdf => entry !== null)
        .sort((left, right) => left.name.localeCompare(right.name, undefined, { sensitivity: "base" }));
      onChange(instructions);
    },
    onError,
  );
}

async function readInstructionBytes(instructionId: string, chunkCount: number): Promise<Uint8Array> {
  const chunks = await Promise.all(
    Array.from({ length: chunkCount }, async (_, index) => {
      const snapshot = await getDoc(doc(db, COLLECTION_NAME, `${instructionId}_${index}`));
      const data = snapshot.data()?.data;
      if (!snapshot.exists() || typeof data !== "string") {
        throw new Error("That instruction file is incomplete.");
      }
      return base64ToBytes(data);
    }),
  );
  return joinTemplateChunks(chunks);
}

export async function uploadInstructionPdf(file: File, actor: InstructionPdfActor): Promise<InstructionPdf> {
  await assertCurrentUserIsAdmin();
  const bytes = new Uint8Array(await file.arrayBuffer());
  const reason = instructionPdfRejectReason(file, bytes);
  if (reason) {
    throw new Error(reason);
  }

  const fileName = instructionPdfFileName(file.name);
  const encoded = splitTemplateBytes(bytes).map((part) => bytesToBase64(part));
  const existingSnap = await getDocs(instructionsQuery());
  const existing = existingSnap.docs.find((entry) => entry.data().fileName === fileName);
  const instructionId = existing?.id ?? `pdf_${doc(collection(db, COLLECTION_NAME)).id}`;
  const previousChunkCount = existing?.data()?.chunkCount;
  const previousChunks = typeof previousChunkCount === "number" ? previousChunkCount : 0;
  const instruction: InstructionPdf = {
    id: instructionId,
    name: instructionPdfDisplayName(fileName),
    fileName,
    size: file.size,
    uploadedByUid: actor.uid,
    uploadedBy: actor.label,
  };

  const batch = writeBatch(db);
  encoded.forEach((data, index) => {
    batch.set(doc(db, COLLECTION_NAME, `${instructionId}_${index}`), {
      kind: CHUNK_KIND,
      instructionId,
      index,
      data,
    });
  });
  for (let index = encoded.length; index < previousChunks; index += 1) {
    batch.delete(doc(db, COLLECTION_NAME, `${instructionId}_${index}`));
  }
  batch.set(doc(db, COLLECTION_NAME, instructionId), {
    kind: INSTRUCTION_KIND,
    name: instruction.name,
    fileName: instruction.fileName,
    size: instruction.size,
    chunkCount: encoded.length,
    uploadedByUid: instruction.uploadedByUid,
    uploadedBy: instruction.uploadedBy,
    uploadedAt: serverTimestamp(),
  });
  await batch.commit();
  return instruction;
}

export async function renameInstructionPdf(instruction: InstructionPdf, nextName: string): Promise<InstructionPdf> {
  await assertCurrentUserIsAdmin();
  const plan = instructionPdfRenamePlan(nextName);
  if ("error" in plan) {
    throw new Error(plan.error);
  }
  if (plan.name === instruction.name && plan.fileName === instruction.fileName) {
    return instruction;
  }
  const existingSnap = await getDocs(instructionsQuery());
  const clash = existingSnap.docs.some((entry) => {
    if (entry.id === instruction.id) {
      return false;
    }
    const label = instructionPdfDisplayName(
      typeof entry.data().name === "string" && entry.data().name.trim()
        ? entry.data().name
        : String(entry.data().fileName ?? ""),
    );
    return label.toLowerCase() === plan.name.toLowerCase();
  });
  if (clash) {
    throw new Error("An instruction with that name already exists.");
  }
  await updateDoc(doc(db, COLLECTION_NAME, instruction.id), {
    name: plan.name,
    fileName: plan.fileName,
  });
  return { ...instruction, name: plan.name, fileName: plan.fileName };
}

export async function deleteInstructionPdf(instruction: InstructionPdf): Promise<void> {
  await assertCurrentUserIsAdmin();
  const snapshot = await getDoc(doc(db, COLLECTION_NAME, instruction.id));
  const chunkCount = typeof snapshot.data()?.chunkCount === "number" ? snapshot.data().chunkCount : 0;
  const batch = writeBatch(db);
  for (let index = 0; index < chunkCount; index += 1) {
    batch.delete(doc(db, COLLECTION_NAME, `${instruction.id}_${index}`));
  }
  batch.delete(doc(db, COLLECTION_NAME, instruction.id));
  await batch.commit();
}

export async function openInstructionPdf(instruction: InstructionPdf): Promise<void> {
  const snapshot = await getDoc(doc(db, COLLECTION_NAME, instruction.id));
  const chunkCount = snapshot.data()?.chunkCount;
  if (!snapshot.exists() || typeof chunkCount !== "number" || chunkCount < 1) {
    throw new Error("That instruction file is incomplete.");
  }
  const bytes = await readInstructionBytes(instruction.id, chunkCount);
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.target = "_blank";
  anchor.rel = "noopener noreferrer";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 120_000);
}
