/** What a form action hands back to its form. `ok` shows inside the form, and `done` pops up, for when the form goes away once it's saved. */
export type FormState = { error?: string; ok?: string; done?: string; /** Something to send, shown under `ok` with a Copy button. */ copy?: { label: string; text: string } } | null;
