import "client-only";

/** Digits and capitals without I, L, O and U, which are easy to misread. */
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const CODE_LENGTH = 16;
const GROUP = /.{4}(?=.)/g;

/** Slows guessing by anyone who holds encrypted drafts, including ClassTrace. */
const PBKDF2_ITERATIONS = 600_000;

const encoder = new TextEncoder();

/** Encrypts and opens a teacher's drafts. The browser will not reveal it. */
export type DraftKey = {
  /** A one-way label. It says which code a draft needs and nothing about it. */
  id: string;
  cryptoKey: CryptoKey;
};

/** The code this browser holds, with the key made from it. */
export type HeldDraftCode = {
  code: string;
  key: DraftKey;
  /** Made here and never shown to the teacher, so no other device can have it. */
  isNew?: boolean;
  /** Only quiets the reminder. The teacher still has not seen the code. */
  isReminderDismissed?: boolean;
};

/** What the teacher has done about a new code. */
export type DraftCodeProgress = Pick<
  HeldDraftCode,
  "isNew" | "isReminderDismissed"
>;

/** 80 random bits. A code is never chosen by a person, so it cannot be guessed. */
export function createDraftCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(CODE_LENGTH));
  // 256 is a multiple of 32, so every character is equally likely.
  return Array.from(bytes, (byte) => ALPHABET[byte % ALPHABET.length]).join("");
}

export function formatDraftCode(code: string): string {
  return code.replace(GROUP, "$&-");
}

/**
 * Adds the dashes while a teacher types or pastes a code, and says where the
 * caret belongs. A dash follows each full group at once, except while deleting,
 * when it would undo the deletion.
 */
export function formatDraftCodeEntry(
  entered: string,
  caret: number,
  isDeleting: boolean
): { value: string; caret: number } {
  const keep = (text: string) => text.replace(/[^0-9a-z]/gi, "");
  const characters = keep(entered).slice(0, CODE_LENGTH);
  const addsDashAfter = (count: number) =>
    count > 0 &&
    count % 4 === 0 &&
    count < CODE_LENGTH &&
    (count < characters.length || !isDeleting);

  const value =
    formatDraftCode(characters) + (addsDashAfter(characters.length) ? "-" : "");
  const before = Math.min(keep(entered.slice(0, caret)).length, characters.length);
  const dashes = Math.floor(Math.max(before - 1, 0) / 4);
  const passesDash = !isDeleting && addsDashAfter(before);
  return { value, caret: before + dashes + (passesDash ? 1 : 0) };
}

/** Reads a typed code, forgiving spacing, case and look-alikes. */
export function readDraftCode(typed: string): string | null {
  const code = typed
    .toUpperCase()
    .replace(/[\s\p{Pd}]/gu, "")
    .replaceAll("O", "0")
    .replace(/[IL]/g, "1");
  return code.length === CODE_LENGTH &&
    [...code].every((character) => ALPHABET.includes(character))
    ? code
    : null;
}

export async function deriveDraftKey(
  code: string,
  workspaceId: string
): Promise<DraftKey> {
  const typed = await crypto.subtle.importKey(
    "raw",
    encoder.encode(code),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const stretched = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: encoder.encode(workspaceId),
      iterations: PBKDF2_ITERATIONS,
    },
    typed,
    256
  );
  const root = await crypto.subtle.importKey("raw", stretched, "HKDF", false, [
    "deriveBits",
    "deriveKey",
  ]);
  const purpose = (info: string) => ({
    name: "HKDF",
    hash: "SHA-256",
    salt: new Uint8Array(),
    info: encoder.encode(info),
  });
  const [cryptoKey, label] = await Promise.all([
    crypto.subtle.deriveKey(
      purpose("classtrace draft key v1"),
      root,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"]
    ),
    crypto.subtle.deriveBits(purpose("classtrace draft key id v1"), root, 128),
  ]);
  const id = Array.from(new Uint8Array(label), (byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("");
  return { id, cryptoKey };
}
