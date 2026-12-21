export function RecordNavigation<T extends string>({
  items,
  current,
  onChange,
}: {
  items: readonly T[];
  current: T;
  onChange: (item: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Record sections"
      className="flex flex-wrap justify-between gap-x-2 border-b border-line sm:justify-start sm:gap-x-5"
    >
      {items.map((item) => (
        <button
          key={item}
          type="button"
          aria-pressed={current === item}
          onClick={() => onChange(item)}
          className="focus-ring min-h-11 cursor-pointer border-b-2 border-transparent text-[13px] sm:text-sm font-medium text-fg-2 hover:text-fg aria-pressed:border-fg aria-pressed:font-bold aria-pressed:text-fg"
        >
          {item}
        </button>
      ))}
    </div>
  );
}

export function EmptyRecord({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="hidden min-h-72 flex-col items-center justify-center border-y border-line px-8 text-center lg:flex">
      <h2 className="font-editorial text-3xl">{title}</h2>
      <p className="mt-2 max-w-sm text-sm leading-relaxed text-fg-2">{children}</p>
    </div>
  );
}
