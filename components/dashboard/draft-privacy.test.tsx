// @vitest-environment jsdom

import { Blob as NodeBlob } from "node:buffer";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

/**
 * ClassTrace promises teachers that it cannot read an observation before they
 * approve it. This runs the real capture, review, sync and encryption code and
 * searches everything that leaves the browser. If it fails, do not change what
 * it looks for: something has started telling the server about private work.
 */

const mocks = vi.hoisted(() => ({
  action: vi.fn(),
  navigate: vi.fn(),
  photo: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.navigate, refresh: mocks.navigate }),
}));
vi.mock("next/link", () => ({ default: "a" }));
vi.mock("@/actions/evidence", () => ({
  deleteEvidence: mocks.action,
  queryEvidenceFeed: mocks.action,
  saveValidatedEvidence: mocks.action,
}));
vi.mock("@/actions/roster", () => ({ createRosterStudent: mocks.action }));
vi.mock("@/lib/evidence/normalize-evidence-photo", async (original) => ({
  ...(await original<object>()),
  normalizeEvidencePhoto: mocks.photo,
}));

import { EvidenceFeed } from "@/components/dashboard/evidence-feed";
import { useDraftSync } from "@/components/dashboard/use-page-drafts";
import { installBrowserStorage } from "@/lib/drafts/browser-storage-test-helper";
import { formatDraftCode } from "@/lib/drafts/draft-code";
import { DraftStore } from "@/lib/drafts/draft-store";
import { createBrowserStorage } from "@/lib/drafts/draft-sync-test-helper";
import { createDraftTransport } from "@/lib/drafts/draft-transport";
import { SealingDraftVault } from "@/lib/drafts/draft-vault";
import { createWireServer } from "@/lib/drafts/draft-wire-test-helper";
import {
  clearLocalStudentWork,
  getPageDraftStore,
} from "@/lib/drafts/page-draft-store";

/** Each appears in one place, so a failure says what was given away. */
const PRIVATE = {
  "the note as typed": "zigzagging",
  "the reviewed note": "marmalade",
  "a correction": "periwinkle",
  "the photo": "kaleidoscope",
  "the student": "student_mary",
  "a change made offline": "thunderstorm",
  "a change on another device": "butterscotch",
  "a change not saved yet": "hummingbird",
  "a note not captured yet": "dandelion",
};

const WORKSPACE = "workspace_1";
const EMPTY_FEED = {
  records: [],
  page: 1,
  totalMatches: 0,
  hasNewer: false,
  hasOlder: false,
};
let server: ReturnType<typeof createWireServer>;
let browser: ReturnType<typeof installBrowserStorage>;
let otherChannels: ReturnType<typeof vi.fn>;
let consoleOutput: ReturnType<typeof vi.spyOn>[];

/** How text could appear in a request: as it is, encoded, or in base64. */
function disguises(text: string): string[] {
  const base64 = [0, 1, 2].map((offset) => {
    const encoded = Buffer.from("\0".repeat(offset) + text).toString("base64");
    // The ends depend on neighbouring bytes, so only the middle is certain.
    return encoded.slice(offset === 0 ? 0 : 4, -4);
  });
  return [text, Buffer.from(text).toString("hex"), ...base64];
}

async function describeValue(value: unknown): Promise<string> {
  if (value instanceof FormData) {
    return (await Promise.all([...value].flat().map(describeValue))).join("\n");
  }
  if (value instanceof Blob) {
    return Buffer.from(await value.arrayBuffer()).toString("latin1");
  }
  return typeof value === "string" ? value : (JSON.stringify(value) ?? "");
}

