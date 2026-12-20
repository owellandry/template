/**
 * Lista corta de ids guardada en localStorage (favoritos, vistos hace poco).
 * Es un almacén observable para usarlo con useSyncExternalStore: varios
 * componentes ven el mismo estado sin pasar por un contexto.
 */
export type IdListStore = {
  get: () => readonly string[];
  subscribe: (listener: () => void) => () => void;
  add: (id: string) => void;
  remove: (id: string) => void;
  toggle: (id: string) => void;
  has: (id: string) => boolean;
};

function readList(key: string, max: number): string[] {
  try {
    if (typeof localStorage === "undefined") return [];
    const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((entry): entry is string => typeof entry === "string").slice(0, max);
  } catch {
    return [];
  }
}

export function createIdListStore(key: string, options: { max: number; newestFirst: boolean }): IdListStore {
  let list = readList(key, options.max);
  const listeners = new Set<() => void>();

  function commit(next: string[]) {
    list = next.slice(0, options.max);
    try {
      localStorage.setItem(key, JSON.stringify(list));
    } catch {
      // Sin localStorage la lista dura lo que dure la pestaña.
    }
    for (const listener of listeners) listener();
  }

  const store: IdListStore = {
    get: () => list,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    add(id) {
      const rest = list.filter((entry) => entry !== id);
      commit(options.newestFirst ? [id, ...rest] : [...rest, id]);
    },
    remove(id) {
      commit(list.filter((entry) => entry !== id));
    },
    toggle(id) {
      if (list.includes(id)) store.remove(id);
      else store.add(id);
    },
    has: (id) => list.includes(id),
  };
  return store;
}
