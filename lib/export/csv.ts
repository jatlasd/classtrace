import "server-only";

export function escapeCsvCell(value: string): string {
  const safeValue = /^\s*[=+\-@]/.test(value) ? `'${value}` : value;

  if (!/[",\r\n]/.test(safeValue)) {
    return safeValue;
  }

  return `"${safeValue.replaceAll('"', '""')}"`;
}

export function buildCsvRow(values: string[]): string {
  return values.map(escapeCsvCell).join(",");
}