/** Everything the page has sent, logged or left where a server could see it. */
async function everythingSent(): Promise<string> {
  const requests = await Promise.all(
    server.requests.map(async (request) =>
      [
        request.url,
        JSON.stringify([...request.headers]),
        Buffer.from(await request.clone().arrayBuffer()).toString("latin1"),
      ].join("\n")
    )
  );
  const calls = [
    mocks.action,
    mocks.navigate,
    ...consoleOutput,
  ].flatMap((mock) => (mock as ReturnType<typeof vi.fn>).mock.calls.flat());
  return [
    ...requests,
    ...(await Promise.all(calls.map(describeValue))),
    window.location.href,
    document.cookie,
    document.title,
    JSON.stringify({ ...window.localStorage }),
    JSON.stringify({ ...window.sessionStorage }),
  ].join("\n");
}

function findIn(sent: string, secrets: Record<string, string>): string[] {
  const lowerCase = sent.toLowerCase();
  return Object.entries(secrets)
    .filter(([, text]) =>
      disguises(text).some(
        (form, index) =>
          sent.includes(form) ||
          (index < 2 && lowerCase.includes(form.toLowerCase()))
      )
    )
    .map(([name]) => name);
}

async function expectNothingPrivate(code: string): Promise<void> {
  const codes = {
    "the draft code": code,
    "the draft code as shown": formatDraftCode(code),
  };
  expect(findIn(await everythingSent(), { ...PRIVATE, ...codes })).toEqual([]);
  expect(otherChannels).not.toHaveBeenCalled();
}

function App() {
  useDraftSync(WORKSPACE);
  return (
    <EvidenceFeed
      workspaceId={WORKSPACE}
      workspaceCreatedAt="2026-06-01T12:00:00.000Z"
      rosterStudents={[
        {
          id: PRIVATE["the student"],
          displayName: "Mary",
          mentionHandle: "mary",
          classGroupName: "Reading",
        },
        {
          id: "student_jeff",
          displayName: "Jeff",
          mentionHandle: "jeff",
          classGroupName: "Reading",
        },
      ]}
      classGroups={[{ id: "class_reading", name: "Reading" }]}
      initialFeed={EMPTY_FEED}
      tagSuggestions={["reading"]}
    />
  );
}

/** A second browser with its own storage, using the same real sync code. */
function openLaptop(): DraftStore {
  return new DraftStore(
    (device) =>
      new SealingDraftVault(WORKSPACE, createDraftTransport(WORKSPACE), device),
    createBrowserStorage().openPage
  );
}

function reviewDialog() {
  return within(screen.getByRole("dialog", { name: "Drafts to review" }));
}

function editNote(value: string): void {
  fireEvent.click(reviewDialog().getByRole("button", { name: "Edit note" }));
  fireEvent.change(
    reviewDialog().getByRole("textbox", { name: "Evidence note" }),
    { target: { value } }
  );
  fireEvent.click(reviewDialog().getByRole("button", { name: "Save changes" }));
}

const phone = () => getPageDraftStore(WORKSPACE);
const draft = () => phone().getSnapshot().drafts[0];
const waitForSync = (sync: "saved" | "waiting") =>
  waitFor(() => expect(draft().sync).toBe(sync), { timeout: 5_000 });

beforeEach(async () => {
  // The ones Node uses in requests. The simulated page's own lose photo bytes.
  vi.stubGlobal("Blob", NodeBlob);
  const headers = { "content-type": "application/x-www-form-urlencoded" };
  const { constructor } = await new Response("", { headers }).formData();
  vi.stubGlobal("FormData", constructor);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
  URL.createObjectURL = () => "blob:preview";
  URL.revokeObjectURL = () => undefined;
  HTMLElement.prototype.scrollIntoView = () => undefined;
  browser = installBrowserStorage();
  server = createWireServer();
  vi.stubGlobal("fetch", server.fetch);

  otherChannels = vi.fn();
  for (const name of ["XMLHttpRequest", "WebSocket", "EventSource"]) {
    vi.stubGlobal(name, otherChannels);
  }
  Object.defineProperty(navigator, "sendBeacon", {
    configurable: true,
    value: otherChannels,
  });
  consoleOutput = (["log", "info", "warn", "error", "debug"] as const).map(
    (level) => vi.spyOn(console, level).mockImplementation(() => undefined)
  );

  mocks.action.mockReset().mockResolvedValue({
    success: true,
    evidenceId: "evidence_1",
    isFirstWorkspaceEvidence: true,
    feed: EMPTY_FEED,
  });
  const blob = new Blob([PRIVATE["the photo"]], { type: "image/webp" });
  mocks.photo.mockResolvedValue({
    success: true,
    photo: {
      blob,
      contentType: "image/webp",
      byteSize: blob.size,
      width: 4,
      height: 3,
    },
  });
});

