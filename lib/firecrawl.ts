import type { SearchResult } from "./parse";

// Runs a Google search via the Firecrawl Search API and returns the raw
// web results. Docs: https://docs.firecrawl.dev/features/search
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
      limit: Math.min(Math.max(limit, 1), 100),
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
