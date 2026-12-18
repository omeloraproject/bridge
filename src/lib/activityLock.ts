import { prisma } from "./prisma";

// Distributed lock shared by activity writers.
export async function withProjectLock<T>(key: string, action: () => Promise<T>): Promise<T> {
  return prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`bridge-project:${key}`}, 0))::text`;
    return action();
  }, { maxWait: 10000, timeout: 45000 });
}
