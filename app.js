const $=q=>document.querySelector(q),dialog=$('dialog')
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const cents=v=>Math.round(Number(String(v).trim().replace(',','.'))*100)
const uid=()=>crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-"),now=()=>new Date().toISOString(),today=()=>{let d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')}
const icon=(k,n=18)=>`<svg class="${k==='CalendarDays'?'cal':''}" width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[k]||icons.ReceiptText}</svg>`
const btn=(a,t,i='',cls='',alt='')=>`<button type="button" data-do="${esc(a)}" class="${cls}" ${alt?'aria-label="'+esc(alt)+'" title="'+esc(alt)+'"':''}>${i?icon(i):''}${t}</button>`
const options=(arr,val)=>arr.map(a=>`<option value="${esc(a)}" ${val===a?'selected':''}>${esc(a)}</option>`).join('')
const types={expense:'Dépense',income:'Revenu',detail:'Détail inclus',transfer:'Virement interne'}
const defaults=['Revenus','Revenus exceptionnels','Logement et énergie','Crédits et dettes','Carte à débit différé','Courses','Garde et enfants','École et formation','Aides aux proches','Assurances et mutuelle','Transports','Carburant et voiture','Télécoms','Sport et loisirs','Abonnements','Cloud et logiciels','Banque et incidents','Santé','Maison et travaux','Vêtements','Sorties et restaurants','Cadeaux','Tontine versée','Espèces à classer','Autres achats','Imprévus','Épargne']
const colors=['#128573','#e7a65a','#7290d1','#b58ccf','#de7562','#8aa673','#67b2bc','#b8a183']
const pict=e=>e.kind==='income'?'Banknote':e.kind==='transfer'?'ArrowLeftRight':(/loyer|logement/i.test(e.cat)?'House':/course|achat/i.test(e.cat)?'ShoppingCart':/transp|voiture/i.test(e.cat)?'Car':/crédit|carte/i.test(e.cat)?'CreditCard':/télécom/i.test(e.cat)?'Wifi':/loisirs|sorties/i.test(e.cat)?'Utensils':/assurance|santé/i.test(e.cat)?'HeartPulse':/cloud|abonnem/i.test(e.cat)?'Laptop':'ReceiptText')
function fresh(){return {version:1,month:today(),entries:[],goals:[],reserve:0,log:[]}}
const blank=window.location?.search==='?vide', key='clair-private-v1'
let data=fresh(),readError=false
let m=data.month,page=0,search='',cat='',kind='',rows=[],timer,undo=null
function toast(t){clearTimeout(timer);$('#toast').textContent=t;timer=setTimeout(()=>$('#toast').textContent='',3200)}
let saving=false
async function change(description,fn,target=m){
 if(saving){toast('Enregistrement en cours, réessayez dans un instant.');return false}
 saving=true
 try{
  const d=structuredClone(data)
  fn(d);d.month=target;d.log.unshift({date:now(),text:description.slice(0,200)})
  await saveWorkingCopy(d)
  undo=data;data=d;m=target;dialog.close();render()
  toast(trial?'Simulation enregistrée à part':blank?'Essai temporaire · '+description.slice(0,60):'Enregistré · '+description.slice(0,60))
  return true
 }catch(err){alert('Enregistrement impossible · '+err.message);return false}
 finally{saving=false}
}
const categories=()=>[...new Set([...defaults,...data.entries.map(e=>e.cat)])]
const pages=['Vue d’ensemble','Journal','Prévisions','Projets','Historique','Mon budget','Tableau','Simulations','Analyses']
const tabs=['LayoutDashboard','ListChecks','ChartColumn','Target','History','Wallet','ListChecks','ArrowLeftRight','ChartPie']
const datebar=()=>`<div class="date">${btn('prev','','ChevronLeft','','Mois précédent')}<label>${icon('CalendarDays',16)}${label(m)}<input type="month" aria-label="Choisir le mois" id="month" min="1900-01" max="2199-12" value="${m}"></label>${btn('next','','ChevronRight','','Mois suivant')}</div>`
const scene=`<svg class="scene" viewBox="0 0 670 240" preserveAspectRatio="xMaxYMid slice" aria-hidden="true"><defs><linearGradient id="veil"><stop stop-color="#103f39" offset="0"/><stop stop-color="#103f39" offset=".42"/><stop offset="1" stop-color="#103f39" stop-opacity=".03"/></linearGradient><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#1b6658"/><stop offset="1" stop-color="#81bea0"/></linearGradient></defs><path fill="url(#sky)" d="M0 0H670V240H0z"/><circle fill="#ffdb8d" cx="553" cy="82" r="44"/><path fill="#96c7a6" d="M250 152Q374 10 474 94T670 57V240H250Z"/><path fill="#47a38b" d="M220 141Q330 65 454 130Q502 150 596 91Q640 72 670 72V240H220Z"/><path fill="#197968" d="M0 160Q288 169 426 114Q500 90 590 147L670 197V240H0Z"/><path fill="#0c564a" d="M170 201Q365 142 449 172T670 112V240H170Z"/><path fill="#113e39" d="M180 220Q451 173 540 192T670 164V240H180Z"/><g stroke="#c7ebcd" stroke-width="1.5" fill="none"><path d="M425 60q5 -3 10 1q2 -6 9 -7M450 43q6 -3 10 1q2 -5 8 -6"/></g><path fill="url(#veil)" d="M0 0H670V240H0z"/></svg>`
function list(entries){
 return entries.map(e=>`<div class="point"><button class="line"  data-do="edit:${rows.indexOf(e)}"><span class="badge" style="${e.flex?'background:#fff0dc;color:#a45a1c':''}">${icon(pict(e),20)}</span><span class="grow"><b>${esc(e.name)}</b><small>${esc(e.cat)}${e.parts?.length?' · '+e.parts.length+' subdivisions':''}${e.day?' · le '+e.day:''}${e.account?' · '+esc(e.account):''}</small></span><span class="end"><b class="${e.kind==='income'?'pos':''}">${e.kind==='income'?'+ ':e.kind==='expense'?'− ':''}${money(e.value)}</b><small>${e.included?'Dans Amex':['detail','transfer'].includes(e.kind)?types[e.kind]:e.actual!=null?'Réel ✓':isCard(e)?'Composer':'Prévu'}</small></span></button>${!trial&&['income','expense'].includes(e.kind)?btn('tick:'+rows.indexOf(e),'','Check',e.actual==null?'tick':'tick paid',(e.actual==null?'Pointer ':'Annuler le pointage de ')+e.name+' · '+money(e.value)):''}</div>`).join('')||'<div class="empty">Aucune opération à afficher.</div>'
}
function breakdown(t){
 const g=[...t.groups].filter(x=>x[1]).sort((a,b)=>b[1]-a[1])
 const parts=g.length>5?[...g.slice(0,4),['Autres postes',g.slice(4).reduce((a,c)=>a+c[1],0)]]:g
 let pos=0
 const gradient=parts.map(([k,v],i)=>{let from=pos;pos+=100*v/t.expense;return colors[i]+' '+from+'% '+(pos-.45)+'%, white '+(pos-.45)+'% '+pos+'%'}).join(',')
 return `<section class="card"><div class="pair"><h2>Répartition des dépenses</h2>${icon('ChartPie',21)}</div><div class="ring" style="background:${gradient?'conic-gradient('+gradient+')':'#e0eae7'}"><div><small>Total du mois</small><b>${money(t.expense)}</b></div></div>${parts.map(([k,v],i)=>`<button class="legend" data-do="group:${categories().indexOf(k)}"><i style="background:${colors[i]}"></i><span class="grow">${esc(k)}</span><b>${money(v)}</b></button>`).join('')||'<p class="small">Les dépenses apparaîtront ici.</p>'}</section>`
}
function goal(g,i){
 let pct=Math.min(100,Math.round(100*g.saved/g.cost))
 return `<button class="line" data-do="goal:${i}"><span class="badge">${icon(/voiture|auto/i.test(g.name)?'Car':'Target',22)}</span><span class="grow"><b>${esc(g.name)}</b><small>${g.start?label(g.start)+" → ":"Objectif · "}${label(g.due)}</small></span>${icon('Pencil',16)}</button><div class="track"><div style="width:${pct}%"></div></div><div class="pair small"><span>${money(g.saved)} sur ${money(g.cost)}</span><b class="pos">${pct} %</b></div>`
}
function overview(t){
 let g=data.goals.length,p=project(data,m),bills=rows.filter(e=>e.kind==='expense'&&e.actual==null)
 return `<div class="grid"><div class="stack"><section class="hero">${scene}<small>Reste prévisionnel du mois</small><div class="amount">${money(t.balance)}</div><div class="row">${[['Revenus',t.income,'ArrowDownLeft'],['Dépenses',t.expense,'ArrowUpRight']].map(([n,v,k],i)=>`<div class="row"><span class="dot ${i?'out':''}">${icon(k)}</span><div><small>${n}</small><b>${money(v)}</b></div></div>`).join('')}</div>${t.balance>0?btn('allocate','Affecter le reste','ArrowRight','useRest'):''}</section>
 <section class="card"><div class="pair"><h2>À venir · ${bills.length}</h2>${btn('page:1','Voir le journal','ArrowRight','link')}</div><small>${trial?'Les paiements réels sont protégés.':'Cochez pour passer du prévu au réel.'}</small><div class="list upcoming">${bills.length?list(bills):'<div class="empty">Aucune dépense en attente.</div>'}</div>${rows.some(e=>e.actual!=null&&e.kind==='expense')?`<details><summary>Déjà prélevé · ${money(rows.filter(e=>e.actual!=null&&e.kind==='expense').reduce((s,e)=>s+e.actual,0))}</summary>${list(rows.filter(e=>e.actual!=null&&e.kind==='expense'))}</details>`:''}</section></div>
 <div class="stack">${miniTools()}${insights(t)}
 ${g?`<section class="card"><div class="pair"><h2>Projets</h2>${btn('page:3','Voir les projets','','link')}</div>${verdictBox(p.verdict,true)}</section>`:''}
 ${expert&&t.expense?breakdown(t):''}</div></div>`
}

function filtered(){
 return list(rows.filter(e=>(!cat||cat===e.cat)&&(!kind||kind===e.kind)&&[e.name,e.cat,e.account].join(' ').toLowerCase().includes(search.toLowerCase())))
}
function journal(t){
 return `<section class="card"><div class="pair"><h2>Opérations du mois</h2><b>${money(t.balance)}</b></div><p class="small">Solde prévu · ${money(t.expected)} &nbsp; / &nbsp; Réalisé · ${money(t.paid)} &nbsp; / &nbsp; Reste estimé · ${money(t.balance)}</p>
 <div class="row journalTools">${btn('carry','Reporter le mois','ArrowRight','soft')}${btn('allocate','Affecter le reste','','soft')}</div>
 <div class="filters"><input type="search" aria-label="Recherche" id="search" placeholder="Rechercher une facture…" value="${esc(search)}"><select id="kind" aria-label="Type"><option value="">Tous les types</option>${typeOptions(kind)}</select><select id="cat" aria-label="Catégorie"><option value="">Toutes les catégories</option>${options(categories(),cat)}</select></div>
 <div id="results">${filtered()}</div></section>`
}
function forecast(){
 const series=Array.from({length:12},(_,i)=>{let date=shift(m,i);return {...totals(data,date),date}})
 const top=Math.max(1,...series.map(t=>Math.abs(t.balance)))
 return `<section class="card"><div class="pair"><h2>Reste prévu sur 12 mois</h2><span class="tag">Projection</span></div>
 <p class="small">Chaque mois reprend les opérations récurrentes et les changements programmés. Sélectionnez un mois pour le modifier.</p>
 <div class="plot">${series.map(t=>`<button title="${label(t.date)} • ${money(t.balance)}" data-do="open:${t.date}"><span class="${t.balance<0?'loss':''}" style="height:${2+85*Math.abs(t.balance)/top}%"></span>${label(t.date).slice(0,3)}</button>`).join('')}</div>
 <div class="table"><table><thead><tr><th>Mois</th><th>Revenus</th><th>Dépenses</th><th>Reste</th><th>Après réserve</th></tr></thead><tbody>${series.map(t=>`<tr><td>${btn('open:'+t.date,label(t.date),'','link')}</td><td>${money(t.income)}</td><td>${money(t.expense)}</td><td class="${t.balance<0?'neg':'pos'}"><b>${money(t.balance)}</b></td><td>${money(t.balance-reserveAt(data,t.date))}</td></tr>`).join('')}</tbody></table></div></section>`
}
function verdictBox(v,brief=false){
 const w=v.worst
 const caveat=w?.estimated?'Estimation au rythme moyen des mois renseignés.':v.note
 return `<div class="verdict ${v.status}"><strong>${v.title}</strong><p>${v.text}</p>
 ${caveat&&v.status!=='check'?`<small>${caveat}</small>`:''}
 ${!brief&&w?`<details><summary>Comment MAP calcule ce résultat</summary>
 <p>Échéance analysée · ${label(w.date)} — ${esc(w.names.join(', '))}</p>
 <p>À financer d’ici là, épargne acquise déduite · <b>${money(w.due)}</b><br>Marge cumulée après dépenses et réserve · <b>${money(w.funds)}</b></p>
 <small>Calcul à partir de ${label(m).toLowerCase()}, sans solde bancaire initial ni baisse de dépenses supposée. Les projets se partagent la même marge. ${v.past?'Les échéances passées sont reportées au mois sélectionné.':''}
 ${w.estimated?'Après le dernier revenu saisi, MAP prolonge la marge moyenne de '+money(v.average)+' par mois et tient compte des charges plus élevées déjà prévues.':''}
 ${v.note||''}</small></details>`:''}</div>`
}
function projects(){
 const p=project(data,m),active=data.goals.some(g=>g.saved<g.cost)
 const sorted=data.goals.map((g,i)=>({g,i})).sort((a,b)=>Number(a.g.saved>=a.g.cost)-Number(b.g.saved>=b.g.cost)||a.g.due.localeCompare(b.g.due))
 return `<div class="grid"><section class="card"><div class="pair"><h2>Faisabilité</h2>${btn('reserve','Réserve','Settings2','soft')}</div>
 ${data.goals.length?verdictBox(p.verdict):'<p>Ajoutez un objectif pour voir si votre budget le permet.</p>'}
 ${active?`<p>Ce mois-ci, après réserve de ${money(reserveAt(data,m))} · <b>${money(p.plan[0].available)}</b></p>
 ${p.verdict.status==='bad'?'<p>Essayez un montant plus bas ou une échéance plus lointaine en ouvrant le projet.</p>':''}
 <details><summary>Calendrier d’épargne</summary>
 <small>Rythme régulier indicatif. Ce tableau utilise uniquement les montants saisis, sans prolonger les revenus manquants.</small>
 <div class="table schedule"><table><tr><th>Mois</th><th>Marge</th><th>Cible</th></tr>${p.plan.map(x=>`<tr><td>${label(x.date)}</td><td>${x.income?money(x.available):'À vérifier'}</td><td>${money(x.target)}</td></tr>`).join('')}</table></div></details>
 ${p.cuts.size?`<details><summary>Simuler des économies</summary><p>Pour suivre le rythme régulier, voici les baisses cumulées simulées sur la période, limitées à 25 % des dépenses ajustables non payées. Elles ne modifient ni le journal ni le verdict.</p>${[...p.cuts].map(([n,v])=>`<div class="pair sp"><span>${esc(n)}</span><b>− ${money(v)}</b></div>`).join('')}</details>`:''}`:''}
 </section><section class="card"><h2>Mes objectifs</h2>${sorted.map(({g,i})=>goal(g,i)).join('')||'<p class="small">Exemple · acheter une voiture.</p>'}</section></div>`
}
function historyView(){
 return `<section class="card"><h2>Historique des modifications</h2><p class="small">Toutes les modifications de ce budget sur cet appareil, de la plus récente à la plus ancienne.</p>${data.log.map(h=>`<div class="line"><span class="badge">${icon('History')}</span><div class="grow">${esc(h.text)}<small>${esc(new Date(h.date).toLocaleString('fr-FR'))}</small></div></div>`).join('')||'<div class="empty">Chaque ajout ou correction sera consigné ici.</div>'}</section>`
}
function render(){
 const t=totals(data,m)
 rows=t.rows.sort((a,b)=>(a.day||32)-(b.day||32))
 $('header').innerHTML=`<div class="bar"><div class="row">${btn('menu','','Menu','soft','Menu')}<div class="brand"><img src="icon-192.png" alt=""><strong>MAP<small>by Buntu</small></strong></div></div><nav>${navBar()}</nav><div class="row">${trial?'':btn('docs','<span>Documents</span>','FileText','soft','Documents')}${trial?'':btn('settings','','Settings2','soft','Données et réglages')}</div></div>`
 $('main').innerHTML=`${modeStrip(t)}<div class="pair title"><h1>${page===6?sectionName(section):pages[page]}</h1><div class="tools">${datebar()}${page<4||page===5?btn(page===3?'goal':'add',page===3?'Projet':'Ajouter','Plus','primary'):''}</div></div>${blank&&!trial?`<div class="pair tip" style="margin-bottom:18px"><span><b>Version vide</b> · Essai temporaire</span>${btn('docs','Importer','Upload','soft')}</div>`:''}${data.demo?`<div class="pair tip" style="margin-bottom:18px"><span>Données fictives${readError?' • Stockage indisponible':''}</span>${btn('settings','Importer ou démarrer','ArrowRight','link')}</div>`:''}${[overview,journal,forecast,projects,historyView,budgetTable,specialist,simulations,analysisView][page](t)}`
 $('#month').onchange=e=>goMonth(e.target.value)
 $('#month').onclick=e=>{try{e.target.showPicker()}catch{}}
 if(page===1){
 $('#search').oninput=e=>{search=e.target.value;$('#results').innerHTML=filtered()}
 $('#kind').onchange=e=>{kind=e.target.value;$('#results').innerHTML=filtered()}
 $('#cat').onchange=e=>{cat=e.target.value;$('#results').innerHTML=filtered()}
 }
}
function goMonth(date){if(monthOK(date)){m=date;render()}}
function go(n){page=n;cat=kind=search='';window.scrollTo(0,0);render()}
function modal(title,html,save,extra='',action='Enregistrer'){
 dialog.oninput=null;dialog.scrollTop=0;dialog.className=''
 dialog.innerHTML=`<div class="pair"><h2>${title}</h2>${btn('close','','X','','Fermer')}</div>${save?`<form><div class="fields">${html}</div><div class="actions">${extra}<button class="primary">${action}</button></div></form>`:html}`
 if(save)(dialog.querySelector?.('form')||$('form')).onsubmit=e=>{e.preventDefault();save(Object.fromEntries(new FormData(e.target)))}
 dialog.addEventListener?.('invalid',openInvalid,true)
 if(trial&&dialog.querySelector){
  const titleNode=dialog.querySelector('h2')
  titleNode?.insertAdjacentHTML('beforeend','<small class="trialLabel">Simulation</small>')
 }
 if(!dialog.open)dialog.showModal()
}
const field=(key,title,val='',attr='',cls='')=>`<label class="${cls}">${title}<input name="${key}" value="${esc(val)}" ${attr}></label>`
const amount=(k,title,val,required=true)=>field(k,title+' (€)',val==null?'':val/100,'inputmode="decimal" pattern="[0-9]{1,9}([,.][0-9]{1,2})?" '+(required?'required':''))
const select=(key,title,opts,cls='')=>`<label class="${cls}">${title}<select name="${key}">${opts}</select></label>`
const opt=(k,l,v)=>`<option value="${k}" ${k===v?'selected':''}>${l}</option>`
const typeOptions=val=>Object.entries(types).map(([k,l])=>opt(k,l,val)).join('')
function edit(e){
 let readParts
 const original=e&&data.entries.findLast(t=>t.id===e.id&&!t.single&&t.start<=m&&(!t.end||t.end>=m))
 const base=original||e,one=!base||base.end===base.start
 const pick=one?'one':'future'
 const scope=select('scope','Appliquer la modification',opt('one','Ce mois uniquement',e?'one':'future')+opt('future','Ce mois et les suivants',e?'one':'future'),'full')
 modal((e?'Modifier':'Ajouter')+' · '+label(m),`
 ${field('name','Libellé',e?.name,'required maxlength="90" placeholder="Ex. Assurance auto"','full')}
 ${select('kind','Type',typeOptions(e?.kind||kind||'expense'))}
 ${field('cat','Catégorie',e?.cat||cat,'required maxlength="70" list="cats" placeholder="Choisir ou saisir"')}<datalist id="cats">${options(categories())}</datalist>
 ${amount('plan','Prévu',e?.plan)}${trial?'<input type="hidden" name="actual" value=""><small>Simulation uniquement · aucun paiement réel</small>':amount('actual','Réel ce mois',e?.actual,false)}
 ${e?.composed?'':splitMarkup('Subdiviser le montant (facultatif)')}
 <small class="full">Le réel remplace le prévu pour ce mois seul. Un zéro annule la somme. Les détails inclus et virements internes sont hors total.</small>
 ${scope}<div class="fields full" id="cycle">${select('step','Fréquence',[1,2,3,6,12].map(i=>opt(i,i===1?'Mensuelle':'Tous les '+i+' mois',base?.step||1)).join(''))}
 ${field('end','Fin incluse',one?'':base.end,'type="month" min="'+m+'" max="2199-12"')}</div>
 ${field('day','Jour du paiement',e?.day||'','type="number" min="1" max="31"')}${field('account','Compte ou carte',e?.account,'maxlength="65"')}
 <label class="box full"><input type="checkbox" name="flex" ${e?.flex?'checked':''}>Dépense ajustable pour mes projets</label>
 ${field('note','Note',e?.note,'maxlength="180"','full')}`,x=>{
 if(!x.name.trim()||!x.cat.trim())return alert('Indiquez le libellé et la catégorie.')
 const parts=readParts?.()||[]
 if(parts.some(p=>!p.name))return alert('Indiquez le nom des subdivisions.')
 const entry={parts,...(e?{prepay:e.prepay,autoLoan:e.autoLoan,meal:e.meal,allocation:e.allocation,docId:e.docId}:{}),id:e?.id||uid(),name:x.name.trim(),cat:x.cat.trim(),account:x.account,note:x.note,kind:x.kind,flex:!!x.flex,day:+x.day,plan:e?.composed?rawItems(data,m).find(a=>a.id===e.id).plan:cents(x.plan),actual:x.actual===''?null:cents(x.actual),step:x.scope==='one'?1:+x.step,start:m,end:x.scope==='one'?m:x.end||null}
 change((e?'Modification':'Ajout')+' · '+label(m)+' · '+entry.name+' · '+(e?money(e.value)+' → ':'')+money(entry.actual??entry.plan)+(x.scope==='future'?' · série':''),d=>revise(d,e,entry,m,x.scope))
 },e?btn('remove:'+rows.indexOf(e),'Retirer','Trash2','danger'):'')
 const form=$('form')
 if(!e?.composed)readParts=wireSplit(e?.parts||[],(parts,total)=>{
  form.elements.plan.readOnly=!!parts.length
  if(parts.length)form.elements.plan.value=Number.isSafeInteger(total)?euros(total):''
 })
 if(e?.autoLoan||e?.prepay){form.elements.scope.value='one';form.elements.scope.options[1].disabled=true}
 if(e?.composed){
  form.elements.plan.readOnly=true
  form.elements.scope.value='one'
  form.elements.scope.options[1].disabled=true
 }
 const sync=()=>{let single=form.elements.scope.value==='one';$('#cycle').style.display=single?'none':'grid';form.elements.end.disabled=single}
 form.elements.scope.onchange=sync;sync()
}

