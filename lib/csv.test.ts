import { describe, expect, it } from "vitest";
import { csvCell, toCsv } from "./csv";

describe("csvCell", () => {
  it("quotes values and doubles embedded quotes", () => {
    expect(csvCell('3-bed, "garden"')).toBe('"3-bed, ""garden"""');
    expect(csvCell(null)).toBe('""');
  });

  it("neutralises spreadsheet formulas but keeps phone numbers", () => {
    expect(csvCell("=HYPERLINK(\"x\")")).toBe('"\'=HYPERLINK(""x"")"');
    expect(csvCell("@SUM(A1)")).toBe('"\'@SUM(A1)"');
    expect(csvCell("-cmd")).toBe('"\'-cmd"');
    expect(csvCell("+20 101 234 5678")).toBe('"+20 101 234 5678"');
  });
});

describe("toCsv", () => {
  it("writes a BOM, a header row and CRLF-separated rows", () => {
    expect(toCsv(["A", "B"], [[1, "x"]])).toBe('\uFEFF"A","B"\r\n"1","x"');
  });
});
