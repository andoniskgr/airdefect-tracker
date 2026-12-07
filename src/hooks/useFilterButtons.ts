import { useEffect, useState } from "react";
import { DEFAULT_FILTER_BUTTONS } from "@/utils/filterButtonLogic";
import type { FilterButtonConfig } from "@/utils/filterButtonLogic";
import {
  subscribeFilterButtons,
  type FilterButtonCatalogSnapshot,
} from "@/utils/filterButtons";

export function useFilterButtons() {
  const [buttons, setButtons] = useState<FilterButtonConfig[]>(
    DEFAULT_FILTER_BUTTONS
  );
  const [ready, setReady] = useState(false);
  const [fromDatabase, setFromDatabase] = useState(false);
  const [error, setError] = useState<FilterButtonCatalogSnapshot["error"]>(
    null
  );

  useEffect(() => {
    return subscribeFilterButtons((result) => {
      setButtons(result.buttons);
      setFromDatabase(result.fromDatabase);
      setError(result.error);
      setReady(true);
    });
  }, []);

  return { buttons, ready, fromDatabase, error };
}
