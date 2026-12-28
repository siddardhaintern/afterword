// usage: node score.mjs <file> <module exporting understand> [-v]
import { readFileSync } from "node:fs"; import { pathToFileURL } from "node:url";
const [,, file, mod, v] = process.argv; const M = await import(pathToFileURL(mod)); if (M.ready) await M.ready();
let tp=0,fp=0,fn=0,nomOk=0,nom=0,whole=0,n=0,clean=0,none=0; const n0=s=>s.toLowerCase().replace(/&/g," ").replace(/[^a-z\u0900-\u097f ]/g," ").replace(/\s+/g," ").trim();
for (const line of readFileSync(file,"utf8").trim().split(/\r?\n/)) { const [s,e]=line.split(" | ").length>1?line.split(" | "):[line.replace(/\s*\|\s*$/,""),""];
 const exp=[...e.matchAll(/(bank|insurance|mobile|epf|tax|aadhaar):([^():]*?)(?:\((yes|no)\))?(?=\s+(?:bank|insurance|mobile|epf|tax|aadhaar):|\s*$)/g)].map(m=>({t:m[1],k:m[2].trim(),n:m[3]||"unsure"}));
 const got=M.understand(s,"2026-12-28").items.map(i=>({...i})); let ok=true; const left=[...got];
 for(const x of exp){const i=left.findIndex(g=>g.type===x.t&&(x.k?n0(g.label).includes(x.k):true)); if(i<0){fn++;ok=false;continue} const g=left.splice(i,1)[0];tp++; if(["bank","insurance"].includes(x.t)){nom++; if(g.nominee===x.n)nomOk++; else ok=false}}
 fp+=left.length; if(left.length)ok=false; n++; if(ok)whole++; if(!exp.length){none++; if(ok)clean++}
 if(v&&!ok)console.log("✗",s,"\n    want",e||"-","\n    got ",got.map(g=>`${g.type}:${g.label}(${g.nominee})`).join(" ")||"-"); }
const p=tp/(tp+fp),r=tp/(tp+fn); console.log(JSON.stringify({sentences:n,allRight:(whole/n*100).toFixed(1)+"%",precision:(p*100).toFixed(1),recall:(r*100).toFixed(1),f1:(2*p*r/(p+r)*100).toFixed(1),nominee:(nomOk/nom*100).toFixed(1)+"%",noFalseAlarm:clean+"/"+none}));
