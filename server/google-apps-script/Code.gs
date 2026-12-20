const SHEETS = {
  Users: ["id", "name", "email", "username", "passwordHash", "role", "createdAt"],
  Classes: ["id", "title", "grade", "format", "schedule", "description", "nextClass", "published", "createdAt"],
  Enrollments: ["id", "studentId", "courseId", "createdAt"],
  Results: ["id", "studentId", "courseId", "title", "score", "maxScore", "testDate", "remarks", "createdAt"],
};

function doPost(event) {
  try {
    const request = JSON.parse(event.postData.contents);
    const properties = PropertiesService.getScriptProperties();
    if (!request.secret || request.secret !== properties.getProperty("API_SECRET")) {
      return respond({ ok: false, error: "Unauthorized." });
    }

    const spreadsheetId = properties.getProperty("SPREADSHEET_ID");
    if (!spreadsheetId) throw new Error("Set SPREADSHEET_ID in Apps Script project properties.");
    const headers = SHEETS[request.sheet];
    if (!headers) throw new Error("Unknown sheet.");
    const spreadsheet = SpreadsheetApp.openById(spreadsheetId);
    const sheet = spreadsheet.getSheetByName(request.sheet) || spreadsheet.insertSheet(request.sheet);
    ensureHeaders(sheet, headers);

    if (request.action === "read") {
      return respond({ ok: true, data: readRecords(sheet, headers) });
    }
    if (request.action === "appendUnique") {
      return respond({
        ok: true,
        data: appendUniqueRecord(sheet, headers, request.record, request.uniqueBy, request.uniqueMode),
      });
    }
    if (request.action === "update") {
      return respond({ ok: true, data: updateRecord(sheet, headers, request.record) });
    }
    throw new Error("Unknown action.");
  } catch (error) {
    return respond({ ok: false, error: error.message || "Google Sheets request failed." });
  }
}

function ensureHeaders(sheet, headers) {
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
    return;
  }
  const actual = sheet.getRange(1, 1, 1, headers.length).getValues()[0];
  if (headers.some((header, index) => actual[index] !== header)) {
    throw new Error("Sheet headers do not match the required schema for " + sheet.getName() + ".");
  }
}

function readRecords(sheet, headers) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  return sheet.getRange(2, 1, lastRow - 1, headers.length).getValues()
    .filter((row) => row.some((value) => value !== ""))
    .map((row) => Object.fromEntries(headers.map((header, index) => [header, row[index]])));
}

function appendUniqueRecord(sheet, headers, record, uniqueBy, uniqueMode) {
  if (!record || typeof record !== "object" || !Array.isArray(uniqueBy)) {
    throw new Error("A record and uniqueness fields are required.");
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const existing = readRecords(sheet, headers);
    const duplicate = existing.find((row) => {
      const matches = uniqueBy.map((field) => {
        const current = String(row[field] || "").trim().toLowerCase();
        const proposed = String(record[field] || "").trim().toLowerCase();
        return current === proposed;
      });
      return uniqueMode === "any" ? matches.some(Boolean) : matches.every(Boolean);
    });
    if (duplicate) return { duplicate: true, record: duplicate };
    sheet.appendRow(headers.map((header) => record[header] === undefined ? "" : record[header]));
    return { duplicate: false, record: record };
  } finally {
    lock.releaseLock();
  }
}

function updateRecord(sheet, headers, record) {
  if (!record || !record.id) throw new Error("A record ID is required.");
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const lastRow = sheet.getLastRow();
    if (lastRow < 2) throw new Error("Record not found.");
    const idColumn = headers.indexOf("id") + 1;
    const ids = sheet.getRange(2, idColumn, lastRow - 1, 1).getValues();
    const rowIndex = ids.findIndex(([id]) => String(id) === String(record.id));
    if (rowIndex < 0) throw new Error("Record not found.");
    const rowNumber = rowIndex + 2;
    const existing = sheet.getRange(rowNumber, 1, 1, headers.length).getValues()[0];
    const updated = headers.map((header, index) => record[header] === undefined ? existing[index] : record[header]);
    sheet.getRange(rowNumber, 1, 1, headers.length).setValues([updated]);
    return Object.fromEntries(headers.map((header, index) => [header, updated[index]]));
  } finally {
    lock.releaseLock();
  }
}

function respond(value) {
  return ContentService.createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}
