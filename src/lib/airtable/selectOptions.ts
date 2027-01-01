/**
 * Create a record whose single-selects may hold a value Airtable hasn't seen, such as the first volunteer from a
 * country. Airtable refuses the whole record, so ask it to add the option. If it won't do that either, keep the
 * record and leave out only the selects.
 */
export async function withNewOptions<T>(
  selects: string[],
  fields: Record<string, unknown>,
  create: (fields: Record<string, unknown>, options?: { typecast?: boolean }) => Promise<T>
): Promise<T> {
  try {
    return await create(fields);
  } catch (err) {
    if (!isUnknownSelectOptionError(err)) throw err;
  }
  try {
    return await create(fields, { typecast: true });
  } catch (err) {
    if (!isUnknownSelectOptionError(err)) throw err;
    console.warn(`[airtable] couldn't add a new select option, saving without ${selects.join(", ")}:`, err instanceof Error ? err.message : err);
    return create(Object.fromEntries(Object.entries(fields).filter(([name]) => !selects.includes(name))));
  }
}

function isUnknownSelectOptionError(err: unknown): boolean {
  return (
    err instanceof Error && err.message.includes("INVALID_MULTIPLE_CHOICE_OPTIONS")
  );
}
