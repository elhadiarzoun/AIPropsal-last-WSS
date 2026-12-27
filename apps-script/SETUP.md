# Apps Script setup

This sets up the web app that the AI-Proposal app uses to read the catalog and log sent offers.

## 1. Add the script
1. Open the **Transaction Log** spreadsheet.
2. Click **Extensions → Apps Script**.
3. Replace the default code with the contents of `Code.gs`, then save.

## 2. Deploy
1. Click **Deploy → New deployment → Web app**.
2. **Execute as:** Me.
3. **Who has access:** Anyone. The app calls this URL without signing in, so this setting is required.
4. Click **Deploy**, approve the permissions the first time, and copy the **Web app URL** (it ends in `/exec`).

## 3. Connect the app
- **Catalog URL** (in the app's catalog settings): paste the Web app URL. The app reads the catalog as JSON through it.
- **Totals webhook URL** (in the app's sent-totals settings): paste the same Web app URL. Sent offers are appended to the Transaction Log.

## Security note
"Anyone" is required by Google Apps Script so the Vercel proxy can call the URL without interactive Google sign-in. Access is gated by the required `API_TOKEN` shared secret below, and the Vercel endpoints enforce per-IP rate limits. Still, keep the Web app URL private.

## Sheet requirements
- **Catalog** tab: headers `Item_Code … Standard_Scope_Note, VAT_Percent`. Prices are formulas based on `Currency_Rates`.
- **Transaction Log** tab: headers in row 7 (column names must match exactly). Data starts on row 8.
- Share the sheet with the account that deploys the script, so it can read and write.
- Optional overrides: you can set `CATALOG_SHEET_ID` and `LOG_SHEET_ID` in **Project Settings → Script Properties** instead of editing `Code.gs`.

## After changing the code
Use **Deploy → Manage deployments → Edit (pencil) → New version → Deploy**. The URL stays the same.

## Shared secret (required)
Requests from the app must include a secret token. Without it, the script refuses them.

1. Create a random token, for example with `openssl rand -hex 32`.
2. In the Apps Script editor, click **Project Settings (gear icon) → Script Properties → Add script property**. Name it `API_TOKEN` and paste the token.
3. In Vercel, open the project's **Settings → Environment Variables** and add `APPS_SCRIPT_TOKEN` with the same token. Redeploy the project so it takes effect.
4. In Apps Script, **Deploy → Manage deployments → Edit → New version → Deploy**.

If the two values don't match, the app shows an error when it saves a sent offer.
