const L=require('./lv.js'),fs=require('fs'),S=require('./slp.js'),{R}=require('./mp.js');process.chdir((process.env.GU_GAME||'.')+'/pak');
for(const f of fs.readdirSync('.').filter(x=>/_seg00/.test(x))){const main=f.replace('_seg00','');const d=L.get(main,/\.slp$/i)[0].d,o=S.slp(d);let msg=[];
 for(let g=0;g<99;g++){const fn=f.replace('seg00','seg'+String(g).padStart(2,'0'));if(!fs.existsSync(fn))break;const b=fs.readFileSync(fn),h=i=>b.readUInt32LE(4*i);let a='?',tri=0,bat=0;
  const tex=new Set();let z=-1;while((z=b.indexOf('STX\0',z+1,'latin1'))>=0&&z<h(1))tex.add(b.toString('latin1',z+64,z+96).replace(/\0.*/,'').toLowerCase());
  try{const r=new R(b,h(1),h(3));r.ver=h(5);for(const l of o.lights)if(l.seg===g)S.payload(r,l);const q=new R(b,h(2),h(4));q.ver=h(5);let n=0,miss=0,all=0;for(const s of [...o.w1,...o.w2])if((s.i|0)===g){S.geom(q,s);n++;if(s.m){bat+=s.m.bat.length;for(const t of s.m.tex){all++;if(!tex.has(t.split('\\').pop().toLowerCase().slice(0,31)))miss++;}for(const c of s.m.bat)if(c.has)for(const i of c.ib)tri+=i.nt;}}
   a='lights '+o.lights.filter(l=>l.seg===g).length+' spare '+(r.e-r.o)+' sections '+n+' batches '+bat+' tri '+tri+' spare '+(q.e-q.o)+' textures '+tex.size+'/'+h(0)+' section textures '+all+' missing here '+miss;}catch(e){a=e.message;}
  console.log(fn,a);}}
