export function StudentInitial({ name }: { name: string }) {
  return (
    <span
      aria-hidden
      className="flex size-10 shrink-0 items-center justify-center rounded-full bg-well text-lg font-semibold text-fg-2 ring-1 ring-inset ring-line"
    >
      {Array.from(name.trim())[0]?.toUpperCase()}
    </span>
  );
}
