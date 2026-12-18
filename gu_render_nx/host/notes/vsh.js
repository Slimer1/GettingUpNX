const fs=require("fs");const b=fs.readFileSync("ghidra/default_xbe_image.bin");const u=a=>b.readUInt32LE(a-0x10000);
const MAC=["","mov","mul","add","mad","dp3","dph","dp4","dst","min","max","slt","sge","arl"],ILU=["","mov","rcp","rcc","rsq","exp","log","lit"],O=["oPos","?1","?2","oD0","oD1","oFog","oPts","oB0","oB1","oT0","oT1","oT2","oT3"];
const sw=x=>{const s=x.map(i=>"xyzw"[i]).join("");return s=="xyzw"?"":"."+(new Set(s).size==1?s[0]:s)},mk=m=>m==15?"":"."+[8,4,2,1].map((k,i)=>m&k?"xyzw"[i]:"").join("");
let p=+process.argv[2];const h=u(p);console.log("header",h.toString(16));p+=4;
for(let n=0;n<(h>>>16);n++,p+=16){const w=[u(p),u(p+4),u(p+8),u(p+12)],f=(i,s,l)=>w[i]>>>s&((1<<l)-1);
 const c=f(1,13,8)-96,v=f(1,9,4),rel=f(3,1,1);
 const src=(neg,x,r,m)=>(neg?"-":"")+(m==1?"r"+r:m==2?"v"+v:m==3?"c["+(rel?"a0+":"")+c+"]":"?")+sw(x);
 const A=src(f(1,8,1),[f(1,6,2),f(1,4,2),f(1,2,2),f(1,0,2)],f(2,28,4),f(2,26,2)),B=src(f(2,25,1),[f(2,23,2),f(2,21,2),f(2,19,2),f(2,17,2)],f(2,13,4),f(2,11,2)),C=src(f(2,10,1),[f(2,8,2),f(2,6,2),f(2,4,2),f(2,2,2)],f(2,0,2)<<2|f(3,30,2),f(3,28,2));
 const mac=f(1,21,4),ilu=f(1,25,3),r=f(3,20,4),om=f(3,12,4),oa=f(3,3,8),o=f(3,11,1)?(O[oa&15]||"o"+oa):"c["+(oa-96)+"]",mux=f(3,2,1),out=[];
 const args={1:[A],2:[A,B],3:[A,C],4:[A,B,C],13:[A]}[mac]||[A,B];
 if(mac){const d=[];if(f(3,24,4))d.push("r"+r+mk(f(3,24,4)));if(om&&!mux)d.push(o+mk(om));if(mac==13)d.push("a0");out.push(MAC[mac]+" "+d.join(",")+" = "+args.join(", "));}
 if(ilu){const d=[];if(f(3,16,4))d.push("r"+(mac?1:r)+mk(f(3,16,4)));if(om&&mux)d.push(o+mk(om));out.push(ILU[ilu]+" "+d.join(",")+" = "+C);}
 console.log(String(n).padStart(3),out.join("   + "));if(f(3,0,1))break;}
