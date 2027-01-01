/**
 * How an opportunity collects work. A workflow is only data: its questions, what has to be agreed to, what reviewers look
 * for and how hours are worked out. The form, the checks, the preview, the PDF and the exports all read the same workflow,
 * so a new organization needs a new entry in workflows.ts and no new pages.
 *
 * Everything here runs in the browser and on the server.
 */

/** Who a part of the work is for. Student pages, teacher pages and our own notes are kept apart in every export. */
export type Audience = "student" | "teacher" | "internal";
export type FieldType = "text" | "long" | "url" | "number" | "date" | "select" | "check" | "list" | "files";
export type When = { key: string; is: string };

export type Field = {
  key: string;
  label: string;
  type: FieldType;
  help?: string;
  placeholder?: string;
  required?: boolean;
  /** Smallest and largest number, or the longest text. */
  min?: number;
  max?: number;
  options?: readonly (string | { value: string; label: string })[];
  /** What each entry of a list holds. */
  of?: readonly Field[];
  /** What one entry is called, like "Page". */
  item?: string;
  /** How many entries a new draft starts with, and how few or many can be sent in. */
  start?: number;
  least?: number;
  most?: number;
  accept?: "pdf" | "image" | "proof";
  /** The same file can't be used in two submissions, because it's the proof or the whole work. */
  unique?: boolean;
  /** Only asked when another answer on the same level has this value. */
  when?: When;
  /** Names the volunteer, so it never leaves Bridge in a review package. */
  personal?: boolean;
  /** Overrides the section's audience. */
  audience?: Audience;
  /** Left out of previews and exports. */
  hidden?: boolean;
  /** What a new draft starts with. */
  initial?: string;
};

export type Section = { id: string; title: string; intro?: string; audience: Audience; fields: readonly Field[]; when?: When };
export type Criterion = { key: string; label: string; text: string };
export type Problem = { path: string; message: string };

export type Workflow = {
  id: string;
  /** What kind of work it is, as directors see it. */
  label: string;
  /** `service` is checked only for hours. `resource` is also reviewed for publication. */
  kind: "service" | "resource";
  /** One piece of work, as in "Start another story". */
  noun: string;
  plural: string;
  titleKey?: string;
  sections: readonly Section[];
  declarations: readonly { key: string; text: string }[];
  criteria: readonly Criterion[];
  /** Extra directions for an AI review. */
  ai: readonly string[];
  /** Hours come from proven minutes, or from the time someone says it took. The guide flags unusual requests for the reviewer. */
  hours: { from: "minutes"; key: string } | { from: "spent"; guide: readonly [number, number] };
  /** True when the work itself gets published, so its author has to give permission. */
  publishes: boolean;
  /** Problems that involve more than one answer. */
  check?: (data: Data) => Problem[];
  /** What one approved piece adds to our totals. */
  counts: (data: Data) => Partial<Record<CountKey, number>>;
};

export const COUNTS = {
  resources: "Original resources produced", booksWritten: "Books written", booksTranslated: "Books translated", lessons: "Lessons developed",
  questions: "Practice questions created", labs: "Virtual labs designed", curated: "Learning resources curated", figures: "Textbook figures reviewed",
  issues: "Accessibility issues found", sessions: "Tutoring sessions completed", tutoringMinutes: "Direct tutoring minutes",
} as const;
export type CountKey = keyof typeof COUNTS;

export type Data = Record<string, unknown>;

export const str = (v: unknown) => (typeof v === "string" ? v : "");
export const rows = (v: unknown): Data[] => (Array.isArray(v) ? v.filter((x): x is Data => !!x && typeof x === "object" && !Array.isArray(x)) : []);
export const ids = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
export const choices = (f: Field) => (f.options ?? []).map((o) => (typeof o === "string" ? { value: o, label: o } : o));
const shown = (when: When | undefined, data: Data) => !when || str(data[when.key]) === when.is;

/** Answers every workflow asks for at the end. */
const LICENSE = "Creative Commons Attribution 4.0 (CC BY 4.0)";
const SHARING: Section = {
  id: "sharing", title: "Sharing your work", audience: "internal",
  intro: `Free libraries need permission to publish original work. ${LICENSE} lets anyone use, translate and adapt it for free, as long as they credit you. You can still earn service hours if you decide not to publish.`,
  fields: [
    { key: "share", label: "May we publish and share this work?", type: "select", required: true, hidden: true, options: [{ value: "yes", label: "Yes, share it under CC BY 4.0" }, { value: "no", label: "No, only review it for service hours" }] },
    { key: "age", label: "How old are you?", type: "select", required: true, hidden: true, when: { key: "share", is: "yes" }, help: "If you're under 18, a parent or guardian also needs to give permission before anything is published. We'll give you a link to send them after you submit.", options: [{ value: "adult", label: "18 or older" }, { value: "minor", label: "Under 18" }] },
    { key: "credit", label: "Name to credit", type: "text", required: true, personal: true, max: 120, when: { key: "share", is: "yes" }, help: "This will be public. You can use your first name only, or a pen name." },
  ],
};
export const TIME: Field = { key: "hoursSpent", label: "Hours you spent", type: "number", required: true, min: 0.25, max: 20, hidden: true, help: "Count the time you spent researching, writing, testing and revising this assignment. A director confirms the final number." };

