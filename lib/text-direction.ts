// Typed Arabic must display correctly (Phase 8 A6). The UI stays English and left-to-right; only
// user-entered text follows its own script:
// - prose (notes, reasons, messages): dir="auto" on the block, aligned to its own start;
// - single-line names and labels: <bdi> (or dir="auto" + text-left) so the row keeps the UI's alignment;
// - inputs: free-text types get dir="auto"; emails, phones, numbers, passwords and URLs stay LTR.

const AUTO_DIR_INPUT_TYPES = new Set(["", "text", "search"]);

/** Input types whose content may be Arabic text. */
export function autoDirType(type?: string): boolean {
  return AUTO_DIR_INPUT_TYPES.has(type ?? "");
}

/** True when the first strong character is Arabic, Hebrew or another right-to-left script. */
export function startsRtl(text: string): boolean {
  const m = text.match(/[A-Za-z\u00C0-\u024F\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/);
  return !!m && /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/.test(m[0]);
}