afterEach(async () => {
  cleanup();
  await phone().close();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("tells the server nothing about a draft until the teacher approves it", async () => {
  render(<App />);
  await waitFor(() => expect(phone().getSnapshot().status).toBe("ready"));

  // Capture with a photo.
  const composer = screen.getByLabelText("What happened?");
  const desk = within(screen.getByRole("region", { name: "Capture desk" }));
  fireEvent.change(composer, {
    target: { value: `@Mary was ${PRIVATE["the note as typed"]} #reading` },
  });
  fireEvent.change(document.querySelector('input[type="file"]')!, {
    target: { files: [new File(["x"], `${PRIVATE["the photo"]}.jpg`)] },
  });
  await waitFor(() => expect(mocks.photo).toHaveBeenCalled());
  const captureButton = desk.getByRole("button", { name: "Save draft" });
  await waitFor(() =>
    expect((captureButton as HTMLButtonElement).disabled).toBe(false)
  );
  fireEvent.click(captureButton);
  await waitFor(() => expect(draft()).toBeTruthy());
  await waitForSync("saved");
  const reminder = desk.getByRole("complementary", { name: "Protect your drafts" });
  expect(reminder.textContent).not.toContain(phone().code);
  expect(within(reminder).getByRole("link").getAttribute("href")).toBe("/app/settings");
  fireEvent.click(within(reminder).getByRole("button", { name: "Dismiss draft code reminder" }));
  expect(reminder.isConnected).toBe(false);
  const [row] = server.rows.values();
  expect(row.photo?.byteLength).toBeGreaterThan(0);

  // Start another note and leave it. The privacy page says it exists only on
  // the page, so not even an encrypted copy may be kept on this device.
  await waitFor(() => expect(browser.rows("unsynced")).toEqual([]));
  const unfinished = `@Mary found a ${PRIVATE["a note not captured yet"]}`;
  fireEvent.change(composer, { target: { value: unfinished } });
  phone().saveBeforeHiding();
  await act(() => phone().refresh());
  await act(() => phone().flush(5_000));
  expect(browser.rows("unsynced")).toEqual([]);

  // Review the captured one.
  fireEvent.click(screen.getByRole("button", { name: "Review" }));
  await screen.findByRole("dialog", { name: "Drafts to review" });
  editNote(`Read the page with ${PRIVATE["the reviewed note"]}.`);
  fireEvent.click(
    reviewDialog().getByRole("button", { name: /^(Add|Change) topic/ })
  );
  fireEvent.change(reviewDialog().getByRole("textbox", { name: "Topic" }), {
    target: { value: PRIVATE["a correction"] },
  });
  fireEvent.click(reviewDialog().getByRole("button", { name: "Save changes" }));
  await waitForSync("saved");
  const code = phone().code!;
  await expectNothingPrivate(code);

  // Unsaved changes are not sent at all, even encrypted.
  const saves = () => server.requests.filter(({ method }) => method === "PUT").length;
  const savesBefore = saves();
  fireEvent.click(reviewDialog().getByRole("button", { name: "Edit note" }));
  fireEvent.change(reviewDialog().getByRole("textbox", { name: "Evidence note" }), {
    target: { value: `Half a ${PRIVATE["a change not saved yet"]}` },
  });
  phone().saveBeforeHiding();
  await act(() => phone().refresh());
  await act(() => phone().flush(5_000));
  expect(saves()).toBe(savesBefore);
  await expectNothingPrivate(code);
  fireEvent.click(reviewDialog().getByRole("button", { name: "Cancel" }));

  // Lose the connection, close to signing out, and come back.
  server.state.isReachable = false;
  editNote(
    `${PRIVATE["the reviewed note"]} in the ${PRIVATE["a change made offline"]}`
  );
  await waitForSync("waiting");
  await expectNothingPrivate(code);
  server.state.isReachable = true;
  await act(() => phone().flush(5_000));
  expect(draft().sync).toBe("saved");

  // Open it on a laptop, which reads all of it, and change it on both.
  const laptop = openLaptop();
  await laptop.start();
  expect(laptop.getSnapshot()).toMatchObject({ drafts: [], lockedDrafts: 1 });
  expect(await laptop.connect(code)).toBe("connected");
  await waitFor(() =>
    expect(laptop.getSnapshot().drafts[0]?.photoState).toBe("ready")
  );
  const [onLaptop] = laptop.getSnapshot().drafts;
  expect(onLaptop.content.rawNote).toContain(PRIVATE["the note as typed"]);
  expect(onLaptop.content.evidenceNote).toContain(
    PRIVATE["a change made offline"]
  );
  expect(await onLaptop.photo!.blob.text()).toBe(PRIVATE["the photo"]);
  laptop.edit(onLaptop.id, {
    evidenceNote: PRIVATE["a change on another device"],
  });
  laptop.saveEdit(onLaptop.id);
  await laptop.flush(5_000);
  await laptop.close();
  editNote(`Kept ${PRIVATE["the reviewed note"]}.`);
  await waitFor(() => expect(phone().getSnapshot().drafts).toHaveLength(2));
  await act(() => phone().flush(5_000));
  expect(server.rows.size).toBe(2);
  await expectNothingPrivate(code);

  // Approval is the only thing that says any of it, and only what was reviewed.
  // This also shows that the search above can find what it looks for.
  await act(() => phone().refresh());
  fireEvent.click(
    (await reviewDialog().findAllByRole("button", { name: "Approve and save" }))[0]
  );
  await waitFor(() => expect(mocks.action).toHaveBeenCalled());
  const approved = findIn(await everythingSent(), PRIVATE);
  expect(approved).toContain("the student");
  expect(approved).toContain("a correction");
  expect(approved).toContain("the photo");
  expect(approved).not.toContain("the note as typed");
  expect(approved).not.toContain("a note not captured yet");

  expect(composer).toHaveProperty("value", unfinished);
  await act(() => clearLocalStudentWork());
  expect(composer).toHaveProperty("value", "");
  expect(findIn(await everythingSent(), { code })).toEqual([]);
}, 30_000);

it("sends a capture approved as written only once the teacher approves it", async () => {
  const shown = {
    "the student": PRIVATE["the student"],
    "the note": PRIVATE["the reviewed note"],
    "the photo": PRIVATE["the photo"],
  };
  render(<App />);
  await waitFor(() => expect(phone().getSnapshot().status).toBe("ready"));
  const desk = within(screen.getByRole("region", { name: "Capture desk" }));
  fireEvent.change(screen.getByLabelText("What happened?"), {
    target: { value: `@Mary read with ${shown["the note"]}` },
  });
  fireEvent.change(document.querySelector('input[type="file"]')!, {
    target: { files: [new File(["x"], `${shown["the photo"]}.jpg`)] },
  });
  await desk.findByText("Photo ready");
  phone().saveBeforeHiding();
  await act(() => phone().refresh());
  // Everything needed to approve it is on screen, and none of it has been sent.
  expect(desk.getByText(/^Files as/)).toBeTruthy();
  expect(findIn(await everythingSent(), shown)).toEqual([]);

  // The save fails, so it becomes a draft, which is encrypted like any other.
  mocks.action.mockRejectedValueOnce(new Error("offline"));
  fireEvent.click(desk.getByRole("button", { name: "Approve and save" }));
  await waitFor(() => expect(draft()).toBeTruthy());
  await act(() => phone().flush(5_000));
  expect(draft().sync).toBe("saved");
  expect(server.rows.size).toBe(1);
  expect(mocks.action).toHaveBeenCalledOnce();
  expect(findIn(await everythingSent(), shown)).toEqual(Object.keys(shown));

  // Apart from that one approval, no request says any of it.
  mocks.action.mockClear();
  expect(findIn(await everythingSent(), { ...shown, code: phone().code! })).toEqual([]);
}, 30_000);

it("keeps students given the same note apart, and from the server", async () => {
  const jeff = { "Jeff himself": "student_jeff" };
  const mary = { "Mary herself": PRIVATE["the student"] };
  const shared = { "the note": PRIVATE["the note as typed"] };
  const everything = { ...jeff, ...mary, ...shared, "the photo": PRIVATE["the photo"] };

  render(<App />);
  await waitFor(() => expect(phone().getSnapshot().status).toBe("ready"));
  const desk = within(screen.getByRole("region", { name: "Capture desk" }));
  fireEvent.change(screen.getByLabelText("What happened?"), {
    target: { value: `@Mary and @Jeff were ${shared["the note"]}` },
  });
  fireEvent.change(document.querySelector('input[type="file"]')!, {
    target: { files: [new File(["x"], `${PRIVATE["the photo"]}.jpg`)] },
  });
  fireEvent.click(await desk.findByRole("button", { name: "Use for all 2 students" }));
  fireEvent.click(desk.getByRole("button", { name: "Save 2 drafts" }));
  await act(() => phone().flush(5_000));

  // The server has two unrelated drafts, and can read neither.
  const drafts = phone().getSnapshot().drafts;
  expect(drafts.map(({ sync }) => sync)).toEqual(["saved", "saved"]);
  expect(server.rows.size).toBe(2);
  const photos = [...server.rows.values()].flatMap(({ photo }) =>
    photo ? Buffer.from(photo).toString("latin1") : []
  );
  expect(photos.length).toBe(2);
  expect(photos[0] === photos[1]).toBe(false);
  const code = phone().code!;
  expect(findIn(await everythingSent(), { ...everything, code })).toEqual([]);
  const ids = drafts.map(({ id }) => id);
  for (const request of server.requests) {
    const body = Buffer.from(await request.clone().arrayBuffer()).toString("latin1");
    const named = ids.filter((id) => body.includes(id) || request.url.includes(id));
    expect(named.length).toBeLessThan(2);
  }

  // Neither draft holds anything about the other, even where it can be read.
  const [marys, jeffs] = drafts.map(({ content }) => JSON.stringify(content));
  expect(findIn(marys, everything)).toEqual(Object.keys({ ...mary, ...shared }));
  expect(findIn(jeffs, everything)).toEqual(Object.keys({ ...jeff, ...shared }));
  expect(marys.toLowerCase()).not.toContain("jeff");
  expect(jeffs.toLowerCase()).not.toContain("mary");
  expect(drafts.map(({ photoState }) => photoState)).toEqual(["ready", "ready"]);

  // Approving one says nothing about the other.
  fireEvent.click(screen.getByRole("button", { name: "Review" }));
  await screen.findByRole("dialog", { name: "Drafts to review" });
  fireEvent.click(
    (await reviewDialog().findAllByRole("button", { name: "Approve and save" }))[0]
  );
  await waitFor(() => expect(mocks.action).toHaveBeenCalled());
  expect(findIn(await everythingSent(), everything)).toEqual(
    Object.keys({ ...mary, ...shared, "the photo": "" })
  );
  await waitFor(() => expect(phone().getSnapshot().drafts).toHaveLength(1));
  expect(phone().getSnapshot().drafts[0].id).toBe(ids[1]);
}, 30_000);
