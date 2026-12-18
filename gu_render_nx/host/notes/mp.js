const fs=require('fs');
class R{constructor(b,o,n){this.b=b;this.o=o;this.s=o;this.e=o+n;}
 ck(n){if(n<0||this.o+n>this.e)throw Error('over at '+(this.o-this.s)+' +'+n);}
 u32(){this.ck(4);const v=this.b.readUInt32LE(this.o);this.o+=4;return v;}
 u16(){this.ck(2);const v=this.b.readUInt16LE(this.o);this.o+=2;return v;}
 u8(){this.ck(1);return this.b[this.o++];}
 f(){this.ck(4);const v=this.b.readFloatLE(this.o);this.o+=4;return v;}
 bool(){const v=this.u32();if(v>1)throw Error('bool '+v.toString(16)+' at '+(this.o-4-this.s));return v;}
 raw(n){this.ck(n);const v=this.b.subarray(this.o,this.o+n);this.o+=n;return v;}
 fl(n){const a=[];while(n--)a.push(this.f());return a;}
 str(){return this.raw(this.u32()).toString('latin1');}
 z(n){return this.raw(n).toString('latin1').replace(/\0[^]*$/,'');}
 arr(fn){const cap=this.u32(),n=this.u32();if(n>cap||n>200000)throw Error('arr '+cap+','+n+' at '+(this.o-8-this.s));const a=[];for(let i=0;i<n;i++)a.push(fn(i));return a;}
}
function pool(r){const a=r.u32(),b=r.u32(),n=r.u32();const off=r.arr(()=>r.u32());const d=r.raw(n).toString('latin1');return off.map(o=>{const e=d.indexOf('\0',o);return d.slice(o,e<0?undefined:e);});}
function ib(r){const bones=r.arr(()=>r.u16()),idx=r.arr(()=>r.u16());const strip=r.bool(),b23=r.bool(),nv=r.u16(),nt=r.ver>=0x9001c?r.u16():0,ni=r.u32();return{bones,idx,strip,b23,nv,nt,ni};}
function batch(r){const b={};b.flags=r.u32();b.color=r.u32();b.f0=r.f();b.f1=r.f();b.b72=r.u8();b.type=r.u32();b.st=[];for(let i=0;i<4;i++)b.st.push({b:r.u8(),u:[r.u16(),r.u16(),r.u16(),r.u16()],t:r.u32()});
 b.has=r.bool();if(b.has){const h=r.raw(35);b.ids=[...h.subarray(0,11)];b.ty=[...h.subarray(11,22)];b.of=[...h.subarray(22,33)];b.ne=h[33];b.stride=h[34];b.nv=r.u32();b.v=r.raw(b.nv*b.stride);b.ib=r.arr(()=>ib(r));}return b;}
function part(r){const p={};p.name=r.z(32);p.pos=r.fl(3);p.rad=r.f();p.b5e=r.bool();p.b5c=r.bool();p.b5d=r.bool();p.b5f=r.bool();p.color=r.u32();p.i6c=r.u32();p.b67=r.bool();
 const c=r.bool();p.c29=c;r.arr(()=>{throw Error('editor data c29='+c+' '+p.name+JSON.stringify(p));});
 p.bat=r.arr(()=>batch(r));p.tex=pool(r);p.mat=pool(r);p.img=r.arr(()=>{const o=r.o;if(r.b.toString('latin1',o,o+3)!=='ST\0')throw Error('image');return r.raw(260+r.b.readUInt32LE(o+0x34));});p.mod=r.arr(()=>({a:r.u32(),b:r.u32(),m:r.fl(12)}));
 p.min=r.fl(3);p.max=r.fl(3);p.b63=r.bool();if(p.b63&&r.ver<0xa0044){r.arr(()=>[r.u32(),r.u32()]);r.fl(6);}if(r.ver>0xa0043)p.x=r.arr(()=>[r.u32(),r.u32(),r.u32()]);p.b64=r.bool();p.b65=r.bool();return p;}
function lod(r){const l={name:r.str(),b:r.bool()};l.parts=r.arr(()=>part(r));l.bones=r.arr(()=>({name:r.z(32),m:r.fl(12),par:r.u16()}));l.m1=r.fl(12);l.m2=r.fl(12);l.bl=r.arr(()=>r.bool());return l;}
function mesh(b,o,n){const r=new R(b,o,n);if(r.u32()!==0xf8c203a1)throw Error('magic');r.ver=r.u32();const m={ver:r.ver};m.groups=r.arr(()=>({n:r.str(),l:r.arr(()=>r.str())}));const c=r.u32();r.u32();m.lods=[];for(let i=0;i<c;i++)m.lods.push(lod(r));for(const l of m.lods)for(const p of l.parts)p.b61=r.bool();m.left=r.e-r.o;return m;}
module.exports={mesh,R,part,pool,batch};
if(require.main===module){const u=JSON.parse(fs.readFileSync(process.argv[2]));process.chdir((process.env.GU_GAME||'.')+'/pak');const err={};let ok=0,n=0,left=0;const by={};for(const k in u)for(const [f,o,d] of u[k].slice(0,1))(by[f]=by[f]||[]).push([k,o,d]);
 const st={ty:{},ids:{},strip:{},flag:{},bt:{},stride:{},lods:{},nib:{},nb:{},stb:{}};const inc=(a,b)=>a[b]=(a[b]||0)+1;
 for(const f in by){const b=fs.readFileSync(f);for(const [k,o,d] of by[f]){if(b.readUInt32LE(o)!==0xf8c203a1)continue;n++;try{const m=mesh(b,o,d);if(m.left){left++;if(left<5)console.log('left',m.left,k);}ok++;inc(st.lods,m.lods.length);for(const l of m.lods){inc(st.nb,l.bones.length);for(const p of l.parts)for(const q of p.bat){inc(st.bt,q.type);inc(st.flag,q.flags);if(q.has){const K=q.ne+':'+q.ids.slice(0,q.ne).map((x,i)=>x+'/'+q.ty[i]+'@'+q.of[i]).join(' ')+' s'+q.stride;inc(st.ids,K);for(const w of q.ib){inc(st.strip,w.strip+','+w.b23);}inc(st.nib,q.ib.length);}q.st.forEach((s,i)=>inc(st.stb,i+':b'+s.b));}}}catch(e){const K=e.message.replace(/at \d+.*/,'').slice(0,60);(err[K]=err[K]||[]).push(k+' v'+b.readUInt32LE(o+4).toString(16)+' '+e.message.slice(0,200));}}}
 console.log('models',n,'ok',ok,'leftover',left);for(const e in err)console.log(err[e].length,e,'|',err[e].slice(0,2).join('\n    '));console.log(JSON.stringify(st,null,1).slice(0,5000));}
