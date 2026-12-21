import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { OperatorConsole } from "@/components/operator/operator-console";
import { SiteFooter } from "@/components/layout/site-footer";
import { hasDistrictPermission, requireOperator } from "@/lib/operator/operator-auth";
import { listOperatorAccounts } from "@/lib/operator/operator-accounts";
import { routes } from "@/lib/routes";

export const metadata = { title: "Account administration | ClassTrace" };

export default async function OperatorPage() {
  let operator;
  try {
    operator = await requireOperator();
  } catch {
    notFound();
  }

  const initialDirectory = await listOperatorAccounts({
    operatorClerkUserId: operator.clerkUserId,
  });

  return (
    <div className="flex min-h-dvh flex-col bg-base text-fg">
      <header className="border-b border-line bg-plate">
        <div className="mx-auto flex min-h-16 max-w-[1040px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-4">
            <Image src="/brand/mark.svg" width={34} height={27} alt="" unoptimized />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-fg">ClassTrace operator</p>
              <p className="text-xs text-fg-2">Owner-only account administration</p>
            </div>
          </div>
          <Link
            href={routes.app}
            className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full px-3 text-sm font-semibold text-fg-2 transition-colors hover:bg-well hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg focus-visible:ring-offset-2 focus-visible:ring-offset-well"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            <span className="hidden sm:inline">Return to app</span>
            <span className="sm:hidden">App</span>
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1040px] flex-1 px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        <header className="mb-8 max-w-3xl">
          <h1 className="font-editorial text-[36px] leading-tight sm:text-[46px]">
            Account administration
          </h1>
          <p className="mt-3 max-w-[70ch] text-sm leading-relaxed text-fg-2">
            Select an account to manage its workspace or sign-in. Student and evidence content stays private.
          </p>
        </header>

        {hasDistrictPermission(operator) && (
          <Link href={routes.districts} className="focus-ring mb-5 inline-flex min-h-11 items-center font-semibold underline">
            District operations
          </Link>
        )}
        <OperatorConsole initialDirectory={initialDirectory} />
      </main>
      <SiteFooter />
    </div>
  );
}
