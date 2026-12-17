// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OverviewPlayer } from "./overview-player";

const scrollIntoView = vi.fn();

beforeEach(() => {
  Element.prototype.scrollIntoView = scrollIntoView;
  window.matchMedia = vi.fn().mockReturnValue({ matches: false });
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
  scrollIntoView.mockReset();
  vi.restoreAllMocks();
});

describe("overview player", () => {
  it("waits for a click before playing the captioned, local video", () => {
    render(<OverviewPlayer />);
    const video = screen.getByLabelText<HTMLVideoElement>(
      "ClassTrace overview video",
    );
    expect(video.getAttribute("src")).toBe("/demo/overview.mp4");
    expect(video.preload).toBe("none");
    expect(video.autoplay).toBe(false);
    expect(video.controls).toBe(false);
    expect(video.play).not.toHaveBeenCalled();
    expect(
      video
        .querySelector('track[kind="captions"][srclang="en"]')
        ?.getAttribute("src"),
    ).toBe("/demo/overview.vtt");
    expect(screen.queryByText("Chapters")).toBeNull();

    fireEvent.click(
      screen.getByRole("button", { name: /watch the overview/i }),
    );
    expect(video.play).toHaveBeenCalledOnce();
    expect(video.controls).toBe(true);
    expect(document.activeElement).toBe(video);
  });

  it("seeks to each chosen chapter and respects reduced motion", () => {
    render(<OverviewPlayer showChapters />);
    const video = screen.getByLabelText<HTMLVideoElement>(
      "ClassTrace overview video",
    );
    fireEvent.click(screen.getByRole("button", { name: /play from 0:44/i }));
    expect(video.currentTime).toBe(44);
    expect(scrollIntoView).toHaveBeenCalledWith({
      block: "center",
      behavior: "auto",
    });
    expect(document.activeElement).toBe(video);

    fireEvent.click(screen.getByRole("button", { name: /play from 1:14/i }));
    expect(video.currentTime).toBe(74);
    expect(video.play).toHaveBeenCalledTimes(2);
  });

  it("offers a direct link when playback fails", async () => {
    vi.mocked(HTMLMediaElement.prototype.play).mockRejectedValueOnce(
      new Error("Playback failed"),
    );
    render(<OverviewPlayer />);
    fireEvent.click(
      screen.getByRole("button", { name: /watch the overview/i }),
    );
    const fallback = await screen.findByRole("link", {
      name: "Open the video file",
    });
    expect(fallback.getAttribute("href")).toBe("/demo/overview.mp4");
  });
});
