// @vitest-environment jsdom

import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import DemoPage, { metadata } from "@/app/demo/page";

const session = vi.hoisted(() => vi.fn().mockResolvedValue({ userId: null }));
vi.mock("@clerk/nextjs/server", () => ({ auth: session }));

describe("public overview page", async () => {
  const page = document.createElement("div");
  page.innerHTML = renderToStaticMarkup(await DemoPage());
  const text = page.textContent ?? "";

  it("leads with the video behind a click-to-play poster", () => {
    expect(page.querySelector("main#main-content")).not.toBeNull();
    expect(page.querySelector("h1")?.textContent).toBe("Meet ClassTrace.");
    expect(page.querySelector("main button")?.textContent).toMatch(
      /watch the overview/i,
    );
    expect(page.querySelector("iframe")).toBeNull();
    expect(text).not.toMatch(/youtube/i);
  });

  it("lists the chapters and the full narration", () => {
    const chapters = Array.from(
      page.querySelectorAll("#chapters-heading + ol > li"),
    ).map((chapter) => chapter.textContent);
    expect(chapters).toHaveLength(6);
    expect(chapters[3]).toMatch(/^0:44Another lesson.*#getting-started/);

    const transcript = page.querySelector("details");
    expect(transcript?.querySelector("summary")?.textContent).toBe(
      "Read the transcript",
    );
    const narration = Array.from(transcript?.querySelectorAll("p") ?? [])
      .map((line) => line.textContent)
      .join(" ");
    const captions = readFileSync("public/demo/overview.vtt", "utf8")
      .split("\n")
      .filter((line) => line && line !== "WEBVTT" && !line.includes("-->"))
      .join(" ");
    expect(narration).toBe(captions);
    expect(narration).toMatch(/make up a tag, right there in the note/);
    expect(narration).toMatch(/choose your getting started tag/);
  });

  it("shares with the title card as its preview image", () => {
    expect(text).toMatch(/then approve and save/i);
    expect(text).toMatch(/no generative AI/i);
    expect(metadata.openGraph?.images).toEqual([
      { url: "/demo/overview-poster.jpg", width: 1600, height: 900 },
    ]);
  });
});
