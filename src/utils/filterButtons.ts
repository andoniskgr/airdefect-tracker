import {
  collection,
  deleteField,
  doc,
  getDocs,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import { db } from "@/utils/firebaseDB";
import {
  DEFAULT_FILTER_BUTTONS,
  parseFilterButtonCatalog,
  type FilterButtonConfig,
  type RecordActionButton,
} from "@/utils/filterButtonLogic";
import type { HideableRecordField } from "@/utils/recordFieldVisibility";

export const FILTER_BUTTONS_DOC = "filterButtons";

export type FilterButtonCatalogSnapshot = {
  buttons: FilterButtonConfig[];
  fromDatabase: boolean;
  error: "permission" | "unavailable" | null;
};

export function subscribeFilterButtons(
  onChange: (result: FilterButtonCatalogSnapshot) => void
): () => void {
  return onSnapshot(
    doc(db, "settings", FILTER_BUTTONS_DOC),
    (snapshot) => {
      if (!snapshot.exists()) {
        onChange({
          buttons: DEFAULT_FILTER_BUTTONS,
          fromDatabase: false,
          error: null,
        });
        return;
      }
      const parsed = parseFilterButtonCatalog(snapshot.data());
      onChange({
        buttons: parsed.buttons,
        fromDatabase: parsed.recognized,
        error: null,
      });
    },
    (error) => {
      const code = String((error as { code?: string }).code ?? "");
      onChange({
        buttons: DEFAULT_FILTER_BUTTONS,
        fromDatabase: false,
        error: code.includes("permission") ? "permission" : "unavailable",
      });
    }
  );
}

export async function saveFilterButtonCatalog(
  buttons: FilterButtonConfig[],
  updatedBy: string
): Promise<void> {
  await setDoc(doc(db, "settings", FILTER_BUTTONS_DOC), {
    buttons,
    updatedAt: serverTimestamp(),
    updatedBy,
  });
}

export async function removeFilterButtonFromUsers(
  buttonId: string
): Promise<void> {
  const snapshot = await getDocs(collection(db, "users"));
  const matches = snapshot.docs.filter((userDoc) => {
    const ids = userDoc.data().allowedFilterButtonIds;
    return Array.isArray(ids) && ids.includes(buttonId);
  });

  for (let index = 0; index < matches.length; index += 400) {
    const batch = writeBatch(db);
    matches.slice(index, index + 400).forEach((userDoc) => {
      const ids = userDoc.data().allowedFilterButtonIds as string[];
      batch.update(userDoc.ref, {
        allowedFilterButtonIds: ids.filter((id) => id !== buttonId),
      });
    });
    await batch.commit();
  }
}

export async function saveUserFilterAccess(
  userId: string,
  allowedFilterButtonIds: string[] | null,
  hiddenRecordActions: RecordActionButton[],
  hiddenRecordFields: HideableRecordField[] = []
): Promise<void> {
  const userRef = doc(db, "users", userId);
  await updateDoc(userRef, {
    allowedFilterButtonIds:
      allowedFilterButtonIds === null ? deleteField() : allowedFilterButtonIds,
    hiddenRecordActions:
      hiddenRecordActions.length === 0 ? deleteField() : hiddenRecordActions,
    hiddenRecordFields:
      hiddenRecordFields.length === 0 ? deleteField() : hiddenRecordFields,
  });
}

export function filterButtonErrorMessage(
  error: unknown,
  action: string
): string {
  const code =
    typeof error === "object" && error && "code" in error
      ? String((error as { code?: string }).code)
      : "";
  if (code.includes("permission")) {
    return `You do not have permission to ${action}. Deploy the latest Firestore rules, then try again.`;
  }
  return `Could not ${action}.`;
}
