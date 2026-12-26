const $=q=>document.querySelector(q),dialog=$('dialog')
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const cents=v=>Math.round(Number(String(v).trim().replace(',','.'))*100)
const uid=()=>crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-"),now=()=>new Date().toISOString(),today=()=>{let d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')}
const icon=(k,n=18)=>`<svg class="${k==='CalendarDays'?'cal':''}" width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[k]||icons.ReceiptText}</svg>`
const btn=(a,t,i='',cls='',alt='')=>`<button type="button" data-do="${esc(a)}" class="${cls}" ${alt?'aria-label="'+esc(alt)+'" title="'+esc(alt)+'"':''}>${i?icon(i):''}${t}</button>`
const options=(arr,val)=>arr.map(a=>`<option value="${esc(a)}" ${val===a?'selected':''}>${esc(a)}</option>`).join('')
const types={expense:'Dépense',income:'Revenu',detail:'Détail inclus',transfer:'Virement interne'}
const defaults=['Revenus','Revenus exceptionnels','Logement et énergie','Crédits et dettes','Carte à débit différé','Courses','Garde et enfants','École et formation','Aides aux proches','Assurances et mutuelle','Transports','Carburant et voiture','Télécoms','Sport et loisirs','Abonnements','Cloud et logiciels','Banque et incidents','Santé','Maison et travaux','Vêtements','Sorties et restaurants','Cadeaux','Tontine versée','Espèces à classer','Autres achats','Imprévus']
const colors=['#128573','#e7a65a','#7290d1','#b58ccf','#de7562','#8aa673','#67b2bc','#b8a183']
const pict=e=>e.kind==='income'?'Banknote':e.kind==='transfer'?'ArrowLeftRight':(/loyer|logement/i.test(e.cat)?'House':/course|achat/i.test(e.cat)?'ShoppingCart':/transp|voiture/i.test(e.cat)?'Car':/crédit|carte/i.test(e.cat)?'CreditCard':/télécom/i.test(e.cat)?'Wifi':/loisirs|sorties/i.test(e.cat)?'Utensils':/assurance|santé/i.test(e.cat)?'HeartPulse':/cloud|abonnem/i.test(e.cat)?'Laptop':'ReceiptText')
function fresh(){return {version:1,month:today(),entries:[],goals:[],reserve:0,log:[]}}
const blank=window.location?.search==='?vide', key='clair-private-v1'
let data=fresh(),readError=false
let m=data.month,page=0,search='',cat='',kind='',rows=[],timer,undo=null
function toast(t){clearTimeout(timer);$('#toast').textContent=t;timer=setTimeout(()=>$('#toast').textContent='',3200)}
async function change(description,fn){
 const d=structuredClone(data)
 fn(d);d.month=m;d.log.unshift({date:now(),text:description.slice(0,200)})
 try{await persist(d)}catch{alert('Enregistrement impossible. Vérifiez les champs ou le stockage du navigateur.');return}
 undo=data;data=d;dialog.close();render();toast('Enregistré sur cet appareil')
}
const categories=()=>[...new Set([...defaults,...data.entries.map(e=>e.cat)])]
const pages=['Vue d’ensemble','Journal','Prévisions','Projets','Historique']
const tabs=['LayoutDashboard','ListChecks','ChartColumn','Target','History']
const datebar=()=>`<div class="date">${btn('prev','','ChevronLeft','','Mois précédent')}<label>${icon('CalendarDays',16)}${label(m)}<input type="month" aria-label="Choisir le mois" id="month" min="1900-01" max="2199-12" value="${m}"></label>${btn('next','','ChevronRight','','Mois suivant')}</div>`
const scene=`<svg class="scene" viewBox="0 0 670 240" preserveAspectRatio="xMaxYMid slice" aria-hidden="true"><defs><linearGradient id="veil"><stop stop-color="#103f39" offset="0"/><stop stop-color="#103f39" offset=".42"/><stop offset="1" stop-color="#103f39" stop-opacity=".03"/></linearGradient><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#1b6658"/><stop offset="1" stop-color="#81bea0"/></linearGradient></defs><path fill="url(#sky)" d="M0 0H670V240H0z"/><circle fill="#ffdb8d" cx="553" cy="82" r="44"/><path fill="#96c7a6" d="M250 152Q374 10 474 94T670 57V240H250Z"/><path fill="#47a38b" d="M220 141Q330 65 454 130Q502 150 596 91Q640 72 670 72V240H220Z"/><path fill="#197968" d="M0 160Q288 169 426 114Q500 90 590 147L670 197V240H0Z"/><path fill="#0c564a" d="M170 201Q365 142 449 172T670 112V240H170Z"/><path fill="#113e39" d="M180 220Q451 173 540 192T670 164V240H180Z"/><g stroke="#c7ebcd" stroke-width="1.5" fill="none"><path d="M425 60q5 -3 10 1q2 -6 9 -7M450 43q6 -3 10 1q2 -5 8 -6"/></g><path fill="url(#veil)" d="M0 0H670V240H0z"/></svg>`
function list(entries){
 return entries.map(e=>`<div class="point"><button class="line"  data-do="edit:${rows.indexOf(e)}"><span class="badge" style="${e.flex?'background:#fff0dc;color:#a45a1c':''}">${icon(pict(e),20)}</span><span class="grow"><b>${esc(e.name)}</b><small>${esc(e.cat)}${e.day?' · le '+e.day:''}${e.account?' · '+esc(e.account):''}</small></span><span class="end"><b class="${e.kind==='income'?'pos':''}">${e.kind==='income'?'+ ':e.kind==='expense'?'− ':''}${money(e.value)}</b><small>${e.included?'Dans Amex':['detail','transfer'].includes(e.kind)?types[e.kind]:e.actual!=null?'Réel ✓':isCard(e)?'Composer':'Prévu'}</small></span></button>${['income','expense'].includes(e.kind)?btn('tick:'+rows.indexOf(e),'','Check',e.actual==null?'tick':'tick paid',(e.actual==null?'Pointer ':'Annuler le pointage de ')+e.name+' · '+money(e.value)):''}</div>`).join('')||'<div class="empty">Aucune opération à afficher.</div>'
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
 return `<button class="line" data-do="goal:${i}"><span class="badge">${icon(/voiture|auto/i.test(g.name)?'Car':'Target',22)}</span><span class="grow"><b>${esc(g.name)}</b><small>Objectif · ${label(g.due)}</small></span>${icon('Pencil',16)}</button><div class="track"><div style="width:${pct}%"></div></div><div class="pair small"><span>${money(g.saved)} sur ${money(g.cost)}</span><b class="pos">${pct} %</b></div>`
}
function overview(t){
 let g=data.goals.length,p=project(data,m),bills=rows.filter(e=>e.kind==='expense'&&e.actual==null)
 return `<div class="grid"><div class="stack"><section class="hero">${scene}<small>Reste prévisionnel du mois</small><div class="amount">${money(t.balance)}</div><div class="row">${[['Revenus',t.income,'ArrowDownLeft'],['Dépenses',t.expense,'ArrowUpRight']].map(([n,v,k],i)=>`<div class="row"><span class="dot ${i?'out':''}">${icon(k)}</span><div><small>${n}</small><b>${money(v)}</b></div></div>`).join('')}</div></section>
 <section class="card"><div class="pair"><h2>À venir · ${bills.length}</h2>${btn('page:1','Voir le journal','ArrowRight','link')}</div><small>Cochez pour passer du prévu au réel.</small><div class="list upcoming">${bills.length?list(bills):'<div class="empty">Aucune dépense en attente.</div>'}</div></section></div>
 <div class="stack">${insights(t)}
 ${g?`<section class="card"><div class="pair"><h2>Projets</h2>${btn('page:3','Voir les projets','','link')}</div>${verdictBox(p.verdict,true)}</section>`:''}
 ${t.expense?breakdown(t):''}</div></div>`
}

