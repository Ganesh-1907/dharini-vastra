import { PrismaPg } from '@prisma/adapter-pg';
import { env } from './env.js';
import { Prisma, PrismaClient } from './generated/prisma/client.js';

export const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: env.DATABASE_URL, max: 20 }),
  transactionOptions: { maxWait: 10_000, timeout: 20_000 },
});
export type Tx = Prisma.TransactionClient;
export { Prisma };
export * from './generated/prisma/enums.js';

export const isUniqueViolation = (e: unknown) =>
  e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';