function goalEdit(g){
 function evaluate(f){
  const x=Object.fromEntries(new FormData(f))
  if(!monthOK(x.start)||x.start>x.due||!monthOK(x.due)||!cents(x.cost)||!Number.isFinite(cents(x.saved))||!f.checkValidity())return null
  const updated={id:g?.id||uid(),name:x.name.trim(),cost:cents(x.cost),saved:cents(x.saved),start:x.start,due:x.due}
  const goals=g?data.goals.map(a=>a.id===g.id?updated:a):[...data.goals,updated]
  const verdict=project({...data,goals},m).verdict
  return {updated,goals,verdict}
 }
 modal(g?'Actualiser le projet':'Nouveau projet',field('name','Projet',g?.name,'required maxlength="75" placeholder="Ex. Nouvelle voiture"','full')+amount('cost','Objectif',g?.cost)+amount('saved','Déjà épargné',g?.saved||0)+field('start','Début d’épargne',g?.start||m,'type="month" required')+field('due','Dernière épargne',g?.due||shift(m,11),'type="month" required min="1900-01" max="2199-12"')+'<div class="full" role="status" id="feasible"></div>',()=>{
  const result=evaluate(f)
  if(!result?.updated.name)return alert('Indiquez un coût positif et une fin égale ou postérieure au début.')
  const {updated,goals,verdict}=result
  if(verdict.status==='bad'&&!confirm(verdict.title+'. '+verdict.text+' Conserver cet objectif malgré tout ?'))return
  change('Projet · '+updated.name+' · '+money(updated.saved)+' sur '+money(updated.cost),d=>{d.goals=goals})
 },g?btn('delgoal:'+data.goals.indexOf(g),'Retirer','Trash2','danger'):'')
 const f=$('form')
 function refresh(){
  const result=evaluate(f)
  $('#feasible').innerHTML=result?verdictBox(result.verdict,true):'<small>Renseignez le projet, le montant et la date pour tester votre budget.</small>'
 }
 if(f.querySelector){f.oninput=refresh;refresh()}
}
function settings(){
 modal('Mes données',`${blank?'':btn('lock','Verrouiller','','soft')}<p>${blank?'Essai temporaire. Tout sera effacé en quittant ou en rechargeant cette page.':'Budget personnel chiffré dans ce navigateur.'} Les changements restent sur cet appareil. Sauvegardez-le avant de changer d’appareil ou de supprimer les données du site.</p>
 <div class="stack sp">${btn('docs','Importer des documents','FileText','soft')}${btn('import','Importer un budget JSON','Upload','primary')}${btn('export','Sauvegarder en JSON','Download','soft')}${btn('reset','Réinitialiser les opérations et projets','Plus','soft')}${undo?btn('undo','Annuler le dernier changement','History','soft'):''}</div>
 <input id="upload" hidden type="file" accept=".json,application/json">
 <p class="small">Les documents sont exclus de la sauvegarde. Le fichier de sauvegarde contient vos informations en clair. Conservez-le en lieu sûr. Aucune synchronisation bancaire.</p>
 <details><summary>Installer sur mon appareil</summary><p>Ouvrez le site en HTTPS. Sur iPhone, utilisez Partager puis Sur l’écran d’accueil dans Safari. Sur ordinateur ou Android, utilisez Installer dans le menu du navigateur si proposé.</p></details>`)
 $('#upload').onchange=async e=>{
 const file=e.target.files[0];if(!file)return
 try{
 const incoming=validate(JSON.parse(await file.text()))
 if((data.log.length||!data.demo&&data.entries.length)&&!confirm('Remplacer le budget local par ce fichier ? Exportez une sauvegarde au préalable.'))return
 replaceData(incoming)
 }catch{alert('Fichier invalide. Choisissez une sauvegarde JSON de MAP.')}
 }
}
async function replaceData(incoming){
 try{await persist(incoming)}catch{return alert('Stockage indisponible.')}
 undo=data;data=incoming;m=data.month;readError=false;dialog.close();go(0)
}
document.addEventListener('click',e=>{
 const button=e.target.closest('[data-do]');if(!button)return
 const [action,i]=button.dataset.do.split(':'),entry=rows[i]
 if(saving&&action!=='close')return
 if(trial&&['tick','docs','invite','import','export','reset','undo','settings','join'].includes(action))return alert('Quittez la simulation pour utiliser cette fonction sur votre budget.')
 if(trial&&['edit','manual','remove','editCost'].includes(action)&&entry?.actual!=null)return alert('Cette opération est déjà réelle. Elle reste protégée.')
 switch(action){
 case 'mode':
  expert=i==='1'
  try{localStorage.setItem('map-view',expert?'expert':'simple')}catch{}
  if(blank||vaultKey){if(!expert&&[8,2,4].includes(page))page=0;render()}
  menu();break
 case 'section':openSection(+i);break
 case 'sectionAdd':addToSection();break
 case 'newTrial':nameTrial();break
 case 'cloneTrial':nameTrial(true);break
 case 'exitTrial':exitTrial();break
 case 'resumeTrial':startTrial(ledger(),ledger().scenarios[+i]);break
 case 'applyTrial':confirmTrial(+i);break
 case 'removeTrial':removeTrial(+i).catch(e=>alert(e.message));break
 case 'close':dialog.close();break
 case 'exitCopy':location.replace(location.pathname);break
 case 'join':join();break
 case 'invite':invite();break
 case 'basket':basket();break
 case 'tickets':ticketBook();break
 case 'editCost':edit(entry);break
 case 'refresh':refreshMap();break
 case 'menu':menu();break
 case 'docs':papers();break
 case 'blank':switchMode(true);break
 case 'private':switchMode(false);break
 case 'lock':location.reload();break
 case 'settings':settings();break
 case 'prev':goMonth(shift(m,-1));break
 case 'next':goMonth(shift(m,1));break
 case 'page':dialog.close();go(+i);break
 case 'open':goMonth(i);go(1);break
 case 'group':go(1);cat=categories()[+i]||'';kind='expense';render();break
 case 'add':edit();break
 case 'edit':if(entry.kind==='income'&&/carte.*d[eé]jeuner/i.test(entry.name))lunch();else if(isCard(entry))compose(entry);else if(entry.included)compose(rows.find(e=>e.composed));else if(entry.cat==='Courses'&&entry.kind==='expense')basket(entry);else edit(entry);break
 case 'manual':edit(entry);break
 case 'tick':point(entry,button);break
 case 'chat':chat();break
 case 'opening':opening();break
 case 'loans':loansPage();break
 case 'loan':loanForm(i==null?-1:+i);break
 case 'lunch':lunch();break
 case 'allocate':allocate();break
 case 'carry':reportMonth(false);break
 case 'carryCard':reportMonth(true);break
 case 'amex':compose(rows.find(isCard)||{id:uid(),kind:'expense',cat:'Carte à débit différé',name:'American Express',plan:0,newCard:true});break
 case 'remove':
 modal('Retirer cette opération',select('scope',esc(entry.name),'<option value="one">Ce mois uniquement</option><option value="future">Arrêter la série à partir de ce mois</option>','full'),x=>{
 change('Retrait · '+entry.name+' · '+label(m)+' · '+money(entry.value),d=>{
 if(x.scope==='future')d.entries=d.entries.filter(t=>t.id!==entry.id||t.start<m||t.actual!=null&&t.start>m)
 if(x.scope==='future'){
  for(const t of d.entries)if(t.id===entry.id&&t.start<m&&(!t.end||t.end>=m))t.end=shift(m,-1)
 }else d.entries.push({...entry,start:m,step:1,end:m,actual:null,deleted:true,single:true})
 })
 },'','Confirmer le retrait');break
 case 'goal':goalEdit(data.goals[i]);break
 case 'delgoal':if(confirm('Retirer cet objectif ?'))change('Retrait du projet · '+data.goals[i].name,d=>d.goals.splice(+i,1));break
 case 'reserve':safety();break
 case 'reset':if(confirm('Démarrer un nouveau budget ? Le budget local sera remplacé.'))replaceData(fresh());break
 case 'import':$('#upload').click();break
 case 'export':{
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify({...data,month:m},null,2)],{type:'application/json'}));a.download='MAP-'+m+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);break
 }
 case 'undo':if(undo&&confirm('Restaurer la version précédente ?')){replaceData(undo);undo=null}break
 }
})
window.addEventListener('storage',e=>{if(!blank&&(e.key===key||e.key===null))location.reload()})
if('serviceWorker' in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>toast('Mode hors connexion indisponible'))
let vaultKey=null,previous=null
async function persist(db){
 if(blank){validate(db);return}
 const encrypted=await seal(vaultKey,validate(db))
 if(localStorage.getItem(key)!==previous)throw Error('Budget modifié ailleurs')
 localStorage.setItem(key,encrypted)
 if(localStorage.getItem(key)!==encrypted)throw Error('Écriture non confirmée. Vérifiez le stockage de cet appareil.')
 previous=encrypted
}
function lockScreen(){
 $('header').innerHTML=`<div class="bar"><div class="row">${btn('menu','','Menu','soft','Menu')}<div class="brand"><img src="icon-192.png" alt=""><strong>MAP<small>by Buntu</small></strong></div></div>${btn('blank','Version vide','LayoutDashboard','soft')}</div>`
 $('main').innerHTML=`<section class="card" style="max-width:440px;margin:9vh auto"><h1>Mon budget privé</h1><p class="small">V14 · Vues Simple et Expert · Simulations</p><p>Maîtriser · Anticiper · Planifier</p><p class="small">Choisissez votre fichier de clé ou collez son contenu. La clé reste sur votre appareil.</p>
 <form class="stack"><label class="soft" style="padding:14px;border-radius:12px;cursor:pointer;text-align:center">Choisir mon fichier de clé<input id="keyfile" hidden type="file" accept=".txt,text/plain"></label>
 <label>Clé personnelle<input type="password" id="pass" autocomplete="off" required style="width:100%"></label>
 <button class="primary">Ouvrir mon budget</button>
 <span id="error" class="neg" role="alert"></span></form><hr>${btn('join','Ouvrir une invitation','ArrowLeftRight','soft')}</section>`
 const form=$('form'),pass=$('#pass')
 $('#keyfile').onchange=async e=>{
  const file=e.target.files[0];if(!file)return
  try{pass.value=(await file.text()).trim();form.requestSubmit()}catch{$('#error').textContent='Fichier illisible.'}
 }
 form.onsubmit=async e=>{
  e.preventDefault()
  const msg=$('#error')
  if(!crypto.subtle){msg.textContent='Ouvrez MAP sur une connexion HTTPS.';return}
  msg.textContent='Ouverture…'
  try{
   const k=await openKey(pass.value)
   previous=localStorage.getItem(key)
   let encrypted=previous
   if(encrypted===null){
    const res=await fetch('./budget.enc')
    if(!res.ok)throw Error()
    encrypted=await res.text()
   }
   const db=await unseal(k,encrypted)
   if(previous!==null&&!db.receipts&&db.entries.some(x=>x.id==='ligne-17'&&x.cat==='Courses')){
    try{
     const initial=await unseal(k,await (await fetch('./budget.enc')).text())
     if(initial.receipts)db.receipts=initial.receipts
    }catch{toast('Tickets indisponibles. Réessayez en ligne.')}
   }
   vaultKey=k;data=db;m=db.month;pass.value='';render()
  }catch{msg.textContent='Ouverture impossible. Vérifiez la clé, la connexion et le stockage local.'}
 }
}
const temporary=new Map()
function switchMode(empty){
 if(empty===blank)return dialog.close()
 if(blank&&(data.openings||data.cards||temporary.size||data.entries.length||data.goals.length||data.log.length)&&!confirm('Quitter la version vide et effacer cet essai, documents compris ?'))return
 location.replace(location.pathname+(empty?'?vide':''))
}
const kinds=['Fiche de paie','Ticket de caisse','Relevé bancaire','Facture','Autre document']
const formats={pdf:'application/pdf',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',heic:'image/heic',heif:'image/heif',csv:'text/plain',txt:'text/plain',tsv:'text/plain',bmp:'image/bmp',avif:'image/avif'}
async function protect(bytes){
 if(blank)return bytes
 const iv=crypto.getRandomValues(new Uint8Array(12))
 return {iv,body:await crypto.subtle.encrypt({name:'AES-GCM',iv},vaultKey,bytes)}
}
async function recover(box){
 return blank?box:crypto.subtle.decrypt({name:'AES-GCM',iv:box.iv},vaultKey,box.body)
}
function storePaper(action,id,value){
 if(blank){
  if(action==='put')temporary.set(id,value)
  if(action==='delete')temporary.delete(id)
  return action==='getAllKeys'?[...temporary.keys()]:temporary.get(id)
 }
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open('clair-pieces-v1',1)
  req.onupgradeneeded=()=>req.result.createObjectStore('files')
  req.onerror=()=>reject(req.error)
  req.onsuccess=()=>{
   const db=req.result
   try{
    const tx=db.transaction('files',action.startsWith('get')?'readonly':'readwrite'),os=tx.objectStore('files')
    const r=action==='put'?os.put(value,id):action==='getAllKeys'?os.getAllKeys():os[action](id)
    tx.oncomplete=()=>resolve(r.result)
    tx.onabort=()=>reject(tx.error)
   }catch(err){reject(err)}finally{db.close()}
  }
 })
}
async function addPaper(f,type,month){
 const ext=f.name.split('.').pop().toLowerCase()
 if(!Object.hasOwn(formats,ext)||!f.size||f.size>20*1024*1024)throw Error('format ou taille')
 const meta={name:f.name,type,month,ext,time:Date.now()}
 const info=await protect(new TextEncoder().encode(JSON.stringify(meta)))
 const file=await protect(await f.arrayBuffer())
 const id=uid()
 await storePaper('put',id,{info,file})
 return {...meta,id}
}
function papers(){
 modal('Mes documents',`<p class="small">${blank?'Essai sans clé. Utilisez des fichiers fictifs. Tout disparaît au rechargement.':'Documents chiffrés dans ce navigateur uniquement. Gardez les originaux, ils ne figurent pas dans la sauvegarde JSON.'}</p>
 <div class="fields sp">${select('doctype','Document',options(['Automatique',...kinds],'Automatique'))}${field('period','Mois',m,'type="month" min="1900-01" max="2199-12" required')}</div>
 <label class="pick">${icon('Upload',26)}Choisir des fichiers
 <small>Photo, PDF, CSV ou texte · 20 Mo par fichier</small>
 <input id="papers" type="file" multiple accept=".pdf,.jpg,.jpeg,.png,.webp,.heic,.heif,.avif,.bmp,.txt,.csv,.tsv"></label>
 <div id="selection"></div><button id="submitDocs" class="primary" type="button" disabled>Importer et extraire</button><p class="small">Lecture sur cet appareil. Vérifiez les résultats avant de les intégrer au budget.</p>
 <p role="status" id="feedback"></p><div id="library"></div>`)
 const input=$('#papers'),feedback=$('#feedback'),list=$('#library'),period=$('[name=period]'),category=$('[name=doctype]')
 async function refresh(){
  const entries=[]
  try{
   for(const id of await storePaper('getAllKeys')){
    const box=await storePaper('get',id)
    if(!box)continue
    const meta=JSON.parse(new TextDecoder().decode(await recover(box.info)))
    entries.push({...meta,id})
   }
  }catch{list.textContent='Lecture impossible. Vérifiez le stockage du navigateur.';return}
  entries.sort((a,b)=>b.time-a.time)
  list.innerHTML=entries.length?'':'<div class="empty">Aucun document importé.</div>'
  for(const item of entries){
   const el=document.createElement('section')
   el.className='paper'
   el.innerHTML=`<b>${esc(item.name)}</b><br><small>${esc(item.type)} · ${esc(label(item.month))}</small>
   <div class="row"><button class="soft">Consulter</button><button class="soft">Extraire</button><button class="danger">Supprimer</button></div>`
   const [view,record,remove]=el.querySelectorAll('button')
   view.onclick=async()=>{
    try{
     const box=await storePaper('get',item.id)
     const blob=new Blob([await recover(box.file)],{type:formats[item.ext]})
     const url=URL.createObjectURL(blob)
     const pane=document.createElement('div')
     pane.innerHTML=`<p><a download="${esc(item.name)}" href="${url}">Télécharger l’original</a></p>`
     if(formats[item.ext]==='text/plain'){
      const pre=document.createElement('pre')
      pre.style='overflow:auto;max-height:40vh'
      pre.textContent=await blob.slice(0,50000).text()
      pane.append(pre)
     }else if(item.ext==='pdf')pane.innerHTML+=`<iframe title="Document PDF" style="width:100%;height:44vh;border:0" src="${url}"></iframe>`
     else pane.innerHTML+=`<img style="max-width:100%" alt="Aperçu du document" src="${url}">`
     view.disabled=true
     el.append(pane)
     dialog.addEventListener('close',()=>URL.revokeObjectURL(url),{once:true})
    }catch{feedback.textContent='Impossible de lire ce document.'}
   }
   const integrated=data.receipts?.some(t=>t.docId===item.id)||data.entries.some(e=>e.docId===item.id)
   if(integrated){record.disabled=true;record.textContent='Intégré'}
   else record.onclick=()=>readQueue([item])
   remove.onclick=async()=>{
    if(!confirm('Supprimer la copie de « '+item.name+' » de MAP ?'))return
    try{await storePaper('delete',item.id);await refresh()}catch{feedback.textContent='Suppression impossible.'}
   }
   list.append(el)
  }
 }

 const submit=$('#submitDocs'),selection=$('#selection')
 input.onchange=()=>{
  submit.disabled=!input.files.length
  selection.textContent=Array.from(input.files,f=>f.name).join(' · ')
  feedback.textContent=input.files.length?'Choisissez le type ou laissez MAP le détecter.':''
 }
 submit.onclick=async()=>{
  if(!monthOK(period.value)){feedback.textContent='Choisissez un mois valide.';return}
  const files=[...input.files],failed=[],month=period.value,type=category.value,queue=[]
  submit.disabled=true;input.disabled=true;input.parentElement.classList.add('busy')
  feedback.textContent='Enregistrement local…'
  for(const file of files){
   try{queue.push(await addPaper(file,type,month))}catch{failed.push(file.name)}
  }
  if(!submit.isConnected)return
  selection.textContent='';input.disabled=false;input.value='';input.parentElement.classList.remove('busy')
  if(failed.length)alert('Format, taille ou stockage à vérifier pour '+failed.join(', '))
  if(queue.length)readQueue(queue)
  else feedback.textContent='Aucun fichier enregistré.'
 }
 refresh()
}
async function readQueue(queue){
 const item=queue.shift()
 modal('Lecture du document',`<p>${esc(item.name)}</p><p id="reading" role="status">Préparation…</p><p class="small">${queue.length?queue.length+' autre(s) document(s) en attente. ':''}Les originaux sont enregistrés. Vous pourrez reprendre leur lecture dans Documents.</p>${btn('docs','Retour aux documents','','soft')}`)
 const status=$('#reading'),alive=()=>dialog.open&&status.isConnected
 const done=(saved=false)=>{
  if(queue.length){readQueue(queue);return true}
  if(!saved)papers()
  return false
 }
 let timeout
 try{
  const box=await storePaper('get',item.id)
  const file=new File([await recover(box.file)],item.name,{type:formats[item.ext]})
  const text=await Promise.race([documentText(file,msg=>status.textContent=msg,alive),new Promise((_,fail)=>timeout=setTimeout(()=>fail(Error()),180000))])
  if(!alive())return
  reviewDocument(item,text,done)
 }catch{
  if(!alive())return
  modal('Lecture impossible',`<p>${esc(item.name)} reste dans Documents. Vérifiez la connexion, la lisibilité et la protection éventuelle du PDF.</p><div class="actions"><button id="manualDoc">Saisir les lignes</button><button class="primary" id="nextDoc">${queue.length?'Suivant':'Mes documents'}</button></div>`)
  $('#manualDoc').onclick=()=>reviewDocument(item,'',done)
  $('#nextDoc').onclick=()=>done()
 }finally{clearTimeout(timeout)}
}

