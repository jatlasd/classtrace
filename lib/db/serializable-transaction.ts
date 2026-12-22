import { isPrismaErrorCode } from "./prisma-error.ts";

export async function withSerializableTransactionRetry<T>(
  execute: () => Promise<T>,
  maxAttempts = 3
): Promise<T> {
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await execute();
    } catch (error) {
      if (!isPrismaErrorCode(error, "P2034") || attempt === maxAttempts) {
        throw error;
      }
    }
  }

  throw new Error("Serializable transaction retry exhausted.");
}
