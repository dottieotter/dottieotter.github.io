# Connecting the waitlist (about 5 minutes)

1. Create a Google Sheet called "Dottie waitlist".
2. In it, open Extensions > Apps Script, delete what's there and paste:

```js
function doPost(e) {
  const d = JSON.parse(e.postData.contents);
  const safe = v => String(v || "").slice(0, 300).replace(/^[=+\-@]/, "'$&");
  SpreadsheetApp.getActiveSpreadsheet().getSheets()[0]
    .appendRow([new Date(), safe(d.name), safe(d.contact), safe(d.age), safe(d.loves)]);
  return ContentService.createTextOutput("ok");
}
```

3. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone.
4. Copy the URL ending in `/exec` into `sheetUrl` at the top of `app.js`.
5. Add Dottie's Instagram link in the line below it.
