const money=v=>(v/100).toLocaleString('fr-FR',{style:'currency',currency:'EUR'})
const label=m=>{let s=new Date(m+'-15T12:00:00').toLocaleDateString('fr-FR',{month:'long',year:'numeric'});return s[0].toUpperCase()+s.slice(1)}
// All amounts are integer cents. Periods are local calendar months.
const monthOK=m=>typeof m==='string' && /^(19|20|21)\d\d-(0[1-9]|1[012])$/.test(m)
function shift(m,n){
 const [y,k]=m.split('-').map(Number),i=k-1+n
 return (y+Math.floor(i/12))+'-'+String((i%12+12)%12+1).padStart(2,'0')
}
function distance(a,b){return (+b.slice(0,4)-a.slice(0,4))*12+(+b.slice(5)-a.slice(5))}
const isCard=e=>e.kind==='expense'&&/american[ -]*express|\bamex\b/i.test(e.name)
function rawItems(db,m){
 const found=new Map()
 for(const e of db.entries){
  const n=distance(e.start,m)
  if(n<0||e.end&&m>e.end||n%(e.step||1))continue
  found.set(e.id,e)
 }
 return [...found.values()].filter(e=>!e.deleted).map(e=>({...e,value:e.actual??e.plan}))
}
function items(db,m){
 const all=rawItems(db,m),bundle=db.cards?.[m]
 const card=bundle&&all.find(e=>e.id===bundle.id&&isCard(e))
 if(card){
  const picked=new Set(bundle.ids)
  card.plan=0
  for(const e of all)if(picked.has(e.id)&&!isCard(e)&&['expense','detail'].includes(e.kind)){
   card.plan+=e.value
   e.included=true
   e.kind='detail'
  }
  card.value=card.actual??card.plan
  card.composed=true
 }
 return all
}
function totals(db,m){
 const rows=items(db,m)
 let income=0,expense=0,expected=0,paid=0
 const groups=new Map(),flex=new Map()
 for(const e of rows){
  if(e.kind==='detail'||e.kind==='transfer')continue
  const sign=e.kind==='income'?1:-1
  expected+=sign*e.plan
  paid+=sign*(e.actual??0)
  if(sign===1)income+=e.value
  else{
   expense+=e.value
   groups.set(e.cat,(groups.get(e.cat)||0)+e.value)
   if(e.flex&&e.actual==null)flex.set(e.cat,(flex.get(e.cat)||0)+e.value)
  }
 }
 return {rows,income,expense,balance:income-expense,expected,paid,groups,flex}
}
// A recurring change stops at the next scheduled rate. Actual payments stay local.
function revise(db,old,entry,m,scope){
 if(!old&&scope==='future'){
  db.entries.push({...entry,actual:null})
  if(entry.actual!=null)db.entries.push(oneMonth(entry,m,{actual:entry.actual}))
  return
 }
 if(old&&scope==='future'){
  const next=db.entries.filter(e=>e.id===old.id&&e.start>m&&!e.single).sort((a,b)=>a.start.localeCompare(b.start))[0]
  if(next&&(!entry.end||entry.end>=next.start))entry.end=shift(next.start,-1)
  const exceptions=[]
  db.entries=db.entries.filter(e=>{
   if(e.id!==old.id)return true
   if(e.start<m){
    if(!e.end||e.end>=m)e.end=shift(m,-1)
    return true
   }
   if(e.start>m&&e.single){exceptions.push(e);return false}
   return e.start>m
  })
  db.entries.push({...entry,actual:null},...exceptions)
  if(entry.actual!=null)db.entries.push({...entry,end:m,single:true})
 }else db.entries.push({...entry,...(scope==='one'?{end:m,single:true}:{})})
}
function project(db,m){
 const goals=db.goals.filter(g=>g.saved<g.cost)
 const count=Math.max(1,...goals.map(g=>distance(m,g.due)+1))
 let gap=0,net=0,peakMonth=m,plan=[],cuts=new Map()
 for(let n=0;n<count;n++){
  const date=shift(m,n),t=totals(db,date)
  const target=goals.reduce((sum,g)=>{
   const offset=Math.max(0,g.start?distance(m,g.start):0),term=Math.max(1,distance(m,g.due)+1-offset),left=g.cost-g.saved
   return sum+(n<offset||n-offset>=term?0:Math.floor(left/term)+(n-offset<left%term?1:0))
  },0)
  const monthly=[],available=t.balance-reserveAt(db,date)
  net+=available-target
  let need=Math.max(0,-net)

  if(need>0){
   for(const [name,v] of [...t.flex].sort((a,b)=>b[1]-a[1])){
    const part=Math.min(need,Math.floor(v*.25))
    if(!part)continue
    monthly.push([name,part]);cuts.set(name,(cuts.get(name)||0)+part)
    need-=part;net+=part;gap+=part
   }
  }
  if(need>0&&(!plan.length||need>Math.max(...plan.map(p=>p.need))))peakMonth=date
  plan.push({income:t.income,monthly,date,target,available,need,empty:!t.income})
 }
 return {verdict:outlook(db,m,plan),plan,cuts,gap,peakMonth,missing:Math.max(...plan.map(p=>p.need)),empty:plan.some(p=>p.empty)}
}
function validate(d){
 if(d.scenarios!==undefined){
  if(!Array.isArray(d.scenarios))throw Error('Liste de scénarios invalide')
  for(const s of d.scenarios){
   if(!s.copy||s.copy.scenarios!==undefined||typeof s.title!=='string'||typeof s.id!=='string'||typeof s.origin!=='string')throw Error('Scénario invalide')
   validate(s.copy)
  }
 }
 const money=v=>Number.isSafeInteger(v)&&v>=0&&v<=1e11
 const name=v=>typeof v==='string'&&v.trim().length&&v.length<=200
 if(d.version!==1||!monthOK(d.month)||!money(d.reserve)||!Array.isArray(d.entries)||!Array.isArray(d.goals)||!Array.isArray(d.log)||d.entries.length>20000)throw Error('Format non reconnu')
 for(const e of d.entries){
  if(!name(e.id)||!name(e.name)||!name(e.cat)||!['income','expense','detail','transfer'].includes(e.kind)||!money(e.plan)||e.actual!=null&&!money(e.actual)||!monthOK(e.start)||e.end&&(!monthOK(e.end)||e.end<e.start)||![1,2,3,6,12].includes(e.step)||e.actual!=null&&e.end!==e.start||e.day!=null&&(!Number.isInteger(e.day)||e.day<0||e.day>31))throw Error('Opération invalide')
 }
 for(const date of [d.reserveStart,d.reserveEnd])if(date&&!monthOK(date))throw Error('Période de réserve invalide')
 if(d.reserveStart&&d.reserveEnd&&d.reserveStart>d.reserveEnd)throw Error('Période de réserve inversée')
 for(const e of d.entries)if(e.parts&&(!Array.isArray(e.parts)||e.parts.some(p=>!name(p.name)||!money(p.amount))))throw Error('Subdivision invalide')
 for(const loan of d.loans||[]){
  if(!name(loan.id)||!name(loan.name)||!money(loan.capital)||!loan.capital||!monthOK(loan.start)||!Number.isInteger(loan.term)||loan.term<1||loan.term>600||!Number.isFinite(loan.rate)||loan.rate<0||loan.rate>100)throw Error('Emprunt invalide')
  amortize(loan)
 }
 for(const g of d.goals)if(g.start&&(!monthOK(g.start)||g.start>g.due)||!name(g.name)||!name(g.id)||!monthOK(g.due)||!money(g.cost)||!money(g.saved)||!g.cost)throw Error('Projet invalide')
 for(const h of d.log)if(!name(h.text)||!name(h.date))throw Error('Historique invalide')
 for(const [month,c] of Object.entries(d.cards||{}))if(!monthOK(month)||!name(c.id)||!Array.isArray(c.ids)||!c.ids.every(name))throw Error('Carte invalide')
 for(const [month,v] of Object.entries(d.openings||{}))if(!monthOK(month)||!money(Math.abs(v))||typeof v!=='number')throw Error('Solde invalide')
 return d
}
// Test the money actually due at each deadline, independently of the ideal monthly pace.
function outlook(db,start,plan){
 const goals=db.goals.filter(g=>g.saved<g.cost)
 if(!goals.length)return {status:'done',title:'Objectifs atteints',text:'Tous les projets sont financés.'}
 const last=plan.findLastIndex(x=>x.income>0)
 const unknown=plan.findIndex(x=>!x.income)
 const note=unknown<0?'':'Revenus à vérifier dès '+label(plan[unknown].date).toLowerCase()+'.'
 if(last<0)return {status:'check',title:'Revenus à renseigner',text:'Aucun revenu sur la période. Ajoutez vos revenus pour évaluer ce projet.'}
 const average=Math.floor(plan.slice(0,last+1).reduce((sum,x)=>sum+x.available+reserveAt(db,x.date),0)/(last+1))
 const averageIncome=Math.floor(plan.slice(0,last+1).reduce((sum,r)=>sum+r.income,0)/(last+1))
 const past=goals.some(g=>g.due<start)
 let funds=0,due=0,worst=null,low=null
 const pending=goals.map(g=>({...g,left:g.cost-g.saved})).sort((a,b)=>a.due.localeCompare(b.due))
 let debt=0
 for(const [i,x] of plan.entries()){
  // For an uncovered tail, compare against the observed net pace, respecting larger scheduled charges.
  const projected=i>last?Math.min(average-reserveAt(db,x.date),averageIncome+x.available):x.available
  funds+=projected
  let free=Math.max(0,projected-debt)
  debt=Math.max(0,debt-projected)
  for(const g of pending){
   if(g.start&&x.date<g.start||g.due<x.date&&i>0)continue
   const take=Math.min(free,g.left)
   g.left-=take;free-=take
  }
  const group=goals.filter(g=>(g.due<start?start:g.due)===x.date)
  for(const g of group)due+=g.cost-g.saved
  const unmet=pending.filter(g=>g.due<=x.date).reduce((s,g)=>s+g.left,0)
  const gap=Math.max(due-funds,unmet)
  if(group.length&&(!worst||gap>worst.gap))worst={gap,due,funds:gap>0?due-gap:funds,date:x.date,months:Math.max(1,i+1-Math.min(...group.map(g=>g.start?Math.max(0,distance(start,g.start)):0))),names:group.map(g=>g.name),estimated:i>last}
  if(gap>0&&(!low||gap>low.gap))low={date:x.date,gap}
 }
 const multi=goals.length>1
 const who=multi?'Ensemble des projets':'Projet'
 const details={worst,note,average,low,past}
 if(worst.gap>0&&unknown>=0&&unknown<last&&unknown<worst.months&&worst.due<=averageIncome*worst.months)return {...details,status:'check',title:'Prévision incomplète',text:note+' Avec les montants saisis, il manquerait '+money(worst.gap)+'.'}
 if(worst.gap>0){
  const extra=Math.ceil(worst.gap/worst.months)
  return {...details,status:'bad',title:who+' hors budget à ce rythme',
   text:'Il manquerait '+money(worst.gap)+' en '+label(worst.date).toLowerCase()+', soit '+money(extra)+' de plus à dégager par mois en moyenne.'}
 }
 if(past)return {...details,status:'check',title:'Échéance dépassée',text:'Actualisez la date ou l’épargne déjà constituée.'}
 if(unknown>=0)return {...details,status:'check',title:'Prévision incomplète',text:note+' La faisabilité reste à confirmer.'}
 if(plan.every(x=>x.income===x.available+reserveAt(db,x.date)))return {...details,status:'check',title:'Dépenses à vérifier',text:'Aucune dépense saisie. Ajoutez vos charges avant de valider la faisabilité.'}
 if(low)return {...details,status:'check',title:'Trésorerie à surveiller',text:'Les échéances sont couvertes, mais il manquerait '+money(low.gap)+' en '+label(low.date).toLowerCase()+' avant les prochaines rentrées.'}
 return {...details,status:'ok',title:multi?'Projets réalisables':'Projet réalisable',text:'Les marges prévues couvrent '+(multi?'toutes les échéances.':'l’objectif à la date choisie.')}
}

