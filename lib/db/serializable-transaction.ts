import { isPrismaErrorCode } from "./prisma-error.ts";

/**
 * Prisma reports a write conflict as P2034 when a query fails, but PostgreSQL can
 * also reject the transaction at COMMIT. Prisma rethrows that adapter error as is.
 * Either way the transaction was rolled back, so running it again is safe.
 */
function isWriteConflict(error: unknown): boolean {
  if (isPrismaErrorCode(error, "P2034")) return true;

  return (
    error instanceof Error &&
    error.name === "DriverAdapterError" &&
    typeof error.cause === "object" &&
    error.cause !== null &&
    "kind" in error.cause &&
    error.cause.kind === "TransactionWriteConflict"
  );
}

export async function withSerializableTransactionRetry<T>(
  execute: () => Promise<T>,
  maxAttempts = 3
): Promise<T> {
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await execute();
    } catch (error) {
      if (!isWriteConflict(error) || attempt === maxAttempts) {
        throw error;
      }
    }
  }

  throw new Error("Serializable transaction retry exhausted.");
}