function filtered(){
 return list(rows.filter(e=>(!cat||cat===e.cat)&&(!kind||kind===e.kind)&&[e.name,e.cat,e.account].join(' ').toLowerCase().includes(search.toLowerCase())))
}
function journal(t){
 return `<section class="card"><div class="pair"><h2>Opérations du mois</h2><b>${money(t.balance)}</b></div><p class="small">Solde prévu · ${money(t.expected)} &nbsp; / &nbsp; Réalisé · ${money(t.paid)} &nbsp; / &nbsp; Reste estimé · ${money(t.balance)}</p>
 <div class="filters"><input type="search" aria-label="Recherche" id="search" placeholder="Rechercher une facture…" value="${esc(search)}"><select id="kind" aria-label="Type"><option value="">Tous les types</option>${typeOptions(kind)}</select><select id="cat" aria-label="Catégorie"><option value="">Toutes les catégories</option>${options(categories(),cat)}</select></div>
 <div id="results">${filtered()}</div></section>`
}
function forecast(){
 const series=Array.from({length:12},(_,i)=>{let date=shift(m,i);return {...totals(data,date),date}})
 const top=Math.max(1,...series.map(t=>Math.abs(t.balance)))
 return `<section class="card"><div class="pair"><h2>Reste prévu sur 12 mois</h2><span class="tag">Projection</span></div>
 <p class="small">Chaque mois reprend les opérations récurrentes et les changements programmés. Sélectionnez un mois pour le modifier.</p>
 <div class="plot">${series.map(t=>`<button title="${label(t.date)} • ${money(t.balance)}" data-do="open:${t.date}"><span class="${t.balance<0?'loss':''}" style="height:${2+85*Math.abs(t.balance)/top}%"></span>${label(t.date).slice(0,3)}</button>`).join('')}</div>
 <div class="table"><table><thead><tr><th>Mois</th><th>Revenus</th><th>Dépenses</th><th>Reste</th><th>Après réserve</th></tr></thead><tbody>${series.map(t=>`<tr><td>${btn('open:'+t.date,label(t.date),'','link')}</td><td>${money(t.income)}</td><td>${money(t.expense)}</td><td class="${t.balance<0?'neg':'pos'}"><b>${money(t.balance)}</b></td><td>${money(t.balance-data.reserve)}</td></tr>`).join('')}</tbody></table></div></section>`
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
 ${active?`<p>Ce mois-ci, après réserve de ${money(data.reserve)} · <b>${money(p.plan[0].available)}</b></p>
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
 $('header').innerHTML=`<div class="bar"><div class="row">${btn('menu','','Menu','soft','Menu')}<div class="brand"><img src="icon-192.png" alt=""><strong>MAP<small>by Buntu</small></strong></div></div><nav>${pages.map((n,i)=>btn('page:'+i,i===0?'Accueil':n,tabs[i],page===i?'active':'')).join('')}</nav><div class="row">${btn('docs','<span>Documents</span>','FileText','soft','Documents')}${btn('settings','','Settings2','soft','Données et réglages')}</div></div>`
 $('main').innerHTML=`<div class="pair title"><h1>${pages[page]}</h1><div class="tools">${datebar()}${page<4?btn(page===3?'goal':'add',page===3?'Projet':'Ajouter','Plus','primary'):''}</div></div>${blank?`<div class="pair tip" style="margin-bottom:18px"><span><b>Version vide</b> · Essai temporaire</span>${btn('docs','Importer','Upload','soft')}</div>`:''}${data.demo?`<div class="pair tip" style="margin-bottom:18px"><span>Données fictives${readError?' • Stockage indisponible':''}</span>${btn('settings','Importer ou démarrer','ArrowRight','link')}</div>`:''}${[overview,journal,forecast,projects,historyView][page](t)}`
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
 if(save)$('form').onsubmit=e=>{e.preventDefault();save(Object.fromEntries(new FormData(e.target)))}
 if(!dialog.open)dialog.showModal()
}
const field=(key,title,val='',attr='',cls='')=>`<label class="${cls}">${title}<input name="${key}" value="${esc(val)}" ${attr}></label>`
const amount=(k,title,val,required=true)=>field(k,title+' (€)',val==null?'':val/100,'inputmode="decimal" pattern="[0-9]{1,9}([,.][0-9]{1,2})?" '+(required?'required':''))
const select=(key,title,opts,cls='')=>`<label class="${cls}">${title}<select name="${key}">${opts}</select></label>`
const opt=(k,l,v)=>`<option value="${k}" ${k===v?'selected':''}>${l}</option>`
const typeOptions=val=>Object.entries(types).map(([k,l])=>opt(k,l,val)).join('')
function edit(e){
 const original=e&&data.entries.findLast(t=>t.id===e.id&&!t.single&&t.start<=m&&(!t.end||t.end>=m))
 const base=original||e,one=!base||base.end===base.start
 const pick=one?'one':'future'
 const scope=select('scope','Appliquer la modification',opt('one','Ce mois uniquement',e?'one':'future')+opt('future','Ce mois et les suivants',e?'one':'future'),'full')
 modal((e?'Modifier':'Ajouter')+' · '+label(m),`
 ${field('name','Libellé',e?.name,'required maxlength="90" placeholder="Ex. Assurance auto"','full')}
 ${select('kind','Type',typeOptions(e?.kind||kind||'expense'))}
 ${field('cat','Catégorie',e?.cat||cat,'required maxlength="70" list="cats" placeholder="Choisir ou saisir"')}<datalist id="cats">${options(categories())}</datalist>
 ${amount('plan','Prévu',e?.plan)}${amount('actual','Réel ce mois',e?.actual,false)}
 <small class="full">Le réel remplace le prévu pour ce mois seul. Un zéro annule la somme. Les détails inclus et virements internes sont hors total.</small>
 ${scope}<div class="fields full" id="cycle">${select('step','Fréquence',[1,2,3,6,12].map(i=>opt(i,i===1?'Mensuelle':'Tous les '+i+' mois',base?.step||1)).join(''))}
 ${field('end','Fin incluse',one?'':base.end,'type="month" min="'+m+'" max="2199-12"')}</div>
 ${field('day','Jour du paiement',e?.day||'','type="number" min="1" max="31"')}${field('account','Compte ou carte',e?.account,'maxlength="65"')}
 <label class="box full"><input type="checkbox" name="flex" ${e?.flex?'checked':''}>Dépense ajustable pour mes projets</label>
 ${field('note','Note',e?.note,'maxlength="180"','full')}`,x=>{
 if(!x.name.trim()||!x.cat.trim())return alert('Indiquez le libellé et la catégorie.')
 const entry={id:e?.id||uid(),name:x.name.trim(),cat:x.cat.trim(),account:x.account,note:x.note,kind:x.kind,flex:!!x.flex,day:+x.day,plan:e?.composed?rawItems(data,m).find(a=>a.id===e.id).plan:cents(x.plan),actual:x.actual===''?null:cents(x.actual),step:x.scope==='one'?1:+x.step,start:m,end:x.scope==='one'?m:x.end||null}
 change((e?'Modification':'Ajout')+' · '+label(m)+' · '+entry.name+' · '+(e?money(e.value)+' → ':'')+money(entry.actual??entry.plan)+(x.scope==='future'?' · série':''),d=>revise(d,e,entry,m,x.scope))
 },e?btn('remove:'+rows.indexOf(e),'Retirer','Trash2','danger'):'')
 const form=$('form')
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
  if(!monthOK(x.due)||!cents(x.cost)||!Number.isFinite(cents(x.saved))||!f.checkValidity())return null
  const updated={id:g?.id||uid(),name:x.name.trim(),cost:cents(x.cost),saved:cents(x.saved),due:x.due}
  const goals=g?data.goals.map(a=>a.id===g.id?updated:a):[...data.goals,updated]
  const verdict=project({...data,goals},m).verdict
  return {updated,goals,verdict}
 }
 modal(g?'Actualiser le projet':'Nouveau projet',field('name','Projet',g?.name,'required maxlength="75" placeholder="Ex. Nouvelle voiture"','full')+amount('cost','Objectif',g?.cost)+amount('saved','Déjà épargné',g?.saved||0)+field('due','Échéance',g?.due||shift(m,11),'type="month" required min="1900-01" max="2199-12"','full')+'<div class="full" role="status" id="feasible"></div>',()=>{
  const result=evaluate(f)
  if(!result?.updated.name)return alert('Indiquez un projet et un coût positif.')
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
 switch(action){
 case 'close':dialog.close();break
 case 'exitCopy':location.replace(location.pathname);break
 case 'join':join();break
 case 'invite':invite();break
 case 'basket':basket();break
 case 'tickets':ticketBook();break
 case 'newTicket':newTicket();break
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
 case 'edit':if(isCard(entry))compose(entry);else if(entry.included)compose(rows.find(e=>e.composed));else if(entry.cat==='Courses'&&entry.kind==='expense')basket(entry);else edit(entry);break
 case 'manual':edit(entry);break
 case 'tick':point(entry,button);break
 case 'chat':chat();break
 case 'opening':opening();break
 case 'amex':{const card=rows.find(isCard);if(card)compose(card);else{edit();const f=dialog.querySelector('form').elements;f.name.value='American Express';f.cat.value='Carte à débit différé';f.plan.value=0;f.scope.value='one';f.scope.onchange()}break}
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
 case 'reserve':modal('Marge de sécurité',amount('reserve','À conserver chaque mois',data.reserve),x=>change('Réserve mensuelle · '+money(cents(x.reserve)),d=>d.reserve=cents(x.reserve)));break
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
 previous=encrypted
}
function lockScreen(){
 $('header').innerHTML=`<div class="bar"><div class="row">${btn('menu','','Menu','soft','Menu')}<div class="brand"><img src="icon-192.png" alt=""><strong>MAP<small>by Buntu</small></strong></div></div>${btn('blank','Version vide','LayoutDashboard','soft')}</div>`
 $('main').innerHTML=`<section class="card" style="max-width:440px;margin:9vh auto"><h1>Mon budget privé</h1><p>Maîtriser · Anticiper · Planifier</p><p class="small">Choisissez votre fichier de clé ou collez son contenu. La clé reste sur votre appareil.</p>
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
function menu(){
 const open=blank||vaultKey
 modal('MAP',`<div class="stack">
 ${btn('refresh','<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 10a9 9 0 1 0-2 8M21 4v6h-6"/></svg>Rafraîchir l’application','','soft')}
 ${btn('private','Mon budget privé','LockKeyhole',blank?'':'active')}
 ${btn('blank','Version vide','LayoutDashboard',blank?'active':'')}
 </div>${open?`<hr><div class="stack">${btn('docs','Importer des documents','Upload','primary')}
 ${btn('basket','Courses · Mes articles','ShoppingCart','soft')}
 ${btn('invite','Inviter une personne','ArrowLeftRight','soft')}
 ${btn('chat','Discuter avec MAP','Lightbulb')}${btn('amex','American Express','CreditCard')}${btn('opening','Solde de début de mois','Wallet')}
 ${pages.map((n,i)=>btn('page:'+i,n,tabs[i],page===i?'active':'')).join('')}
 ${btn('settings','Mes données','Settings2')}
 ${blank?'':btn('lock','Verrouiller','LockKeyhole')}</div>`:'<p>Ouvrez un budget pour importer des documents.</p>'}`)
 dialog.className='drawer'
}
const kinds=['Fiche de paie','Ticket de caisse','Relevé bancaire','Autre document']
const formats={pdf:'application/pdf',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',heic:'image/heic',heif:'image/heif',csv:'text/plain'}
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
 await storePaper('put',uid(),{info,file})
}
function papers(){
 modal('Mes documents',`<p class="small">${blank?'Essai sans clé. Utilisez des fichiers fictifs. Tout disparaît au rechargement.':'Documents chiffrés dans ce navigateur uniquement. Gardez les originaux, ils ne figurent pas dans la sauvegarde JSON.'}</p>
 <div class="fields sp">${select('doctype','Document',options(kinds,kinds[0]))}${field('period','Mois',m,'type="month" min="1900-01" max="2199-12" required')}</div>
 <label class="pick">${icon('Upload',26)}Choisir des fichiers
 <small>PDF, photo ou CSV · 20 Mo par fichier</small>
 <input id="papers" type="file" multiple accept=".pdf,.jpg,.jpeg,.png,.webp,.heic,.heif,.csv"></label>
 <div id="selection"></div><button id="submitDocs" class="primary" type="button" disabled>Confirmer l’import</button>
 <small>Enregistrement local. Pour extraire les articles d’un CSV ou d’un texte, utilisez Courses.</small>${btn('newTicket','Importer les articles d’un ticket','ShoppingCart','soft')}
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
   <div class="row"><button class="soft">Consulter</button><button class="soft">Saisir une opération</button><button class="danger">Supprimer</button></div>`
   const [view,record,remove]=el.querySelectorAll('button')
   view.onclick=async()=>{
    try{
     const box=await storePaper('get',item.id)
     const blob=new Blob([await recover(box.file)],{type:formats[item.ext]})
     const url=URL.createObjectURL(blob)
     const pane=document.createElement('div')
     pane.innerHTML=`<p><a download="${esc(item.name)}" href="${url}">Télécharger l’original</a></p>`
     if(item.ext==='csv'){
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
   record.onclick=()=>{
    goMonth(item.month);edit()
    const fields=dialog.querySelector('form').elements
    fields.kind.value=item.type===kinds[0]?'income':'expense'
    fields.cat.value=['Revenus','Courses'][kinds.indexOf(item.type)]||''
    fields.name.value=item.type
    fields.note.value=item.name.slice(0,180)
    fields.scope.value='one';fields.scope.onchange()
   }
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
  feedback.textContent=input.files.length?'Sélection prête. Confirmez pour enregistrer.':''
 }
 submit.onclick=async()=>{
  if(!monthOK(period.value)){feedback.textContent='Choisissez un mois valide.';return}
  const files=[...input.files],failed=[],month=period.value,type=category.value
  submit.disabled=true;input.disabled=true;input.parentElement.classList.add('busy')
  feedback.textContent='Import en cours…'
  for(const file of files){
   try{await addPaper(file,type,month)}catch{failed.push(file.name)}
  }
  selection.textContent='';input.disabled=false;input.value='';input.parentElement.classList.remove('busy')
  feedback.textContent=(files.length-failed.length)+' sur '+files.length+' importé(s). '+(failed.length?'Vérifiez la taille, le format et l’espace disponible pour '+failed.join(', '):'')
  await refresh()
 }
 refresh()
}
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})

function monthLine(e,changes){
 const {value,...base}=e
 return {...base,start:m,end:m,step:1,single:true,...changes}
}
let pointing=false
async function point(e,button){
 if(pointing)return
 if(e.actual!=null&&e.actual!==e.plan&&!confirm('Retirer le montant réel de '+money(e.actual)+' et revenir au prévu ?'))return
 pointing=true
 button.disabled=true
 const original=rawItems(data,m).find(a=>a.id===e.id)
 const actual=e.actual==null?e.plan:null
 try{
  await change((actual==null?'Pointage annulé':'Pointé')+' · '+e.name+' · '+money(e.value)+' · '+label(m),d=>d.entries.push(monthLine(original,{actual})))
 }finally{pointing=false;button.disabled=false}
}
function compose(card){
 const all=rawItems(data,m)
 const chosen=new Set(card.composed?data.cards[m].ids:[])
 const weight=e=>chosen.has(e.id)?0:e.kind==='detail'||/abonn|logiciel|stream|train|cloud/i.test(e.cat+' '+e.name)?1:2
 const choices=all.filter(e=>!isCard(e)&&(e.kind==='detail'||e.kind==='expense'&&e.actual==null)).sort((a,b)=>weight(a)-weight(b))
 const index=rows.indexOf(card)
 const line=(e,i)=>`<div class="choice"><label class="box"><input type="checkbox" name="use${i}" ${chosen.has(e.id)?'checked':''}><span>${esc(e.name)}<small>${e.kind==='detail'?'Détail':'Dépense séparée si décochée'}</small></span></label><input aria-label="Montant en euros de ${esc(e.name)}" name="price${i}" inputmode="decimal" value="${e.value/100}" ${e.actual!=null?'readonly':''}></div>`
 modal('American Express',`<div class="full">
 <div class="tip"><div class="pair"><b>${label(m)}</b><strong id="sum"></strong></div><small>Prévu actuel · ${money(card.plan)}${card.actual!=null?' · Déjà prélevé '+money(card.actual):''}</small></div>
 <p>Cochez les achats de ce relevé. Ils seront comptés une seule fois dans le prélèvement Amex. Les montants modifiés restent propres à ce mois.</p>
 <input id="findBill" type="search" placeholder="Rechercher un abonnement, un train…" aria-label="Filtrer les dépenses">
 <div class="choices">${choices.map(line).join('')}</div>
 <details><summary>Ajouter un autre achat</summary><div class="fields">${field('extra','Libellé','','maxlength="90"')}${amount('extraPrice','Montant',null,false)}</div></details>
 <p class="small">Les dépenses déjà pointées séparément sont exclues. Pour les intégrer, annulez leur pointage dans le journal.</p>
 ${btn('manual:'+index,'Modifier le prélèvement','Pencil','link')}
 ${card.composed?'<button type="button" class="link" id="unlink">Revenir au montant manuel</button>':''}
 </div>`,x=>{
  const selected=choices.filter((e,i)=>x['use'+i])
  const extra=x.extra.trim()
  if(!!extra!==!!x.extraPrice)return alert('Renseignez le libellé et le montant de l’achat.')
  if(!selected.length&&!extra&&!confirm('Prévoir un prélèvement de 0 € ce mois-ci ?'))return
  change('Composition Amex · '+label(m)+' · '+$('#sum').textContent,d=>{
   const ids=selected.map(e=>e.id)
   choices.forEach((e,i)=>{
    if(!x['use'+i])return
    const plan=cents(x['price'+i])
    if(plan!==e.value)d.entries.push(monthLine(e,{plan}))
   })
   if(extra){
    const id=uid()
    ids.push(id)
    d.entries.push(monthLine({id,name:extra,kind:'detail',cat:'Carte à débit différé',plan:cents(x.extraPrice),actual:null,flex:false},{}))
   }
   d.cards??={}
   d.cards[m]={id:card.id,ids}
  })
 },'','Valider le total')
 const f=dialog.querySelector('form'),fields=f.elements
 function update(){
  let sum=cents(fields.extraPrice.value)
  choices.forEach((e,i)=>{
   const price=fields['price'+i]
   price.disabled=!fields['use'+i].checked
   price.required=!price.disabled
   price.pattern='[0-9]{1,9}([,.][0-9]{1,2})?'
   if(!price.disabled)sum+=cents(price.value)
  })
  $('#sum').textContent=Number.isFinite(sum)?money(sum):'À vérifier'
 }
 f.oninput=update;update()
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
 if(end!=null&&end>=0&&end<data.reserve)alerts.push('Marge de sécurité insuffisante')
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
 copy.reserve=source.reserve
 if(full){
  copy.entries=source.entries.map(e=>{
   const {id,kind,cat,name,plan,actual,day,flex,step,start,end,deleted,single}=e
   return {id,kind,cat,name,plan,actual,day,flex,step,start,end,deleted,single}
  })
  copy.goals=source.goals.map(({id,name,cost,saved,due})=>({id,name,cost,saved,due}))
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
if(blank)render()
else{
 lockScreen()
 if(window.location?.search==='?invitation')join()
}

function products(db,month){
 const catalog=new Map()
 for(const ticket of [...(db.receipts||[])].sort((a,b)=>a.date.localeCompare(b.date))){
  const seen=new Set()
  for(const [name,q,p] of ticket.rows){
   const item=catalog.get(name)||{name,count:0,volume:0}
   if(!seen.has(name))item.count++
   seen.add(name);item.volume+=q;item.p=p;item.date=ticket.date;catalog.set(name,item)
  }
 }
 for(const item of catalog.values())item.q=item.count>=2?item.volume:0
 for(const x of db.baskets?.[month]?.items||[]){
  const item=catalog.get(x.name)||{name:x.name,count:0,volume:0}
  catalog.set(x.name,{...item,...x})
 }
 return [...catalog.values()].sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name,'fr'))
}
const ticketSum=rows=>rows.reduce((s,[n,q,p,d])=>s+q*p-d,0)
const shortDate=d=>d.split('-').reverse().join('/')
function parseTicket(txt){
 const rows=[]
 for(const [i,raw] of txt.trim().split(/\r?\n/).entries()){
  const line=raw.trim().replace(/ *€$/,'')
  if(!line||/^article[;\t]/i.test(line))continue
  let [n,q,p,d='0',extra]=line.split(/[;\t]/).map(s=>s.trim())
  if(q===undefined){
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
 return rows.map(([n,q,p,d])=>`<div class="line"><span class="grow"><b>${esc(n)}</b><small>${q} × ${money(p)}${d?' − '+money(d):''}</small></span><b>${money(q*p-d)}</b></div>`).join('')
}
function ticketBook(){
 const list=[...(data.receipts||[])].sort((a,b)=>b.date.localeCompare(a.date))
 modal('Mes tickets',`${btn('basket','Panier','ShoppingCart','soft')} ${btn('newTicket','Importer un ticket','Upload','primary')}<p>${list.length} ticket(s) · ${money(list.reduce((s,t)=>s+ticketSum(t.rows),0))}</p>${list.map(t=>`<details><summary>${shortDate(t.date)} · ${esc(t.store)} · <b>${money(ticketSum(t.rows))}</b></summary><p>N° ${esc(t.ref)} · ${t.rows.length} lignes</p>${receiptLines(t.rows)}</details>`).join('')}`)
}
function newTicket(){
 modal('Nouveau ticket',`<div class="fields">${field('date','Date',new Date().toLocaleDateString('sv-SE'),'type="date" required')}${field('shop','Magasin','','maxlength="60" required')}</div>
 <label class="pick">Choisir un fichier CSV ou TXT<input id="ticketFile" type="file" accept=".csv,.txt,.tsv"></label>
 <p class="small">Une ligne par produit, au format Article;Quantité;Prix unitaire;Remise. Remise facultative. Pour une photo, copiez les lignes d’articles depuis l’image et collez-les ici.</p>
 <textarea id="ticketText" aria-label="Articles" placeholder="Tomates;2;2,49&#10;Avocat 3*1,29 3,87" rows="6"></textarea>
 <p id="ticketError" role="alert"></p><div class="pair">${btn('basket','Retour')}<button class="primary" id="checkTicket">Vérifier le ticket</button></div><div id="ticketCheck"></div>`)
 const area=$('#ticketText'),check=$('#ticketCheck'),error=$('#ticketError')
 dialog.oninput=()=>{check.innerHTML='';error.textContent=''}
 $('#ticketFile').onchange=async e=>{
  try{const file=e.target.files[0];if(!file||file.size>1000000)throw Error();area.value=await file.text();check.innerHTML=''}catch{error.textContent='Fichier illisible ou supérieur à 1 Mo.'}
 }
 $('#checkTicket').onclick=()=>{
  try{
   const date=$('[name=date]').value,store=$('[name=shop]').value.trim(),rows=parseTicket(area.value)
   if(!store||!monthOK(date.slice(0,7)))throw Error('Indiquez le magasin et la date.')
   if(data.receipts?.some(t=>t.date===date&&JSON.stringify(rows)===JSON.stringify(t.rows)))throw Error('Ce ticket existe déjà.')
   check.innerHTML=`<hr><b>${rows.length} lignes · ${money(ticketSum(rows))}</b><p class="small">Comparez au ticket. Les prix de référence sont actualisés par libellé identique. Vos paniers enregistrés restent inchangés.</p>${receiptLines(rows)}<button id="saveTicket" class="primary">Confirmer l’import</button>`
   $('#saveTicket').onclick=async()=>{
    const old=data
    await change('Ticket · '+store+' · '+money(ticketSum(rows)),d=>(d.receipts??=[]).push({date,store,ref:uid().slice(0,8),rows}))
    if(data!==old)basket()
   }
   check.scrollIntoView({block:'start'})
  }catch(e){error.textContent=e.message}
 }
}

function basket(entry){
 const arr=products(data,m),history=products({...data,baskets:{}},m)
 const targets=rawItems(data,m).filter(e=>e.cat==='Courses'&&e.kind==='expense')
 const old=data.baskets?.[m],chosen=entry||targets.find(x=>x.id===old?.id)||targets[0]
 modal('Courses · '+label(m),`<div class="pair">${btn('tickets','Tickets ('+(data.receipts?.length||0)+')','ReceiptText','soft')}${btn('newTicket','Importer','Upload','soft')}${entry?btn('editCost:'+rows.indexOf(entry),'Opération','Pencil'):''}</div>
 <p class="small">Le panier proposé cumule les quantités des produits vus sur au moins deux tickets. Vérifiez les formats abrégés et adaptez les quantités pour ce mois.</p>
 <div class="pair"><b id="basketTotal"></b><button type="button" class="soft" id="addFood">+ Article</button></div>
 <div class="fields"><input id="findFood" type="search" placeholder="Rechercher" aria-label="Rechercher un article"><select id="foodFilter" aria-label="Afficher"><option value="active">Mon panier</option><option value="all">Tous (${arr.length})</option><option value="often">Récurrents (${arr.filter(x=>x.count>=2).length})</option></select></div>
 <form id="groceries"><div class="food"><b>Article</b><b>Qté</b><b>Prix (€)</b><b>Total</b></div><div id="foodList"></div>
 ${amount('third','Part payée par un tiers',old?.third||0)}
 <p id="netFood"></p>
 ${targets.length?select('target','Ligne à remplacer ce mois',targets.map(t=>opt(esc(t.id),esc(t.name)+' · '+money(t.plan)+(t.actual!=null?' (déjà payée)':''),chosen?.id)).join('')):'<p class="small">Appliquer créera une ligne Courses pour ce mois.</p>'}
 <div class="actions"><button class="soft" value="save">Garder le panier</button><button class="primary" value="apply">Appliquer au budget</button></div></form>`)
 const list=$('#foodList'),filter=$('#foodFilter'),query=$('#findFood'),form=$('#groceries')
 if(!arr.some(x=>x.q))filter.value='all'
 let net=0
 function sum(){
  let total=0
  for(const [i,row] of [...list.querySelectorAll('.food')].entries()){
   const q=+row.querySelector('.qty').value,p=cents(row.querySelector('.price').value)
   total+=q*p;row.querySelector('output').textContent=money(q*p)
  }
  $('#basketTotal').textContent='Panier · '+money(total)
  net=total-cents(form.elements.third.value)
  $('#netFood').textContent='À prévoir · '+money(net)
 }
 function show(){
  for(const [i,row] of [...list.querySelectorAll('.food')].entries()){
   const x=arr[i],term=query.value.trim().toUpperCase()
   row.hidden=term?!x.name.includes(term):filter.value==='often'?x.count<2:filter.value==='active'&&!x.q
  }
  sum()
 }
 function paint(){
  list.innerHTML=arr.map(({name,q,p,count},i)=>{
   const recent=history.find(x=>x.name===name)
   return `<div class="food"><span>${esc(name)}<small>${count?count+' ticket(s) · '+money(recent.p):'Ajout manuel'}</small>${recent&&p!==recent.p?'<button type="button" class="soft" data-price="'+recent.p+'">Dernier prix</button>':''}</span>
   <input aria-label="Quantité ${esc(name)}" class="qty" type="number" min="0" max="9999" required value="${q}">
   <input aria-label="Prix ${esc(name)}" class="price" inputmode="decimal" pattern="[0-9]{1,6}([,.][0-9]{1,2})?" required value="${(p/100).toFixed(2).replace('.',',')}"><output></output></div>`
  }).join('')||'<p>Ajoutez un article ou importez un ticket.</p>'
  show()
 }
 function capture(){
  for(const [i,row] of [...list.querySelectorAll('.food')].entries()){
   arr[i].q=+row.querySelector('.qty').value;arr[i].p=cents(row.querySelector('.price').value)
  }
 }
 list.onclick=e=>{if(e.target.dataset.price){e.target.closest('.food').querySelector('.price').value=e.target.dataset.price/100;e.target.remove();sum()}}
 form.oninput=sum;query.oninput=show;filter.onchange=()=>{query.value='';capture();show()}
 $('#addFood').onclick=()=>{
  if(!form.reportValidity())return
  const name=prompt('Nom de l’article')?.trim().toUpperCase()
  if(!name||name.length>120)return
  capture()
  if(!arr.some(x=>x.name===name))arr.unshift({name,q:1,p:0,count:0})
  query.value=name;paint();list.querySelector('.food:not([hidden]) .price').select()
 }
 form.onsubmit=async e=>{
  e.preventDefault();capture();sum()
  if(net<0||net>1e11||!Number.isSafeInteger(net))return alert('Vérifiez les prix et la participation.')
  const target=targets.find(t=>t.id===form.elements.target?.value),apply=e.submitter?.value==='apply'
  if(apply&&target?.actual!=null)return alert('Cette opération a déjà été payée. Vous pouvez garder le panier séparément.')
  if(apply&&!confirm(label(m)+' · '+(target?'Remplacer '+money(target.plan):'Créer la dépense')+' par '+money(net)+' ?'))return
  const id=target?.id||uid()
  await change('Panier · '+label(m)+(apply?' · budget mis à jour':' · enregistré'),d=>{
   d.baskets??={};d.baskets[m]={items:arr.map(({name,p,q})=>({name,p,q})),third:cents(form.elements.third.value),id}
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
async function refreshMap(){
 if(blank&&(data.openings||data.cards||temporary.size||data.entries.length||data.goals.length||data.log.length||data.receipts?.length||data.baskets)&&!confirm('Rafraîchir effacera cet essai temporaire et ses documents. Continuer ?'))return
 if(vaultKey&&!confirm('Ton budget enregistré sera conservé. Tu devras rouvrir MAP avec ta clé. Rafraîchir ?'))return
 if(navigator.onLine===false)return modal('Hors connexion','<p>Reconnecte-toi pour rafraîchir MAP. La version actuelle reste disponible.</p>'+btn('refresh','Réessayer','','primary'))
 modal('Actualisation', '<p role="status" id="checkingMap">Recherche de la dernière version de MAP…</p>'+btn('close','Annuler','','soft'))
 const status=$('#checkingMap')
 let limit
 try{
  await Promise.race([checkVersion(navigator.serviceWorker),new Promise((_,fail)=>{limit=setTimeout(()=>fail(Error()),20000)})])
  if(!dialog.open||!status.isConnected)return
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
