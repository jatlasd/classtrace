import { describe, expect, it, vi } from "vitest";
import { withSerializableTransactionRetry } from "./serializable-transaction";

function driverAdapterError(kind: string): Error {
  return Object.assign(new Error(kind), {
    name: "DriverAdapterError",
    cause: { kind },
  });
}

describe("withSerializableTransactionRetry", () => {
  it("retries Prisma write conflicts and returns the committed result", async () => {
    const execute = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce({ code: "P2034" })
      .mockRejectedValueOnce({ code: "P2034" })
      .mockResolvedValue("committed");

    await expect(withSerializableTransactionRetry(execute)).resolves.toBe(
      "committed"
    );
    expect(execute).toHaveBeenCalledTimes(3);
  });

  it("retries write conflicts the database adapter raises at commit", async () => {
    const execute = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(driverAdapterError("TransactionWriteConflict"))
      .mockResolvedValue("committed");

    await expect(withSerializableTransactionRetry(execute)).resolves.toBe(
      "committed"
    );
    expect(execute).toHaveBeenCalledTimes(2);
  });

  it("does not retry other database adapter failures", async () => {
    const failure = driverAdapterError("UniqueConstraintViolation");
    const execute = vi.fn<() => Promise<string>>().mockRejectedValue(failure);

    await expect(withSerializableTransactionRetry(execute)).rejects.toBe(failure);
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it("does not retry unrelated failures", async () => {
    const failure = new Error("database unavailable");
    const execute = vi.fn<() => Promise<string>>().mockRejectedValue(failure);

    await expect(withSerializableTransactionRetry(execute)).rejects.toBe(failure);
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["query", { code: "P2034" }],
    ["commit", driverAdapterError("TransactionWriteConflict")],
  ])("stops after the configured limit of %s conflicts", async (_stage, conflict) => {
    const execute = vi.fn<() => Promise<string>>().mockRejectedValue(conflict);

    await expect(withSerializableTransactionRetry(execute, 2)).rejects.toBe(
      conflict
    );
    expect(execute).toHaveBeenCalledTimes(2);
  });
});