/** Every section someone fills in, including the ones all workflows share. */
export function sectionsOf(w: Workflow): Section[] {
  return [
    ...w.sections,
    ...(w.publishes ? [SHARING] : []),
    {
      id: "finish", title: "Before you submit", audience: "internal",
      fields: [
        ...(w.hours.from === "spent" ? [TIME] : []),
        ...w.declarations.map((d): Field => ({ key: `agree_${d.key}`, label: d.text, type: "check", required: true, hidden: true })),
      ],
    },
  ];
}
export const visibleSections = (w: Workflow, data: Data) => sectionsOf(w).filter((s) => shown(s.when, data));
export const visibleFields = (fields: readonly Field[], data: Data) => fields.filter((f) => shown(f.when, data));

const blank = (fields: readonly Field[]): Data => Object.fromEntries(fields.flatMap((f): [string, unknown][] => (f.type === "list" ? [[f.key, Array.from({ length: f.start ?? 1 }, () => blank(f.of ?? []))]] : f.initial ? [[f.key, f.initial]] : [])));
/** A new draft, with its first empty pages or questions already there. */
export const emptyDraft = (w: Workflow, preset: Data = {}): Data => normalize(w, { ...Object.assign({}, ...sectionsOf(w).map((s) => blank(s.fields))), ...preset });
export const newItem = (f: Field) => blank(f.of ?? []);

const LONG = 20_000, TEXT = 400, MOST = 60;
function tidy(f: Field, v: unknown): unknown {
  switch (f.type) {
    case "check": return v === true ? true : undefined;
    case "files": { const list = [...new Set(ids(v).filter((id) => /^[a-z0-9]{10,40}$/i.test(id)))].slice(0, f.most ?? 1); return list.length ? list : undefined; }
    case "list": return rows(v).slice(0, f.most ?? MOST).map((row) => tidyAll(f.of ?? [], row));
    case "number": { const n = typeof v === "number" ? v : str(v).trim() === "" ? NaN : Number(v); return Number.isFinite(n) ? n : undefined; }
    case "select": return choices(f).some((o) => o.value === v) ? v : undefined;
    default: { const text = str(v).replace(/\u0000/g, "").slice(0, f.max ?? (f.type === "long" ? LONG : f.type === "url" ? 2000 : TEXT)); return text || undefined; }
  }
}
function tidyAll(fields: readonly Field[], data: Data): Data {
  const out: Data = {};
  for (const f of fields) { const v = tidy(f, data[f.key]); if (v !== undefined) out[f.key] = v; }
  return out;
}
/** Keeps only answers this workflow asks for, in the right shape. Anything else someone sends is dropped. */
export const normalize = (w: Workflow, data: unknown): Data => tidyAll(sectionsOf(w).flatMap((s) => s.fields), data && typeof data === "object" ? (data as Data) : {});

export const isWebAddress = (v: string) => { try { const u = new URL(v.trim()); return (u.protocol === "https:" || u.protocol === "http:") && u.hostname.includes("."); } catch { return false; } };
const isDay = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));

function fieldProblem(f: Field, v: unknown): string | null {
  const empty = v === undefined || v === "" || (typeof v === "string" && !v.trim()) || (Array.isArray(v) && !v.length);
  if (empty) return !f.required ? null : f.type === "check" ? "Please check this box to continue." : f.type === "select" ? "Please select an option." : f.type === "files" ? "Please add a file." : f.type === "date" ? "Please choose a date." : "This field is required.";
  if (f.type === "url" && !isWebAddress(str(v))) return "Enter a full web address that starts with https://.";
  if (f.type === "date" && !isDay(str(v))) return "Please choose a valid date.";
  if (f.type === "number") {
    if (f.min !== undefined && (v as number) < f.min) return `Enter ${f.min} or more.`;
    if (f.max !== undefined && (v as number) > f.max) return `Enter ${f.max} or less.`;
  }
  return null;
}
function collect(fields: readonly Field[], data: Data, at: string, out: Problem[]) {
  for (const f of visibleFields(fields, data)) {
    const path = at + f.key, v = data[f.key];
    if (f.type !== "list") { const message = fieldProblem(f, v); if (message) out.push({ path, message }); continue; }
    const list = rows(v), least = f.least ?? (f.required ? 1 : 0);
    if (list.length < least) out.push({ path, message: `Add at least ${least} ${least === 1 ? (f.item ?? "entry").toLowerCase() : `${(f.item ?? "entry").toLowerCase()}s`}.` });
    list.forEach((row, i) => collect(f.of ?? [], row, `${path}.${i}.`, out));
  }
}
/** Everything that has to be fixed before this can be sent in. Empty when it's ready. */
export function problemsIn(w: Workflow, data: Data): Problem[] {
  const out: Problem[] = [];
  for (const s of visibleSections(w, data)) collect(s.fields, data, "", out);
  for (const p of w.check?.(data) ?? []) if (!out.some((x) => x.path === p.path)) out.push(p);
  return out;
}

