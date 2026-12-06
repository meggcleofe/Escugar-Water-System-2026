const vm=require('node:vm'),fs=require('fs'),assert=require('assert')
const localStorage={getItem(k){return this[k]},setItem(k,v){this[k]=v}},sessionStorage={}
async function page(path){
 const nodes={},get=k=>nodes[k]??={value:'',querySelector:get}
 const location=new URL('http://localhost/'+path)
 location.replace=url=>location.href=url
 await vm.runInNewContext(fs.readFileSync('web/config.js','utf8')+fs.readFileSync('web/app.js','utf8').replace('start().catch','const done=start().catch')+';done',{document:{querySelector:get},window:{addEventListener(){}},location,crypto:require('crypto').webcrypto,URLSearchParams,localStorage,sessionStorage,FormData:class{constructor(){return Object.entries(get('form').values)}}})
 return {get,location,submit:async values=>{get('form').values=values;await get('form').onsubmit({preventDefault(){}})}}
}
;(async()=>{
 await (await page('login.html')).submit({})
 await page('dashboard.html')
 await (await page('customers.html')).submit({full_name:'Test User',address:'Unit 4',status:'Active'})
 const data=()=>JSON.parse(localStorage['escugar-demo-1'])
 const id=data().customers.at(-1).id
 const row={customer_id:id,billing_month:'2026-10',total_bill:'350.50',meter_reading:23,reading_date:'2026-10-25'}
 await (await page('billing.html')).submit({...row})
 await (await page('billing.html')).submit({...row})
 assert.equal(data().billing_records.length,4)
 const bill=data().billing_records.at(-1).id
 assert((await page('history.html')).get('#rows').innerHTML.includes('Test User'))
 await (await page('payments.html?id='+bill)).submit({payment_method:'GCash',payment_date:'2026-10-26'})
 const receipt=(await page('receipt.html?id='+bill)).get('#view').innerHTML
 assert(receipt.includes('GCash')&&receipt.includes('350.50')&&receipt.includes('Test User'))
 console.log('Demo workflow passed')
})()
