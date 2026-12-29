import { holdStorageLock } from "@folio/browser-storage/locks";

export class ProjectInUseError extends Error {}

/** Hold a browser-wide exclusive lease until the session has flushed and closed. */
export function acquireProjectLease(
  locks: Pick<LockManager, "request">,
  namespace: string,
): Promise<() => Promise<void>> {
  return holdStorageLock(locks, `folio:project:${namespace}`, () => {
    throw new ProjectInUseError(
      `Project "${namespace}" is already open in another session. Close it before reopening.`,
    );
  });
}
