import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import ExcelJS from "npm:exceljs@4.4.0";

const PROJECT_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") || "";

const ADMIN_EMAIL = "vjcloudtech@vjct.co.uk";
const BUCKET = "vjct-tender-checklists";
const CORS = {
  "Access-Control-Allow-Origin": "https://vjct.co.uk",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type, x-vjct-cron-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" } });

function londonDate() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  const value = (key: string) => parts.find((part) => part.type === key)?.value || "";
  return value("year") + "-" + value("month") + "-" + value("day");
}
async function rest(path: string, method = "GET", body?: unknown, prefer = "return=representation") {
  const response = await fetch(PROJECT_URL + "/rest/v1/" + path, {
    method,
    headers: {
      apikey: SERVICE_KEY,
      Authorization: "Bearer " + SERVICE_KEY,
      "Content-Type": "application/json",
      Prefer: prefer,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const raw = await response.text();
  if (!response.ok) throw new Error("Database operation failed (" + response.status + ")");
  return raw ? JSON.parse(raw) : null;
}
function jwtClaims(token: string): Record<string, unknown> {
  try {
    const part = token.split(".")[1];
    const normal = part.replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(normal.padEnd(Math.ceil(normal.length / 4) * 4, "=")));
  } catch { return {}; }
}
async function verifyAdmin(token: string) {
  if (jwtClaims(token).aal !== "aal2") return false;
  const response = await fetch(PROJECT_URL + "/auth/v1/user", {
    headers: { apikey: ANON_KEY, Authorization: "Bearer " + token },
  });
  if (!response.ok) return false;
  const user = await response.json();
  return String(user.email || "").toLowerCase() === ADMIN_EMAIL;
}
function safeFileDate(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("Invalid export date.");
  return date;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);
  if (!PROJECT_URL || !SERVICE_KEY || !ANON_KEY) return json({ error: "Supabase function secrets are not configured." }, 500);

  try {
    const cronHeader = req.headers.get("x-vjct-cron-secret") || "";
    let isCron = false;
    if (cronHeader) {
      const check = await fetch(PROJECT_URL + "/rest/v1/rpc/validate_vjct_scheduler_secret", {
        method: "POST",
        headers: { apikey: SERVICE_KEY, Authorization: "Bearer " + SERVICE_KEY, "Content-Type": "application/json" },
        body: JSON.stringify({ p_candidate: cronHeader }),
      });
      if (check.ok) isCron = (await check.json()) === true;
    }
    if (!isCron) {
      const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
      if (!token || !(await verifyAdmin(token))) return json({ error: "Administrator access required." }, 401);
    }

    let payload: Record<string, unknown> = {};
    try { payload = await req.json(); } catch { /* Cron may send an empty body. */ }
    const exportDate = safeFileDate(String(payload.date || londonDate()));

    // Snapshot today's live UK and EU official tender records. Each day receives its own checklist and status values.
    const opportunities = await rest(
      "opportunities?agent_id=eq.VJCT-AGENT-001&deadline_at=gt." +
      encodeURIComponent(new Date().toISOString()) +
      "&verification_status=eq.verified&source_url=not.is.null&select=id,title,buyer_or_customer,source_name,source_url,source_external_id,deadline_at&order=deadline_at.asc",
    ) as Array<Record<string, unknown>>;

    const previousRows = await rest(
      "tender_checklist_items?select=source_url,tender_email,tender_number,checklist_date&order=checklist_date.desc&limit=1000",
    ) as Array<Record<string, unknown>>;
    const previousDetails = new Map<string, Record<string, unknown>>();
    for (const row of previousRows) {
      const sourceUrl = String(row.source_url || "");
      if (sourceUrl && !previousDetails.has(sourceUrl)) previousDetails.set(sourceUrl, row);
    }

    const snapshot = opportunities.filter((item) =>
      String(item.source_url || "").startsWith("https://") &&
      String(item.title || "").trim().length > 0
    ).map((item) => {
      const previous = previousDetails.get(String(item.source_url)) || {};
      return {
        checklist_date: exportDate,
        opportunity_id: item.id,
        tender_name: String(item.title),
        buyer_name: String(item.buyer_or_customer || ""),
        source_name: String(item.source_name || "Official source"),
        source_url: String(item.source_url),
        tender_number: String(item.source_external_id || previous.tender_number || ""),
        tender_email: previous.tender_email || null,
        deadline_at: item.deadline_at || null,
        status: "Pending",
        web_status: "Need to Start",
      };
    });

    if (snapshot.length) {
      await rest(
        "tender_checklist_items?on_conflict=checklist_date,source_url",
        "POST",
        snapshot,
        "resolution=ignore-duplicates,return=minimal",
      );
    }

    const rows = await rest(
      "tender_checklist_items?checklist_date=eq." + encodeURIComponent(exportDate) +
      "&select=checklist_date,tender_name,tender_number,tender_email,buyer_name,source_name,source_url,deadline_at,status,web_status&order=deadline_at.asc",
    ) as Array<Record<string, unknown>>;

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "VJ CloudTech";
    workbook.subject = "Daily UK & EU Tender Action Checklist";
    workbook.title = "VJCT UK & EU Tender Checklist " + exportDate;
    workbook.created = new Date();
    const sheet = workbook.addWorksheet("Tender Checklist", {
      views: [{ state: "frozen", ySplit: 4 }],
      pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    });
    sheet.mergeCells("A1:I1");
    sheet.getCell("A1").value = "VJ CLOUDTECH — DAILY TENDER CHECKLIST";
    sheet.getCell("A1").font = { bold: true, size: 16, color: { argb: "FFFFFFFF" } };
    sheet.getCell("A1").fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF123B70" } };
    sheet.getCell("A1").alignment = { vertical: "middle" };
    sheet.getRow(1).height = 30;
    sheet.mergeCells("A2:I2");
    sheet.getCell("A2").value = "Checklist date: " + exportDate + " (Europe/London)";
    sheet.getCell("A2").font = { italic: true, color: { argb: "FF40536B" } };
    sheet.mergeCells("A3:I3");
    sheet.getCell("A3").value = "Use the same progress statuses as the Command Centre: Need to Start, Pending, Submitted or Draft Mail.";
    sheet.getCell("A3").font = { size: 10, color: { argb: "FF40536B" } };
    const header = ["Date", "Tender name", "Tender number", "Buyer", "Buyer email", "Deadline", "Source", "Tender link", "Progress status"];
    sheet.addRow(header);
    const headerRow = sheet.getRow(4);
    headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
    headerRow.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1F5A9D" } };
    headerRow.alignment = { vertical: "middle", wrapText: true };
    headerRow.height = 24;
    const dateFmt = (value: unknown) => value ? new Date(String(value)).toLocaleDateString("en-GB", { timeZone: "Europe/London" }) : "";
    for (const row of rows) {
      const excelRow = sheet.addRow([
        exportDate,
        row.tender_name,
        row.tender_number || "",
        row.buyer_name || "",
        row.tender_email || "",
        dateFmt(row.deadline_at),
        row.source_name || "",
        { text: String(row.source_url), hyperlink: String(row.source_url) },
        row.web_status || "Need to Start",
      ]);
      excelRow.getCell(8).font = { color: { argb: "FF0563C1" }, underline: true };
      excelRow.getCell(9).dataValidation = {
        type: "list",
        allowBlank: false,
        formulae: ['"Need to Start,Pending,Submitted,Draft Mail"'],
        showErrorMessage: true,
        errorTitle: "Choose a progress status",
        error: "Select Need to Start, Pending, Submitted or Draft Mail.",
      };
      excelRow.getCell(9).protection = { locked: false };
      excelRow.eachCell((cell) => { cell.alignment = { vertical: "top", wrapText: true }; });
    }
    sheet.columns = [
      { width: 14 }, { width: 42 }, { width: 22 }, { width: 28 }, { width: 32 },
      { width: 18 }, { width: 24 }, { width: 58 }, { width: 20 },
    ];
    sheet.autoFilter = { from: "A4", to: "I" + Math.max(4, rows.length + 4) };
    await sheet.protect("", { selectLockedCells: true, selectUnlockedCells: true, autoFilter: true, sort: true });
    const buffer = await workbook.xlsx.writeBuffer();
    const path = exportDate.slice(0, 4) + "/" + exportDate.slice(5, 7) + "/" +
      "VJCT-Tender-Checklist-" + exportDate + ".xlsx";
    const upload = await fetch(PROJECT_URL + "/storage/v1/object/" + BUCKET + "/" + path, {
      method: "POST",
      headers: {
        apikey: SERVICE_KEY,
        Authorization: "Bearer " + SERVICE_KEY,
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "x-upsert": "true",
      },
      body: new Uint8Array(buffer),
    });
    if (!upload.ok) throw new Error("Excel workbook upload failed (" + upload.status + ").");

    await rest("tender_checklist_exports?on_conflict=export_date", "POST", [{
      export_date: exportDate, storage_path: path, row_count: rows.length,
    }], "resolution=merge-duplicates,return=minimal");

    return json({
      success: true,
      date: exportDate,
      row_count: rows.length,
      storage_path: path,
      message: "Daily UK and EU tender checklist workbook generated.",
    });
  } catch (error) {
    console.error("Tender checklist export failed:", error);
    return json({ error: error instanceof Error ? error.message : "Export failed." }, 500);
  }
});
