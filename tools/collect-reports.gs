/**
 * CHEM 3A Virtual Lab Hub: report collector (Google Apps Script template for instructors).
 *
 * What it does: when a student presses "Send a copy to my instructor" in a virtual lab, this web app
 * adds one row to the sheet "Lab Reports" in your Google Drive (time, lab, name, email, help used, summary)
 * and saves the student's report as a PDF in the Drive folder "CHEM 3A Virtual Lab Reports/<lab>".
 *
 * Set up (about 5 minutes):
 *   1. Go to https://script.google.com, create a new project, delete the starter code, paste this file, Save.
 *   2. Deploy > New deployment > type "Web app". Execute as: Me. Who has access: Anyone. Deploy and authorize.
 *   3. Copy the web app URL (ends in /exec) and paste it into the link maker on the hub's Instructor guide page.
 * Nothing else is collected: the lab sends only what is shown in the student's two PDFs plus their answers.
 */
const SHEET_NAME = 'Lab Reports', ROOT = 'CHEM 3A Virtual Lab Reports';

function doGet() { return json_({ ok: true, service: 'chem3a-lab-reports' }); }

function doPost(e) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const d = JSON.parse(e.postData.contents || '{}');
    if (d.kind !== 'vlab-report') return json_({ ok: false, error: 'bad kind' });
    const clean = s => String(s == null ? '' : s).slice(0, 500);
    const sheet = sheet_();
    let pdfUrl = '';
    if (d.html) {
      const folder = folder_(clean(d.lab) || 'Lab');
      const html = '<html><head><meta charset="utf-8"><style>body{font:11px Arial}table{border-collapse:collapse}td,th{border:1px solid #999;padding:3px 5px}</style></head><body>' + String(d.html).slice(0, 2e6) + '</body></html>';
      const blob = Utilities.newBlob(html, 'text/html', 'report.html').getAs('application/pdf').setName(clean(d.name || 'Student') + ' - ' + clean(d.lab) + '.pdf');
      pdfUrl = folder.createFile(blob).getUrl();
    }
    sheet.appendRow([new Date(), clean(d.lab), clean(d.name), clean(d.email), Number(d.help) || 0, clean(d.summary), pdfUrl, JSON.stringify(d.data || {}).slice(0, 45000)]);
    return json_({ ok: true });
  } catch (err) { return json_({ ok: false, error: String(err) }); }
  finally { lock.releaseLock(); }
}

function sheet_() {
  const props = PropertiesService.getScriptProperties();
  let id = props.getProperty('SHEET_ID'), ss = null;
  if (id) { try { ss = SpreadsheetApp.openById(id); } catch (e) { ss = null; } }
  if (!ss) { ss = SpreadsheetApp.create(SHEET_NAME); props.setProperty('SHEET_ID', ss.getId()); }
  const sh = ss.getSheets()[0];
  if (sh.getLastRow() === 0) sh.appendRow(['Time', 'Lab', 'Name', 'Email', 'Help used', 'Summary', 'PDF', 'Raw data (JSON)']);
  return sh;
}
function folder_(lab) {
  const it = DriveApp.getFoldersByName(ROOT); const root = it.hasNext() ? it.next() : DriveApp.createFolder(ROOT);
  const sub = root.getFoldersByName(lab); return sub.hasNext() ? sub.next() : root.createFolder(lab);
}
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
