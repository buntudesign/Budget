const assert=require('node:assert/strict')
const read=file=>require('node:fs').readFileSync(__dirname+'/'+file,'utf8')
const vm=require('node:vm')
const dom=new Map()
function querySelector(q){
 if(!dom.has(q)) dom.set(q,{style:{},elements:{scope:{value:'one'},end:{}},close(){},showModal(){}})
 return dom.get(q)
}
const context={assert,console,crypto,document:{querySelector,addEventListener(){}},navigator:{},window:{scrollTo(){},addEventListener(){}},localStorage:{getItem(){},setItem(){}}}
vm.runInNewContext(['icons.js','engine.js','vault.js','app.js'].map(read).join('\n')+`
data.entries.push({id:"test",name:"Test",cat:"Test",kind:"expense",start:m,step:1,plan:100})
for(let i=0;i<5;i++){go(i);assert($('main').innerHTML.includes(pages[i]))}
edit(rows[0]);goalEdit();settings()
const db=fresh(),jan='2030-01',feb=shift(jan,1),mar=shift(jan,2),apr=shift(jan,3)
const e={id:'a',kind:'expense',cat:'A',name:'A',plan:10000,start:jan,step:1,flex:true}
db.entries.push(e,{...e,kind:'detail',id:'b'},{...e,kind:'income',id:'c',plan:15000})
assert.equal(totals(db,jan).balance,5000)
revise(db,e,{...e,start:apr,plan:8000},apr,'future')
revise(db,e,{...e,start:mar,actual:7900},mar,'one')
revise(db,e,{...e,start:feb,plan:9000},feb,'future')
assert.deepEqual([jan,feb,mar,apr].map(m=>totals(db,m).expense),[10000,9000,7900,8000])
db.goals.push({name:'Test',id:'1',cost:9000,saved:0,due:jan})
assert.equal(project(db,jan).missing,1500)
assert.equal(project(db,jan).cuts.get('A'),2500)
validate(db)
assert.equal(shift('2030-01',-1),'2029-12')
assert.equal(shift('2030-12',1),'2031-01')
assert.throws(()=>validate({}))
console.log('OK · cinq vues, formulaires, tarifs, paiements, projections et validation')
`,context)
