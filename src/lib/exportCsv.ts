import { buildCsv } from "./csv";

type CsvPrimitive = string | number | boolean | null | undefined | Date;

export type CsvRow = Record<string, CsvPrimitive>;

export function downloadCsv(filename: string, rows: CsvRow[]): void {
  const headers = Array.from(
    rows.reduce<Set<string>>((set, row) => {
      Object.keys(row).forEach((key) => set.add(key));
      return set;
    }, new Set()),
  );

  const csv = buildCsv(
    headers,
    rows.map((row) => headers.map((header) => row[header])),
  );

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename.endsWith(".csv") ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function datedCsvName(prefix: string): string {
  return `${prefix}_${new Date().toISOString().slice(0, 10)}.csv`;
}