window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})

function monthLine(e,changes){
 const {value,pointOnly,...base}=e
 return {...base,start:m,end:m,step:1,single:true,...changes}
}
let pointing=false
async function point(e,button){
 if(pointing||!e)return
 if(e.actual!=null&&e.actual!==e.plan&&!confirm('Retirer le montant réel de '+money(e.actual)+' et revenir au prévu ?'))return
 pointing=true
 button.disabled=true
 const original=rawItems(data,m).find(a=>a.id===e.id)
 const actual=e.actual==null?e.plan:null
 try{
  await change((actual==null?'Pointage annulé':'Pointé')+' · '+e.name+' · '+money(e.value)+' · '+label(m),d=>{
   d.entries=d.entries.filter(t=>!(t.pointOnly&&t.id===e.id&&t.start===m))
   d.entries.push(monthLine(original,{actual,pointOnly:true}))
  })
 }finally{pointing=false;button.disabled=false}
}
function compose(card){
 const all=rawItems(data,m)
 const chosen=new Set(card.composed?data.cards[m].ids:[])
 let extras
 const weight=e=>chosen.has(e.id)?0:e.kind==='detail'||/abonn|logiciel|stream|train|cloud/i.test(e.cat+' '+e.name)?1:2
 const choices=all.filter(e=>!isCard(e)&&(e.kind==='detail'||e.kind==='expense'&&e.actual==null&&!e.prepay&&!e.autoLoan&&!e.allocation)).sort((a,b)=>weight(a)-weight(b))
 const index=rows.indexOf(card)
 const line=(e,i)=>`<div class="choice"><label class="box"><input type="checkbox" name="use${i}" ${chosen.has(e.id)?'checked':''}><span>${esc(e.name)}<small>${e.kind==='detail'?'Détail':'Dépense séparée si décochée'}</small></span></label><input aria-label="Montant en euros de ${esc(e.name)}" name="price${i}" inputmode="decimal" value="${e.value/100}" ${e.actual!=null?'readonly':''}></div>`
 modal('American Express',`<div class="full amexPanel">
 <div class="tip"><div class="pair"><b>${label(m)}</b><strong id="sum"></strong></div><small>Prévu actuel · ${money(card.plan)}${card.actual!=null?' · Déjà prélevé '+money(card.actual):''}</small></div>
 <p>Cochez les achats de ce relevé. Ils seront comptés une seule fois dans le prélèvement Amex. Les montants modifiés restent propres à ce mois.</p>
 <input id="findBill" type="search" placeholder="Rechercher un abonnement, un train…" aria-label="Filtrer les dépenses">
 <div class="choices">${choices.map(line).join('')}</div>
 ${splitMarkup('Ajouter des achats à ce relevé')}
 ${!trial&&card.actual!=null?'<label class="box"><input type="checkbox" name="align">Remplacer aussi le montant réel par ce total</label>':''}
 <p>${btn('carryCard','Reporter la carte enregistrée sur '+label(shift(m,1)),'ArrowRight','soft')}</p>
 <p class="small">Les dépenses déjà pointées séparément sont exclues. Pour les intégrer, annulez leur pointage dans le journal.</p>
 ${card.newCard?'':btn('manual:'+index,'Modifier le prélèvement','Pencil','link')}
 ${card.composed?'<button type="button" class="link" id="unlink">Revenir au montant manuel</button>':''}
 </div>`,x=>{
  const selected=choices.filter((e,i)=>x['use'+i])
  const extra=extras()
  if(extra.some(p=>!p.name))return alert('Indiquez un libellé par achat.')
  if(!selected.length&&!extra.length&&!confirm('Prévoir un prélèvement de 0 € ce mois-ci ?'))return
  if(x.forward&&!confirm('Enregistrer cette composition et remplacer le prévu Amex de '+label(shift(m,1))+' par '+$('#sum').textContent+' avec les mêmes achats ?'))return
  change('Composition Amex · '+label(m)+' · '+$('#sum').textContent+(x.forward?' et report sur '+label(shift(m,1)):''),d=>{
   if(card.newCard){const {newCard,...newEntry}=card;d.entries.push(oneMonth(newEntry,m))}
   const ids=selected.map(e=>e.id)
   choices.forEach((e,i)=>{
    if(!x['use'+i])return
    const plan=cents(x['price'+i])
    if(plan!==e.value)d.entries.push(monthLine(e,{plan}))
   })
   for(const part of extra){
    const id=uid()
    ids.push(id)
    d.entries.push(monthLine({id,name:part.name,kind:'detail',cat:part.cat||'Carte à débit différé',plan:part.amount,actual:null,flex:false},{}))
   }
   d.cards??={}
   d.cards[m]={id:card.id,ids}
   if(x.align)d.entries.push(monthLine(all.find(e=>e.id===card.id),{actual:items(d,m).find(t=>t.id===card.id).plan}))
   if(x.forward)carry(d,m,true)
  },x.forward?shift(m,1):m)
 },'<label class="box"><input type="checkbox" name="forward">Reporter aussi sur '+label(shift(m,1))+'</label>','Valider le total')
 const f=dialog.querySelector('form'),fields=f.elements
 function update(){
  let sum=partsTotal(extras?.()||[])
  choices.forEach((e,i)=>{
   const price=fields['price'+i]
   price.disabled=!fields['use'+i].checked
   price.required=!price.disabled
   price.pattern='[0-9]{1,9}([,.][0-9]{1,2})?'
   if(!price.disabled)sum+=cents(price.value)
  })
  $('#sum').textContent=Number.isFinite(sum)?money(sum):'À vérifier'
  $('#sum').title='Total des lignes sélectionnées'
 }
 extras=wireSplit([],update)
 f.oninput=update;f.onchange=update;update()
 const carryButton=f.querySelector('[data-do=carryCard]')
 const offerReport=()=>{carryButton.hidden=true;fields.forward.closest('label').hidden=false}
 fields.forward.closest('label').hidden=true
 if(card.newCard)offerReport()
 f.addEventListener('input',e=>{if(e.target.id!=='findBill')offerReport()})
 $('#plusPart').addEventListener('click',offerReport)
 f.addEventListener('invalid',e=>{const box=e.target.closest('details');if(box)box.open=true;if(e.target.closest('.choice')){$('#findBill').value='';e.target.closest('.choice').hidden=false}},true)
 $('#findBill').oninput=e=>dialog.querySelectorAll('.choice').forEach((el,i)=>el.hidden=!choices[i].name.toLowerCase().includes(e.target.value.toLowerCase()))
 if(card.composed)$('#unlink').onclick=()=>change('Retour au montant manuel Amex · '+label(m),d=>delete d.cards[m])
}
function opening(){
 const v=data.openings?.[m]
 modal('Solde de début de mois',field('base',label(m)+' · €',v==null?'':v/100,'inputmode="text" pattern="-?[0-9]{1,9}([,.][0-9]{1,2})?"','full')+'<small class="full">Indiquez le solde avant la première opération du mois. Laissez vide si vous ne le connaissez pas. Ce montant sert aux alertes de trésorerie.</small>',x=>change('Solde initial · '+label(m),d=>{
  d.openings??={}
  if(x.base==='')delete d.openings[m]
  else d.openings[m]=cents(x.base)
 }))
}
function diagnosis(t){
 const base=data.openings?.[m],real=base==null?null:base+t.paid,end=base==null?null:base+t.balance
 const bills=t.rows.filter(e=>e.kind==='expense'&&e.actual==null)
 const over=t.rows.filter(e=>e.kind==='expense'&&e.actual>e.plan)
 const due=bills.reduce((a,e)=>a+e.value,0)
 const alerts=[]
 if(real<0)alerts.push('Solde pointé négatif de '+money(-real))
 if(end<0)alerts.push('Découvert prévu en fin de mois de '+money(-end))
 else if(t.balance<0)alerts.push('Dépenses supérieures aux revenus de '+money(-t.balance))
 if(over.length)alerts.push('Dépassements du prévu · '+money(over.reduce((a,e)=>a+e.actual-e.plan,0)))
 if(base!=null){
  let balance=base,low=base,day=0
  for(let n=1;n<=31;n++){
   for(const e of t.rows)if(e.day===n)balance+=e.kind==='income'?e.value:e.kind==='expense'?-e.value:0
   if(balance<low){low=balance;day=n}
  }
  if(day&&low<0)alerts.push('Risque le '+day+' · '+money(low)+' selon les dates prévues'+(t.rows.some(e=>!e.day&&['expense','income'].includes(e.kind)&&e.value)?' (hors opérations sans date)':''))
 }
 if(!t.income&&t.expense)alerts.push('Aucun revenu renseigné')
 if(end!=null&&end>=0&&end<reserveAt(data,m))alerts.push('Marge de sécurité insuffisante')
 return {base,real,end,bills,over,due,alerts}
}
function insights(t){
 const a=diagnosis(t)
 return `<section class="card"><div class="pair"><h2>${icon('Bell')} Trésorerie</h2>${btn('chat','Discuter','Lightbulb','soft')}</div>
 ${a.alerts.map(s=>'<p class="neg">'+s+'</p>').join('')}
 <p>Reste à payer · <b>${money(a.due)}</b></p>
 ${a.base==null?'<small>Ajoutez le solde initial pour estimer un découvert.</small>':'<p>Solde pointé · <b>'+money(a.real)+'</b><br>Fin de mois estimée · <b>'+money(a.end)+'</b></p>'}
 ${btn('opening',a.base==null?'Ajouter le solde initial':'Solde initial · '+money(a.base),'Wallet','link')}</section>`
}
function answer(q,t){
 const a=diagnosis(t),norm=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,''),s=norm(q)
 const top=arr=>arr.slice().sort((x,y)=>y.value-x.value).slice(0,4).map(e=>e.name+' ('+money(e.value)+')').join(', ')
 const spend=t.rows.filter(e=>e.kind==='expense')
 const reductions=[...t.flex].sort((a,b)=>b[1]-a[1]).slice(0,3)
 const advice=reductions.length?'Si vous réduisez de 10 % les dépenses ajustables non payées de ces postes, vous économisez environ '+money(Math.round(reductions.reduce((sum,e)=>sum+e[1],0)*.1))+' · '+reductions.map(e=>e[0]).join(', ')+'.':'Aucune dépense ajustable en attente. Vérifiez les abonnements et marquez les dépenses modulables dans le journal.'
 if(/projet|objectif|financ|realisable/.test(s)){
  if(!data.goals.length)return 'Ajoutez un objectif dans Projets pour vérifier votre capacité à le financer.'
  const v=project(data,m).verdict
  return [v.title,v.text,v.note].filter(Boolean).join(' ')
 }
 if(!t.rows.length)return 'Aucune opération en '+label(m)+'. Ajoutez vos revenus et dépenses dans le journal.'
 if(/amex|american express/.test(s)){
  const c=t.rows.find(isCard)
  return c?'Amex · '+money(c.value)+(c.composed?' dont '+(top(t.rows.filter(e=>e.included))||'aucun achat'):' au montant manuel. Ouvrez la ligne pour choisir les achats du mois.'):'Ajoutez American Express depuis le menu.'
 }
 if(/econom|amelior|redui|baisser|conseil/.test(s))return advice
 if(/reste a payer|a venir|prochain|encore a payer/.test(s))return a.bills.length?'Il reste '+money(a.due)+' à payer. Principaux postes · '+top(a.bills):'Tout est pointé pour ce mois.'
 const match=t.rows.find(e=>e.name.length>3&&s.includes(norm(e.name)))
 if(match)return match.name+' · '+money(match.value)+(match.included?' inclus dans Amex':match.actual==null?' prévu':' pointé')+'.'
 if(/revenu|salaire|rentre/.test(s))return 'Revenus du mois · '+money(t.income)+'. '+top(t.rows.filter(e=>e.kind==='income'))
 if(/solde|decouvert|pourquoi|depens|budget|bilan|situation|va pas|alerte|deficit|rouge|argent|reste/.test(s)){
  const pending=t.income-t.rows.filter(e=>e.kind==='income').reduce((n,e)=>n+(e.actual??0),0)
  return [a.alerts.join('. '),a.base==null?'Sans solde initial, je ne peux pas confirmer un découvert.':'Solde initial '+money(a.base)+', pointé '+money(a.real)+', fin de mois estimée '+money(a.end)+'.',
   'Revenus '+money(t.income)+' moins dépenses '+money(t.expense)+' = '+money(t.balance)+'.',
   'À encaisser '+money(pending)+' · À payer '+money(a.due)+'.',
   spend.length?'Principales dépenses · '+top(spend):'',
   a.over.length?'Au-dessus du prévu · '+a.over.map(e=>e.name+' +'+money(e.actual-e.plan)).join(', '):'',advice].filter(Boolean).join('\n')
 }
 return 'Je peux expliquer le solde, les revenus, les dépenses à venir, Amex ou les économies possibles. Vous pouvez aussi saisir le nom d’une opération.'
}
function chat(){
 const t=totals(data,m)
 modal('Discuter avec MAP',`<small>${label(m)} · Réponses automatiques locales à partir du journal, sans connexion bancaire.</small>
 <div id="thread" role="log"></div><div class="prompts">${['Pourquoi ce solde ?','Reste à payer ?','Comment économiser ?','Mes projets','Amex'].map(q=>'<button class="soft" type="button">'+q+'</button>').join('')}</div>
 <form id="ask" class="row"><input aria-label="Question" required placeholder="Posez votre question…" maxlength="300"><button class="primary">Envoyer</button></form>`)
 const log=$('#thread'),input=$('#ask input')
 function ask(q){
  if(!q.trim())return
  for(const [text,cls] of [[q,'question'],[answer(q,t),'tip']]){
   const p=document.createElement('p');p.className=cls;p.textContent=text;log.append(p)
  }
  log.scrollTop=log.scrollHeight;input.value=''
 }
 $('#ask').onsubmit=e=>{e.preventDefault();ask(input.value)}
 dialog.querySelectorAll('.prompts button').forEach(b=>b.onclick=()=>ask(b.textContent))
 ask('Bilan du mois')
}

