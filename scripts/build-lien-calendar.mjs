// Rebuild yearly: node scripts/build-lien-calendar.mjs
import {writeFileSync} from "node:fs";
import {deadlineFor} from "../lien-notice-core.mjs";
const START="2026-09", COUNT=13, URL="https://garrettc123.github.io/lien-notices.html?ref=calendar";
const shift=(d,n)=>new Date(Date.parse(d)+n*864e5).toISOString().slice(0,10);
const name=m=>new Date(m+"-15T12:00:00Z").toLocaleDateString("en-US",{month:"long",year:"numeric",timeZone:"UTC"});
const fold=s=>s.match(/.{1,72}/g).join("\r\n ");
const ev=(uid,date,title)=>["BEGIN:VEVENT",`UID:${uid}@garrettc123.github.io`,"DTSTAMP:20261208T180000Z",`DTSTART;VALUE=DATE:${date.replaceAll("-","")}`,`DTEND;VALUE=DATE:${shift(date,1).replaceAll("-","")}`,`SUMMARY:${title}`,
 `DESCRIPTION:For Texas subs and suppliers on private commercial jobs. Check your unpaid invoices free: ${URL}\\n\\nNot a substitute for the advice of an attorney. Homes\\, government jobs and retainage have different dates.`,`URL:${URL}`,"TRANSP:TRANSPARENT","END:VEVENT"].map(fold);
const out=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Garcar Enterprise//Texas lien notice dates//EN","CALSCALE:GREGORIAN","METHOD:PUBLISH","X-WR-CALNAME:Texas lien notice dates"];
for(let i=0;i<COUNT;i++){
 const [y,m]=START.split("-").map(Number), w=new Date(Date.UTC(y,m-1+i,1)).toISOString().slice(0,7), d=deadlineFor(w,"2026-12-08").mailBy;
 out.push(...ev(`lien-${w}-week`,shift(d,-7),`One week left: lien notices for unpaid ${name(w)} work`),...ev(`lien-${w}-due`,d,`Mail today: lien notices for unpaid ${name(w)} work`));
}
writeFileSync(new globalThis.URL("../texas-lien-notice-dates.ics",import.meta.url),[...out,"END:VCALENDAR",""].join("\r\n"));
