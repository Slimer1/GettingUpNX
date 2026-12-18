const fs=require("fs");const b=fs.readFileSync("ghidra/default_xbe_image.bin");const u=a=>b.readUInt32LE(a-0x10000);
const R=["0","c0","c1","fog","v0","v1","?6","?7","t0","t1","t2","t3","r0","r1","sum","EF"],M=["","(1-X)","2X-1","1-2X","X-.5",".5-X","","-"];
const inp=(v,al)=>{const r=R[v&15],m=v>>5,a=v&16;let s=r+(a?".a":al?".b":"");return m==0?s:m==1?(r=="0"?"1":"(1-"+s+")"):m==2?"(2*"+s+"-1)":m==3?"(1-2*"+s+")":m==4?"("+s+"-.5)":m==5?"(.5-"+s+")":m==6?s:"-"+s};
const four=(v,al)=>[24,16,8,0].map(k=>inp(v>>>k&255,al));
const D=0x757be8;
for(let i=-8;i<20;i++){const p=D+i*0xf0,w=[...Array(60)].map((_,k)=>u(p+4*k));const n=w[53]&15;if(n<1||n>8||w[54]>>>20||!w[8])continue;
 console.log("\n@"+p.toString(16),"stages",n,"tex",[0,5,10,15].map(k=>w[54]>>>k&31).join());
 for(let s=0;s<n;s++){for(const [nm,I,O] of [["rgb",w[34+s],w[45+s]],["a  ",w[s],w[26+s]]]){const f=four(I,nm!="rgb"),ab=O>>>4&15,cd=O&15,sm=O>>>8&15,fl=O>>>12;
  const op={0:"",1:" -bias",2:" x2",3:" x2bias",4:" x4",6:" /2"}[fl>>>3&7]; const dot=(fl&2?" ABdot":"")+(fl&1?" CDdot":"")+(fl&4?" MUX":"");
  console.log("  "+s,nm,ab?R[ab]+"="+f[0]+"*"+f[1]:"",cd?R[cd]+"="+f[2]+"*"+f[3]:"",sm?R[sm]+"="+f[0]+"*"+f[1]+" + "+f[2]+"*"+f[3]:"",op,dot);}}
 const f=four(w[8]),g=four(w[9]);console.log("  final rgb = mix("+f[2]+","+f[1]+","+f[0]+") + "+f[3]," EF="+g[0]+"*"+g[1]," a="+g[2].replace(/(r\d|t\d|v\d)$/,"$1.b"),"c0",w.slice(10,10+n).map(x=>x.toString(16)).join());}
