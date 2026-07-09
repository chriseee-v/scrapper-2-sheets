# LinkedIn Lead Scraper

A small Next.js app that runs a Google search for `linkedin.com/in` profiles,
parses each result into the **LinkedIn Database(Chatgpt)** sheet schema, and
appends the rows to the Google Sheet (deduped by profile URL).

## How it works

```
Query ──▶ /api/search ──▶ Firecrawl Google Search ──▶ parse.ts ──▶ table (UI)
                                                                      │
                                        selected rows ──▶ /api/append ─┘──▶ Google Sheet
```

- **Search**: [Firecrawl Search API](https://docs.firecrawl.dev/features/search)
  runs the Google query and returns each result's title, URL, and snippet.
- **Parsing** (`lib/parse.ts`): every field is extracted from the search
  result's title + snippet, because LinkedIn profile pages themselves are
  login-walled and cannot be scraped. What we can reliably get:

  | Column                | Source                                             |
  | --------------------- | -------------------------------------------------- |
  | Name                  | title, before the first ` - `                      |
  | Role/Education        | headline in the title / first snippet sentence     |
  | City                  | Indian city found in the snippet, else country from the LinkedIn subdomain (`in.`, `ae.`, …) |
  | Background/University | `Education:` line or degree tokens (BSc/MSc/PhD…)   |
  | Certifications        | keyword match (CSCS, ASCA, NSCA, ACSM, …)          |
  | LinkedIn URL          | result URL                                          |
  | Contact               | email/phone if it leaked into the title (rare)     |
  | Status                | left blank — manual outreach tracking              |

  City and Contact are often blank; that's expected from Google data alone.

## Setup

```bash
npm install
cp .env.example .env.local   # fill in the values
npm run dev                  # http://localhost:3000
```

Env vars (`.env.local`):

- `FIRECRAWL_API_KEY` — for search (already in your shell env).
- `SHEET_ID` — the target sheet id (pre-filled).
- `GOOGLE_SERVICE_ACCOUNT_JSON` — service-account key JSON (one line), needed
  only for the **Push to Sheet** button.

### Enabling sheet writes

1. Google Cloud Console → create a **service account** → create a JSON key.
2. Enable the **Google Sheets API** for that project.
3. Open the sheet → Share → add the service account's `client_email` as an
   **Editor**.
4. Paste the JSON (single line) into `GOOGLE_SERVICE_ACCOUNT_JSON`.

Until then, use **Download CSV** and paste into the sheet manually.

## Notes / limits

- Scraping Google and LinkedIn is against their ToS; use responsibly, keep
  volume low, and treat this as an internal recruiting aid.
- Firecrawl Search returns roughly one page of Google results per call; raise
  the "Results" count to fetch more, but Google caps `site:` result depth.
