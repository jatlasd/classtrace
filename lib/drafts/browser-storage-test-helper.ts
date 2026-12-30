import { vi } from "vitest";

type Row = Record<string, unknown> & { key: string };
type FakeDatabase = { version: number; stores: Map<string, Map<string, Row>> };

/** Only what the store uses: keyed records, one expiry index and upgrades. */
export function installBrowserStorage() {
  const databases = new Map<string, FakeDatabase>();
  const locks = new Set<string>();
  const state = { databases, locks, isWritable: true };

  function respond<Value>(value: Value, onSettled?: () => void) {
    const request = {
      result: value,
      error: null,
      onsuccess: null as (() => void) | null,
      onerror: null as (() => void) | null,
    };
    setTimeout(() => {
      request.onsuccess?.();
      onSettled?.();
    });
    return request;
  }

  function connect(database: FakeDatabase) {
    return {
      get objectStoreNames() {
        return [...database.stores.keys()];
      },
      deleteObjectStore: (name: string) => database.stores.delete(name),
      createObjectStore: (name: string) => {
        database.stores.set(name, new Map());
        return { createIndex: () => undefined };
      },
      close: () => undefined,
      transaction: (name: string, mode: string) => {
        const rows = database.stores.get(name)!;
        let pending = 0;
        const transaction = {
          error: null as Error | null,
          oncomplete: null as (() => void) | null,
          onerror: null as (() => void) | null,
          onabort: null as (() => void) | null,
          objectStore: () => store,
        };
        const finishIfIdle = () =>
          setTimeout(() => {
            if (pending === 0) transaction.oncomplete?.();
          });
        function run<Value>(value: Value) {
          pending += 1;
          return respond(value, () => {
            pending -= 1;
            finishIfIdle();
          });
        }
        const store = {
          get: (key: string) => run(rows.get(key)),
          getAll: () => run([...rows.values()]),
          getAllKeys: () => run([...rows.keys()]),
          count: () => run(rows.size),
          put: (row: Row) => {
            if (!state.isWritable) throw new Error("Quota exceeded.");
            rows.set(row.key, row);
            return run(row.key);
          },
          delete: (key: string) => run(rows.delete(key)),
          clear: () => run(rows.clear()),
          index: () => ({
            getAllKeys: (range: { upper: number }) =>
              run(
                [...rows.values()]
                  .filter((row) => (row.expiresAt as number) <= range.upper)
                  .map((row) => row.key)
              ),
          }),
        };
        if (mode === "readwrite") finishIfIdle();
        return transaction;
      },
    };
  }

  vi.stubGlobal("IDBKeyRange", { upperBound: (upper: number) => ({ upper }) });
  vi.stubGlobal("indexedDB", {
    open: (name: string, version: number) => {
      const database = databases.get(name) ?? { version: 0, stores: new Map() };
      databases.set(name, database);
      const request = {
        result: connect(database),
        error: null,
        onupgradeneeded: null as
          | ((event: { oldVersion: number }) => void)
          | null,
        onsuccess: null as (() => void) | null,
        onerror: null as (() => void) | null,
      };
      setTimeout(() => {
        const oldVersion = database.version;
        if (oldVersion < version) {
          database.version = version;
          request.onupgradeneeded?.({ oldVersion });
        }
        request.onsuccess?.();
      });
      return request;
    },
    deleteDatabase: (name: string) => respond(databases.delete(name)),
  });
  const lockManager = {
    query: async () => ({ held: [...locks].map((name) => ({ name })) }),
    request: async (
      name: string,
      ...rest: [() => Promise<unknown>] | [object, () => Promise<unknown>]
    ) => {
      locks.add(name);
      try {
        return await (rest.at(-1) as () => Promise<unknown>)();
      } finally {
        locks.delete(name);
      }
    },
  };
  Object.defineProperty(navigator, "locks", {
    configurable: true,
    value: lockManager,
  });

  return {
    ...state,
    refuseWrites: () => {
      state.isWritable = false;
    },
    rows: (store: string) => [
      ...(databases.get("classtrace-photo-drafts")?.stores.get(store)?.values() ??
        []),
    ],
    /** A closed page's locks are released by the browser. */
    closePages: () => locks.clear(),
  };
}
