const fs=require('fs'),parse=require('./scr.js');const r=parse(fs.readFileSync('shell/interfc_front_end_xml_'+process.argv[2]+'.xbl_xml'));
const skip=process.argv[3]?new RegExp(process.argv[3]):null;
const show=(o,d)=>{const t=(o.tex||[]).map(t=>t.file.replace(/^front_end\\/,'')+(t.w?`(${t.w}x${t.h})`:'')).join(',');const e=[];for(const k of ['alpha','color','font','rot','start','fh','fv','button','index','maxWidth','lineH','text','hs','ws','ul','ur','ll','lr','argb','th','tv','oh','ov','time','focus','add','pageFocus'])if(o[k]&&!(k==='alpha'&&o[k]===1)&&!((k==='hs'||k==='ws')&&o[k]===1))e.push(k+'='+o[k]);
const nav=[o.up,o.down,o.left,o.right].some(x=>x)?` nav[${o.up}|${o.down}|${o.left}|${o.right}]`:'';
console.log(' '.repeat(d)+o.c.replace('ScreenItem','SI')+' '+o.name+' '+o.x+','+o.y+(o.vis?'':' HID')+nav+(o.next?' ->'+o.next:'')+' '+(o.tag||'')+' '+e.join(' ')+' '+t);if(skip&&skip.test(o.name))return;(o.kids||[]).forEach(x=>show(x,d+1));};r.items.forEach(x=>show(x,0));
