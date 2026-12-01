"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { getDB, type Category } from "@/lib/db";

/** Catégories triées, mises à jour en direct. */
export function useCategories(): Category[] | undefined {
  return useLiveQuery(() => getDB().categories.orderBy("order").toArray());
}
