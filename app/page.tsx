"use client";

import { useMemo, useState } from "react";

type Row = {
  name: string;
  role: string;
  city: string;
  background: string;
  certifications: string;
  url: string;
  contact: string;
  status: string;
};

const DEFAULT_QUERY =
  'site:linkedin.com/in ("BSc Sports Science" OR "MSc Sports Science") India';

const COLS: { key: keyof Row; label: string; wide?: boolean }[] = [
  { key: "name", label: "Name" },
  { key: "role", label: "Role/Education", wide: true },
  { key: "city", label: "City" },
  { key: "background", label: "Background/University", wide: true },
  { key: "certifications", label: "Certifications" },
  { key: "url", label: "LinkedIn URL" },
  { key: "contact", label: "Contact" },
  { key: "status", label: "Status" },
];

export default function Page() {
  const [query, setQuery] = useState(DEFAULT_QUERY);
  const [limit, setLimit] = useState(20);
  const [rows, setRows] = useState<Row[]>([]);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [searching, setSearching] = useState(false);
  const [pushing, setPushing] = useState(false);
  const [msg, setMsg] = useState<{ text: string; kind: "ok" | "err" } | null>(
    null
  );

  const allSelected = rows.length > 0 && selected.size === rows.length;

  async function runSearch() {
    setSearching(true);
    setMsg(null);
    try {
      const res = await fetch("/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query, limit }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "search failed");
      setRows(data.rows);
      setSelected(new Set(data.rows.map((_: Row, i: number) => i)));
      setMsg({ text: `Found ${data.count} unique profiles.`, kind: "ok" });
    } catch (e: any) {
      setMsg({ text: e.message, kind: "err" });
    } finally {
      setSearching(false);
    }
  }

  async function pushToSheet() {
    const picked = rows.filter((_, i) => selected.has(i));
    if (picked.length === 0) {
      setMsg({ text: "Select at least one row.", kind: "err" });
      return;
    }
    setPushing(true);
    setMsg(null);
    try {
      const res = await fetch("/api/append", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows: picked }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "append failed");
      setMsg({
        text: `Appended ${data.appended} new rows (${data.skipped} already in sheet).`,
        kind: "ok",
      });
    } catch (e: any) {
      setMsg({ text: e.message, kind: "err" });
    } finally {
      setPushing(false);
    }
  }

  const csv = useMemo(() => {
    const esc = (v: string) => `"${(v ?? "").replace(/"/g, '""')}"`;
    const header = COLS.map((c) => esc(c.label)).join(",");
    const body = rows
      .map((r) => COLS.map((c) => esc(String(r[c.key]))).join(","))
      .join("\n");
    return `${header}\n${body}`;
  }, [rows]);

  function downloadCsv() {
    const blob = new Blob([csv], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "linkedin-leads.csv";
    a.click();
  }

  function toggle(i: number) {
    const next = new Set(selected);
    next.has(i) ? next.delete(i) : next.add(i);
    setSelected(next);
  }

  function toggleAll() {
    setSelected(allSelected ? new Set() : new Set(rows.map((_, i) => i)));
  }

  return (
    <div className="wrap">
      <h1>LinkedIn Lead Scraper</h1>
      <p className="sub">
        Google search → parsed into the <strong>LinkedIn Database(Chatgpt)</strong>{" "}
        sheet schema → append (deduped by profile URL).
      </p>

      <div className="panel">
        <div className="row">
          <div className="grow">
            <label>Google search query</label>
            <textarea
              rows={2}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className="num">
            <label>Results</label>
            <input
              type="number"
              min={1}
              max={100}
              value={limit}
              onChange={(e) => setLimit(Number(e.target.value))}
            />
          </div>
        </div>
        <div className="actions">
          <button className="primary" onClick={runSearch} disabled={searching}>
            {searching ? "Searching…" : "Run search"}
          </button>
          {rows.length > 0 && (
            <>
              <button onClick={downloadCsv}>Download CSV</button>
              <div className="spacer" />
              <span className="count">
                {selected.size} of {rows.length} selected
              </span>
              <button
                className="success"
                onClick={pushToSheet}
                disabled={pushing}
              >
                {pushing ? "Pushing…" : "Push selected to Sheet"}
              </button>
            </>
          )}
        </div>
        {msg && <div className={`msg ${msg.kind}`}>{msg.text}</div>}
      </div>

      {rows.length > 0 && (
        <div className="tablewrap">
          <table>
            <thead>
              <tr>
                <th className="checkcol">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={toggleAll}
                  />
                </th>
                {COLS.map((c) => (
                  <th key={c.key}>{c.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  <td className="checkcol">
                    <input
                      type="checkbox"
                      checked={selected.has(i)}
                      onChange={() => toggle(i)}
                    />
                  </td>
                  {COLS.map((c) => (
                    <td key={c.key} className={c.wide ? "wrap-cell" : ""}>
                      {c.key === "url" ? (
                        <a href={r.url} target="_blank" rel="noreferrer">
                          {r.url.replace(/^https?:\/\//, "")}
                        </a>
                      ) : (
                        r[c.key]
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
