import { OperatorShell } from "@/components/operator/operator-shell";
import { notFound } from "next/navigation";
import { OperatorConsole } from "@/components/operator/operator-console";
import { hasDistrictPermission, requireOperator } from "@/lib/operator/operator-auth";
import { listOperatorAccounts } from "@/lib/operator/operator-accounts";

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
    <OperatorShell page="Accounts" districts={hasDistrictPermission(operator)}>
      <OperatorConsole initialDirectory={initialDirectory} />
    </OperatorShell>
  );
}
