import {
  clearDeviceDrafts,
  createDeviceDraftStore,
} from "@/lib/drafts/device-draft-store";
import { DraftStore } from "@/lib/drafts/draft-store";
import { createDraftTransport } from "@/lib/drafts/draft-transport";
import { SealingDraftVault } from "@/lib/drafts/draft-vault";
import { clearStudentReportFilterHandoff } from "@/lib/evidence/student-report-filter-handoff";

const SIGNED_OUT_KEY = "classtrace:temporary-draft-cleanup";
/** Where earlier versions kept a tab's notes. Nothing reads it any more. */
const EARLIER_DRAFTS_KEY = "classtrace:session-drafts:v1";

let open: { workspaceId: string; store: DraftStore } | null = null;

/**
 * One store for as long as the browser page lives, so unsynced work survives
 * moving between routes. Call it only in the browser: a server module would
 * share it between teachers.
 */
export function getPageDraftStore(workspaceId: string): DraftStore {
  if (open?.workspaceId !== workspaceId) {
    void open?.store.close();
    clearFromTab((storage) => storage.removeItem(EARLIER_DRAFTS_KEY));
    open = {
      workspaceId,
      store: new DraftStore(
        (device) =>
          new SealingDraftVault(
            workspaceId,
            createDraftTransport(workspaceId),
            device
          ),
        () => createDeviceDraftStore(workspaceId)
      ),
    };
  }
  return open.store;
}

/** The store that is already open, for code that does not know the workspace. */
export function getOpenDraftStore(): DraftStore | null {
  return open?.store ?? null;
}

function clearFromTab(clear: (storage: Storage) => void): void {
  try {
    clear(window.sessionStorage);
  } catch {
    // Blocked storage holds nothing to clear.
  }
}

async function clearThisPage(): Promise<void> {
  clearFromTab(clearStudentReportFilterHandoff);
  await open?.store.close();
  await clearDeviceDrafts();
}

/** Removes everything student-related from this browser before signing out. */
export async function clearLocalStudentWork(): Promise<void> {
  try {
    window.localStorage.setItem(
      SIGNED_OUT_KEY,
      `${Date.now()}:${crypto.randomUUID()}`
    );
  } catch {
    // This page still clears when it cannot tell the others.
  }
  await clearThisPage();
}

/** Clears this page when another tab signs out. */
export function clearWhenAnotherTabSignsOut(): () => void {
  function handleStorage(event: StorageEvent): void {
    if (event.key === SIGNED_OUT_KEY && event.newValue) {
      // Only the initiating tab deletes the shared database.
      clearFromTab(clearStudentReportFilterHandoff);
      void open?.store.close();
    }
  }

  window.addEventListener("storage", handleStorage);
  return () => window.removeEventListener("storage", handleStorage);
}
