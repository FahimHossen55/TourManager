import { test } from "node:test";
import assert from "node:assert/strict";
import {fileType, schemas} from "../src/lib/validation.ts";

test("receipts reject oversized files, mismatched types, and executable content",async()=>{
  const disguised=new File(["Plain text"],"receipt.png",{type:"image/png"});
  await assert.rejects(()=>fileType(disguised,false),/Select a/);
  const large=new File([new Uint8Array(4*1024*1024+1)],"big.pdf",{type:"application/pdf"});
  await assert.rejects(()=>fileType(large,false),/4 MB/);
  const pdf=new File(["%PDF-1.4 sample"],"sample.pdf",{type:"application/pdf"});
  assert.equal(await fileType(pdf,false),"pdf");await assert.rejects(()=>fileType(pdf,true),/image/);
});
test("financial amounts allow positive two-decimal amounts and valid dates",()=>{
  const expense={title:"Ferry",category:"Boat",amount:"0.10",expense_date:"2026-12-20"};
  assert.equal(schemas.expenses.parse(expense).amount,.1);
  for(const amount of ["0","-1","1.125","Infinity","1e6"])assert.equal(schemas.expenses.safeParse({...expense,amount}).success,false);
  assert.equal(schemas.tour_settings.safeParse({name:"Tour",destination:"Island",currency:"BDT",start_date:"2026-12-12",end_date:"2026-12-11"}).success,false);
});
