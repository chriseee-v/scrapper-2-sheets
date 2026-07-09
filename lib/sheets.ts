import { google } from "googleapis";
import { rowToArray, urlKey, SHEET_COLUMNS, type Row } from "./parse";

const SHEET_TAB = "LinkedIn Database(Chatgpt)";

// Auth via a Google service account. Provide the JSON key either inline in
// GOOGLE_SERVICE_ACCOUNT_JSON or as a path in GOOGLE_APPLICATION_CREDENTIALS.
// The target sheet must be shared (Editor) with the service account email.
function getAuth() {
  const scopes = ["https://www.googleapis.com/auth/spreadsheets"];
  const inline = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (inline) {
    const creds = JSON.parse(inline);
    return new google.auth.GoogleAuth({ credentials: creds, scopes });
  }
  // Falls back to GOOGLE_APPLICATION_CREDENTIALS / ADC.
  return new google.auth.GoogleAuth({ scopes });
}

function sheetId(): string {
  const id = process.env.SHEET_ID;
  if (!id) throw new Error("SHEET_ID is not set");
  return id;
}

async function client() {
  const auth = getAuth();
  return google.sheets({ version: "v4", auth });
}

// Existing linkedin handles already in the sheet, for de-duplication.
export async function existingKeys(): Promise<Set<string>> {
  const sheets = await client();
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: sheetId(),
    range: `${SHEET_TAB}!F2:F`, // "LinkedIn URL" column
  });
  const keys = new Set<string>();
  for (const row of res.data.values ?? []) {
    const url = row[0];
    if (url) keys.add(urlKey(String(url)));
  }
  return keys;
}

// Appends rows, skipping any whose LinkedIn handle already exists.
export async function appendRows(
  rows: Row[]
): Promise<{ appended: number; skipped: number }> {
  const seen = await existingKeys();
  const fresh: string[][] = [];
  for (const row of rows) {
    const k = urlKey(row.url);
    if (seen.has(k)) continue;
    seen.add(k);
    fresh.push(rowToArray(row));
  }

  if (fresh.length > 0) {
    const sheets = await client();
    await sheets.spreadsheets.values.append({
      spreadsheetId: sheetId(),
      range: `${SHEET_TAB}!A:H`,
      valueInputOption: "RAW",
      insertDataOption: "INSERT_ROWS",
      requestBody: { values: fresh },
    });
  }

  return { appended: fresh.length, skipped: rows.length - fresh.length };
}

export { SHEET_COLUMNS };
