// walks a whole .slp
const L=require('./lv.js'),{R,part}=require('./mp.js'),fs=require('fs');
const V=0xa0048;
function bsp(r){if(!r.u8())return null;const t={};t.poly=r.arr(()=>r.raw(r.u32()-4).length);t.n=r.u32();t.nodes=r.raw(t.n*8);t.planes=r.arr(()=>r.raw(16).length);
 if(r.bool()){const a=r.u32(),b=r.u32();t.surf=r.raw(a*10);t.mats=r.raw(b*4);const c=r.u32();t.x=r.raw(c*0x20);}
 t.st=r.arr(()=>r.raw(r.u32()-4).length);return t;}
function light(r){const o={id:r.u32(),name:r.str(),seg:r.u16()<<16>>16};o.at=r.o-r.s;if(o.seg>=0)return o;o.i4=r.u32();o.b8=r.bool();o.col=r.u32();r.u32();const n=r.u32();o.n=n;o.cols=r.raw(n*4);o.sh=r.arr(()=>r.u16());o.rd=r.arr(()=>{const k=r.u32();r.raw(k*8);return r.raw(r.u32()).length;});return o;}
function portal(r){const p={};p.pts=r.arr(()=>r.fl(3));p.a=r.u32();p.pl=r.fl(4);p.b=r.u32();p.c=r.u32();return p;}
function sect(r){const s={};s.f=[r.u32(),r.bool(),r.bool()];s.i=r.u32();s.j=r.u32();s.name=r.str();s.at=r.o-r.s;if((s.i|0)>=0)return s;
 if(s.f[1]){s.m=part(r);s.p1=r.arr(()=>portal(r));s.p2=r.arr(()=>portal(r));s.id=r.u32();}else if(!s.f[2])s.m=part(r);return s;}
exports.slp=function(d,log){const r=new R(d,0,d.length);r.ver=V;const o={};const step=(n,f)=>{const a=r.o;try{o[n]=f();}catch(e){o.err=n+': '+e.message+' (from '+a.toString(16)+' at '+r.o.toString(16)+')';throw e;}if(log)console.log(n.padEnd(8),a.toString(16),'->',r.o.toString(16));};
 try{
 step('head',()=>{r.str();const v=r.u32();r.ver=v;return [v,r.str(),r.u32(),r.u32()];});
 step('a',()=>r.bool()); step('b',()=>r.bool());
 step('bsp',()=>r.arr(()=>bsp(r))); step('flags',()=>r.arr(()=>r.bool())); step('bsp2',()=>r.arr(()=>bsp(r)));
 step('lights',()=>r.arr(()=>light(r))); step('tree',()=>bsp(r));
 step('w1',()=>r.arr(()=>sect(r))); step('w2',()=>r.arr(()=>sect(r)));
 step('tail',()=>{const n=r.u32();return [n,r.fl(3),r.fl(3),r.fl(3)];});
 }catch(e){if(log)console.log(e.message);if(!o.err)throw e;} o.left=r.e-r.o;o.pos=r.o;return o;};
if(require.main===module){process.chdir((process.env.GU_GAME||'.')+'/pak');const f=process.argv[2];const d=L.get(f,/\.slp$/i)[0].d;const o=exports.slp(d,true);console.log(o.err,o.left);L.hx(d,Math.max(0,o.pos-0x60),0x120);}
exports.payload=function(r,o){o.i4=r.u32();o.b8=r.bool();o.col=r.u32();r.u32();const n=r.u32();o.n=n;o.cols=r.raw(n*4);o.sh=r.arr(()=>r.u16());o.rd=r.arr(()=>{const k=r.u32();r.raw(k*8);return r.raw(r.u32()).length;});};
exports.geom=function(r,s){if(s.f[1]){s.m=part(r);s.p1=r.arr(()=>portal(r));s.p2=r.arr(()=>portal(r));s.id=r.u32();}else if(!s.f[2])s.m=part(r);};
