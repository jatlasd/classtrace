"use client";

import Image from "next/image";
import { useImperativeHandle, useRef, useState, type Ref } from "react";
import { Play } from "lucide-react";

const chapters = [
  {
    start: 0,
    title: "The question",
    detail: "How much help does Nina need to get started?",
    image: "observation",
  },
  {
    start: 11,
    title: "Capture",
    detail: "Name a tag as you write your first note.",
    image: "capture",
  },
  {
    start: 27,
    title: "Review and save",
    detail: "Check the tag and choose the words to keep.",
    image: "review",
  },
  {
    start: 44,
    title: "Another lesson",
    detail: "Reuse #getting-started during fractions.",
    image: "reuse",
  },
  {
    start: 60,
    title: "Explore",
    detail: "Find all three examples by student and tag.",
    image: "explore",
  },
  {
    start: 74,
    title: "Print a report",
    detail: "Bring the observations to a meeting.",
    image: "report",
  },
];

function formatTimestamp(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export type OverviewHandle = { play: () => void };

export function OverviewPlayer({
  ref,
  showChapters = false,
}: {
  ref?: Ref<OverviewHandle>;
  showChapters?: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(false);
  const [failed, setFailed] = useState(false);

  function play(start?: number) {
    const video = videoRef.current;
    if (!video) return;
    if (start !== undefined) video.currentTime = start;
    setStarted(true);
    const smooth = window.matchMedia(
      "(prefers-reduced-motion: no-preference)",
    ).matches;
    video.scrollIntoView({
      block: "center",
      behavior: smooth ? "smooth" : "auto",
    });
    video.focus({ preventScroll: true });
    video.play().catch((error: Error) => {
      if (error.name !== "AbortError") setFailed(true);
    });
  }

  useImperativeHandle(ref, () => ({ play }));

  return (
    <>
      <div className="@container relative aspect-video overflow-hidden rounded-xl bg-night shadow-lift ring-1 ring-night-fg/25">
        <video
          ref={videoRef}
          className="block size-full focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-live-bright"
          aria-label="ClassTrace overview video"
          tabIndex={started ? 0 : -1}
          src="/demo/overview.mp4"
          controls={started}
          playsInline
          preload="none"
          onPlaying={() => setFailed(false)}
        >
          <track
            kind="captions"
            srcLang="en"
            label="English"
            src="/demo/overview.vtt"
          />
        </video>
        {!started && (
          <button
            type="button"
            aria-label="Watch the overview (1 minute 28 seconds)"
            onClick={() => play()}
            className="group absolute inset-0 cursor-pointer rounded-xl focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-live-bright"
          >
            <Image
              src="/demo/overview-poster.jpg"
              alt=""
              fill
              loading={showChapters ? "eager" : "lazy"}
              sizes={
                showChapters
                  ? "(min-width: 1152px) 1120px, 94vw"
                  : "(min-width: 1280px) 672px, (min-width: 768px) 55vw, 94vw"
              }
              className="object-cover"
            />
            <span className="absolute bottom-[6%] left-[7%] @sm:bottom-[9%] inline-flex items-center gap-2 rounded-full bg-live-bright px-3 py-2 text-sm font-semibold text-live-fg transition-colors group-hover:bg-live-hover @xl:px-5 @xl:py-3 @xl:text-[16px]">
              <Play aria-hidden="true" className="size-4 fill-current" />
              <span className="hidden @xl:inline">Watch the overview</span>
              <span className="tabular-nums">1:28</span>
            </span>
          </button>
        )}
      </div>
      <p className="mt-3 text-sm">
        Drafts work differently since this video was made. They now sync to your
        other devices and last seven days.
      </p>
      {failed && (
        <p role="status" className="mt-3">
          Having trouble playing the video?{" "}
          <a className="underline" href="/demo/overview.mp4">
            Open the video file
          </a>
          .
        </p>
      )}
      {showChapters && (
        <section aria-labelledby="chapters-heading" className="mt-10">
          <h2 id="chapters-heading" className="label text-night-fg-2">
            Chapters
          </h2>
          <ol className="mt-4 grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 lg:grid-cols-6">
            {chapters.map((chapter) => (
              <li key={chapter.start}>
                <button
                  type="button"
                  aria-label={`Play from ${formatTimestamp(chapter.start)}. ${chapter.title}. ${chapter.detail}`}
                  onClick={() => play(chapter.start)}
                  className="group block w-full cursor-pointer rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-live-bright focus-visible:ring-offset-4 focus-visible:ring-offset-night"
                >
                  <Image
                    src={`/demo/chapters/${chapter.image}.webp`}
                    unoptimized
                    alt=""
                    width={480}
                    height={270}
                    className="h-auto w-full rounded-md ring-1 ring-white/15 transition-shadow group-hover:ring-2 group-hover:ring-live-bright"
                  />
                  <span className="mt-3 block text-[13px] font-semibold tabular-nums text-night-fg-2">
                    {formatTimestamp(chapter.start)}
                  </span>
                  <span className="mt-0.5 block text-[15px] font-semibold leading-snug text-night-fg">
                    {chapter.title}
                  </span>
                  <span className="mt-1 block text-pretty text-[13px] leading-snug text-night-fg-2">
                    {chapter.detail}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </section>
      )}
    </>
  );
}
