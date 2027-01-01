/**
 * Holds a page's shape while it loads. The real title is there from the first
 * moment when the route alone decides it, so opening a page never feels idle.
 */
export function PageLoading({ title }: { title?: string }) {
  return (
    <div className="mx-auto w-full max-w-[1100px] px-4 py-6 sm:px-6 lg:px-8 lg:py-10">
      <p role="status" className="sr-only">
        Loading…
      </p>
      {title ? (
        <h1 className="font-editorial text-[36px] leading-tight sm:text-[46px]">
          {title}
        </h1>
      ) : (
        <LoadingBar className="my-1.5 h-9 w-52 sm:my-2 sm:h-10" />
      )}
      <LoadingRows className="mt-8" />
    </div>
  );
}

export function LoadingBar({ className }: { className: string }) {
  return (
    <div
      aria-hidden
      className={`rounded-md bg-live-soft motion-safe:animate-pulse ${className}`}
    />
  );
}

/** Lines where records will be. */
export function LoadingRows({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={`divide-y divide-line border-t border-line motion-safe:animate-pulse ${className ?? ""}`}
    >
      {["w-3/4", "w-1/2", "w-2/3", "w-3/5"].map((width) => (
        <div key={width} className="space-y-3 py-5">
          <div className="h-4 w-32 rounded-md bg-live-soft" />
          <div className={`h-3.5 rounded-md bg-live-soft ${width}`} />
        </div>
      ))}
    </div>
  );
}
