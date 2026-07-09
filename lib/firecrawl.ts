import type { SearchResult } from "./parse";

// Firecrawl Search returns at most 100 results per request (asking for more
// returns nothing), and Google caps `site:` result depth anyway. To gather
// more than ~100 profiles you must run several query VARIATIONS and merge.
const MAX_PER_QUERY = 100;

// Runs a single Google search via the Firecrawl Search API and returns the raw
// linkedin.com/in results. Docs: https://docs.firecrawl.dev/features/search
export async function firecrawlSearch(
  query: string,
  limit: number
): Promise<SearchResult[]> {
  const apiKey = process.env.FIRECRAWL_API_KEY;
  if (!apiKey) throw new Error("FIRECRAWL_API_KEY is not set");

  const res = await fetch("https://api.firecrawl.dev/v2/search", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      query,
      limit: Math.min(Math.max(limit, 1), MAX_PER_QUERY),
      // We only need the SERP metadata, not scraped page content — LinkedIn
      // profile pages are not scrapable anyway.
    }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Firecrawl search failed (${res.status}): ${text}`);
  }

  const json = await res.json();
  const web = json?.data?.web ?? json?.data ?? [];
  return (web as any[])
    .filter((r) => typeof r?.url === "string" && /linkedin\.com\/in\//i.test(r.url))
    .map((r) => ({
      url: r.url as string,
      title: (r.title as string) ?? "",
      description: (r.description as string) ?? "",
    }));
}

// Runs several queries with limited concurrency and returns the combined raw
// results (de-duplication happens in the caller). Per-query failures are
// swallowed so one bad query doesn't sink the whole batch.
export async function firecrawlMultiSearch(
  queries: string[],
  perQuery: number,
  concurrency = 4
): Promise<{ results: SearchResult[]; ran: number; failed: number }> {
  const results: SearchResult[] = [];
  let failed = 0;
  let i = 0;

  async function worker() {
    while (i < queries.length) {
      const q = queries[i++];
      try {
        const r = await firecrawlSearch(q, perQuery);
        results.push(...r);
      } catch {
        failed++;
      }
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(concurrency, queries.length) }, worker)
  );

  return { results, ran: queries.length, failed };
}
