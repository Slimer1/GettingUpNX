const fs=require('fs');const uniq={};const extAll={};let cov=0,tot=0;const kinds={};
exports.walk=function(b,base,cb){let i=0;const n=b.length;while(i+48<=n){if(b.readUInt32LE(i+4)===i-base&&i>base){const t=b.readUInt32LE(i+8),d=b.readUInt32LE(i+12),x=b.readUInt32LE(i+16),l=b.readUInt32LE(i+20);if(l<300&&l>3&&t>=48+l+d&&i+t<=n){cb(i,t,d,l,b.toString('latin1',i+24,i+24+l).replace(/\0.*$/,''));i+=t;continue;}}i++;}}
if(require.main===module){
for(const f of fs.readdirSync('.')){if(!f.endsWith('.pak'))continue;const b=fs.readFileSync(f);tot+=b.length;
 for(const base of /_seg/.test(f)?[0,0x800]:[0]){let c=0,cv=0,bd=0;exports.walk(b,base,(i,t,d,l,nm)=>{c++;cv+=t;const e=(nm.match(/\.([^.\\]+)$/)||[,'?'])[1].toLowerCase();const q=extAll[e]=extAll[e]||[0,0,0];q[0]++;q[1]+=d;if(t!==48+l+d){bd++;}if(!d)q[2]++;
 if(e==='msh'&&d){const k=nm.toLowerCase();(uniq[k]=uniq[k]||[]).push([f,i+48+l,d]);}});cov+=cv;if(/intro|seg00|hood_2/.test(f))console.log(f,base.toString(16),'recs',c,'covers',(cv/b.length*100).toFixed(1)+'%','size odd',bd);}}
console.log(Object.entries(extAll).sort((a,b)=>b[1][1]-a[1][1]).map(([e,v])=>e+': '+v[0]+' recs, '+(v[1]/1e6).toFixed(1)+' MB, '+v[2]+' empty').join('\n'));
const ks=Object.keys(uniq);console.log(ks.length,'unique msh with data, coverage',(cov/tot*100).toFixed(1));let diff=0;for(const k of ks)if(new Set(uniq[k].map(x=>x[2])).size>1)diff++;console.log('differing sizes',diff);
fs.writeFileSync(process.argv[2],JSON.stringify(uniq));console.log(ks.map(k=>[uniq[k][0][2],uniq[k].length,k]).sort((a,b)=>b[0]-a[0]).filter((x,i)=>i<25||/trane_act/.test(x[2])&&i<900).slice(0,50).join('\n'));}