function snapshot(source,month,full){
 const copy=fresh()
 copy.month=month
 copy.reserve=source.reserve;copy.reserveStart=source.reserveStart;copy.reserveEnd=source.reserveEnd
 if(full){
  copy.entries=source.entries.map(e=>{
   const {id,kind,cat,name,plan,actual,day,flex,step,start,end,deleted,single}=e
   return {id,kind,cat,name,plan,actual,day,flex,step,start,end,deleted,single}
  })
  copy.goals=source.goals.map(({id,name,cost,saved,due,start})=>({id,name,cost,saved,due,start}))
  copy.cards=source.cards
  copy.openings=source.openings
 }else{
  copy.entries=items(source,month).map(({id,kind,cat,name,plan,actual,day,flex})=>({id,kind,cat,name,plan,actual,day,flex,start:month,end:month,step:1}))
  if(source.openings?.[month]!=null)copy.openings={[month]:source.openings[month]}
 }
 return validate(copy)
}
const randomCode=()=>btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
async function makeCopy(db){
 const code=randomCode()
 const payload=await seal(await openKey(code),db)
 return {code,payload}
}
function invite(){
 modal('Inviter une personne',`<div class="invite"><b>Copie en lecture seule</b>
 <p>La personne pourra consulter les montants, les libellés, les catégories et les paiements. Les documents, notes, comptes et l’historique restent privés.</p>
 <label>Contenu<select id="scopeShare"><option value="month">${label(m)} seulement</option><option value="full">Tous les mois et projets</option></select></label>
 <small>La copie ne se met pas à jour. Une fois transmise, elle ne peut pas être retirée. Toute personne ayant le fichier et son code peut la lire.</small>
 <button class="primary" id="createCopy">Créer l’invitation</button><div id="copyStatus" role="status"></div></div>`)
 $('#createCopy').onclick=async e=>{
  const full=$('#scopeShare').value==='full',status=$('#copyStatus')
  e.target.disabled=true
  try{
   const {code,payload}=await makeCopy(snapshot(data,m,full))
   if(!dialog.open||!status.isConnected)return
   const url=location.origin+location.pathname+'?invitation'
   const file=new File(['MAP1.'+payload],'MAP-'+(full?'budget':m)+'.map',{type:'application/octet-stream'})
   const fileUrl=URL.createObjectURL(file)
   modal('Invitation prête',`<div class="invite"><b>${full?'Tous les mois et projets':label(m)} · Lecture seule</b>
   <p>1. Transmets le fichier chiffré et l’adresse d’ouverture à ton invité.</p>
   <a class="primary" id="saveMap" download="${file.name}" href="${fileUrl}">Télécharger le fichier .map</a>
   <button id="copyURL" class="soft">Copier l’adresse d’ouverture</button>
   <small style="overflow-wrap:anywhere">${esc(url)}</small>
   <p>2. Communique ce code séparément, par exemple par téléphone ou dans une autre messagerie.</p>
   <code>${code}</code><button id="copyCode" class="primary">Copier le code invité</button>
   <small>Conserve le code avant de fermer cette fenêtre. Ta clé personnelle reste privée.</small><span role="status" id="copyMsg"></span></div>`)
   dialog.addEventListener('close',()=>{URL.revokeObjectURL(fileUrl);if(dialog.querySelector('#copyCode'))dialog.innerHTML=''},{once:true})
   for(const [id,value] of [['copyCode',code],['copyURL',url]]){
    $('#'+id).onclick=async()=>{
     try{await navigator.clipboard.writeText(value);$('#copyMsg').textContent=id==='copyCode'?'Code copié':'Adresse copiée'}
     catch{$('#copyMsg').textContent='Sélectionne le texte pour le copier manuellement.'}
    }
   }
   if(navigator.canShare?.({files:[file]})){
    const send=document.createElement('button')
    send.textContent='Partager le fichier';send.className='soft'
    $('#saveMap').after(send)
    send.onclick=()=>navigator.share({files:[file],text:'Ouvre ce budget sur '+url}).catch(()=>{})
   }
  }catch{status.textContent='Impossible de créer la copie. Vérifie ton navigateur.';e.target.disabled=false}
 }
}
async function readMap(text,code){
 if(!text.startsWith('MAP1.'))throw Error()
 return unseal(await openKey(code),text.slice(5))
}
function join(){
 modal('Ouvrir une invitation',`<form id="acceptMap" class="invite"><p>Choisis le fichier .map et colle le code reçu séparément. Ton budget personnel restera intact.</p>
 <label>Invitation<input type="file" id="mapFile" required accept=".map,application/octet-stream"></label>
 <label>Code invité<input type="password" id="mapCode" required autocomplete="off"></label>
 <button class="primary">Consulter le budget</button><span class="neg" id="mapError" role="alert"></span></form>`)
 $('#acceptMap').onsubmit=async e=>{
  e.preventDefault()
  const file=$('#mapFile').files[0],msg=$('#mapError')
  try{
   if(!file||file.size>32*1024*1024)throw Error()
   const db=await readMap(await file.text(),$('#mapCode').value)
   if(!msg.isConnected||!dialog.open)return
   $('#mapCode').value=''
   dialog.close();dialog.innerHTML=''
   viewCopy(db,db.month)
  }catch{msg.textContent='Ouverture impossible. Vérifie le fichier .map et le code invité.'}
 }
}
function viewCopy(db,month){
 const t=totals(db,month)
 $('header').innerHTML=`<div class="bar"><div class="brand"><img src="icon-192.png" alt=""><strong>MAP<small>by Buntu</small></strong></div>${btn('exitCopy','Quitter','X','soft')}</div>`
 $('main').innerHTML=`<div class="pair title"><h1>Budget partagé</h1><span class="tag">Copie · Lecture seule</span></div>
 <div class="grid"><div class="stack"><section class="hero">${scene}<small>Reste estimé · ${label(month)}</small><div class="amount">${money(t.balance)}</div><div>Revenus · ${money(t.income)}<br>Dépenses · ${money(t.expense)}</div></section>
 <section class="card"><label>Mois consulté<input type="month" id="guestMonth" value="${month}"></label><p>Cette copie ne se synchronise pas avec le budget d’origine.</p>
 ${db.goals.map(g=>`<p>${esc(g.name)} · ${money(g.saved)} sur ${money(g.cost)}</p>`).join('')}</section></div>
 <section class="card"><h2>Opérations</h2>${t.rows.map(e=>`<div class="line"><span class="grow">${esc(e.name)}<small>${esc(e.cat)} · ${esc(types[e.kind])}</small></span><span class="end"><b>${money(e.value)}</b><small>${e.actual==null?'Prévu':'Réel'}</small></span></div>`).join('')||'<p>Aucune opération dans cette copie pour ce mois.</p>'}</section></div>`
 $('#guestMonth').onchange=e=>{if(monthOK(e.target.value))viewCopy(db,e.target.value)}
}


