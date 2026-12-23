import type { Prisma } from "../generated/prisma/client.js";

type CounterClient = Pick<Prisma.TransactionClient, "counter">;

/**
 * Atomically increment and return the next value for a (key, year) counter.
 * Safe under concurrency: Postgres locks the row for the duration of the transaction
 * (or statement when called with the plain client).
 */
export async function nextNumber(
  client: CounterClient,
  key: string,
  year: number,
): Promise<number> {
  const counter = await client.counter.upsert({
    where: { key_year: { key, year } },
    create: { key, year, value: 1 },
    update: { value: { increment: 1 } },
    select: { value: true },
  });

  return counter.value;
}

/**
 * Formats a human number, e.g. formatNumber("TSK", 2026, 1) -> "TSK-2026-0001".
 */
export function formatNumber(key: string, year: number, value: number, padding = 4): string {
  return `${key}-${year}-${String(value).padStart(padding, "0")}`;
}

export async function nextFormattedNumber(
  client: CounterClient,
  key: string,
  year: number,
  padding = 4,
): Promise<string> {
  const value = await nextNumber(client, key, year);
  return formatNumber(key, year, value, padding);
}
