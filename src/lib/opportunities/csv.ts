/** Rows for a spreadsheet. Text that starts like a formula gets an apostrophe, because volunteers wrote it and a spreadsheet would run it. */
const cell = (v: unknown) => { const s = v === null || v === undefined ? "" : String(v), safe = typeof v === "string" && /^\s*[=+\-@\t\r]/.test(s) ? `'${s}` : s; return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe; };
/** The mark at the start makes Excel read accents correctly. */
export const csv = (head: string[], body: unknown[][]) => `\uFEFF${[head, ...body].map((r) => r.map(cell).join(",")).join("\r\n")}\r\n`;