function receiptQuantity(row){
 const [name,q,p,d]=row
 // OCR can turn the multiplication sign into a plus. Check the printed amount in cents.
 const match=name.match(/^(.+?)\s+(\d{1,4})\s*\+\s*(\d+[.,]\d{2})$/)
 if(q===1&&!d&&match&&+match[2]>1&&+match[2]*cents(match[3])===p){
  return [match[1].replace(/ *\.{2,}$/,'…'),+match[2],cents(match[3]),0]
 }
 return row
}
function products(db,month,ticketChoice=null){
 const catalog=new Map(),tickets=[...(db.receipts||[])].sort((a,b)=>a.date.localeCompare(b.date))
 // Count identical lines on one receipt, never carry units into another shopping trip.
 for(const ticket of tickets){
  const seen=new Set()
  for(const [name,q,p] of ticket.rows.map(receiptQuantity)){
   const item=catalog.get(name)||{name,count:0,volume:0}
   if(!seen.has(name)){item.count++;item.lastQty=0;seen.add(name)}
   item.lastQty+=q;item.volume+=q;item.lastPrice=p;item.date=ticket.date
   catalog.set(name,item)
  }
 }
 const saved=db.baskets?.[month]
 for(const item of catalog.values()){
  item.q=item.lastQty;item.p=item.lastPrice
  item.selected=!saved&&(tickets.length===1||item.count>=2)
 }
 for(const x of saved?.items||[]){
  const item=catalog.get(x.name)
  if(!item){catalog.set(x.name,{...x,count:0,selected:x.selected??x.q>0});continue}
  // Previous versions saved automatic zeroes and cumulative quantities as if entered manually.
  item.selected=x.selected??x.q>0
  if(x.manualQty??(x.q>0&&x.q!==item.volume))item.q=x.q
  if(x.manualPrice??true)item.p=x.p
 }
 if(ticketChoice){
  for(const item of catalog.values())item.selected=false
  for(const [name,q,p] of ticketChoice.rows.map(receiptQuantity)){
   const item=catalog.get(name)
   item.q=(item.selected?item.q:0)+q;item.p=p;item.selected=true
  }
 }
 return [...catalog.values()].sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name,'fr'))
}
const ticketSum=rows=>rows.reduce((s,[n,q,p,d])=>s+q*p-d,0)
const shortDate=d=>d.split('-').reverse().join('/')
function parseTicket(txt){
 const rows=[]
 for(const [i,raw] of txt.trim().split(/\r?\n/).entries()){
  const line=raw.trim().replace(/ *€$/,'').replace(/([0-9]) *(?:[x×✕∗*]|fois) *(?=\d+[,.]\d{2}(?:\s|$))/ig,'$1*')
  if(!line||/^article[;\t]/i.test(line))continue
  let [n,q,p,d='0',extra]=line.split(/[;\t]/).map(s=>s.trim())
  if(q===undefined){
   const single=line.match(/^\*?(.+?)\s+(\d+)\*(\d+[,.]\d{2})$/)
   if(single){n=single[1];q=single[2];p=single[3]}
   const hit=line.match(/^\*?(.+?)\s+(?:(\d+)\s*[*x×]\s*(\d+[,.]\d\d)\s+)?(\d+[,.]\d\d)$/i)
   if(hit&&!/^(total|sous.total|tva|carte|rendu|remise|paiement|espèces)\b/i.test(hit[1])){
    n=hit[1];q=hit[2]||'1';p=hit[3]||hit[4];d=((q*cents(p)-cents(hit[4]))/100).toFixed(2)
   }
  }
  const price=x=>/^\d{1,6}([.,]\d\d?)?$/.test(x)
  if(!n||n.length>120||extra!==undefined||!/^[1-9]\d{0,3}$/.test(q)||!price(p)||!price(d)||cents(d)>+q*cents(p)||rows.length>=500)throw Error('Ligne '+(i+1)+' à corriger. Gardez uniquement les articles, sans les totaux (500 lignes maximum).')
  rows.push([n.toUpperCase().replace(/\s+/g,' ').replace(/ *\.{2,}$/,'…'),+q,cents(p),cents(d)])
 }
 if(!rows.length)throw Error('Ajoutez au moins un article.')
 return rows
}
function receiptLines(rows){
 return rows.map(receiptQuantity).map(([n,q,p,d])=>`<div class="line"><span class="grow"><b>${esc(n)}</b><small>${q} × ${money(p)}${d?' − '+money(d):''}</small></span><b>${money(q*p-d)}</b></div>`).join('')
}
function ticketBook(){
 const list=[...(data.receipts||[])].reverse().sort((a,b)=>b.date.localeCompare(a.date))
 modal('Mes tickets',`${btn('basket','Panier','ShoppingCart','soft')} <p>${list.length} ticket(s) · ${money(list.reduce((s,t)=>s+ticketSum(t.rows),0))}</p>${list.map((t,i)=>`<details><summary>${shortDate(t.date)} · ${esc(t.store)} · <b>${money(ticketSum(t.rows))}</b></summary><p>N° ${esc(t.ref)} · ${t.rows.length} lignes · ${t.rows.reduce((s,r)=>s+receiptQuantity(r)[1],0)} articles</p><button class="soft" type="button" data-reuse="${i}">Reprendre ces quantités</button>${receiptLines(t.rows)}</details>`).join('')}`)
 for(const button of dialog.querySelectorAll('[data-reuse]'))button.onclick=()=>basket(null,list[+button.dataset.reuse])
}
function basket(entry,ticketChoice=null){
 const arr=products(data,m,ticketChoice)
 const targets=rawItems(data,m).filter(e=>e.cat==='Courses'&&e.kind==='expense')
 const old=data.baskets?.[m],chosen=entry||targets.find(x=>x.id===old?.id)||targets[0]
 modal('Courses · '+label(m),`<div class="pair">${btn('tickets','Tickets ('+(data.receipts?.length||0)+')','ReceiptText','soft')}${entry?btn('editCost:'+rows.indexOf(entry),'Opération','Pencil'):''}</div>
 <p class="small">${ticketChoice?'Quantités du ticket du '+shortDate(ticketChoice.date)+' · prix hors remises.':'Quantités du dernier achat de chaque article, sauf modification manuelle.'} Cochez les articles à prévoir ce mois-ci. Seules les lignes cochées entrent dans le total.</p>
 <form id="groceries">${groceryPanel(old,chosen)}<section class="shoppingList"><div class="pair"><b id="basketTotal"></b><button type="button" class="soft" id="addFood">+ Article</button></div>
 <div class="fields"><input id="findFood" type="search" placeholder="Rechercher" aria-label="Rechercher un article"><select id="foodFilter" aria-label="Afficher"><option value="active">Mon panier</option><option value="all">Tous (${arr.length})</option><option value="often">Récurrents (${arr.filter(x=>x.count>=2).length})</option></select></div>
 <div class="food"><b>Article</b><b>Qté</b><b>Prix (€)</b><b>Total</b></div><div id="foodList"></div>
 </section><div class="foodApply"><small>Le panier représente le mois entier. La part prévue des tiers hors revenus est déduite. Les moyens de paiement ne créent pas d’autres écritures.</small>
 <p id="netFood"></p>
 ${targets.length?select('target','Ligne à remplacer ce mois',targets.map(t=>opt(esc(t.id),esc(t.name)+' · '+money(t.plan)+(t.actual!=null?' (déjà payée)':''),chosen?.id)).join('')):'<p class="small">Appliquer créera une ligne Courses pour ce mois.</p>'}
 <div class="actions"><button class="soft" value="save">Garder le panier</button><button class="primary" value="apply">Appliquer au budget</button></div></div></form>`)
 dialog.className='shopping'
 const list=$('#foodList'),filter=$('#foodFilter'),query=$('#findFood'),form=$('#groceries')
 filter.value=ticketChoice?'active':'all'
 let net=0,finance
 const funds=fundingEditor(old,sum)
 function sum(){
  let total=0
  for(const [i,row] of [...list.querySelectorAll('.food')].entries()){
   const q=+row.querySelector('.qty').value,p=cents(row.querySelector('.price').value)
   const selected=row.querySelector('.pickFood').checked
   if(selected)total+=q*p
   row.querySelector('output').textContent=money(q*p)
   row.classList.toggle('notPlanned',!selected)
  }
  $('#basketTotal').textContent='Panier · '+money(total)
  finance=funds()
  net=Math.max(0,total-finance.third)
  $('#foodStatus').textContent='Dépensé '+money(finance.spent)+' · '+(total>finance.limit?'Panier au-dessus du budget de '+money(total-finance.limit):'Marge sur le panier '+money(finance.limit-total))
  $('#netFood').textContent='À prévoir · '+money(net)
 }
 function show(){
  for(const [i,row] of [...list.querySelectorAll('.food')].entries()){
   const x=arr[i],term=query.value.trim().toUpperCase()
   row.hidden=term?!x.name.includes(term):filter.value==='often'?x.count<2:filter.value==='active'&&!x.selected
  }
  sum()
 }
 function paint(){
  list.innerHTML=arr.map(({name,q,p,count,selected,lastQty,lastPrice,date},i)=>{
   return `<div class="food"><span><label class="foodLabel"><input type="checkbox" class="pickFood" aria-label="Prévoir ${esc(name)}" ${selected?'checked':''}>${esc(name)}</label><small>${count?shortDate(date)+' · '+lastQty+' × '+money(lastPrice):'Ajout manuel'}</small>${count&&(p!==lastPrice||q!==lastQty)?'<button type="button" class="soft" data-last="'+i+'">Dernier achat</button>':''}</span>
   <input aria-label="Quantité ${esc(name)}" class="qty" type="number" min="0" max="9999" required value="${q}">
   <input aria-label="Prix ${esc(name)}" class="price" inputmode="decimal" pattern="[0-9]{1,6}([,.][0-9]{1,2})?" required value="${(p/100).toFixed(2).replace('.',',')}"><output></output></div>`
  }).join('')||'<p>Ajoutez un article ou utilisez Documents pour lire un ticket.</p>'
  show()
 }
 function capture(){
  for(const [i,row] of [...list.querySelectorAll('.food')].entries()){
   arr[i].selected=row.querySelector('.pickFood').checked
   arr[i].q=+row.querySelector('.qty').value;arr[i].p=cents(row.querySelector('.price').value)
  }
 }
 list.onclick=e=>{
  if(e.target.dataset.last==null)return
  const x=arr[+e.target.dataset.last],row=e.target.closest('.food')
  row.querySelector('.price').value=euros(x.lastPrice);row.querySelector('.qty').value=x.lastQty
  row.querySelector('.pickFood').checked=true;e.target.remove();sum()
 }
 form.oninput=e=>{
  if(e.target.matches('.qty,.price')){
   const row=e.target.closest('.food')
   row.querySelector('.pickFood').checked=+row.querySelector('.qty').value>0
  }
  sum()
 }
 query.oninput=show;filter.onchange=()=>{query.value='';capture();show()}
 $('#addFood').onclick=()=>{
  if(!form.reportValidity())return
  const name=prompt('Nom de l’article')?.trim().toUpperCase()
  if(!name||name.length>120)return
  capture()
  if(!arr.some(x=>x.name===name))arr.unshift({name,q:1,p:0,count:0,selected:true})
  query.value=name;paint();list.querySelector('.food:not([hidden]) .price').select()
 }
 form.onsubmit=async e=>{
  e.preventDefault();capture();sum()
  if(net<0||net>1e11||!Number.isSafeInteger(net))return alert('Vérifiez les prix et la participation.')
  const target=targets.find(t=>t.id===form.elements.target?.value),apply=e.submitter?.value==='apply'
  if(apply&&finance.limit&&net+finance.third>finance.limit&&!confirm('Ce panier dépasse l’enveloppe. Continuer ?'))return
  if(apply&&target?.actual!=null)return alert('Cette opération a déjà été payée. Vous pouvez garder le panier séparément.')
  if(apply&&!confirm((finance.spent?'Vérifiez les paiements déjà inscrits au journal pour éviter les doublons. ':'')+label(m)+' · '+(target?'Remplacer '+money(target.plan):'Créer la dépense')+' par '+money(net)+' ?'))return
  const id=target?.id||uid()
  await change('Panier · '+label(m)+(apply?' · budget mis à jour':' · enregistré'),d=>{
   d.baskets??={};d.baskets[m]={items:arr.map(({name,p,q,selected,lastQty,lastPrice})=>({name,p,q,selected,manualQty:q!==lastQty,manualPrice:p!==lastPrice})),...finance,id}
   if(apply)d.entries.push(monthLine(target||{id,cat:'Courses',name:'Courses',kind:'expense',flex:true,day:0,actual:null,note:''},{plan:net}))
  })
 }
 paint()
}

function waitForVersion(reg){
 const worker=reg.installing||reg.waiting||reg.active
 if(!worker)return Promise.reject(Error('Installation indisponible'))
 return new Promise((resolve,reject)=>{
  function check(){
   if(worker.state==='activated'||worker.state==='redundant'){
    worker.removeEventListener('statechange',check)
    if(worker.state==='activated')resolve()
    else reject(Error('Installation interrompue'))
   }
  }
  worker.addEventListener('statechange',check)
  check()
 })
}
async function checkVersion(sw){
 if(!sw)return
 const reg=await sw.getRegistration()
 if(reg){
  await reg.update()
  await waitForVersion(reg)
 }else await waitForVersion(await sw.register('./sw.js',{updateViaCache:'none'}))
}
const loadedController=navigator.serviceWorker?.controller
async function refreshMap(){
 const current=loadedController
 if(navigator.onLine===false)return modal('Hors connexion','<p>Reconnecte-toi pour rafraîchir MAP. La version actuelle reste disponible.</p>'+btn('refresh','Réessayer','','primary'))
 modal('Actualisation', '<p role="status" id="checkingMap">Recherche de la dernière version de MAP…</p>'+btn('close','Annuler','','soft'))
 const status=$('#checkingMap')
 let limit
 try{
  await Promise.race([checkVersion(navigator.serviceWorker),new Promise((_,fail)=>{limit=setTimeout(()=>fail(Error()),20000)})])
  if(!dialog.open||!status.isConnected)return
  const temporaryChanges=blank&&(data.openings||data.cards||temporary.size||data.entries.length||data.goals.length||data.log.length||data.receipts?.length||data.baskets)
  if(temporaryChanges||vaultKey){
   dialog.close()
   if(!current||current===navigator.serviceWorker?.controller){render();toast('Application rafraîchie');return}
   if(!confirm(temporaryChanges?'Mise à jour disponible. Recharger effacera cet essai temporaire. Continuer ?':'Mise à jour disponible. Il faudra rouvrir ton budget avec ta clé. Continuer ?'))return
  }
  try{sessionStorage.setItem('map-refresh','1')}catch{}
  location.reload()
 }catch{
  if(dialog.open&&status.isConnected)modal('Actualisation impossible','<p>Vérifie ta connexion et réessaie. Tes données sont conservées.</p>'+btn('refresh','Réessayer','','primary'))
 }finally{clearTimeout(limit)}
}
try{
 if(sessionStorage.getItem('map-refresh')){
  sessionStorage.removeItem('map-refresh')
  toast('Application rafraîchie')
 }
}catch{}


const readerScripts=new Map()
function loadReader(name){
 if(!readerScripts.has(name))readerScripts.set(name,new Promise((ok,fail)=>{
  const s=document.createElement('script')
  s.src='./lecture/'+name
  s.onload=ok;s.onerror=()=>{readerScripts.delete(name);fail(Error('Lecteur indisponible. Vérifiez la connexion.'))}
  document.head.append(s)
 }))
 return readerScripts.get(name)
}
function pdfLines(items){
 const lines=[]
 for(const x of items.filter(x=>x.str?.trim()).sort((a,b)=>b.transform[5]-a.transform[5])){
  const y=x.transform[5]
  if(!lines.length||Math.abs(lines.at(-1).y-y)>3)lines.push({y,items:[]})
  lines.at(-1).items.push(x)
 }
 return lines.map(l=>l.items.sort((a,b)=>a.transform[4]-b.transform[4]).map(x=>x.str.trim()).join(' ')).join('\n')
}
async function documentText(file,progress,alive=()=>true){
 const ext=file.name.split('.').pop().toLowerCase()
 if(formats[ext]==='text/plain'){
  const bytes=await file.arrayBuffer()
  try{return new TextDecoder('utf-8',{fatal:true}).decode(bytes)}catch{return new TextDecoder('windows-1252').decode(bytes)}
 }
 let worker,pdf,where=''
 const base=new URL('./lecture/',location.href).href
 async function scan(canvas){
  if(!alive())throw Error('Annulé')
  progress(where+'Lecture de l’image…')
  await loadReader('tesseract.min.js')
  if(!worker){
   worker=await Tesseract.createWorker('fra',1,{workerPath:base+'worker.min.js',corePath:base,langPath:base.slice(0,-1),workerBlobURL:false,logger:x=>{
    if(x.status==='recognizing text')progress(where+'Lecture · '+Math.round(x.progress*100)+' %')
   },errorHandler:()=>{}})
   await worker.setParameters({tessedit_pageseg_mode:'6'})
  }
  const text=(await worker.recognize(canvas)).data.text
  canvas.width=canvas.height=1
  return text
 }
 const size=(w,h)=>Math.min(2.4,1550/w,Math.sqrt(6500000/(w*h)),7900/h)
 try{
  if(ext==='pdf'){
   const lib=await import('./lecture/pdf.min.mjs')
   lib.GlobalWorkerOptions.workerSrc=base+'pdf.worker.min.mjs'
   pdf=await lib.getDocument({data:await file.arrayBuffer(),isEvalSupported:false,useSystemFonts:true}).promise
   const pages=[]
   for(let i=1;i<=pdf.numPages;i++){
    if(!alive())throw Error('Annulé')
    where='Page '+i+'/'+pdf.numPages+' · ';progress(where+'Lecture du PDF…')
    const page=await pdf.getPage(i)
    let text=pdfLines((await page.getTextContent()).items)
    if(!/\d[.,]\d\d/.test(text)){
     const {width,height}=page.getViewport({scale:1}),viewport=page.getViewport({scale:size(width,height)})
     const canvas=document.createElement('canvas')
     canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height)
     await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise
     text=(await scan(canvas)).trim()||text
    }
    pages.push(text);page.cleanup()
   }
   return pages.join('\n')
  }
  const img=new Image()
  async function decode(blob){
   const url=URL.createObjectURL(blob)
   try{img.src=url;await img.decode()}finally{URL.revokeObjectURL(url)}
  }
  try{await decode(file)}catch{
   if(!/^hei[cf]$/.test(ext))throw Error('Image illisible')
   await loadReader('heic2any.min.js')
   await decode(await heic2any({blob:file,toType:'image/jpeg',quality:0.95}))
  }
  const c=document.createElement('canvas'),s=size(img.naturalWidth,img.naturalHeight)
  c.width=img.naturalWidth*s;c.height=img.naturalHeight*s
  const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height)
  ctx.drawImage(img,0,0,c.width,c.height)
  return await scan(c)
 }finally{if(worker)await worker.terminate();if(pdf)await pdf.destroy()}
}


