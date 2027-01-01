import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

/** The database closes connections nobody has used for a while, and the next person would get an error page. Reading again is always safe; writing twice isn't, so only reads are tried again. */
const READS = /^(find|count|aggregate|groupBy)/;
const connect = () => new PrismaClient().$extends({ query: { $allModels: { async $allOperations({ operation, args, query }) {
  try { return await query(args); }
  catch (error) { if (READS.test(operation) && (error as { code?: string }).code === "P1017") return query(args); throw error; }
} } } }) as unknown as PrismaClient;

export const prisma = globalForPrisma.prisma ?? connect();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
