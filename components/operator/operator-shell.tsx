import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, Users, Building2 } from "lucide-react";
import { routes } from "@/lib/routes";

export function OperatorShell({
  page,
  districts,
  children,
}: {
  page: "Accounts" | "Districts";
  districts: boolean;
  children: React.ReactNode;
}) {
  const links = [
    { title: "Accounts", href: routes.operator, icon: Users },
    ...(districts ? [{ title: "Districts", href: routes.districts, icon: Building2 }] : []),
  ];
  return (
    <div className="min-h-dvh bg-base text-fg">
      <header className="border-b border-line bg-plate">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-x-2 px-4 sm:gap-x-6 sm:px-8">
          <div className="flex h-16 items-center gap-2 font-display text-lg font-semibold">
            <Image src="/brand/mark.svg" alt="" width={32} height={26} unoptimized />
            ClassTrace
            <span className="ml-1 border-l border-line-2 pl-3 text-sm font-medium text-fg-2">Operator</span>
          </div>
          <nav aria-label="Operator" className="order-last flex w-full gap-6 md:order-none md:w-auto">
            {links.map(({ title, href, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                aria-current={page === title ? "page" : undefined}
                className="focus-ring flex min-h-11 items-center gap-2 border-b-[3px] border-transparent text-sm font-semibold text-fg-2 hover:text-fg aria-[current=page]:border-live-bright aria-[current=page]:text-fg md:h-16"
              >
                <Icon className="size-4" aria-hidden />
                {title}
              </Link>
            ))}
          </nav>
          <Link
            href={routes.app}
            className="focus-ring ml-auto flex min-h-11 items-center gap-2 text-sm font-semibold hover:underline"
          >
            <ArrowLeft aria-hidden className="size-4" />
            App
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-[1200px] px-4 py-6 sm:px-8 sm:py-9">{children}</main>
    </div>
  );
}
