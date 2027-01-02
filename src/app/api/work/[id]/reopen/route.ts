import { forMe } from "@/lib/opportunities/api";
import { reopenWork } from "@/lib/opportunities/work";

export const POST = (_: Request, { params }: { params: Promise<{ id: string }> }) => forMe(async (person) => reopenWork(person, (await params).id));
