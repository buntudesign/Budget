const unpack=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
async function openKey(s){
 const raw=unpack(s.trim().replace(/-/g,'+').replace(/_/g,'/'))
 if(raw.length!==32)throw Error('Clé invalide')
 return crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt'])
}
async function seal(k,db){
 const iv=crypto.getRandomValues(new Uint8Array(12))
 const cipher=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},k,new TextEncoder().encode(JSON.stringify(db))))
 let str=''
 for(const part of [iv,cipher])for(let i=0;i<part.length;i+=8192)str+=String.fromCharCode(...part.subarray(i,i+8192))
 return btoa(str)
}
async function unseal(k,s){
 const bytes=unpack(s)
 const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12)},k,bytes.slice(12))
 return validate(JSON.parse(new TextDecoder().decode(plain)))
}
