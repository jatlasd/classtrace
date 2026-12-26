import "server-only";

import { prisma } from "@/lib/db/prisma";
import { withSerializableTransactionRetry } from "@/lib/db/serializable-transaction";
import { Prisma } from "@/lib/generated/prisma/client";

/** The class was archived or removed between validation and the write. */
export class ActiveClassChangedError extends Error {}

/** Runs a roster write in the same serializable transaction as its active-class check. */
export function writeWithActiveClass<Result>(
  scope: { workspaceId: string; classGroupId: string },
  write: (transaction: Prisma.TransactionClient) => Promise<Result>
): Promise<Result> {
  return withSerializableTransactionRetry(() =>
    prisma.$transaction(
      async (transaction) => {
        const classGroup = await transaction.classGroup.findFirst({
          where: {
            id: scope.classGroupId,
            workspaceId: scope.workspaceId,
            archivedAt: null,
          },
          select: { id: true },
        });

        if (!classGroup) {
          throw new ActiveClassChangedError();
        }

        return write(transaction);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    )
  );
}
