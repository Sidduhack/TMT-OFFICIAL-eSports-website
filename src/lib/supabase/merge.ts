/**
 * Cross-project merge helpers.
 *
 * Splitting into five databases means no SQL joins across projects. The rule
 * for every screen is: fetch from each project with a narrow select, then
 * combine here by key. These helpers keep that boilerplate short and make the
 * missing-row case explicit instead of silently producing `undefined`.
 */

/** Indexes rows by a key, keeping the first occurrence. */
export function indexBy<T>(rows: T[], key: (row: T) => string | null | undefined): Map<string, T> {
  const map = new Map<string, T>();
  for (const row of rows) {
    const id = key(row);
    if (!id) continue;
    if (!map.has(id)) map.set(id, row);
  }
  return map;
}

/** Groups rows by a key, preserving order inside each group. */
export function groupBy<T>(rows: T[], key: (row: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const row of rows) {
    const id = key(row);
    const bucket = map.get(id);
    if (bucket) bucket.push(row);
    else map.set(id, [row]);
  }
  return map;
}

/**
 * Left-joins `rows` with `related` on a key. `related` may be missing a row
 * (a deleted account, a purged payment) — `fallback` decides what the caller
 * sees instead of a crash or a blank.
 */
export function leftJoin<T, R, O>(
  rows: T[],
  related: R[],
  rowKey: (row: T) => string | null | undefined,
  relatedKey: (row: R) => string | null | undefined,
  combine: (row: T, match: R | null) => O,
): O[] {
  const lookup = indexBy(related, relatedKey);
  return rows.map((row) => {
    const id = rowKey(row);
    return combine(row, id ? lookup.get(id) ?? null : null);
  });
}

/** Distinct values of a key, for building `in (...)` filters. */
export function uniqueKeys<T>(rows: T[], key: (row: T) => string | null | undefined): string[] {
  const set = new Set<string>();
  for (const row of rows) {
    const id = key(row);
    if (id) set.add(id);
  }
  return [...set];
}

/**
 * Totals across projects, e.g. confirmed registrations in the tournaments
 * project once its payments are approved in the payments project.
 */
export function countBy<T>(rows: T[], predicate: (row: T) => boolean): number {
  let total = 0;
  for (const row of rows) if (predicate(row)) total += 1;
  return total;
}
