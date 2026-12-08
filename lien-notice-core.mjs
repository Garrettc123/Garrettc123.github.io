// Texas Property Code ch. 53, private NON-residential projects, claimants other than the original contractor.
// Notice: 53.056(a-1)(1), 15th day of 3rd month after the month of work.
// Affidavit: 53.052(b), 15th day of 4th month after the month the claimant last provided labor or materials.
const pad = n => String(n).padStart(2, "0");
const iso = d => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;

export function fifteenthAfter(workMonth, months) {
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(workMonth || "");
  if (!m) throw new Error("Work month must look like 2026-09.");
  return iso(new Date(Date.UTC(+m[1], +m[2] - 1 + months, 15)));
}

// Conservative: never rely on the weekend/holiday extension in 53.003(e). Mail on the last postal business day.
export function mailBy(deadline) {
  const d = new Date(deadline + "T00:00:00Z");
  const closed = x => {
    const w = x.getUTCDay(), m = x.getUTCMonth(), day = x.getUTCDate();
    const thirdMonday = w === 1 && day >= 15 && day <= 21;
    return w === 0 || w === 6 || (thirdMonday && (m === 0 || m === 1));
  };
  while (closed(d)) d.setUTCDate(d.getUTCDate() - 1);
  return iso(d);
}

export function deadlineFor(workMonth, today) {
  const deadline = fifteenthAfter(workMonth, 3), mail = mailBy(deadline);
  const days = Math.round((Date.parse(mail) - Date.parse(today)) / 864e5);
  const status = workMonth > today.slice(0, 7) ? "future" : today > deadline ? "late" : days <= 10 ? "now" : "upcoming";
  return { deadline, mailBy: mail, days, status };
}

export function parseCsv(text) {
  const rows = []; let row = [], cell = "", quoted = false;
  text = text.replace(/^﻿/, "");
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(cell.trim()); cell = ""; }
    else if (c === "\n") { row.push(cell.trim()); rows.push(row); row = []; cell = ""; }
    else if (c !== "\r") cell += c;
  }
  if (quoted) throw new Error("That CSV has an unclosed quote. Export it again.");
  if (cell || row.length) { row.push(cell.trim()); rows.push(row); }
  return rows;
}

export function parseMoney(s) {
  const t = String(s ?? "").trim();
  if (!t) return NaN;
  const negative = /^\(.*\)$/.test(t) || /-/.test(t);
  const digits = t.replace(/[$,\s()\-]/g, "");
  if (!/^\d*\.?\d+$|^\d+\.$/.test(digits)) return NaN;
  return (negative ? -1 : 1) * Math.round(Number(digits) * 100) / 100;
}

export function parseMonth(s) {
  const t = String(s ?? "").trim(); let m, y, mo, d = 1;
  if ((m = /^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?$/.exec(t))) [y, mo, d] = [+m[1], +m[2], +(m[3] || 1)];
  else if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})$/.exec(t))) [y, mo, d] = [+m[3] < 100 ? 2000 + +m[3] : +m[3], +m[1], +m[2]];
  else return null;
  const x = new Date(Date.UTC(y, mo - 1, d));
  return x.getUTCMonth() === mo - 1 && x.getUTCDate() === d ? `${y}-${pad(mo)}` : null;
}

const NAMES = {
  amount: ["open balance", "balance due", "amount due", "outstanding", "balance", "unpaid amount", "unpaid", "amount"],
  type: ["transaction type", "type"],
  work: ["work month", "month of work", "service date", "work date"],
  date: ["invoice date", "date"],
  customer: ["customer full name", "customer", "client", "general contractor", "contractor", "name"],
  job: ["job", "project", "job name", "project name", "job address", "project address"],
  number: ["num", "no.", "invoice", "invoice number", "invoice #", "number"]
};

export function readAging(text) {
  const rows = parseCsv(text);
  const find = (cells, key) => { for (const n of NAMES[key]) { const i = cells.indexOf(n); if (i >= 0) return i; } return -1; };
  let at = -1, col = {};
  for (let i = 0; i < Math.min(rows.length, 15) && at < 0; i++) {
    const cells = rows[i].map(c => c.toLowerCase());
    const c = Object.fromEntries(Object.keys(NAMES).map(k => [k, find(cells, k)]));
    if (c.amount >= 0 && (c.date >= 0 || c.work >= 0)) { at = i; col = c; }
  }
  if (at < 0) throw new Error("No date and amount columns found. Export the A/R Aging DETAIL report as CSV, or type the invoices in below.");
  const out = { invoices: [], credits: 0, skipped: 0, checkAmounts: rows[at][col.amount].toLowerCase() === "amount" };
  for (const r of rows.slice(at + 1)) {
    const get = k => col[k] >= 0 ? (r[col[k]] || "") : "";
    const amount = parseMoney(get("amount"));
    const service = parseMonth(get("work")), billed = parseMonth(get("date"));
    if (!(service || billed)) {           // section headings and totals in accounting exports have no date
      if (!Number.isNaN(amount) && !/total/i.test(r.join(" "))) out.skipped++;
      continue;
    }
    if (Number.isNaN(amount)) { out.skipped++; continue; }
    if (amount < 0) { out.credits++; continue; }
    if (amount === 0) continue;
    if (get("type") && !/^invoice$/i.test(get("type"))) { out.skipped++; continue; }
    const [gc, ...rest] = get("customer").split(":");
    out.invoices.push({ contractor: gc.trim(), job: get("job") || rest.join(":").trim(), number: get("number"), amount, workMonth: service || billed, estimated: !service });
  }
  if (!out.invoices.length) throw new Error("No unpaid invoices found in that file.");
  return out;
}

const key = s => String(s || "").toLowerCase().replace(/\s+/g, " ").trim();

export function groupJobs(invoices, today) {
  const jobs = new Map();
  for (const inv of invoices) {
    if (!inv.job || !inv.contractor) continue;
    const id = key(inv.contractor) + "|" + key(inv.job);
    if (!jobs.has(id)) jobs.set(id, { id, contractor: inv.contractor, job: inv.job, open: [], late: [] });
    const d = deadlineFor(inv.workMonth, today);
    if (d.status !== "future") jobs.get(id)[d.status === "late" ? "late" : "open"].push({ ...inv, ...d });
  }
  return [...jobs.values()].map(j => {
    const all = [...j.open, ...j.late];
    if (!all.length) return null;
    const first = [...j.open].sort((a, b) => a.deadline.localeCompare(b.deadline))[0];
    const lastMonth = all.map(i => i.workMonth).sort().at(-1);
    const cents = j.open.reduce((s, i) => s + Math.round(i.amount * 100), 0);
    return { ...j, total: cents / 100, next: first || null, lastMonth, fileBy: mailBy(fifteenthAfter(lastMonth, 4)) };
  }).filter(Boolean).sort((a, b) => (a.next?.deadline || "9").localeCompare(b.next?.deadline || "9"));
}