function reserveAt(db,date){
 return (db.reserveStart&&date<db.reserveStart)||(db.reserveEnd&&date>db.reserveEnd)?0:db.reserve
}
function partsTotal(parts){return parts.reduce((s,p)=>s+p.amount,0)}
function oneMonth(e,date,changes={}){
 const {value,included,composed,docId,pointOnly,...base}=e
 return {...base,start:date,end:date,step:1,single:true,actual:null,...changes}
}
// Project a copy first. Paid destination entries are never overwritten.
function carry(db,from,onlyCard=false){
 const to=shift(from,1)
 if(!monthOK(to))throw Error('Mois suivant indisponible.')
 const source=rawItems(db,from),dest=rawItems(db,to),card=items(db,from).find(isCard)
 const bundle=card?.composed?db.cards[from]:null,ids=new Set(bundle?.ids||[])
 const inBundle=x=>x.id===card?.id||ids.has(x.id)
 if(onlyCard&&!card)throw Error('Aucun prélèvement Amex.')
 const protectedCard=card&&dest.some(x=>x.actual!=null&&inBundle(x))
 const result={copied:0,protected:0,to,replaced:0}
 if(protectedCard&&onlyCard)throw Error('Une ligne Amex est déjà pointée le mois suivant. Son montant réel est conservé.')
 if(card&&!protectedCard){
  db.cards??={}
  if(bundle)db.cards[to]=structuredClone(bundle)
  else delete db.cards[to]
 }
 for(const x of source){
  if(onlyCard&&!inBundle(x))continue
  if(x.autoLoan){result.protected++;continue}
  const other=dest.find(y=>y.id===x.id)
  if(other?.actual!=null||protectedCard&&inBundle(x)){result.protected++;continue}
  const plan=onlyCard&&x.id===card.id?card.value:ids.has(x.id)?x.value:x.plan
  if(other&&(other.plan!==plan||other.name!==x.name))result.replaced++
  db.entries.push(oneMonth(x,to,{plan}))
  result.copied++
 }
 if(onlyCard&&bundle){
  const next=items(db,to).find(e=>e.id===card.id)
  if(next?.plan!==card.value)throw Error('Le débit réel et la somme des subdivisions diffèrent. Ajustez la composition avant le report.')
 }
 if(!onlyCard&&db.baskets?.[from]&&!db.baskets[to]){
  const basket=structuredClone(db.baskets[from])
  basket.excluded=[];basket.spent=0
  for(const f of basket.funding||[]){f.collected=0;f.paid=0}
  db.baskets[to]=basket
 }
 return result
}
function amortize(loan){
 const lines=[]
 let left=loan.capital
 const rate=loan.rate/1200
 const annuity=rate?Math.round(left*rate/(1-(1+rate)**-loan.term)):Math.round(left/loan.term)
 for(let i=0;i<loan.term&&left>0;i++){
  const date=shift(loan.start,i)
  const interest=loan.custom?.[i]?.interest??Math.round(left*rate)
  const capital=loan.custom?.[i]?.capital??(i===loan.term-1?left:Math.min(left,Math.max(0,annuity-interest)))
  if(capital>left||capital<0||interest<0||!Number.isSafeInteger(capital+interest))throw Error('Capital ou intérêts invalides à la ligne '+(i+1))
  left-=capital
  lines.push({date,capital,interest,total:capital+interest,left})
 }
 if(left)throw Error('Le tableau laisse '+money(left)+' à répartir.')
 return lines
}
function loanLeft(db,loan,through){
 const schedule=amortize(loan)
 let left=loan.capital
 for(const x of schedule){
  if(x.date>through)break
  const entry=rawItems(db,x.date).find(e=>e.id===loan.payment)
  const paid=entry?.actual??0
  left-=Math.min(x.capital,Math.max(0,paid-x.interest))
 }
 for(const e of db.entries){
  if(e.prepay!==loan.id||e.start>through)continue
  const last=db.entries.findLast(x=>x.id===e.id&&x.start===e.start)
  if(e===last&&!last.deleted&&last.prepay===loan.id)left-=last.actual??0
 }
 return Math.max(0,left)
}


