import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {fifteenthAfter,mailBy,deadlineFor,readAging,groupJobs,parseMoney,parseMonth} from "../lien-notice-core.mjs";
test("statutory months, including year rollover",()=>{
 assert.equal(fifteenthAfter("2026-09",3),"2026-12-15");
 assert.equal(fifteenthAfter("2026-10",3),"2027-01-15");
 assert.equal(fifteenthAfter("2026-12",4),"2027-04-15");
 assert.throws(()=>fifteenthAfter("2026-13",3));
});
test("mail date moves earlier for weekends and postal holidays, never later",()=>{
 assert.equal(mailBy("2026-12-15"),"2026-12-15");
 assert.equal(mailBy("2027-02-15"),"2027-02-12"); // Presidents Day Monday
 assert.equal(mailBy("2028-01-15"),"2028-01-14"); // Saturday
 for(let y=2026;y<2036;y++)for(let m=1;m<13;m++){const d=`${y}-${String(m).padStart(2,"0")}-15`,r=mailBy(d);assert.ok(r<=d);assert.ok(![0,6].includes(new Date(r).getUTCDay()));}
});
test("status on and after the 15th",()=>{
 assert.equal(deadlineFor("2026-09","2026-12-15").status,"now");
 assert.equal(deadlineFor("2026-09","2026-12-16").status,"late");
 assert.equal(deadlineFor("2026-10","2026-12-08").status,"upcoming");
 assert.equal(deadlineFor("2027-01","2026-12-08").status,"future");
});
test("aging export with title rows, sections, totals, credits and bad rows",()=>{
 const r=readAging('A/R Aging Detail\r\n\r\nDate,Transaction type,Num,Customer,Due date,Amount,Open balance\r\n61 - 90 days,,,,,,\r\n09/14/2026,Invoice,1041,"Acme GC, LLC:Elm St Office",10/14/2026,"$9,000.00","$8,500.50"\r\n09/20/2026,Credit Memo,12,Acme,,-100,(100.00)\r\n10/02/2026,Invoice,1050,Acme,,x,abc\r\nTotal,,,,,,"$8,400.50"\r\n');
 assert.deepEqual(r,{invoices:[{contractor:"Acme GC, LLC",job:"Elm St Office",number:"1041",amount:8500.5,workMonth:"2026-09",estimated:true}],credits:1,skipped:1,checkAmounts:false});
 const g=readAging("Date,Type,Customer,Amount\n9/1/2026,Invoice,A:B,5\n9/1/2026,Journal Entry,A:B,7\n");
 assert.equal(g.invoices.length,1);assert.equal(g.skipped,1);assert.equal(g.checkAmounts,true);
 assert.throws(()=>readAging("Date,Customer,Total\n9/1/2026,A:B,5\n"));
 assert.throws(()=>readAging("a,b\n1,2"));
});
test("late amounts stay out of the notice total",()=>{
 const v=(workMonth,amount)=>({contractor:"Acme",job:"Elm",workMonth,amount});
 const [j]=groupJobs([v("2026-08",100),v("2026-09",200.1),v("2026-10",300.2)],"2026-12-08");
 assert.equal(j.total,500.3);assert.equal(j.late.length,1);assert.equal(j.next.deadline,"2026-12-15");assert.equal(j.fileBy,"2027-02-12");
});
test("money and dates reject junk",()=>{
 assert.equal(parseMoney("(1,200.50)"),-1200.5);assert.ok(Number.isNaN(parseMoney("n/a")));
 assert.equal(parseMonth("02/30/2026"),null);assert.equal(parseMonth("9/1/26"),"2026-09");
});
test("published calendar matches the date engine",()=>{
 const ics=readFileSync(new URL("../texas-lien-notice-dates.ics",import.meta.url),"utf8");
 const due=[...ics.matchAll(/UID:lien-(\d{4}-\d{2})-due@[\s\S]*?DTSTART;VALUE=DATE:(\d{8})/g)];
 assert.equal(due.length,13);
 for(const [,w,d] of due)assert.equal(d,deadlineFor(w,"2026-12-08").mailBy.replaceAll("-",""));
 assert.ok(ics.split("\r\n").every(l=>l.length<=75));
});
