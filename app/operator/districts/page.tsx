import Link from "next/link";
import { notFound } from "next/navigation";
import { DistrictOperations } from "@/components/operator/district-operations";
import { requireDistrictOperator } from "@/lib/operator/operator-auth";
import { listDistricts } from "@/lib/operator/districts";
import { routes } from "@/lib/routes";

export const metadata = { title: "District operations | ClassTrace" };

export default async function DistrictPage() {
  try {
    await requireDistrictOperator();
  } catch {
    notFound();
  }
  const districts = await listDistricts();
  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <Link href={routes.operator} className="focus-ring inline-flex min-h-11 items-center font-semibold underline">
        Account administration
      </Link>
      <h1 className="mt-4 font-editorial text-[36px] leading-tight sm:text-[46px]">District operations</h1>
      <p className="mt-3 mb-6 text-sm leading-relaxed text-fg-2">
        Verify the request and your authority before proceeding. Only workspaces created for a district
        are included, even after a teacher leaves. District staff have no access to teacher workspaces.
      </p>
      <DistrictOperations districts={districts} />
    </main>
  );
}
