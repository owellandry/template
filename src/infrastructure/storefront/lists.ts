import { FAVORITES_KEY, RECENT_KEY } from "@/infrastructure/storage-keys";
import { createIdListStore } from "./id-list-store";

export const favoritesStore = createIdListStore(FAVORITES_KEY, { max: 100, newestFirst: true });
export const recentStore = createIdListStore(RECENT_KEY, { max: 12, newestFirst: true });
