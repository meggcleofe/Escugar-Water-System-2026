async function start(){
const app=document.querySelector('#app'),demo=!projectURL&&!publishableKey
let page=location.pathname.split('/').pop().split('.')[0],db
if(!page||page==='index')page='login'
const params=new URLSearchParams(location.search),id=params.get('id'),key='escugar-demo-1'
const go=url=>location.replace(url+'.html')
const today=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Manila'}),month=today.slice(0,7)
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;")
const pesos=n=>Number(n).toLocaleString('en-PH',{style:'currency',currency:'PHP'})
const field=(label,name,value='',type='text',attr='required')=>`<label>${label}<input type="${type}" name="${name}" value="${esc(value)}" ${attr}></label>`
const select=(label,name,options,value)=>`<label>${label}<select name="${name}" required>${options.map(([v,l])=>`<option value="${esc(v)}" ${value===v?'selected':''}>${esc(l)}</option>`).join('')}</select></label>`
const table=(titles,rows)=>`<table><thead><tr>${titles.split('|').map(t=>`<th>${t}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map(v=>`<td>${v}</td>`).join('')}</tr>`).join('')||'<tr><td colspan="9">No matching records.</td></tr>'}</tbody></table>`
function bind(fn){
 const form=document.querySelector('form')
 form.onsubmit=async e=>{
 e.preventDefault()
 const btn=form.querySelector('button')
 btn.disabled=true
 try{await fn(Object.fromEntries(new FormData(form)))}catch(err){
 document.querySelector('#error').textContent=err.code==='23505'?'A record already exists. Refresh and check the customer’s history.':err.message
 btn.disabled=false}
 }}
