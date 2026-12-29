import { previousName } from "./namespace";

type StorageLock =
  | "folio-diagrams-write"
  | `folio:project:${string}`
  | `folio:research-import:${string}`;
type Locks = Pick<LockManager, "request">;

/**
 * Take the Folio lock first, then the lock used by old tabs. Retire the inner
 * request only when old clients no longer share this origin. A nonblocking
 * caller must skip the operation if either lock is unavailable.
 */
export async function withStorageLock<T>(
  locks: Locks,
  name: StorageLock,
  run: () => Promise<T>,
  onBusy?: () => T,
): Promise<T> {
  const options = { mode: "exclusive", ifAvailable: onBusy !== undefined } as const;
  return locks.request(name, options, (current) => {
    if (!current && onBusy) return onBusy();
    return locks.request(previousName(name), options, (previous) => {
      if (!previous && onBusy) return onBusy();
      return run();
    });
  });
}

/** Resolve only once both locks are held. Release waits for both requests to settle. */
export function holdStorageLock(
  locks: Locks,
  name: StorageLock,
  onBusy?: () => never,
): Promise<() => Promise<void>> {
  return new Promise((resolve, reject) => {
    const held = withStorageLock<void>(
      locks,
      name,
      () =>
        new Promise<void>((release) => {
          resolve(async () => {
            release();
            await held;
          });
        }),
      onBusy,
    );
    void held.catch(reject);
  });
}
