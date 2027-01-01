import { LoadingBar, LoadingRows } from "@/components/layout/page-loading";

/** The composer's place is held, so the page does not jump when it arrives. */
export default function CaptureLoading() {
  return (
    <div className="mx-auto grid w-full max-w-[44rem] items-start gap-9 px-4 py-5 sm:px-6 sm:py-8 lg:max-w-[1240px] lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-12 lg:px-8 lg:py-10 xl:gap-16">
      <p role="status" className="sr-only">
        Loading…
      </p>
      <div aria-hidden className="h-[295px] rounded-3xl bg-fg lg:h-[316px]" />
      <div>
        <LoadingBar className="h-7 w-44" />
        <LoadingRows className="mt-6" />
      </div>
    </div>
  );
}
