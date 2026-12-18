// Reads a menu screen exactly; node scr.js file [tree]
const fs=require('fs');
function parse(b){let p=0;const u32=()=>{const v=b.readUInt32LE(p);p+=4;return v;},i16=()=>{const v=b.readInt16LE(p);p+=2;return v;},f=()=>{const v=b.readFloatLE(p);p+=4;return +v.toFixed(4);},s=()=>{const n=u32();if(n>2000)throw new Error('string '+n+' at '+(p-4));const t=b.toString('latin1',p,p+n);p+=n;return t;},B=()=>{const v=u32();if(v>1)throw new Error('bool '+v+' at '+(p-4));return v;};
const base=o=>{o.name=s();o.x=f();o.y=f();o.alpha=f();o.up=s();o.down=s();o.left=s();o.right=s();o.next=s();o.vis=B();const n=u32();if(n>3000)throw new Error('count '+n+' at '+(p-4));o.kids=[];for(let i=0;i<n;i++)o.kids.push(item());};
const text=o=>{base(o);o.color=i16();o.font=i16();o.tag=s();o.fontName=s();o.rot=i16();};
const tex1=()=>{const c=s();if(c!=='NewTexture')throw new Error('texture '+c+' at '+p);const t={w:i16(),h:i16(),file:s(),xbox:B(),ps2:B(),pc:B(),late:B()};return t;};
const list=()=>{const n=u32();if(n>200)throw new Error('textures '+n+' at '+(p-4));const l=[];for(let i=0;i<n;i++)l.push(tex1());return l;};
const tex=o=>{base(o);o.start=i16();o.fh=B();o.fv=B();o.rot=i16();o.hs=f();o.ws=f();o.tex=list();};
const wrap=o=>{o.maxWidth=i16();o.lineH=i16();text(o);};const ascii=o=>{base(o);o.color=i16();o.font=i16();o.text=s();o.fontName=s();};
const col=o=>{tex(o);o.argb=u32().toString(16);};const tile=o=>{tex(o);o.th=i16();o.tv=i16();o.oh=i16();o.ov=i16();};
const screen=o=>{base(o);o.time=f();o.focus=s();};
const K={};const add=(l,fn)=>l.split(' ').forEach(x=>K[x]=fn);
add('NewScreenItem Clock ScreenShaker StartScreenMonitor SelectMissionTrainPass VersusModeCharacterSelection VersusModeArenaSelection ConceptArtSelection MasterUnlockList HeaderInfo GameNameText debugMapList',base);
add('TextScreenItem MainMenuSelection MainMenuSubSelection OptionsSelection BarSelection OptionsToggle DifficultyToggle ResolutionToggle TotalReputationDisplay StatisticsDisplay SelectMissionScrollingText CapsLockButton ShiftButton SpaceBarButton DeleteButton FinishButton ClearButton LoadGameList SaveGameList MagazineStandScrollingText DebugTextItem FlipBoardScreenItem',text);
add('TextureScreenItem AdditiveBlendingTexture WalkingFigure NewWalkingFigure SprayPaintingFigure FlippingScreenItem PipBar StartScreenWalkingFigure ConceptArtScreenItem BlackBookBackground',tex);
add('Screen DynamicLoadingScreen MainMenuScreen ShellFlipBoardScreen StartScreen SelectMissionScreen LoadGameScreen SelectGameScreen NameGameScreen BlackBookScreen CreditsScreen LobbyScreen FlipBoard',screen);
add('LineWrappedTextScreenItem PopupMessage DefaultPopup ChoicePopup ControllerPopup FormattingPopup LoadingPopup SavingPopup ReplacingPopup DeletingPopup LoadingPreviewsPopup MissionSummaryPopup',wrap);
add('ColoredTexture MapLauncher',col);add('TiledTexture SelectMissionSubNavigation',tile);add('AsciiTextScreenItem',ascii);
add('ScaledText LobbyNavigationButton',o=>{text(o);o.hs=f();o.ws=f();});add('DarkeningVeil',o=>{tex(o);o.ul=f();o.ur=f();o.ll=f();o.lr=f();});
add('MovingTrain',o=>{tex(o);o.add=B();});add('ButtonIcon',o=>{o.button=s();tex(o);});add('ControlToggle MovieUnlockButton ConceptArtUnlockButton',o=>{text(o);o.index=u32();});
add('SelectMissionNavigation',o=>{tex(o);o.mi=i16();o.mission=s();o.hl=s();});add('KioskLetterButton',o=>{text(o);o.symbol=s();});add('AnimatingTrane',o=>{tex(o);o.master=B();});
add('BlackBookPage LivingLegendIndexPage LegendIndexPage LegendSpreadPage',o=>{base(o);o.pageFocus=s();});add('LegendIndexButton',o=>{tex(o);o.page=s();o.spread=s();o.legend=u32();});
add('LegendSpread',o=>{base(o);o.legend=u32();});add('FreeFormList',o=>{base(o);o.kind=u32();o.nextFocus=s();o.black=B();});
add('PieceScrollList',o=>{base(o);o.tex=list();});add('FreeformScrollList',o=>{base(o);o.tex=list();o.rows=u32();o.cols=u32();o.sr=u32();o.sc=u32();o.black=B();});
add('LegendScrollingText',o=>{wrap(o);o.maxLines=u32();});add('MagazineStandNavigationButton',o=>{base(o);o.mission=s();o.map=s();});add('IPodPopup',o=>{wrap(o);o.songs=[];for(let n=u32();n-->0;){s();o.songs.push([s(),s(),s(),u32(),u32()]);}});
add('BlackBookNavigationButton',text);add('CreditsNavigationButton',o=>{text(o);o.credits=s();});add('PieceNavigationButton FreeformNavigationButton',o=>{text(o);o.kind=u32();});add('LegendNavigationButton',o=>{text(o);o.page=s();o.spread=s();o.legend=u32();});let depth=0;const trail=[];function item(){const c=s();const o={c};if(!K[c])throw new Error('class "'+c+'" at '+p+' in '+trail.join('/'));trail.push(c);K[c](o);trail.pop();return o;}
u32();const name=s();const n=u32();const items=[];for(let i=0;i<n;i++)items.push(item());return{name,items,end:p};}
module.exports=parse;
if(require.main===module){const show=(o,d)=>{const k={...o};delete k.kids;delete k.c;for(const x in k)if(k[x]===''||k[x]===0&&!'xy'.includes(x))delete k[x];if(k.tex)k.tex=k.tex.map(t=>t.file+(t.w?`(${t.w}x${t.h})`:'')+(t.late?' late':'')).join(', ');console.log(' '.repeat(d*2)+o.c+' '+JSON.stringify(k).replace(/"(\w+)":/g,'$1:'));(o.kids||[]).forEach(x=>show(x,d+1));};
for(const f of process.argv[3]?[process.argv[2]]:fs.readdirSync('shell').filter(x=>/front.*xbl_xml$/.test(x)).map(x=>'shell/'+x)){const b=fs.readFileSync(f);try{const r=parse(b);if(process.argv[3])r.items.forEach(x=>show(x,0));else console.log(r.name.padEnd(22),r.items.length,r.end===b.length?'ok':'LEFT '+(b.length-r.end));}catch(e){console.log(f.replace(/.*xml_/,''),e.message);}}}
