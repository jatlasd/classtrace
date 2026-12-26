export function isPrismaErrorCode<Code extends string>(
  error: unknown,
  code: Code
): error is { code: Code; meta?: unknown } {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === code
  );
}

export function isUniqueConstraintError(
  error: unknown
): error is { code: "P2002"; meta?: unknown } {
  return isPrismaErrorCode(error, "P2002");
}
