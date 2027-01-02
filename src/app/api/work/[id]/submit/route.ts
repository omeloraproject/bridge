import { body, forMe } from "@/lib/opportunities/api";
import { submitWork } from "@/lib/opportunities/work";

export const maxDuration = 60;
export const POST = (request: Request, { params }: { params: Promise<{ id: string }> }) => forMe(async (person) => { const b = await body(request); return submitWork(person, (await params).id, b.data, Number(b.saves)); });
