import { useSyncExternalStore } from "react";
import type { IdListStore } from "@/infrastructure/storefront/id-list-store";
import { favoritesStore, recentStore } from "@/infrastructure/storefront/lists";

function useList(store: IdListStore): readonly string[] {
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

export function useFavorites() {
  const ids = useList(favoritesStore);
  return {
    ids,
    has: (id: string) => ids.includes(id),
    toggle: (id: string) => favoritesStore.toggle(id),
  };
}

export function useRecentlyViewed(): readonly string[] {
  return useList(recentStore);
}

export function rememberViewed(id: string): void {
  if (recentStore.get()[0] !== id) recentStore.add(id);
}
