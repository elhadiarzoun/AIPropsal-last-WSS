/**
 * AI-Proposal Google Apps Script web app.
 *
 *   GET  -> returns the catalog (Catalog tab) as JSON: { items: [...] }
 *           Each item includes VAT_Percent (default 14).
 *   GET  ?view=totals -> returns the sent-offer rows (Transaction Log tab) as JSON: { items: [...] }
 *   POST -> appends one sent offer to the Transaction Log tab.
 *           Columns are matched by header name (row 7), so their position does not matter.
 *
 * Deploy: Deploy -> New deployment -> Web app
 *         Execute as: Me    Who has access: Anyone   (the app needs "Anyone")
 */

const DEFAULT_CATALOG_SHEET_ID = '12Tu37IErReIyo7Y2GTz0eUrU9TEL88sErL4B8TUnzHs';
const DEFAULT_LOG_SHEET_ID = '13LnrglPlw6L9LXMmqIFuEzK8fSioUM5Jzb5OFNIkf2k';
const CATALOG_TAB = 'Catalog';
const LOG_TAB = 'Transaction Log';
const LOG_HEADER_ROW = 7;
const LOG_FIRST_DATA_ROW = 8;
const MAX_TEXT_LENGTH = 500;

function getSheetId(propName, fallback) {
  const val = PropertiesService.getScriptProperties().getProperty(propName);
  return val && val.trim() ? val.trim() : fallback;
}

// The shared secret lives in Script Properties as API_TOKEN (not in this file).
// Vercel sends it as ?token=... so the browser never sees it.
function isAuthorized(e) {
  const expected = PropertiesService.getScriptProperties().getProperty('API_TOKEN');
  const given = e && e.parameter ? e.parameter.token : '';
  return Boolean(expected) && given === expected;
}

function doGet(e) {
  if (!isAuthorized(e)) return jsonOut({ error: 'Unauthorized' });
  if (e.parameter && e.parameter.view === 'totals') return getTotals();
  try {
    const sheet = SpreadsheetApp.openById(getSheetId('CATALOG_SHEET_ID', DEFAULT_CATALOG_SHEET_ID)).getSheetByName(CATALOG_TAB);
    if (!sheet) return jsonOut({ error: 'Catalog tab not found.' });

    const values = sheet.getDataRange().getValues();
    const headers = values[0].map((h) => String(h).trim());
    const items = [];
    for (let r = 1; r < values.length; r++) {
      const row = values[r];
      const obj = {};
      headers.forEach((h, c) => { if (h) obj[h] = row[c]; });
      if (!obj.Item_Code || !obj.Item_Name) continue;
      if (obj.VAT_Percent === '' || obj.VAT_Percent === null || obj.VAT_Percent === undefined) {
        obj.VAT_Percent = 14;
      }
      items.push(obj);
    }
    return jsonOut({ items: items });
  } catch (err) {
    return jsonOut({ error: 'Could not read the catalog: ' + err.message });
  }
}

function doPost(e) {
  if (!isAuthorized(e)) return jsonOut({ error: 'Unauthorized' });
  try {
    const offer = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (!offer || typeof offer !== 'object' || Array.isArray(offer)) {
      return jsonOut({ error: 'Offer must be a JSON object.' });
    }

    const sheet = SpreadsheetApp.openById(getSheetId('LOG_SHEET_ID', DEFAULT_LOG_SHEET_ID)).getSheetByName(LOG_TAB);
    if (!sheet) return jsonOut({ error: 'Transaction Log tab not found.' });

    const lastCol = sheet.getLastColumn();
    const headers = sheet.getRange(LOG_HEADER_ROW, 1, 1, lastCol).getValues()[0]
      .map((h) => String(h).trim());

    const values = {
      Date: offer.date,
      Time: offer.time,
      Ref_No: offer.refNo,
      Company_Name: offer.companyName,
      Client_Name: offer.clientName,
      Client_Phone: offer.clientPhone,
      Sector: offer.sector,
      Currency: offer.currency,
      VAT_Amount: offer.vatAmount,
      Total_Amount: offer.totalAmount,
      Profit_Margin: offer.profitMargin,
      Duration_Days: offer.durationDays,
      Items_Count: offer.itemsCount,
      Offer_Status: offer.offerStatus,
      Sent_Via: offer.sentVia,
      Items_Summary: offer.itemsSummary,
    };

    const row = new Array(lastCol).fill('');
    headers.forEach((h, c) => {
      if (Object.prototype.hasOwnProperty.call(values, h)) {
        row[c] = safeCell(values[h]);
      }
    });

    const nextRow = Math.max(sheet.getLastRow() + 1, LOG_FIRST_DATA_ROW);
    sheet.getRange(nextRow, 1, 1, lastCol).setValues([row]);

    return jsonOut({ ok: true, row: nextRow });
  } catch (err) {
    return jsonOut({ error: 'Could not log the offer: ' + err.message });
  }
}

// Returns the sent-offer rows from the Transaction Log (used by the app's totals view).
function getTotals() {
  try {
    const sheet = SpreadsheetApp.openById(getSheetId('LOG_SHEET_ID', DEFAULT_LOG_SHEET_ID)).getSheetByName(LOG_TAB);
    if (!sheet) return jsonOut({ error: 'Transaction Log tab not found.' });

    const lastRow = sheet.getLastRow();
    const lastCol = sheet.getLastColumn();
    if (lastRow < LOG_FIRST_DATA_ROW) return jsonOut({ items: [] });

    const headers = sheet.getRange(LOG_HEADER_ROW, 1, 1, lastCol).getValues()[0]
      .map((h) => String(h).trim());
    const rows = sheet.getRange(LOG_FIRST_DATA_ROW, 1, lastRow - LOG_FIRST_DATA_ROW + 1, lastCol).getValues();
    const tz = Session.getScriptTimeZone();

    const items = [];
    rows.forEach((row) => {
      const obj = {};
      headers.forEach((h, c) => {
        if (h) obj[h] = displayCell(h, row[c], tz);
      });
      if (obj.Ref_No || obj.Client_Name) items.push(obj);
    });
    return jsonOut({ items: items });
  } catch (err) {
    return jsonOut({ error: 'Could not read the totals: ' + err.message });
  }
}

// Dates and times come out of Sheets as Date objects; send them as plain text.
function displayCell(header, v, tz) {
  if (v instanceof Date) {
    return Utilities.formatDate(v, tz, header === 'Time' ? 'HH:mm' : 'yyyy-MM-dd');
  }
  return v;
}

// Stops spreadsheet formulas from being injected through client-typed text.
function safeCell(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number') return v;
  let s = String(v).slice(0, MAX_TEXT_LENGTH);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s;
}

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
