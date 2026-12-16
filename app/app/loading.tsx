export default function AppLoading() {
  return (
    <div className="mx-auto w-full max-w-[1100px] px-4 py-6 sm:px-6 lg:px-8 lg:py-10" role="status">
      <p className="flex min-h-12 items-center gap-3 font-display text-xl font-semibold">
        <span aria-hidden className="size-3 rounded-full bg-live-bright motion-safe:animate-pulse" />
        Loading ClassTrace…
      </p>
      <div aria-hidden className="mt-5 divide-y divide-line border-t border-line">
        {["w-3/4", "w-1/2", "w-2/3"].map((width) => (
          <div key={width} className="space-y-2 py-5">
            <div className="h-4 w-32 rounded-md bg-well" />
            <div className={`h-3 rounded-md bg-well ${width}`} />
          </div>
        ))}
      </div>
    </div>
  );
}