const unwrap=async promise=>{const {data,error}=await promise;if(error)throw error;return data}
if(!demo){
 if(!projectURL.startsWith('https://')||!publishableKey.startsWith('sb_publishable_'))throw Error('Check your project URL and publishable key in config.js.')
 const {createClient}=await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm')
 db=createClient(projectURL,publishableKey)
}
const signed=demo?sessionStorage.escugar:(await unwrap(db.auth.getSession())).session
if(!signed){
 if(page!=='login')return go('login')
 app.innerHTML=`<main><section class="login"><strong>Escugar Water System</strong><h1>Water billing</h1><form>${demo?'<p>Explore fictional records saved in this browser. Use sample data only.</p>':field('Admin email','email','','email')+field('Password','password','','password')}<button>${demo?'Open demo':'Sign in'}</button></form><p id="error" role="alert"></p></section></main>`
 return bind(async data=>{if(demo)sessionStorage.escugar='yes';else await unwrap(db.auth.signInWithPassword(data));go('dashboard')})
}
if(page==='login')return go('dashboard')
if(!demo&&!(await unwrap(db.from('water_admins').select('user_id'))).length){
 await db.auth.signOut({scope:'local'});throw Error('This account needs administrator access.')
}
const seed={customers:['Juan Dela Cruz','Maria Santos','Pedro Reyes'].map((full_name,i)=>({id:String(i),full_name,address:'Purok '+(i+1),status:'Active'})),billing_records:[420,350,500].map((total_bill,i)=>({id:String(i),customer_id:String(i),billing_month:month+'-01',reading_date:today,meter_reading:175+i,total_bill})),payments:[{id:'1',billing_id:'1',payment_date:today,payment_method:'Cash',amount_paid:350,receipt_number:1}]}
const data=demo?JSON.parse(localStorage.getItem(key)||JSON.stringify(seed)):{}
async function load(name){
 if(!demo){
 data[name]=[]
 for(let i=0;;){
 const rows=await unwrap(db.from(name).select('*').order('id').range(i,i+499))
 if(!rows.length)break
 data[name].push(...rows);i+=rows.length
 }}
 return data[name]
}
const [customers,bills,payments]=await Promise.all(['customers','billing_records','payments'].map(load))
customers.sort((a,b)=>a.full_name.localeCompare(b.full_name))
bills.sort((a,b)=>b.billing_month.localeCompare(a.billing_month)||b.reading_date.localeCompare(a.reading_date))
const customer=b=>customers.find(c=>c.id===b.customer_id),paid=b=>payments.find(p=>p.billing_id===b.id)
async function save(name,row,edit){
 if(demo){
 if(edit)Object.assign(data[name].find(r=>r.id===edit),row)
 else data[name].push({...row,id:crypto.randomUUID(),...(name==='payments'?{receipt_number:payments.length+1}:{})})
 localStorage.setItem(key,JSON.stringify(data))
 }else await unwrap((edit?db.from(name).update(row).eq('id',edit):db.from(name).insert(row)).select('id').single())
}
const nav=['dashboard','customers','billing','history','payments']
app.innerHTML=`<header><strong>Escugar Water System</strong><nav>${nav.map(n=>`<a class="${page===n?'active':''}" href="${n}.html">${n[0].toUpperCase()+n.slice(1)}</a>`).join('')}</nav><a href="login.html" id="exit">Sign out</a></header><main><aside>${demo?'Local demo • sample data only':'Water billing • Admin'}</aside><div id="view"></div><p id="error" role="alert"></p></main>`
document.querySelector('#exit').onclick=async e=>{e.preventDefault();if(demo)delete sessionStorage.escugar;else await db.auth.signOut({scope:'local'});go('login')}
const view=document.querySelector('#view')
const billTable=list=>table('Customer|Month|Meter (m³)|Bill|Status|Action',list.map(b=>[esc(customer(b).full_name)+'<br><small>'+esc(customer(b).address)+'</small>',b.billing_month.slice(0,7),b.meter_reading,pesos(b.total_bill),paid(b)?'<span class="paid">Paid</span>':'<span>Unpaid</span>',paid(b)?`<a href="receipt.html?id=${b.id}">Receipt</a> · <a href="payments.html?id=${b.id}">Edit</a>`:`<a href="payments.html?id=${b.id}">Record payment</a>`]))
const choices=customers.map(c=>[c.id,c.full_name+' • '+c.address+' • '+c.id.slice(0,6)])
if(page==='dashboard'){
 const current=bills.filter(b=>b.billing_month.startsWith(month)),count=current.filter(paid).length
 view.innerHTML=`<div class="bar"><h1>Overview</h1><a class="btn" href="billing.html">+ New bill</a></div><h2>${month} • Monthly summary</h2><div class="grid">${[['Customers',customers.length],['Paid bills',count],['Unpaid bills',current.length-count]].map(([l,v])=>`<article>${l}<b>${v}</b></article>`).join('')}</div><section><div class="bar"><h2>Latest billing periods</h2><a href="history.html">View all →</a></div>${billTable(bills.slice(0,8))}</section>`
}

