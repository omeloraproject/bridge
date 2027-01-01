import { body, forMe } from "@/lib/opportunities/api";
import { deleteDraft, saveDraft } from "@/lib/opportunities/work";

type Params = { params: Promise<{ id: string }> };
export const PUT = (request: Request, { params }: Params) => forMe(async (person) => { const b = await body(request); return saveDraft(person.id, (await params).id, b.data, Number(b.saves)); });
export const DELETE = (_: Request, { params }: Params) => forMe(async (person) => deleteDraft(person.id, (await params).id));
