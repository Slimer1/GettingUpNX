const {slp}=require('./slp.js'),L=require('./lv.js'),{R}=require('./mp.js'),fs=require('fs');
function grid(r,w){const g={};r.raw(8);r.f();r.f();r.f();const [a,b,c]=[r.u16(),r.u16(),r.u16()];r.raw(6);
 r.raw(c*4);for(let i=0;i<b;i++){r.raw(8+4+4+12+4);r.raw(r.u16()*12);}for(let i=0;i<a;i++){r.raw(8+4+4+4);r.raw(r.u16()*12);}
 for(let i=0;i<4;i++)if(r.bool())grid(r);}
function node(r){const n={name:r.str()};const s=r.o,z=r.u32();n.o=r.o;n.v=r.raw(z-4);return n;}
exports.kids=function(v){const r=new R(v,0,v.length);const n=r.u32(),o=[];for(let i=0;i<n;i++)o.push(node(r));o.left=v.length-r.o;return o;};
exports.level=function(d){const o=slp(d);const r=new R(d,o.pos,d.length-o.pos);r.s=0;r.ver=o.head[0];
 const n=r.u32();o.oct=n;for(let i=0;i<n;i++){const h=r.raw(0x1c);if(h.toString('latin1',0,3)!=='OCT')throw Error('oct '+i+' at '+r.o.toString(16));r.raw(h.readUInt32LE(8));}
 o.atoct=r.o;const m=r.u32();for(let i=0;i<m;i++){const a=r.u16();if(a!==65535){const k=r.u32();r.raw(k*2);}}
 o.atgrid=r.o;if(r.u32()){r.raw(6);grid(r);}
 o.atent=r.o;o.eh=[r.u32(),r.u32(),r.u32(),r.u32(),r.u32()];o.ent=[];return [o,r,node];};
if(require.main===module){process.chdir((process.env.GU_GAME||'.')+'/pak');
 for(const f of fs.readdirSync('.')){if(/_seg|rhapsody/.test(f)||!f.endsWith('.pak'))continue;const x=L.get(f,/\.slp$/i);if(!x.length)continue;
 try{const [o,r]=exports.level(x[0].d);const at=r.o;let msg='';const cl={};try{for(let i=0;i<o.eh[4];i++){const e=node(r);cl[e.name]=(cl[e.name]||0)+1;}}catch(e){msg=e.message;}
 console.log(f,'oct',o.oct,'hdr',o.eh.map(x=>x.toString(16)).join(),'at',at.toString(16),'left',r.e-r.o,msg,Object.values(cl).reduce((a,b)=>a+b,0));}catch(e){console.log(f,'ERR',e.message);}}}
