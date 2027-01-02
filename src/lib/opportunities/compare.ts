import { present, type Data, type Shown, type Workflow } from "./schema.ts";

export type Change = { label: string; before: string; after: string };

/** Every answer by where it sits, like "Pages, Page 2, Words". */
function flat(items: Shown[], at: string, out: Map<string, string>) {
  for (const i of items) {
    const label = at ? `${at}, ${i.label}` : i.label;
    if (i.groups) for (const g of i.groups) flat(g.items, `${i.label}, ${g.title}`, out);
    else out.set(label, i.files ? i.files.join(" ") : i.value ?? "");
  }
}
/** What's different between two versions. Files only say that they changed. */
export function changesBetween(w: Workflow, before: Data, after: Data): Change[] {
  const read = (data: Data) => { const out = new Map<string, string>(); for (const s of present(w, data)) flat(s.items, "", out); return out; };
  const files = (data: Data) => { const out = new Set<string>(); const walk = (items: Shown[], at: string) => items.forEach((i) => { const label = at ? `${at}, ${i.label}` : i.label; if (i.groups) i.groups.forEach((g) => walk(g.items, `${i.label}, ${g.title}`)); else if (i.files) out.add(label); }); present(w, data).forEach((s) => walk(s.items, "")); return out; };
  const a = read(before), b = read(after), isFile = new Set([...files(before), ...files(after)]);
  return [...new Set([...a.keys(), ...b.keys()])].filter((k) => a.get(k) !== b.get(k)).map((label) => {
    const show = (v: string | undefined) => (v === undefined || v === "" ? "" : isFile.has(label) ? "A file" : v);
    return { label, before: show(a.get(label)), after: isFile.has(label) && a.get(label) && b.get(label) ? "A different file" : show(b.get(label)) };
  });
}
