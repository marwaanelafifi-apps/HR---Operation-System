// CSV writing helpers for browser downloads.

/** One CSV cell: always quoted, quotes doubled. Cells that a spreadsheet would run as a
 *  formula (=, @, or +/- not followed by a digit) are prefixed with ' to neutralise them;
 *  phone numbers such as "+20 101…" are kept as they are. */
export function csvCell(value: unknown): string {
  let s = value == null ? "" : String(value);
  if (/^[=@\t\r]/.test(s) || /^[+-](?![\d\s(])/.test(s)) s = "'" + s;
  return `"${s.replace(/"/g, '""')}"`;
}

/** Header row plus data rows, CRLF-separated, with a UTF-8 BOM so Excel shows Arabic correctly. */
export function toCsv(headers: readonly string[], rows: readonly (readonly unknown[])[]): string {
  return "\uFEFF" + [headers, ...rows].map(r => r.map(csvCell).join(",")).join("\r\n");
}

/** Triggers a browser download of `csv` as `filename`. */
export function downloadCsv(filename: string, csv: string): void {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
