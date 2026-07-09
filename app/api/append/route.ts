import { NextResponse } from "next/server";
import { appendRows } from "@/lib/sheets";
import type { Row } from "@/lib/parse";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request) {
  try {
    const { rows } = (await req.json()) as { rows: Row[] };
    if (!Array.isArray(rows) || rows.length === 0) {
      return NextResponse.json({ error: "no rows provided" }, { status: 400 });
    }
    const result = await appendRows(rows);
    return NextResponse.json(result);
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message ?? "append failed" },
      { status: 500 }
    );
  }
}
