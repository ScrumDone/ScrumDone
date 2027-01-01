import type { PagedResult } from '../types/api';

/** Największa strona, jaką przyjmuje backend. */
export const MAX_PAGE_SIZE = 100;

/** Pobiera kolejne strony, aż skończą się wyniki. Tylko dla list, które z natury są krótkie. */
export async function fetchAllPages<T>(
  fetchPage: (page: number) => Promise<PagedResult<T>>,
): Promise<T[]> {
  const items: T[] = [];
  for (let page = 1; ; page += 1) {
    const result = await fetchPage(page);
    items.push(...result.items);
    if (!result.hasNextPage) return items;
  }
}