if(page==='customers'){
 const c=customers.find(c=>c.id===id)||{}
 view.innerHTML=`<h1>Customers</h1><section><h2>${id?'Edit':'Add'} customer</h2><form>${field('Full name','full_name',c.full_name)}${field('Service address','address',c.address)}${field('Contact number','contact_number',c.contact_number,'tel','')}${select('Status','status',[['Active','Active'],['Inactive','Inactive']],c.status)}<button>Save customer</button></form></section><section><div class="bar"><h2>Directory</h2><input type="search" placeholder="Search name or address" aria-label="Search customers"></div><div id="rows"></div></section>`
 const search=document.querySelector('[type=search]')
 search.oninput=()=>document.querySelector('#rows').innerHTML=table('Name|Address|Contact|Status|Actions',customers.filter(c=>(c.full_name+' '+c.address).toLowerCase().includes(search.value.toLowerCase())).map(c=>[esc(c.full_name),esc(c.address),esc(c.contact_number),esc(c.status),`<a href="customers.html?id=${c.id}">Edit</a> · <a href="history.html?id=${c.id}">History</a>`]))
 search.oninput()
 bind(async row=>{if(!row.full_name.trim()||!row.address.trim())throw Error('Enter a name and address.');await save('customers',row,id);go('customers')})
}
if(page==='billing'){
 const active=choices.filter(([v])=>customers.some(c=>c.id===v&&c.status==='Active'))
 view.innerHTML=`<h1>New bill</h1><section>${active.length?`<form>${select('Customer','customer_id',[['','Select a customer'],...active],id)}${field('Billing month','billing_month',month,'month')}${field('Reading date','reading_date',today,'date')}${field('Meter reading (m³)','meter_reading','','number','required min="0" step=".001"')}${field('Total bill (₱)','total_bill','','number','required min=".01" step=".01"')}${field('Remarks','remarks','','text','')}<button>Save unpaid bill</button></form><p>Enter both values manually. Record payment once you receive it.</p>`:'<a href="customers.html">Add an active customer first →</a>'}</section>`
 if(active.length)bind(async row=>{
 row.billing_month+='-01'
 if(bills.some(b=>b.customer_id===row.customer_id&&b.billing_month===row.billing_month))throw Error('This customer already has a bill for that month.')
 await save('billing_records',row);location.href='history.html?id='+row.customer_id})
}
if(page==='history'||page==='payments'&&!id){
 const history=page==='history'
 view.innerHTML=`<h1>${history?'Billing history':'Outstanding bills'}</h1><section><div class="bar">${select('Customer','filter',[['','All customers'],...choices],id)}<a href="billing.html${id?'?id='+encodeURIComponent(id):''}">+ New bill</a></div><div id="rows"></div></section>`
 const filter=document.querySelector('select')
 filter.onchange=()=>document.querySelector('#rows').innerHTML=billTable(bills.filter(b=>(!filter.value||b.customer_id===filter.value)&&(history||!paid(b))))
 filter.onchange()
}
if(page==='receipt'||page==='payments'&&id){
 const b=bills.find(b=>b.id===id)
 if(!b)throw Error('Bill unavailable.')
 const c=customer(b),p=paid(b)
 const detail=`<p><b>${esc(c.full_name)}</b>${esc(c.address)}</p><p>Billing month • ${b.billing_month.slice(0,7)}<br>Read on ${b.reading_date} • ${b.meter_reading} m³</p>`
 if(page==='payments'){
 view.innerHTML=`<h1>${p?'Edit payment':'Record payment'}</h1><section>${detail}<h2>Total bill • ${pesos(b.total_bill)}</h2><p>${esc(b.remarks)}</p><form>${select('Payment method','payment_method',['Cash','GCash','Bank transfer'].map(m=>[m,m]),p?.payment_method)}${field('Payment date','payment_date',p?.payment_date||today,'date','required max="'+today+'"')}<button>${p?'Update payment':'Confirm full payment'}</button></form></section>`
 bind(async row=>{if(!p)Object.assign(row,{billing_id:id,amount_paid:b.total_bill});await save('payments',row,p?.id);location.href='receipt.html?id='+id})
 }else{
 if(!p)throw Error('Payment is required before printing.')
 view.innerHTML=`<section class="paper"><strong>Escugar Water System</strong><h1>Payment receipt</h1>${demo?'DEMO • ':''}Receipt #${String(p.receipt_number).padStart(6,'0')}${detail}<p>${esc(p.payment_method)} • ${p.payment_date}</p><h2>Paid in full • ${pesos(p.amount_paid)}</h2><button>Print / Save PDF</button></section>`
 document.querySelector('button').onclick=()=>window.print()
 }
}
}
start().catch(err=>{
 const app=document.querySelector('#app')
 app.textContent=err.message+' '
 const a=document.createElement('a');a.href='dashboard.html';a.textContent='Return to dashboard';app.append(a)
})
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload()})

