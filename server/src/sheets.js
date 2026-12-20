const sheetsApiUrl = process.env.SHEETS_API_URL;
const sheetsApiSecret = process.env.SHEETS_API_SECRET;

export class SheetsError extends Error {
  constructor(message, status = 503) {
    super(message);
    this.name = "SheetsError";
    this.status = status;
  }
}

export async function sheetRequest(action, sheet, values = {}) {
  if (!sheetsApiUrl || !sheetsApiSecret) {
    throw new SheetsError("Google Sheets is not configured. Set SHEETS_API_URL and SHEETS_API_SECRET in the server environment.");
  }

  let response;
  try {
    response = await fetch(sheetsApiUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, sheet, secret: sheetsApiSecret, ...values }),
      signal: AbortSignal.timeout(15000),
    });
  } catch (error) {
    throw new SheetsError("Could not reach Google Sheets. Check the Apps Script deployment URL and network connection.");
  }

  let result;
  try {
    result = await response.json();
  } catch {
    throw new SheetsError("Google Sheets returned an unreadable response. Check the Apps Script deployment and permissions.", 502);
  }
  if (!response.ok || !result.ok) {
    throw new SheetsError(result.error || `Google Sheets returned an error (${response.status}).`, 502);
  }
  return result.data;
}

export const readSheet = (sheet) => sheetRequest("read", sheet);
export const appendUnique = (sheet, record, uniqueBy, uniqueMode = "all") =>
  sheetRequest("appendUnique", sheet, { record, uniqueBy, uniqueMode });
export const updateRecord = (sheet, record) => sheetRequest("update", sheet, { record });