/** Every file the answers mention, with the question it answers. Hidden branches don't count. */
export function filesIn(w: Workflow, data: Data): { id: string; field: Field }[] {
  const walk = (fields: readonly Field[], d: Data): { id: string; field: Field }[] => visibleFields(fields, d).flatMap((f) => (f.type === "files" ? ids(d[f.key]).map((id) => ({ id, field: f })) : f.type === "list" ? rows(d[f.key]).flatMap((r) => walk(f.of ?? [], r)) : []));
  return visibleSections(w, data).flatMap((s) => walk(s.fields, data));
}
/** The question at a path like "pages.2.art", or null if there isn't one. */
export function fieldAt(w: Workflow, path: string): Field | null {
  let fields: readonly Field[] = sectionsOf(w).flatMap((s) => s.fields), found: Field | null = null;
  for (const part of path.split(".")) {
    if (/^\d+$/.test(part)) continue;
    found = fields.find((f) => f.key === part) ?? null;
    if (!found) return null;
    fields = found.of ?? [];
  }
  return found;
}

/** One answer, ready to show. Lists become numbered groups. */
export type Shown = { label: string; value?: string; files?: string[]; url?: boolean; groups?: { title: string; items: Shown[] }[]; personal?: boolean };
export type ShownSection = { title: string; audience: Audience; items: Shown[] };

function show(fields: readonly Field[], data: Data, audience: Audience, want: readonly Audience[]): Shown[] {
  return visibleFields(fields, data).flatMap((f): Shown[] => {
    const v = data[f.key];
    if (f.hidden || v === undefined || !want.includes(f.audience ?? audience)) return [];
    const base = { label: f.label, personal: f.personal };
    if (f.type === "files") return [{ ...base, files: ids(v) }];
    if (f.type === "list") {
      const groups = rows(v).map((row, i) => ({ title: `${f.item ?? "Entry"} ${i + 1}`, items: show(f.of ?? [], row, f.audience ?? audience, want) })).filter((g) => g.items.length);
      return groups.length ? [{ ...base, groups }] : [];
    }
    const value = f.type === "check" ? "Yes" : f.type === "select" ? choices(f).find((o) => o.value === v)?.label ?? "" : String(v).trim();
    return value ? [{ ...base, value, url: f.type === "url" && isWebAddress(value) }] : [];
  });
}
/** The answers as readable sections. Ask for only "student" to leave out every answer key and note. */
export function present(w: Workflow, data: Data, want: readonly Audience[] = ["student", "teacher", "internal"]): ShownSection[] {
  return visibleSections(w, data).map((s) => ({ title: s.title, audience: s.audience, items: show(s.fields, data, s.audience, want) })).filter((s) => s.items.length);
}

export const titleOf = (w: Workflow, data: Data) => (w.titleKey ? str(data[w.titleKey]).trim() : "") || `Untitled ${w.noun}`;
export const hoursOf = (w: Workflow, data: Data) => {
  const n = w.hours.from === "minutes" ? Number(data[w.hours.key]) / 60 : Number(data.hoursSpent);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0;
};
/** Worth a second look. It never blocks anyone. */
export const unusualHours = (w: Workflow, data: Data) => w.hours.from === "spent" && hoursOf(w, data) > w.hours.guide[1];

/** Two stretches of days. `shared` means they only touch on one day, which can be real: a morning and an evening. */
export function compareDays(a: { start: string; end: string }, b: { start: string; end: string }): "apart" | "shared" | "overlap" {
  const from = a.start > b.start ? a.start : b.start, to = a.end < b.end ? a.end : b.end;
  return from > to ? "apart" : from === to ? "shared" : "overlap";
}

/** The learning material alone, so the same work can't be sent in twice under a new title. */
export const material = (w: Workflow, data: Data) => JSON.stringify(present(w, data, ["student", "teacher"]).map((s) => s.items.map((i) => [i.value, i.groups]))).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
