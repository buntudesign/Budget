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
   const term=Math.max(1,distance(m,g.due)+1),left=g.cost-g.saved
   return sum+(n>=term?0:Math.floor(left/term)+(n<left%term?1:0))
  },0)
  const monthly=[],available=t.balance-db.reserve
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
 const money=v=>Number.isSafeInteger(v)&&v>=0&&v<=1e11
 const name=v=>typeof v==='string'&&v.trim().length&&v.length<=200
 if(d.version!==1||!monthOK(d.month)||!money(d.reserve)||!Array.isArray(d.entries)||!Array.isArray(d.goals)||!Array.isArray(d.log)||d.entries.length>20000)throw Error('Format non reconnu')
 for(const e of d.entries){
  if(!name(e.id)||!name(e.name)||!name(e.cat)||!['income','expense','detail','transfer'].includes(e.kind)||!money(e.plan)||e.actual!=null&&!money(e.actual)||!monthOK(e.start)||e.end&&(!monthOK(e.end)||e.end<e.start)||![1,2,3,6,12].includes(e.step)||e.actual!=null&&e.end!==e.start||e.day!=null&&(!Number.isInteger(e.day)||e.day<0||e.day>31))throw Error('Opération invalide')
 }
 for(const g of d.goals)if(!name(g.name)||!name(g.id)||!monthOK(g.due)||!money(g.cost)||!money(g.saved)||!g.cost)throw Error('Projet invalide')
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
 const average=Math.floor(plan.slice(0,last+1).reduce((sum,x)=>sum+x.available,0)/(last+1))
 const averageIncome=Math.floor(plan.slice(0,last+1).reduce((sum,r)=>sum+r.income,0)/(last+1))
 const past=goals.some(g=>g.due<start)
 let funds=0,due=0,worst=null,low=null
 for(const [i,x] of plan.entries()){
  // For an uncovered tail, compare against the observed net pace, respecting larger scheduled charges.
  const projected=i>last?Math.min(average,averageIncome+x.available):x.available
  funds+=projected
  const group=goals.filter(g=>(g.due<start?start:g.due)===x.date)
  for(const g of group)due+=g.cost-g.saved
  const gap=due-funds
  if(group.length&&(!worst||gap>worst.gap))worst={gap,due,funds,date:x.date,months:i+1,names:group.map(g=>g.name),estimated:i>last}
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
 if(plan.every(x=>x.income===x.available+db.reserve))return {...details,status:'check',title:'Dépenses à vérifier',text:'Aucune dépense saisie. Ajoutez vos charges avant de valider la faisabilité.'}
 if(low)return {...details,status:'check',title:'Trésorerie à surveiller',text:'Les échéances sont couvertes, mais il manquerait '+money(low.gap)+' en '+label(low.date).toLowerCase()+' avant les prochaines rentrées.'}
 return {...details,status:'ok',title:multi?'Projets réalisables':'Projet réalisable',text:'Les marges prévues couvrent '+(multi?'toutes les échéances.':'l’objectif à la date choisie.')}
}
