const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const read = path => fs.readFileSync(path, "utf8");
const window = {};
vm.runInNewContext(read("js/full-name.js"), {window});
for (const [page,script] of Object.entries({booking:"booking","spring-couplet":"booking",cart:"checkout",gift:"gift"})) {
  const html=read(page+"/index.html");
  assert.ok(html.indexOf("js/full-name.js")>0 && html.indexOf("js/full-name.js")<html.indexOf("js/"+script+".js"));
}
const checkout=read("js/checkout.js");
const start=checkout.indexOf('  form.addEventListener("submit", (event) => {');
const end=checkout.indexOf("\n  });",start);
assert.ok(start>0 && end>start);
for(const [first,receiver,expected] of [["小姐",null,true],["庭",null,false],["明","林先生",true],["明","陳安",false],[" ",null,true]]){
 let prevented=false,reported=false;
 const field=value=>({value,setCustomValidity(){},reportValidity(){reported=true}});
 const context={window,form:{addEventListener(_,fn){fn({preventDefault(){prevented=true}})}},currentShippingMethod:"cvs",receiverSameCheckbox:{},pickupModeSelf:{checked:!receiver},syncReceiverSameAsCustomer(){},customerFirstNameInput:field(first),customerLastNameInput:field("楊"),customerNameHidden:field("楊"+first),receiverNameInput:field(receiver)};
 vm.runInNewContext(checkout.slice(start,end+6),context);
 assert.equal(prevented,expected);assert.equal(reported,expected);
}
const booking=read("js/booking.js");
const check=booking.slice(booking.indexOf('  form.addEventListener("submit"'),booking.indexOf("    const qty = currentQty();",booking.indexOf('  form.addEventListener("submit"')));
assert.ok(check.includes('validFullName'));
for(const [value,expected] of [["楊小姐",true],["楊庭",false],["Judy Chen",false]]){
 let error="";
 vm.runInNewContext(check+"});",{window,form:{addEventListener(_,fn){fn({preventDefault(){}})}},kolRequest:null,kolCode:"",hideError(){},showError(s){error=s},document:{getElementById(){return {value,focus(){}}}}});
 assert.equal(Boolean(error),expected);
}
console.log("PASS name forms");
