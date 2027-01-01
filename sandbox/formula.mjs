// Just enough of Airtable's formula language for the filters our apps send.
export function compile(source) {
  let i = 0;
  const ws = () => { while (/\s/.test(source[i] ?? "")) i++; };
  const fail = () => { throw new Error(`Sandbox can't read this formula near "${source.slice(i, i + 40)}": ${source}`); };
  function value() {
    ws();
    const c = source[i];
    if (c === "{") { const end = source.indexOf("}", i); const name = source.slice(i + 1, end); i = end + 1; return r => flat(r.fields[name]); }
    if (c === "'" || c === '"') {
      let out = ""; i++;
      while (source[i] !== c) { if (source[i] === "\\") i++; if (i >= source.length) fail(); out += source[i++]; }
      i++; return () => out;
    }
    const n = /^\d+(\.\d+)?/.exec(source.slice(i));
    if (n) { i += n[0].length; return () => Number(n[0]); }
    const f = /^[A-Z_]+/.exec(source.slice(i));
    if (!f) fail();
    i += f[0].length; ws();
    if (source[i++] !== "(") fail();
    const args = [];
    ws();
    while (source[i] !== ")") { args.push(compare()); ws(); if (source[i] === ",") i++; else if (source[i] !== ")") fail(); }
    i++;
    const call = FUNCTIONS[f[0]] ?? fail();
    return r => call(r, ...args.map(a => a(r)));
  }
  function compare() {
    const left = value(); ws();
    const op = /^(!=|>=|<=|=|>|<)/.exec(source.slice(i))?.[0];
    if (!op) return left;
    i += op.length;
    const right = value();
    return r => { const a = left(r), b = right(r); return op === "=" ? String(a) === String(b) : op === "!=" ? String(a) !== String(b) : op === ">" ? a > b : op === "<" ? a < b : op === ">=" ? a >= b : a <= b; };
  }
  const test = compare(); ws();
  if (i < source.length) fail();
  return r => !!test(r);
}
const flat = v => Array.isArray(v) ? v.join(", ") : v ?? "";
const FUNCTIONS = {
  AND: (_, ...a) => a.every(Boolean), OR: (_, ...a) => a.some(Boolean), NOT: (_, a) => !a,
  LOWER: (_, s) => String(s).toLowerCase(), LEFT: (_, s, n = 1) => String(s).slice(0, n), RIGHT: (_, s, n = 1) => String(s).slice(-n),
  FIND: (_, needle, s) => String(s).indexOf(String(needle)) + 1, RECORD_ID: r => r.id, FALSE: () => false, TRUE: () => true,
  ARRAYJOIN: (_, s) => String(s), TRIM: (_, s) => String(s).trim(), IS_AFTER: (_, a, b) => a > b,
  // A blank date is never before or after anything, the same as in Airtable.
  IS_BEFORE: (_, a, b) => !!a && !!b && a < b, TODAY: () => new Date().toISOString().slice(0, 10),
};