const plain=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[’']/g,' ')
const euros=n=>(n/100).toFixed(2).replace('.',',')
const euroText=s=>cents(s.replace(/[\s€+]/g,'').replace(/EUR/ig,'').replace(/\.(?=\d{3},)/g,''))
function readDate(str,month){
 const t=plain(str)
 const iso=t.match(/\b(20\d\d)-(\d\d)-(\d\d)\b/)
 if(iso)return iso[0]
 const months='janvier fevrier mars avril mai juin juillet aout septembre octobre novembre decembre'.split(' ')
 const a=t.match(/\b(\d{1,2})\s+([a-z]+)\s+(20\d\d)\b/)
 const b=t.match(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}|\d\d))?\b/)
 const [day,mo,yr]=a&&months.includes(a[2])?[a[1],months.indexOf(a[2])+1,a[3]]:b?[b[1],+b[2],b[3]||month.slice(0,4)]:[]
 return mo>=1&&mo<=12&&+day>=1&&+day<=31?(yr.length===2?'20':'')+yr+'-'+String(mo).padStart(2,'0')+'-'+day.padStart(2,'0'):''
}
function detectType(txt){
 const t=plain(txt)
 if(/ticket de caisse|selfscan|caisse.*ticket|article[;\t]/.test(t))return kinds[1]
 if(/bulletin (de )?(paie|salaire)|net (a payer|paye|verse)|prelevement a la source/.test(t)&&!/facture/.test(t))return kinds[0]
 if(/releve (de |bancaire)|debit.{1,24}credit|date[;\t].*(montant|libelle)|solde (au|initial|precedent)/.test(t))return kinds[2]
 if(/facture|total ttc|montant ttc/.test(t))return kinds[3]
 if(/ticket|caisse|selfscan|article[;\t]|tva.*brut/.test(t)||readReceipt(txt).rows.length>=2)return kinds[1]
 return kinds[4]
}
function readReceipt(txt){
 const rows=[]
 let total=null
 for(let l of txt.split(/\r?\n/)){
  l=l.trim().replace(/["“”]/g,'').replace(/\s*(€|EUR)$/i,'').replace(/(\d)[.,]\s+(\d\d)\b/g,'$1,$2')
  const t=plain(l)
  if(/^(?:total(?!.*remise)|net a payer|montant (?:ttc|a payer))\b/.test(t)){
   const value=l.match(/([\d ]+[,.]\d\d)\s*$/)
   if(value){total=euroText(value[1]);break}
  }
  if(!l||/^(?:tot|sous.total|tva|cb\b|carte|rendu|especes|monnaie|paiement|date|tel|www|remise|caisse|ticket|montant|avoir|econom|article[;\t])/.test(t)||/\s[-−]\s*\d+[,.]\d\d$/.test(l)||!/[a-z]/i.test(t))continue
  try{const row=receiptQuantity(parseTicket(l)[0]);if(row[0].length&&rows.length<500)rows.push(row)}catch{}
 }
 return {rows,total}
}
function classify(name,income){
 const t=plain(name)
 if(income)return 'Revenus'
 const rules=[[/auchan|carrefour|lidl|leclerc|intermarche|supermarche|alimentation|picard|aldi/,'Courses'],[/loyer|electric|edf|engie|gaz |eau |enedis|energie/,'Logement et énergie'],[/train|sncf|ilevia|ratp|tgv/,'Transports'],[/ct(lm|m)|cetelem|credit |pret /,'Crédits et dettes'],[/american express|amex/,'Carte à débit différé'],[/assurance|mutuelle/,'Assurances et mutuelle'],[/netflix|spotify|disney|prime video/,'Abonnements'],[/telecom|orange|sfr|mobile|bouygues|freebox/,'Télécoms'],[/pharma|medecin|hopital/,'Santé'],[/restaurant|resto|pizzeria/,'Sorties et restaurants'],[/carburant|station|essence|totalenergies/,'Carburant et voiture'],[/frais bancaire|agios|commission/,'Banque et incidents']]
 return rules.find(([rx])=>rx.test(t))?.[1]||'Autres achats'
}
function operations(text,type,month){
 const lines=text.split(/\r?\n/).map(x=>x.trim()).filter(Boolean)
 const res=[],bank=type===kinds[2],pay=type===kinds[0]
 function add(name,v,date,unknown=false){
  if(!Number.isSafeInteger(v)||!v||Math.abs(v)>1e11)return
  res.push({name:name.trim().slice(0,180),date:date||month+'-01',value:Math.abs(v),kind:v>0?'income':'expense',cat:classify(name,v>0),unknown})
 }
 if(bank){
  let header
  for(const l of lines){
   if(/solde|totaux|total des/i.test(l))continue
   const parts=l.split(/[;\t]/).map(s=>s.replace(/"/g,'').trim())
   if(parts.length>1&&/date/i.test(l)&&/montant|debit|credit/i.test(plain(l))){header=parts.map(plain);continue}
   const date=readDate(l,month)
   if(!date)continue
   if(parts.length>1&&header){
    const val=rx=>parts[header.findIndex(k=>rx.test(k))]||''
    const debit=val(/debit/),credit=val(/credit/),signed=val(/montant|amount|somme/)
    const v=euroText(credit)||-Math.abs(euroText(debit))||euroText(signed)
    add(val(/libelle|^operation|description|detail|tiers|^label/ )||parts[1],v,date)
    continue
   }
   const a=l.match(/^(\d{1,4}[-/]\d\d(?:[-/]\d{2,4})?)[;\s]+(?:\d\d\/\d\d(?:\/\d{2,4})?\s+)?(.+?)[;\s]+([+\-−]?\s*(?:\d{1,3}(?:[ .]\d{3})+|\d+)[,.]\d\d)\s*(?:€|EUR)?$/i)
   if(!a)continue
   const v=euroText(a[3].replace('−','-')),signed=/[-+−]/.test(a[3])
   add(a[2],signed?v:/salaire|vir.*recu|remboursement/.test(plain(a[2]))?v:-v,date,!signed)
  }
  return res
 }
 const amounts=s=>s.match(/[+-]?(?:\d{1,3}(?:[ .]\d{3})+|\d+)[,.]\d\d\b/g)||[]
 let best=0,net=0
 for(const [i,l] of lines.entries()){
  const t=plain(l).replace(/\s+/g,' ')
  if(/avant impot|avant prelevement|net imposable|net social|net fiscal/.test(t))continue
  const score=pay?(/net (?:a payer|paye|verse|a regler)/.test(t)?5:0):/net a payer|reste a payer|montant a (payer|regler)|montant du prelevement/.test(t)?6:/total.*ttc|montant.*ttc|total a payer/.test(t)?5:/total|montant/.test(t)?3:type===kinds[4]?1:0
  if(score<=best)continue
  const raw=amounts(l).at(-1)||(score>=3&&amounts(lines[i+1]||'').at(-1))
  if(raw){net=euroText(raw);best=score}
 }
 const first=lines.find(l=>/^[a-zÀ-ÿ]/i.test(l)&&!/\d[.,]\d\d/.test(l)&&l.length<65)
 const dated=lines.find(l=>/date de (paie|paiement)|paye le|versement le|virement le|date de facture|date d.emission/i.test(plain(l)))
 if(net){
  add(pay?'Salaire net':first||type,pay?net:-net,readDate(dated||text,month))
  if(res.length&&!pay)res[0].cat=classify(text.slice(0,600),false)
 }
 return res
}


function reviewDocument(item,text,done){
 let type=item.type==='Automatique'?detectType(text):item.type
 const month=item.month,docId=item.id
 function draw(){
  const receipt=type===kinds[1],bank=type===kinds[2]
  const parsed=receipt?readReceipt(text):null
  const lines=receipt?parsed.rows:operations(text,type,month)
  const date=readDate(text,month)||month+'-01'
  const ref=text.match(/ticket\s*[:#n°]*\s*(\d{3,})/i)?.[1]||''
  const shop=text.match(/\b(auchan|carrefour|decathlon|aldi|lidl|leclerc|intermarché|monoprix|super u|picard)\b/i)?.[0]||''
  const store=shop?shop[0].toUpperCase()+shop.slice(1).toLowerCase():text.split('\n')[0].trim().slice(0,50)||'Magasin'
  modal('Vérifier la lecture',`<p class="small" style="overflow-wrap:anywhere">${esc(item.name)} · original enregistré sur cet appareil</p>
  ${select('reviewType','Type de document',options(kinds,type))}
  <details><summary>Texte extrait</summary><pre class="sourceText">${esc(text)||'Aucun texte reconnu'}</pre></details>
  <form id="review">
  ${receipt?`<div class="fields">${field('shop','Magasin',store,'required maxlength="80"')}${field('purchase','Date',date,'type="date" required')}</div>
  <p class="small">Courses · Vérifiez les quantités, les prix unitaires et les remises par ligne.</p>
  <div class="scanLine"><b>Article</b><b>Qté</b><b>Prix €</b><b>Remise €</b><b></b></div>`:
  `<p class="small">${bank?'Journal · Les montants sans signe sont à vérifier. Cochez uniquement les opérations à intégrer.':'Vérifiez la date, le montant et la catégorie. Choisissez une ligne prévue si elle existe déjà.'}</p>`}
  ${!lines.length?'<p class="neg">Aucune ligne exploitable détectée. Vérifiez le texte ou ajoutez une ligne.</p>':''}
  <div id="docLines"></div>
  <button type="button" class="soft" id="extraLine">+ ${receipt?'Article':'Opération'}</button>
  ${receipt?`<label class="includePay"><input type="checkbox" name="charge">Ajouter aussi le paiement au journal</label><small>Laissez décoché si le paiement figure déjà dans les dépenses ou sur un relevé.</small>`:''}
  <div class="reviewBar">${receipt?'<p id="ticketSum"></p>':''}<p id="reviewMessage"  role="alert" class="neg"></p>
  <div class="actions"><button type="button" id="skipDoc">Document seul</button><button class="primary" id="acceptDoc">${receipt?'Valider dans Courses':'Valider dans le journal'}</button></div></div></form>`)
  const form=$('#review'),list=$('#docLines'),message=$('#reviewMessage')
  const rowsHere=()=>[...list.children]
  const val=(row,key)=>row.querySelector('[name="'+key+'"]').value.trim()
  const readRows=()=>rowsHere().map(r=>[val(r,'article').toUpperCase(),Number(val(r,'qty')),cents(val(r,'price')),cents(val(r,'discount'))])
  function recalc(){
   if(!receipt)return
   const total=ticketSum(readRows()),line=$('#ticketSum')
   line.textContent=rowsHere().length+' lignes · '+money(total)+(parsed.total==null?' · Aucun total imprimé reconnu':total===parsed.total?' · Total vérifié':' · Ticket '+money(parsed.total)+' · Écart '+money(total-parsed.total))
   line.className=total===parsed.total?'pos':'neg'
  }
  function append(x){
   const el=document.createElement('div')
   list.append(el)
   if(receipt){
    el.className='scanLine'
    const [n,q,p,d]=x||['',1,0,0]
    const dec='inputmode="decimal" pattern="[0-9]{1,6}([,.][0-9]{1,2})?" required'
    el.innerHTML=`<input name="article" aria-label="Article" maxlength="120" required value="${esc(n)}"><input name="qty" type="number" aria-label="Quantité" min="1" max="9999" required value="${q}"><input name="price" aria-label="Prix unitaire" ${dec} value="${euros(p)}"><input name="discount" aria-label="Remise" ${dec} value="${euros(d)}"><button type="button" aria-label="Retirer cet article">×</button>`
    el.querySelector('button').onclick=()=>{el.remove();recalc()}
   }else{
    x??={name:'',kind:'expense',date:month+'-01',value:0,cat:'Autres achats'}
    el.className='scanOp'
    const status=type===kinds[0]||bank?'paid':'planned'
    const already=rawItems(data,x.date.slice(0,7)).some(t=>t.actual===x.value&&t.kind===x.kind)
    el.innerHTML=`<label class="includePay"><input name="include" type="checkbox" ${already||x.unknown?'':'checked'}>${already?'Même montant déjà payé · vérifier':x.unknown?'Sens du paiement à vérifier':'Inclure cette opération'}</label>
    <div class="fields">${field('name','Libellé',x.name,'maxlength="180"','full')}${field('date','Date',x.date,'type="date"')}${amount('amount','Montant',x.value,false)}
    ${select('kind','Sens',['expense','income','transfer'].map(k=>opt(k,types[k],x.kind)).join(''))}
    ${select('cat','Catégorie',options(categories(),x.cat))}${select('status','Statut',opt('planned','Prévu',status)+opt('paid','Réel',status),'full')}<label class="full">Affectation<select name="link"></select></label></div>`
    const links=()=>{
     const k=val(el,'kind'),dt=val(el,'date').slice(0,7)
     const possible=monthOK(dt)?rawItems(data,dt).filter(t=>t.kind===k&&t.actual==null):[]
     possible.sort((a,b)=>Math.abs(a.plan-x.value)-Math.abs(b.plan-x.value))
     el.querySelector('[name=link]').innerHTML=`<option value="">Nouvelle opération</option>`+possible.map(t=>`<option value="${esc(t.id)}">${esc(t.name)} · ${money(t.plan)}</option>`).join('')
    }
    el.querySelector('[name=date]').onchange=links
    el.querySelector('[name=kind]').onchange=()=>{el.querySelector('[name=cat]').value=classify(val(el,'name'),val(el,'kind')==='income');links()}
    links()
   }
  }
  lines.forEach(append);recalc()
  form.oninput=recalc
  $('#extraLine').onclick=()=>{append();recalc();list.lastChild.querySelector('input:not([type=checkbox])').focus()}
  $('[name=reviewType]').onchange=e=>{type=e.target.value;draw()}
  const saveType=async()=>{
   if(item.type===type)return
   const box=await storePaper('get',docId)
   const {id,...meta}=item
   box.info=await protect(new TextEncoder().encode(JSON.stringify({...meta,type})))
   await storePaper('put',docId,box)
   item.type=type
  }
  $('#skipDoc').onclick=async()=>{try{await saveType();done()}catch{message.textContent='Enregistrement impossible.'}}
  form.onsubmit=async e=>{
   e.preventDefault()
   const ops=[]
   let ticket
   message.textContent=''
   if(receipt){
    const rows=readRows(),date=val(form,'purchase'),store=val(form,'shop'),total=ticketSum(rows)
    if(!monthOK(date.slice(0,7))||!store||!rows.length||rows.some(([n,q,p,d])=>!n||d>q*p)||!Number.isSafeInteger(total)||total>1e11){message.textContent='Vérifiez les articles, le magasin et les remises.';return}
    if(data.receipts?.some(t=>t.date===date&&(ref&&ref===t.ref||JSON.stringify(t.rows)===JSON.stringify(rows)))){message.textContent='Ce ticket figure déjà dans Courses.';return}
    if(parsed.total!==null&&parsed.total!==total&&!confirm('Le total diffère du ticket. Importer seulement les articles affichés ?'))return
    ticket={store,date,rows,ref:ref||docId.slice(0,8),docId}
    if(form.elements.charge.checked)ops.push({date,name:store,cat:'Courses',value:total,kind:'expense'})
   }else{
    for(const el of rowsHere()){
     if(!el.querySelector('[name=include]').checked)continue
     const date=val(el,'date'),value=cents(val(el,'amount')),name=val(el,'name'),kind=val(el,'kind'),cat=val(el,'cat'),link=val(el,'link')
     if(!name||!monthOK(date.slice(0,7))||!value||!Number.isSafeInteger(value)||value>1e11){message.textContent='Vérifiez les dates, les libellés et les montants.';return}
     if(link&&ops.some(o=>o.link===link&&o.date.slice(0,7)===date.slice(0,7))){message.textContent='Deux paiements visent la même prévision.';return}
     ops.push({name,date,value,kind,cat,link,planned:val(el,'status')==='planned'})
    }
    if(!ops.length){message.textContent='Cochez au moins une opération à intégrer.';return}
   }
   if(data.receipts?.some(t=>t.docId===docId)||data.entries.some(t=>t.docId===docId)){
    message.textContent='Ce document a déjà été intégré.';return
   }
   if(ops.some(o=>!o.planned&&rawItems(data,o.date.slice(0,7)).some(t=>t.actual===o.value&&t.kind===o.kind&&t.day===+o.date.slice(-2)))&&!confirm('Un montant identique existe déjà à cette date. Continuer ?'))return
   $('#acceptDoc').disabled=true
   const before=data
   try{
    await saveType()
    await change(type+' · '+(receipt?ticket.rows.length+' articles':ops.length+' opération(s)'),d=>{
     if(ticket)(d.receipts??=[]).push(ticket)
     for(const o of ops){
      const start=o.date.slice(0,7),day=Number(o.date.slice(-2))
      const planned=o.link&&rawItems(d,start).find(t=>t.id===o.link)
      const entry=planned||{id:uid(),kind:o.kind,cat:o.cat,name:o.name,plan:o.value,flex:false,note:''}
      d.entries.push({...entry,start,end:start,day,plan:o.planned?o.value:entry.plan,actual:o.planned?null:o.value,step:1,single:true,docId})
     }
    })
    if(data!==before){
     if(!done(true)){
      if(ticket)ticketBook()
      else{goMonth(ops[0].date.slice(0,7));go(1)}
     }
    }
   }catch{message.textContent='Impossible de valider ce document.'}
   if(data===before)$('#acceptDoc').disabled=false
  }
 }
 draw()
}


function installPull(){
 let origin=null,dy=0,indicator=null
 const reset=()=>{
  origin=null;dy=0
  indicator?.remove();indicator=null
 }
 document.addEventListener('touchstart',e=>{
  reset()
  if(dialog.open||window.scrollY>0||e.touches.length!==1||window.visualViewport?.scale>1||e.target.closest('input,textarea,select,[contenteditable=true],iframe'))return
  for(let n=e.target;n&&n!==document.body;n=n.parentElement)if(n.scrollTop>0)return
  origin={x:e.touches[0].clientX,y:e.touches[0].clientY}
 },{passive:true})
 document.addEventListener('touchmove',e=>{
  if(!origin)return
  if(e.touches.length!==1||dialog.open||window.scrollY>0)return reset()
  const t=e.touches[0],distance=t.clientY-origin.y
  if(distance<=0||Math.abs(t.clientX-origin.x)>distance)return reset()
  if(e.cancelable)e.preventDefault()
  dy=distance
  if(!indicator){
   indicator=document.createElement('div')
   indicator.id='pullMap';indicator.setAttribute('role','status')
   document.body.append(indicator)
  }
  indicator.style.transform='translate(-50%,'+Math.min(72,dy*.72)+'px)'
  indicator.textContent=dy>=90?'↑ Relâcher pour rafraîchir':'↓ Tirer pour rafraîchir'
 },{passive:false})
 document.addEventListener('touchcancel',reset,{passive:true})
 document.addEventListener('touchend',()=>{
  const ready=dy>=90&&!dialog.open
  reset()
  if(ready)refreshMap()
 },{passive:true})
}
installPull()


function splitMarkup(title='Subdiviser le montant'){
 return `<details class="full" id="split"><summary>${title}</summary><div id="parts"></div><button class="soft" type="button" id="plusPart">+ Ajouter une ligne</button><p class="small" id="partSum"></p></details>`
}
function wireSplit(initial,onChange){
 const list=$('#parts'),more=$('#plusPart')
 if(!list?.append)return
 function read(){
  return [...list.children].map(row=>({name:row.children[0].value.trim(),amount:cents(row.children[1].value),cat:row.querySelector('select')?.value}))
 }
 function update(){
  const parts=read(),sum=partsTotal(parts)
  $('#partSum').textContent=parts.length?'Total · '+(Number.isFinite(sum)?money(sum):'À vérifier'):''
  onChange(parts,sum)
 }
 function append(p){
  const row=document.createElement('div')
  row.className='splitRow'
  row.innerHTML=`<input placeholder="Libellé" aria-label="Libellé de la subdivision" required maxlength="80" value="${esc(p?.name)}"><input aria-label="Montant de la subdivision" inputmode="decimal" required pattern="[0-9]{1,9}([,.][0-9]{1,2})?" placeholder="0,00" value="${p?euros(p.amount):''}"><button type="button" aria-label="Retirer la ligne" class="danger">×</button>`
  row.lastChild.onclick=()=>{row.remove();update()}
  if(list.closest('.amexPanel')){
   const picker=document.createElement('select')
   picker.setAttribute('aria-label','Catégorie de l’achat')
   picker.innerHTML=options(categories().filter(c=>!c.startsWith('Revenus')),'Autres achats')
   row.append(picker)
  }
  list.append(row)
 }
 initial.forEach(append)
 if(initial.length)$('#split').open=true
 list.oninput=update;more.onclick=()=>{append();update();list.lastChild.firstChild.focus()}
 update()
 return read
}
function reportMonth(onlyCard){
 const to=shift(m,1),draft=structuredClone(data)
 let summary
 try{summary=carry(draft,m,onlyCard);validate(draft)}catch(e){return alert(e.message)}
 const after=totals(draft,to),before=totals(data,to),card=after.rows.find(isCard)
 modal(onlyCard?'Reporter American Express':'Reporter le mois',`<div class="full"><b>${label(m)} → ${label(to)}</b>
 <p>${summary.copied} lignes prévues · ${summary.replaced} montants ou libellés remplacés · ${summary.protected} lignes protégées.</p>
 ${onlyCard?`<h3>American Express · ${money(card.plan)}</h3>${after.rows.filter(x=>x.included).map(e=>`<div class="pair"><span>${esc(e.name)}</span><b>${money(e.value)}</b></div>`).join('')}`:''}
 <p>Reste de ${label(to)} · ${money(before.balance)} → <b>${money(after.balance)}</b></p>
 <small>Les prévisions correspondantes sont remplacées. Les lignes déjà pointées, les échéanciers automatiques et les autres lignes du mois suivant sont conservés. Les paiements, justificatifs et soldes ne sont pas copiés.</small></div>`,async()=>{
  if(await change('Report · '+label(m)+' → '+label(to),d=>carry(d,m,onlyCard),to))go(1)
 },'','Confirmer le report')
}
function safety(){
 modal('Marge de sécurité',amount('reserve','Réserve mensuelle',data.reserve)+`<small>Dates incluses. Laissez vide pour une réserve permanente.</small>`+field('start','Début',data.reserveStart,'type="month"')+field('end','Dernier mois d’épargne',data.reserveEnd,'type="month"'),x=>{
  if(x.start&&x.end&&x.start>x.end)return alert('La fin doit suivre le début.')
  change('Réserve · '+money(cents(x.reserve)),d=>Object.assign(d,{reserve:cents(x.reserve),reserveStart:x.start,reserveEnd:x.end}))
 })
}
function lunch(){
 const candidates=rawItems(data,m).filter(e=>e.kind==='income'&&/carte.*d[eé]jeuner|ticket.*restaurant|titre.*restaurant/i.test(e.name))
 const e=candidates.find(t=>t.meal)||candidates[0]
 const initial=e?.parts?.length?e.parts:[{name:'Carte 1',amount:e?.plan||0},{name:'Carte 2',amount:0}]
 let get
 modal('Cartes déjeuner',`<p class="full">${label(m)} · ${e?'Crédit actuel '+money(e.plan):'Nouvelle ligne de revenus'}<br>Indiquez le titulaire et le montant de chaque carte. La somme sera comptée une seule fois.${e?.actual!=null?' Le réel est conservé.':''}</p>`+splitMarkup('Titulaires et crédits')+select('scope','Durée',opt('one','Ce mois uniquement','one')+opt('future','Ce mois et les suivants','one'),'full'),x=>{
  const parts=get()
  if(!parts.length||parts.some(p=>!p.name))return alert('Indiquez le titulaire de chaque carte.')
  if(e&&e.plan!==partsTotal(parts)&&!confirm('Remplacer '+money(e.plan)+' par '+money(partsTotal(parts))+' de cartes déjeuner ?'))return
  const entry={...e,id:e?.id||uid(),name:e?.name||'Carte déjeuner',cat:e?.cat||'Revenus',kind:'income',meal:true,parts,plan:partsTotal(parts),start:m,step:1,end:x.scope==='one'?m:null,actual:e?.actual??null}
  delete entry.value;delete entry.single;delete entry.pointOnly
  change('Cartes déjeuner · '+money(entry.plan),d=>{
   revise(d,e,entry,m,x.scope)
   const basket=d.baskets?.[m]
   if(basket?.funding){
    const others=basket.funding.filter(f=>f.method!=='Carte déjeuner')
    const previous=basket.funding.filter(f=>f.method==='Carte déjeuner')
    const updated=parts.map((p,i)=>({source:p.name,method:'Carte déjeuner',planned:p.amount,collected:previous[i]?.collected||0,paid:previous[i]?.paid||0,external:false}))
    basket.funding=[...updated,...previous.slice(parts.length).filter(f=>f.paid||f.collected),...others]
   }
  })
 },e?btn('manual:'+rows.findIndex(t=>t.id===e.id),'Modifier la ligne','','soft'):'')
 get=wireSplit(initial,()=>{})
}
function allocate(){
 const total=totals(data,m),limit=Math.max(0,total.balance-reserveAt(data,m)),loans=data.loans||[]
 modal('Affecter le reste',`<div class="full tip">Disponible après réserve · <b>${money(limit)}</b><small>Crée une prévision pour ${label(m)}. Aucun virement bancaire ne sera effectué.</small></div>`+select('dest','Destination',opt('save','Épargne','save')+loans.map((l,i)=>opt(String(i),'Remboursement anticipé · '+esc(l.name)+' · '+money(loanLeft(data,l,m)),null)).join(''),'full')+amount('sum','Montant',limit)+field('day','Jour','','type="number" min="1" max="31"')+`<p id="afterSum" class="full"></p>${loans.length?'':btn('loans','Ajouter un emprunt','','soft')}`,x=>{
  const value=cents(x.sum),loan=loans[+x.dest]
  if(!value||value>limit)return alert('Le montant doit rester dans la marge disponible.')
  if(loan){
   const pending=rawItems(data,m).filter(t=>t.prepay===loan.id&&t.actual==null).reduce((sum,t)=>sum+t.plan,0)
   if(value>loanLeft(data,loan,m)-pending)return alert('Le montant dépasse le capital restant après les remboursements anticipés déjà prévus.')
  }
  const name=loan?'Remboursement anticipé · '+loan.name:'Mise de côté'
  change(name+' · '+money(value),d=>d.entries.push(oneMonth({id:uid(),kind:'expense',name,cat:loan?'Crédits et dettes':'Épargne',plan:value,day:+x.day,prepay:loan?.id,allocation:true},m)))
 })
 const input=dialog.querySelector('[name=sum]')
 input.oninput=()=>$('#afterSum').textContent='Reste prévisionnel après affectation · '+money(total.balance-cents(input.value))
 input.oninput()
}
function loansPage(){
 const loans=data.loans||[]
 modal('Emprunts en cours',`<div class="pair"><b>Capital restant · ${money(loans.reduce((s,l)=>s+loanLeft(data,l,m),0))}</b>${btn('loan','Ajouter','Plus','primary')}</div><p class="small">Au terme de ${label(m)}, après les paiements pointés. Les remboursements anticipés sont déduits du capital une fois en réel.</p>
 ${loans.map((l,i)=>`<button class="line" data-do="loan:${i}"><span class="grow"><b>${esc(l.name)}</b><small>${l.term} mois · ${l.custom?'Tableau personnel':l.rate+' %'}</small></span><b>${money(loanLeft(data,l,m))}</b></button>`).join('')||'<p>Ajoutez un crédit et associez sa mensualité au journal.</p>'}
 ${btn('allocate','Affecter le reste','','soft')}`)
}
function loanForm(index){
 const loan=data.loans?.[index],choices=rawItems(data,m).filter(x=>x.kind==='expense'&&!isCard(x)&&!x.prepay&&!x.autoLoan)
 const pick=loan?.payment||'auto'
 modal(loan?'Modifier l’emprunt':'Nouvel emprunt',
 field('name','Organisme ou libellé',loan?.name,'required maxlength="75"','full')+amount('capital','Capital de départ',loan?.capital)+field('start','Première échéance',loan?.start||m,'type="month" required')+
 select('mode','Tableau',opt('auto','Mensualités constantes',loan?.custom?'custom':'auto')+opt('custom','Tableau personnel',loan?.custom?'custom':'auto'),'full')+
 `<div class="fields full" id="autoLoan">${field('term','Durée en mois',loan?.term||12,'type="number" min="1" max="600" required')}${field('rate','Taux annuel (%)',loan?.rate||0,'inputmode="decimal" required')}</div>
 <label class="full" id="customLoan">Une ligne par mois · capital remboursé et intérêts en euros<textarea name="schedule" rows="5" placeholder="100,00 ; 3,50&#10;100,00 ; 1,75">${esc(loan?.custom?.map(x=>euros(x.capital)+' ; '+euros(x.interest)).join('\n'))}</textarea></label>`+
 select('payment','Mensualité dans le journal',opt('auto','Créer les échéances',pick)+choices.map(x=>opt(esc(x.id),'Lier à '+esc(x.name)+' · '+money(x.plan),pick)).join('')+(loan&&pick!==loan.id&&!choices.some(x=>x.id===pick)?opt(esc(pick),'Conserver le lien',pick):''),'full')+
 `<div id="loanPreview" class="full"></div><small class="full">Estimation hors assurance et frais, à partir du capital saisi. Si la mensualité existe déjà, liez-la pour éviter un doublon. Après un remboursement anticipé, actualisez le tableau avec celui du prêteur.</small>`,()=>{
  try{
   const l=read(),plan=amortize(l)
   if(!l.name)throw Error('Indiquez un libellé.')
   if(data.loans?.some(a=>a.id!==l.id&&a.payment===l.payment))throw Error('Cette ligne est déjà liée à un crédit.')
   if(loan&&loan.payment!==l.payment&&data.entries.some(x=>x.id===loan.payment&&x.actual!=null))throw Error('Conservez le lien existant pour préserver les paiements réels.')
   change('Emprunt · '+l.name,d=>{
    d.loans??=[]
    if(loan)d.loans[index]=l
    else d.loans.push(l)
    d.entries=d.entries.filter(x=>x.autoLoan!==l.id||x.actual!=null)
    if(l.payment===l.id)for(const x of plan){
     if(rawItems(d,x.date).some(t=>t.id===l.id&&t.actual!=null))continue
     d.entries.push(oneMonth({id:l.id,autoLoan:l.id,name:l.name,cat:'Crédits et dettes',kind:'expense',plan:x.total},x.date))
    }
   })
  }catch(e){alert(e.message)}
 },btn('loans','Retour','','soft'))
 const f=dialog.querySelector('form'),id=loan?.id||uid()
 function read(){
  const x=Object.fromEntries(new FormData(f)),capital=cents(x.capital)
  const custom=x.mode==='custom'?x.schedule.trim().split(/\r?\n/).map(line=>{
   const a=line.trim().split(/\s*;\s*|\s+/)
   if(!/^\d+([,.]\d{1,2})?$/.test(a[0])||a.length>2||a[1]&&!/^\d+([,.]\d{1,2})?$/.test(a[1]))throw Error('Exemple de ligne · 100,00 ; 3,50')
   return {capital:cents(a[0]),interest:cents(a[1]||0)}
  }):null
  const term=custom?.length||+x.term,rate=custom?0:Number(x.rate.replace(',','.'))
  if(!Number.isInteger(term)||term<1||term>600||!monthOK(x.start)||!monthOK(shift(x.start,term-1))||!Number.isFinite(rate)||rate<0||rate>100||!Number.isSafeInteger(capital)||capital<=0)throw Error('Vérifiez le capital, le taux et la durée.')
  return {id,name:x.name.trim(),capital,term,rate,custom,start:x.start,payment:x.payment==='auto'?id:x.payment}
 }
 function preview(){
  const custom=f.elements.mode.value==='custom'
  $('#autoLoan').style.display=custom?'none':'grid';$('#customLoan').style.display=custom?'grid':'none'
  f.elements.rate.disabled=f.elements.term.disabled=custom
  try{
   const l=read(),plan=amortize(l)
   $('#loanPreview').innerHTML=`<b>${money(plan[0].total)} à la première échéance</b> · intérêts ${money(plan.reduce((s,x)=>s+x.interest,0))}
   <div class="table loanTable"><table><tr><th>Mois</th><th>À payer</th><th>Capital</th><th>Intérêts</th><th>Reste prévu</th></tr>${plan.map(x=>`<tr><td>${label(x.date)}</td><td>${money(x.total)}</td><td>${money(x.capital)}</td><td>${money(x.interest)}</td><td>${money(x.left)}</td></tr>`).join('')}</table></div>`
  }catch(e){$('#loanPreview').textContent=e.message}
 }
 f.oninput=preview;preview()
}


function monthTickets(){
 return (data.receipts||[]).filter(t=>t.date.slice(0,7)===m)
}
function groceryPanel(old,chosen){
 const tickets=monthTickets()
 const card=rawItems(data,m).find(t=>t.meal||t.kind==='income'&&/carte.*d[eé]jeuner/i.test(t.name))
 const budget=old?.limit??chosen?.plan??card?.value??0
 return `<section class="foodBudget"><div class="fields">${amount('limit','Enveloppe du mois',budget)}<div><small>Encore disponible</small><b id="availableFood"></b></div></div>
 <div class="track"><div id="spentBar"></div></div><small id="foodStatus"></small>
 <details><summary>Financement, collecte et paiements</summary>
 <p class="small">Indiquez les fonds prévus, la somme reçue et le moyen de paiement. La colonne « Payé » est réservée aux achats sans ticket intégré.</p>
 <div id="funds"></div><button type="button" class="soft" id="moreFunds">+ Financement</button><p id="fundSummary"></p>
 ${tickets.length?'<b>Tickets déduits de l’enveloppe</b>':'<small>Les tickets de ce mois seront déduits automatiquement.</small>'}
 ${tickets.map((t,i)=>`<label class="box"><input class="spentTicket" type="checkbox" value="${i}" ${old?.excluded?.includes(t.docId||t.ref)?'':'checked'}>${shortDate(t.date)} · ${esc(t.store)} · ${money(ticketSum(t.rows))}</label>`).join('')}
 </details></section>`
}
function fundingEditor(old,update){
 const area=$('#funds'),tickets=monthTickets()
 const card=rawItems(data,m).find(t=>t.meal||t.kind==='income'&&/carte.*d[eé]jeuner/i.test(t.name))
 const methods=['Carte déjeuner','Carte bancaire','Espèces','Virement','American Express','Autre']
 const add=(x={})=>{
  const row=document.createElement('div')
  row.className='fund'
  row.innerHTML=`<div class="fields">${field('source','Source',x.source||'','required maxlength="60" placeholder="Titulaire, famille…"')}${select('method','Paiement',options(methods,x.method||methods[1]))}</div>
  <div class="fundNums">${amount('planned','Prévu',x.planned||0)}${amount('collected','Reçu',x.collected||0)}${amount('paid','Payé',x.paid||0)}</div>
  <div class="pair"><label class="box"><input type="checkbox" name="external" ${x.external?'checked':''}>Part d’un tiers hors revenus</label><button type="button" class="danger">Retirer</button></div>`
  row.querySelector('button').onclick=()=>{row.remove();update()}
  area.append(row)
 }
 const defaults=(card?.parts?.length?card.parts:card?[{name:card.name,amount:card.value}]:[]).map(x=>({source:x.name,method:methods[0],planned:x.amount,collected:card.actual!=null&&card.actual===card.plan?x.amount:0}))
 if(old?.third)defaults.push({source:'Participation',planned:old.third,external:true})
 ;(old?.funding??defaults).forEach(add)
 $('#moreFunds').onclick=()=>{add();area.lastChild.querySelector('input').focus()}
 return ()=>{
  const funding=[...area.children].map(el=>{
   const field=n=>el.querySelector('[name="'+n+'"]')
   return {source:field('source').value.trim(),method:field('method').value,external:field('external').checked,planned:cents(field('planned').value),collected:cents(field('collected').value),paid:cents(field('paid').value)}
  })
  let spent=0
  const excluded=[]
  dialog.querySelectorAll('.spentTicket').forEach((input,i)=>{
   if(input.checked)spent+=ticketSum(tickets[i].rows)
   else excluded.push(tickets[i].docId||tickets[i].ref)
  })
  const total=k=>funding.reduce((s,f)=>s+f[k],0)
  const third=funding.reduce((s,f)=>s+(f.external?f.planned:0),0)
  const limit=cents($('#groceries').elements.limit.value)
  spent+=total('paid')
  const remain=limit-spent
  $('#availableFood').textContent=money(remain)
  $('#availableFood').className=remain<0?'neg':'pos'
  $('#spentBar').style.width=Math.min(100,spent/Math.max(1,limit)*100)+'%'
  $('#fundSummary').textContent='Prévu '+money(total('planned'))+' · reçu '+money(total('collected'))+' · à collecter '+money(Math.max(0,total('planned')-total('collected')))+' · non financé '+money(Math.max(0,limit-total('planned')))
  return {limit,funding,third,spent,excluded}
 }
}


function openInvalid(e){const panel=e.target.closest('details');if(panel)panel.open=true}

let expert=false,section=0,trial=null
try{expert=localStorage.getItem('map-view')==='expert'}catch{}
const viewName=()=>expert?'Expert':'Simple'
const ledger=()=>trial?trial.base:data
const sectionName=i=>sections[i]?.[0]||['American Express','Virements internes'][i-12]
const sectionIcon=i=>sections[i]?.[1]||(i===12?'CreditCard':'ArrowLeftRight')
function navBar(){
 const links=expert?[[0,'Accueil'],[5,'Budget'],[1,'Journal'],[8,'Analyses'],[7,'Simuler']]:[[0,'Accueil'],[5,'Budget'],[1,'Journal'],[3,'Projets']]
 return links.map(([i,n])=>btn('page:'+i,n,tabs[i],page===i||i===5&&page===6?'active':'')).join('')
}
function switcher(){
 return `<div class="modes" aria-label="Mode d’affichage">${['Simple','Expert'].map((name,i)=>`<button type="button" aria-pressed="${Number(expert)===i}" data-do="mode:${i}">${name}</button>`).join('')}</div>`
}
function menu(){
 const open=blank||vaultKey
 const link=(i,name)=>btn('page:'+i,name||pages[i],tabs[i],page===i?'active':'')
 const space=i=>btn('section:'+i,sectionName(i),sectionIcon(i),page===6&&section===i?'active':'')
 modal('MAP · V14',`${switcher()}<p class="small modeNote">${expert?'Tableaux détaillés, analyses et projections.':'Les essentiels du mois. Les deux vues partagent les mêmes données.'}</p>
 ${open?`<div class="menuList">
 ${link(0,'Accueil')}${link(5,'Mon budget')}${link(1,'Journal')}${link(7,'Simulations')}
 <h3>Mes tableaux</h3>
 ${expert?[0,2,12,3,8,4,11].map(space).join(''):[2,11].map(space).join('')}
 ${link(3,'Projets et réserve')}${expert?link(8)+link(2)+link(4):''}
 <h3>Outils</h3>
 ${trial?'':btn('docs','Documents','FileText')}${btn('chat','Discuter avec MAP','Lightbulb')}
 ${btn('opening','Solde de début de mois','Wallet')}${btn('carry','Reporter le mois','ArrowRight')}
 ${trial?'':btn('invite','Inviter une personne','ArrowLeftRight')+btn('settings','Mes données','Settings2')}
 </div>`:''}
 <hr><div class="menuList">${btn('private','Mon budget privé','LockKeyhole',blank?'':'active')}${btn('blank','Version vide','LayoutDashboard',blank?'active':'')}${vaultKey?btn('lock','Verrouiller','LockKeyhole'):''}</div>`)
 dialog.className='drawer'
}
function modeStrip(t){
 const normal=btn('menu',viewName()+' · V14','SlidersHorizontal','modeBadge','Changer de vue')
 if(!trial)return `<div class="switchLine">${normal}${page===7?'':btn('newTrial','Simuler un changement','ArrowLeftRight','link')}</div>`
 const delta=t.balance-totals(trial.base,m).balance
 return `<aside class="trialBar"><div><b>Simulation · ${esc(trial.record.title)}</b><small>Budget inchangé · écart du mois ${signed(delta)}</small></div><div>${btn('page:7','Comparer','','soft')}${btn('exitTrial','Quitter','','link')}</div></aside>`
}
function openSection(i){
 if(!Number.isInteger(i)||i<0||i>13)return
 section=i;dialog.close();go(6)
}
function miniTools(){
 return `<section class="card"><div class="pair"><h2>Mon budget</h2>${btn('page:5','Tous les postes','ArrowRight','link')}</div><div class="shortcuts">${[[2,'Courses'],[12,'Amex'],[3,'Emprunts'],[11,'Épargne']].map(([i,n])=>btn('section:'+i,n,sectionIcon(i),'soft')).join('')}</div></section>`
}
function kpis(values){
 return `<div class="kpis">${values.map(([k,v])=>`<div><small>${k}</small><b class="${v<0?'neg':''}">${money(v)}</b></div>`).join('')}</div>`
}
function budgetTable(t){
 const groups=cashGroups(t.rows)
 const row=g=>`<button class="budgetRow ${expert?'detailed':''}" data-do="section:${g.id}"><span>${icon(sectionIcon(g.id))}<span>${sectionName(g.id)}<small>${g.counted.length} opération${g.counted.length>1?'s':''}${g.members.some(x=>x.included)?' · hors achats Amex':''}</small></span></span>${expert?`<span>${money(g.plan)}</span><span>${money(g.actual)}</span>`:''}<strong>${money(g.value)}</strong>${icon('ChevronRight',15)}</button>`
 return `<section class="card">${kpis([['Revenus',t.income],['Sorties',t.expense],['Reste',t.balance]])}
 <div class="pair journalTools"><p class="small">Le réel remplace le prévu dès le pointage. Le débit Amex est compté une seule fois.</p>${btn('carry','Reporter le mois','ArrowRight','soft')}</div>
 <div class="budgetRow headings ${expert?'detailed':''}"><span>Tableau</span>${expert?'<span>Prévu</span><span>Réel</span>':''}<span>Retenu</span><span></span></div>
 ${groups.slice(0,13).map(row).join('')}${groups[13].members.length?row(groups[13]):''}
 <div class="pair sp">${btn('page:1','Voir le journal','ListChecks','soft')}${btn('section:12','Cartes et paiements','CreditCard','link')}</div></section>`
}
function specialist(t){
 const group=cashGroups(t.rows)[section],id=section
 const specific={
  0:btn('lunch','Cartes déjeuner','CreditCard','soft'),
  2:btn('basket','Préparer mes courses','ShoppingCart','primary')+btn('tickets','Tickets','ReceiptText','soft'),
  3:btn('loans','Échéanciers et emprunts','Wallet','primary')+btn('allocate','Rembourser','','soft'),
  11:btn('allocate','Affecter le reste','PiggyBank','primary')+btn('page:3','Projets et réserve','Target','soft'),
  12:btn('amex','Composer Amex','CreditCard','primary')+btn('lunch','Cartes déjeuner','','soft')
 }
 const all=group.members
 const paid=all.filter(x=>x.included),independent=all.filter(x=>!x.included&&x.kind!=='detail'),details=all.filter(x=>!x.included&&x.kind==='detail')
 const cardLines=t.rows.filter(x=>x.included)
 const explain=`<p class="small">${trial?'Les changements restent dans cette simulation.':'Les montants enregistrés alimentent directement le budget.'}${id===12?' Le journal ne déduit que le prélèvement.':''}</p>`
 const lineTable=entries=>`<div class="table linked"><table><thead><tr><th>Opération</th><th>Prévu</th><th>Réel</th><th>Retenu</th></tr></thead><tbody>${entries.map(e=>`<tr><td>${btn('edit:'+rows.indexOf(e),esc(e.name),'','link')}<small>${esc(e.cat)}${e.day?' · le '+e.day:''}${e.account?' · '+esc(e.account):''}</small>${e.parts?.length?`<details><summary>${e.parts.length} subdivisions</summary>${e.parts.map(x=>`<small>${esc(x.name)} · ${money(x.amount)}</small>`).join('')}</details>`:''}</td><td>${money(e.plan)}</td><td>${e.actual==null?'—':money(e.actual)}</td><td><b>${money(e.value)}</b></td></tr>`).join('')}</tbody></table></div>`
 const display=entries=>expert?lineTable(entries):list(entries)
 let extra=''
 if(id===2){
  const b=data.baskets?.[m],spent=monthTickets().filter(t=>!b?.excluded?.includes(t.docId||t.ref)).reduce((s,t)=>s+ticketSum(t.rows),0)+(b?.funding||[]).reduce((s,f)=>s+f.paid,0)
  extra=`<p>Enveloppe · ${money(b?.limit??group.plan)} &nbsp; · &nbsp; Encore disponible <b>${money((b?.limit??group.plan)-spent)}</b></p>`
 }
 if(id===3)extra=`<p>Capital restant suivi · <b>${money((data.loans||[]).reduce((s,l)=>s+loanLeft(data,l,m),0))}</b></p>`
 if(id===8)extra=`<p>Sur 12 mois, achats Amex inclus · <b>${money(scenarioYear(data,m).reduce((s,x)=>s+allocationByCategory(items(data,x.date))[8],0))}</b></p>`
 if(id===11)extra=`<p>Réserve du mois · ${money(reserveAt(data,m))} &nbsp; · &nbsp; Épargne déclarée sur les projets · ${money(data.goals.reduce((s,g)=>s+g.saved,0))}</p>`
 if(id===12)extra=t.rows.filter(e=>e.meal||e.kind==='income'&&/carte.*d[eé]jeuner/i.test(e.name)).map(e=>`<p>${esc(e.name)} · ${money(e.value)} ${(e.parts||[]).map(x=>`<small>${esc(x.name)} · ${money(x.amount)}</small>`).join(' ')}</p>`).join('')
 return `<section class="card spaces"><div class="pair">${btn('page:5','← Mon budget','','link')}${btn('page:1','Journal','ListChecks','link')}</div>
 ${kpis([['Prévu',group.plan],['Réel',group.actual],['Retenu',group.value]])}${explain}
 <div class="toolSet">${specific[id]||''}${id!==12?btn('sectionAdd','Ajouter une ligne','Plus',specific[id]?'soft':'primary'):''}${id===8?btn('amex','Rattacher à Amex','CreditCard','soft'):''}</div>${extra}
 ${independent.length?display(independent):'<p class="small">Aucune opération directe ce mois-ci.</p>'}
 ${paid.length?`<h3>Inclus dans Amex · ${money(paid.reduce((s,x)=>s+x.value,0))}</h3>${display(paid)}`:''}
 ${id===12&&cardLines.length?`<h3>Détail du prélèvement</h3>${display(cardLines)}`:''}
 ${details.length?`<details><summary>Détails hors total (${details.length})</summary>${display(details)}</details>`:''}
 </section>`
}
function addToSection(){
 edit()
 const f=dialog.querySelector('form').elements
 f.cat.value=sections[section]?.[2]||'Virement interne'
 f.kind.value=section===0?'income':section===13?'transfer':'expense'
 if([2,4,9,11].includes(section)){f.scope.value='one';f.scope.onchange()}
}
function analysisView(t){
 const sums=allocationByCategory(t.rows),ranked=sums.map((v,i)=>({i,v})).filter(x=>x.v).sort((a,b)=>b.v-a.v)
 return `<section class="card spaces"><h2>Où va l’argent ?</h2>${kpis([['Sorties',t.expense],['Déjà réglé',t.rows.filter(e=>e.kind==='expense').reduce((s,e)=>s+(e.actual??0),0)],['Après réserve',t.balance-reserveAt(data,m)]])}
 <p class="small">Chaque achat Amex est classé selon sa nature. Le solde non ventilé ou l’écart avec le débit réel reste sur Amex.</p>
 ${ranked.map(({v,i})=>`<button class="analysisLine" data-do="section:${i}"><span>${i===12?'Amex · à répartir ou écart':sectionName(i)}</span><b>${money(v)}</b><span class="track"><span style="width:${Math.min(100,Math.max(0,100*v/Math.max(1,t.expense)))}%"></span></span></button>`).join('')||'<p>Aucune dépense enregistrée ce mois-ci.</p>'}
 ${btn('page:2','Prévisions sur 12 mois','ChartColumn','soft')}</section>`
}


function signed(v){return (v>0?'+ ':'')+money(v)}
function revisionOf(db){return db.revision||'initial'}
async function saveTrial(record,base){
 const scenarios=[...(base.scenarios||[])]
 const index=scenarios.findIndex(s=>s.id===record.id)
 if(index<0)scenarios.push(record)
 else scenarios[index]=record
 const next={...base,scenarios}
 await persist(next)
 return next
}
async function saveWorkingCopy(d){
 if(!trial){d.revision=uid();await persist(d);return}
 checkTrial(data,d)
 const record={...trial.record,copy:d}
 const next=await saveTrial(record,trial.base)
 trial={base:next,record}
}
function nameTrial(duplicate=false){
 const base=ledger()
 modal('Nouvelle simulation',field('title','Nom du scénario','','required maxlength="60" placeholder="Ex. Solder un crédit en février"','full')+
 `<p class="full small">${duplicate?'Copie de la simulation ouverte.':'Point de départ · budget validé de '+label(m)+', avec les autres mois.'} Les modifications sont enregistrées à part${blank?' pour cet essai temporaire':' sur cet appareil'}. Aucun paiement réel ne peut être modifié.</p>`,async x=>{
  const title=x.title.trim()
  if(!title||base.scenarios?.some(s=>s.title.toLowerCase()===title.toLowerCase()))return alert('Choisissez un nouveau nom.')
  const record={id:uid(),title,origin:duplicate?trial.record.origin:revisionOf(base),copy:{...scenarioBase(duplicate?data:base),month:m}}
  if(saving)return
  try{
   saving=true
   const next=await saveTrial(record,base)
   startTrial(next,record)
  }catch(e){alert('Simulation non créée · '+e.message)}finally{saving=false}
 },'','Commencer à simuler')
}
function startTrial(base,record){
 trial={base,record};data=record.copy;undo=null;m=data.month;dialog.close();go(5)
}
function exitTrial(){
 if(!trial)return
 data=trial.base;trial=null;undo=null;dialog.close();go(7)
}
async function removeTrial(i){
 const base=ledger(),record=base.scenarios[i]
 if(!confirm('Supprimer la simulation « '+record.title+' » ? Le budget reste inchangé.'))return
 const next={...base,scenarios:base.scenarios.filter(s=>s.id!==record.id)}
 saving=true
 try{await persist(next)}finally{saving=false}
 if(trial&&trial.record.id!==record.id)trial.base=next
 else{data=next;trial=null;undo=null}
 dialog.close();go(7)
}
function compareTable(base,records,month){
 const series=[base,...records.map(s=>s.copy)].map(db=>scenarioYear(db,month))
 const total=col=>col.reduce((s,x)=>s+x.balance,0)
 const cols=series.map(col=>total(col))
 return `<div class="table compare"><table><thead><tr><th>Mois</th><th>Validé</th>${records.map(s=>`<th>${esc(s.title)}</th>`).join('')}</tr></thead><tbody>
 ${series[0].map((x,i)=>`<tr><td>${label(x.date)}</td>${series.map(col=>`<td class="${col[i].balance<0?'neg':''}">${money(col[i].balance)}${!col[i].income?'<small>Sans revenu saisi</small>':''}</td>`).join('')}</tr>`).join('')}
 <tr><th>Cumul</th>${cols.map(v=>`<th>${money(v)}</th>`).join('')}</tr>
 <tr><th>Écart</th><td>—</td>${cols.slice(1).map(v=>`<td class="${v>=cols[0]?'pos':'neg'}">${signed(v-cols[0])}</td>`).join('')}</tr>
 <tr><th>Après réserve</th>${series.map(col=>`<td>${money(col.reduce((s,x)=>s+x.free,0))}</td>`).join('')}</tr></tbody></table></div>`
}
function simulations(){
 const base=ledger(),all=base.scenarios||[],current=totals(base,m).balance
 return `<div class="stack"><section class="card spaces">
 <div class="pair journalTools"><h2>Mes scénarios</h2>${btn('newTrial','Nouvelle simulation','Plus','primary')}</div>
 <p class="small">Modifiez une copie de votre budget, puis comparez les restes mensuels. ${blank?'Les scénarios de la version vide sont temporaires.':'Chaque scénario est enregistré automatiquement sur cet appareil.'}</p>
 ${all.map((s,i)=>{
  const t=totals(s.copy,m),active=s.id===trial?.record.id,stale=revisionOf(base)!==s.origin
  return `<article class="scenarioCard ${active?'currentTrial':''}"><div class="pair"><b>${esc(s.title)}</b><b>${money(t.balance)}</b></div>
  <small>Écart avec le budget · ${signed(t.balance-current)} · ${s.copy.log.length} modification(s)</small>
  ${stale?'<p class="small">Le budget a changé depuis cette copie. L’application du scénario est bloquée pour protéger les nouvelles données.</p>':''}
  <div class="toolSet">${active?btn('page:5','Continuer','','soft'):btn('resumeTrial:'+i,'Ouvrir','','soft')}
  ${active?btn('cloneTrial','Dupliquer','','link'):''}${!stale?btn('applyTrial:'+i,'Appliquer au prévisionnel','','link'):''}
  ${btn('removeTrial:'+i,active?'Abandonner':'Supprimer','','danger')}</div></article>`
 }).join('')}
 ${!all.length?'<p>Essayez par exemple de modifier le montant Amex ou de prévoir un remboursement anticipé.</p>':''}</section>
 ${all.length?`<section class="card spaces"><h2>Comparaison sur 12 mois</h2><p class="small">Restes mensuels avant réserve, d’après les opérations saisies. Le cumul ne comprend pas le solde de départ.</p>${compareTable(base,all,m)}</section>`:''}</div>`
}
function confirmTrial(i){
 const base=ledger(),record=base.scenarios[i]
 if(record.origin!==revisionOf(base))return alert('Le budget a changé. Créez une nouvelle simulation.')
 modal('Appliquer au prévisionnel',`<div class="full"><b>${esc(record.title)}</b><p>Cette action remplace les prévisions de tous les mois par celles du scénario, y compris les projets, réserves et échéanciers. Les paiements réels sont protégés.</p>
 <details open><summary>${record.copy.log.length} modification(s)</summary>${record.copy.log.map(h=>`<p class="small">${esc(h.text)}</p>`).join('')}</details>
 ${compareTable(base,[record],m)}<p class="small">Cette copie sera retirée de la liste. Les autres resteront disponibles pour comparaison.</p></div>`,async()=>{
  if(saving)return
  saving=true
  try{
   const next=applyTrial(base,record,m)
   next.revision=uid()
   await persist(next)
   undo=base;data=next;trial=null;dialog.close();go(5);toast('Prévisionnel mis à jour')
  }catch(e){alert(e.message)}finally{saving=false}
 },btn('close','Annuler','','soft'),'Confirmer l’application')
}


if(blank)render()
else{
 lockScreen()
 if(window.location?.search==='?invitation')join()
}
