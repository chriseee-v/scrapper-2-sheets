import { NextResponse } from "next/server";
import { firecrawlMultiSearch } from "@/lib/firecrawl";
import { parseResult, urlKey } from "@/lib/parse";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(req: Request) {
  try {
    const { query, limit } = await req.json();
    if (!query || typeof query !== "string") {
      return NextResponse.json({ error: "query is required" }, { status: 400 });
    }

    // One query per non-empty line — each line is a separate Google search
    // whose ~100 results are merged and de-duplicated below.
    const queries = query
      .split("\n")
      .map((q) => q.trim())
      .filter(Boolean)
      .slice(0, 40); // safety cap on number of searches per run

    const { results, ran, failed } = await firecrawlMultiSearch(
      queries,
      Number(limit) || 50
    );

    // Parse + dedupe across all queries (by linkedin handle).
    const seen = new Set<string>();
    const rows = [];
    for (const r of results) {
      const k = urlKey(r.url);
      if (seen.has(k)) continue;
      seen.add(k);
      rows.push(parseResult(r));
    }

    return NextResponse.json({ rows, count: rows.length, ran, failed });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message ?? "search failed" },
      { status: 500 }
    );
  }
}
