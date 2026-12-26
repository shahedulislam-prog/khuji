"use client";

import { useCallback, useEffect, useState } from "react";

const STORAGE_KEY = "khuji_saved_businesses";

function readIds(): string[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

export function useSavedBusinesses() {
  const [ids, setIds] = useState<string[]>([]);

  useEffect(() => {
    setIds(readIds());
  }, []);

  const isSaved = useCallback((businessId: string) => ids.includes(businessId), [ids]);

  const toggleSaved = useCallback((businessId: string) => {
    setIds((current) => {
      const next = current.includes(businessId)
        ? current.filter((id) => id !== businessId)
        : [...current, businessId];
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Keep in-memory selection when storage is unavailable.
      }
      return next;
    });
  }, []);

  return { ids, isSaved, toggleSaved };
}
