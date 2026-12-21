import { OperatorShell } from "@/components/operator/operator-shell";
import { notFound } from "next/navigation";
import { DistrictOperations } from "@/components/operator/district-operations";
import { requireDistrictOperator } from "@/lib/operator/operator-auth";
import { listDistricts } from "@/lib/operator/districts";

export const metadata = { title: "District operations | ClassTrace" };

export default async function DistrictPage() {
  try {
    await requireDistrictOperator();
  } catch {
    notFound();
  }
  const districts = await listDistricts();
  return (
    <OperatorShell page="Districts" districts>
      <DistrictOperations districts={districts} />
    </OperatorShell>
  );
}