// The cash ledger counts the card debit. The analytical view attributes its lines instead.
const sections=[
 ['Revenus et ressources','Banknote','Revenus','Revenus exceptionnels'],
 ['Logement et énergie','House','Logement et énergie'],
 ['Alimentation et courses','ShoppingCart','Courses'],
 ['Crédits et dettes','Wallet','Crédits et dettes'],
 ['Famille et enfants','HeartPulse','Garde et enfants','École et formation','Aides aux proches'],
 ['Mobilité','Car','Transports','Carburant et voiture'],
 ['Assurances et santé','HeartPulse','Assurances et mutuelle','Santé'],
 ['Télécommunications','Wifi','Télécoms'],
 ['Abonnements et services','Laptop','Abonnements','Cloud et logiciels'],
 ['Vie quotidienne et loisirs','Utensils','Sport et loisirs','Vêtements','Sorties et restaurants','Cadeaux','Maison et travaux','Autres achats','Espèces à classer','Imprévus'],
 ['Banque et frais financiers','CreditCard','Banque et incidents','Carte à débit différé'],
 ['Épargne et patrimoine','Target','Épargne','Tontine versée']
]
function sectionOf(e){
 if(e.kind==='income')return 0
 if(isCard(e))return 12
 if(e.kind==='transfer')return 13
 const i=sections.findIndex((a,k)=>k>0&&(a[0]===e.cat||a.slice(2).includes(e.cat)))
 return i<1?9:i
}
function cashGroups(lines){
 return Array.from({length:14},(_,id)=>{
  const members=lines.filter(e=>sectionOf(e)===id)
  const counted=members.filter(e=>e.kind==='income'||e.kind==='expense')
  return {id,members,counted,plan:counted.reduce((s,e)=>s+e.plan,0),actual:counted.reduce((s,e)=>s+(e.actual??0),0),value:counted.reduce((s,e)=>s+e.value,0)}
 })
}
function allocationByCategory(lines){
 const sums=Array(13).fill(0)
 for(const e of lines){
  if(e.kind!=='expense'&&!e.included)continue
  if(e.composed){sums[12]+=e.value-e.plan;continue}
  const index=e.included&&e.cat==='Carte à débit différé'?12:sectionOf(e)
  sums[index]+=e.value
 }
 return sums
}
function scenarioBase(db){
 const {scenarios,log,...rest}=db
 return structuredClone({...rest,log:[]})
}
function realSignature(db){
 const months=[...new Set(db.entries.filter(e=>e.actual!=null).map(e=>e.start))].sort()
 return JSON.stringify(months.flatMap(date=>items(db,date).filter(e=>e.actual!=null).sort((a,b)=>a.id.localeCompare(b.id)).map(e=>[date,e.id,e.name,e.kind,e.cat,e.day||0,e.plan,e.actual,e.account||'',e.parts||[],e.composed?db.cards[date].ids:[]])))
}
function checkTrial(base,copy){
 if(realSignature(base)!==realSignature(copy))throw Error('Cette modification toucherait une opération réelle. Choisissez une ligne ou un mois non pointé.')
}
function applyTrial(base,record,month){
 if((base.revision||'initial')!==record.origin)throw Error('Le budget a changé depuis la création du scénario. Créez une nouvelle simulation à partir du budget actuel.')
 checkTrial(base,record.copy)
 const next={...scenarioBase(record.copy),month,log:[{date:new Date().toISOString(),text:'Simulation appliquée · '+record.title},...base.log],scenarios:base.scenarios.filter(s=>s.id!==record.id)}
 return validate(next)
}
function scenarioYear(db,start){
 return Array.from({length:12},(_,i)=>{
  const date=shift(start,i),t=totals(db,date)
  return {date,balance:t.balance,free:t.balance-reserveAt(db,date),income:t.income,expense:t.expense}
 })
}

