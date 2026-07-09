import { NextResponse } from "next/server";
import { firecrawlSearch } from "@/lib/firecrawl";
import { parseResult, urlKey } from "@/lib/parse";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST(req: Request) {
  try {
    const { query, limit } = await req.json();
    if (!query || typeof query !== "string") {
      return NextResponse.json({ error: "query is required" }, { status: 400 });
    }

    const results = await firecrawlSearch(query, Number(limit) || 20);

    // Parse + dedupe within this batch (by linkedin handle).
    const seen = new Set<string>();
    const rows = [];
    for (const r of results) {
      const k = urlKey(r.url);
      if (seen.has(k)) continue;
      seen.add(k);
      rows.push(parseResult(r));
    }

    return NextResponse.json({ rows, count: rows.length });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message ?? "search failed" },
      { status: 500 }
    );
  }
}
