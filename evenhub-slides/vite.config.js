// PC 중계 서버: Vite 개발 서버 안에서 /api/* 를 처리한다.
// - 강의 노트(덱) 보관, 현재 장 번호·타이머 관리
// - 장 이동 시 PC의 맨 앞 창(Google 슬라이드 발표 화면)에 ←/→ 키 전송 (Windows)
import {defineConfig} from 'vite';
import {unzipSync,strFromU8} from 'fflate';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const DATA=path.resolve('data'), DECK_FILE=path.join(DATA,'deck.json');
const decode=s=>s.replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(+n)).replace(/&amp;/g,'&');
const joinPath=(dir,t)=>{if(t.startsWith('/'))return t.slice(1);const out=[];for(const p of (dir+'/'+t).split('/')){if(p==='..')out.pop();else if(p&&p!=='.')out.push(p);}return out.join('/');};
const spText=sp=>sp.split('</a:p>').map(p=>[...p.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map(m=>decode(m[1])).join('')).filter(s=>s.trim()).join('\n');
const shapes=xml=>xml.match(/<p:sp>[\s\S]*?<\/p:sp>/g)||[];
const phType=sp=>/<p:ph\b[^>]*type="([^"]+)"/.exec(sp)?.[1]||'';

// pptx에서 장 순서대로 제목·발표자 노트를 추출
export function parsePptx(buf){
 const z=unzipSync(new Uint8Array(buf),{filter:f=>/\.(xml|rels)$/.test(f.name)});
 const S=n=>z[n]?strFromU8(z[n]):'';
 const rels=p=>Object.fromEntries([...S(p).matchAll(/<Relationship\b[^>]*>/g)].map(r=>[/Id="([^"]+)"/.exec(r[0])?.[1],{t:/Target="([^"]+)"/.exec(r[0])?.[1]||'',type:/Type="([^"]+)"/.exec(r[0])?.[1]||''}]));
 const pres=rels('ppt/_rels/presentation.xml.rels');
 const ids=[...S('ppt/presentation.xml').matchAll(/<p:sldId\b[^>]*r:id="([^"]+)"/g)].map(m=>m[1]);
 return ids.map((id,i)=>{
  const slide=joinPath('ppt',pres[id].t), dir=path.posix.dirname(slide), base=path.posix.basename(slide);
  const sps=shapes(S(slide));
  const titleSp=sps.find(sp=>/^(title|ctrTitle)$/.test(phType(sp)));
  const title=(titleSp?spText(titleSp):sps.map(spText).find(Boolean)||'').split('\n')[0].trim()||`슬라이드 ${i+1}`;
  const nRel=Object.values(rels(`${dir}/_rels/${base}.rels`)).find(r=>r.type.endsWith('/notesSlide'));
  const notes=nRel?shapes(S(joinPath(dir,nRel.t))).filter(sp=>phType(sp)==='body').map(spText).join('\n').trim():'';
  const body=sps.filter(sp=>sp!==titleSp&&!/^(sldNum|dt|ftr)$/.test(phType(sp))).map(spText).filter(Boolean).join('\n').trim(); // 노트가 없을 때 안경에 대신 표시
  return {title,notes,body};
 });
}

// 덱 상태
let deck={title:'노트 없음',link:'',slides:[{title:'덱을 불러오세요',notes:'폰 화면에서 pptx를 올리거나 노트를 직접 입력하세요.'}]};
try{deck=JSON.parse(fs.readFileSync(DECK_FILE,'utf8'));}catch{}
const SET_FILE=path.join(DATA,'settings.json');
let index=0, {sendKeys=false,windowTitle=''}=(()=>{try{return JSON.parse(fs.readFileSync(SET_FILE,'utf8'));}catch{return {};}})(); // 키 전송은 기본 꺼짐
const saveSettings=()=>{fs.mkdirSync(DATA,{recursive:true});fs.writeFileSync(SET_FILE,JSON.stringify({sendKeys,windowTitle}));};
const timer={running:false,base:0,startedAt:0};
const elapsed=()=>timer.base+(timer.running?Date.now()-timer.startedAt:0);
const saveDeck=()=>{fs.mkdirSync(DATA,{recursive:true});fs.writeFileSync(DECK_FILE,JSON.stringify(deck,null,1));};

// Windows 키 전송: PowerShell 프로세스 하나를 유지하며 SendKeys
let ps=null;
function keyPress(keys){
 if(process.platform!=='win32')return 'unsupported';
 if(!ps||ps.exitCode!==null){
  ps=spawn('powershell.exe',['-NoProfile','-NoLogo','-Command',"$w=New-Object -ComObject WScript.Shell; while(($l=[Console]::In.ReadLine()) -ne $null){ $p=$l.Split([char]9,2); if($p[0]){ [void]$w.AppActivate($p[0]); Start-Sleep -Milliseconds 80 }; $w.SendKeys($p[1]) }"],{stdio:['pipe','ignore','inherit'],windowsHide:true});
 }
 ps.stdin.write(windowTitle.replace(/[\t\r\n]/g,' ')+'\t'+keys+'\n');
 return 'sent';
}

const state=()=>({title:deck.title,link:deck.link,slides:deck.slides,index,sendKeys,windowTitle,elapsedMs:elapsed(),timerRunning:timer.running});
const readBody=req=>new Promise((ok,fail)=>{const c=[];let n=0;req.on('data',d=>{n+=d.length;if(n>200e6){fail(new Error('파일이 너무 큽니다'));req.destroy();}else c.push(d);});req.on('end',()=>ok(Buffer.concat(c)));req.on('error',fail);});

function api(){
 return {name:'g2-slides-api',configureServer(server){
  server.middlewares.use(async(req,res,next)=>{
   if(!req.url.startsWith('/api/'))return next();
   // 설치형(EHPK) 앱은 다른 출처에서 호출하므로 CORS 허용
   res.setHeader('Access-Control-Allow-Origin','*');res.setHeader('Access-Control-Allow-Methods','GET,POST,OPTIONS');res.setHeader('Access-Control-Allow-Headers','Content-Type');res.setHeader('Access-Control-Allow-Private-Network','true');
   if(req.method==='OPTIONS'){res.statusCode=204;return res.end();}
   const send=(code,obj)=>{res.statusCode=code;res.setHeader('Content-Type','application/json; charset=utf-8');res.setHeader('Cache-Control','no-store');res.end(JSON.stringify(obj));};
   try{
    const url=new URL(req.url,'http://x'), p=url.pathname;
    if(req.method==='GET'&&p==='/api/state')return send(200,state());
    if(req.method!=='POST')return send(405,{error:'POST only'});
    const body=await readBody(req);
    if(p==='/api/deck/pptx'){
     const slides=parsePptx(body);
     if(!slides.length)throw new Error('슬라이드를 찾지 못했습니다');
     deck={title:decodeURIComponent(url.searchParams.get('name')||'강의').replace(/\.pptx$/i,''),link:deck.link,slides};index=0;saveDeck();
     return send(200,{ok:true,count:slides.length,withNotes:slides.filter(s=>s.notes).length});
    }
    const j=body.length?JSON.parse(body.toString('utf8')):{};
    if(p==='/api/deck/text'){
     const slides=String(j.text||'').split(/^\s*---\s*$/m).map(b=>b.trim()).filter(Boolean).map((b,i)=>{const [t,...r]=b.split('\n');return {title:t.replace(/^#\s*/,'').trim()||`슬라이드 ${i+1}`,notes:r.join('\n').trim()};});
     if(!slides.length)throw new Error('입력된 노트가 없습니다');
     deck={title:j.title||'강의',link:deck.link,slides};index=0;saveDeck();return send(200,{ok:true,count:slides.length});
    }
    if(p==='/api/deck/slide'){const i=+j.index;if(!deck.slides[i])throw new Error('장 번호 오류');deck.slides[i]={...deck.slides[i],title:String(j.title??deck.slides[i].title),notes:String(j.notes??deck.slides[i].notes)};saveDeck();return send(200,{ok:true});}
    if(p==='/api/settings'){if('link' in j){deck.link=String(j.link);saveDeck();}if('sendKeys' in j)sendKeys=!!j.sendKeys;if('windowTitle' in j)windowTitle=String(j.windowTitle);saveSettings();return send(200,state());}
    if(p==='/api/go'){
     const n=deck.slides.length, to=j.to==='next'?index+1:j.to==='prev'?index-1:+j.to;
     const target=Math.max(0,Math.min(n-1,Number.isFinite(to)?to:index)), delta=target-index;
     let keys='none';
     if(delta&&sendKeys&&j.keys!==false)keys=keyPress((delta>0?'{RIGHT}':'{LEFT}').repeat(Math.abs(delta)));
     index=target;
     if(j.to==='next'&&!timer.running&&timer.base===0){timer.running=true;timer.startedAt=Date.now();} // 첫 장 넘김에 타이머 자동 시작
     return send(200,{...state(),keys});
    }
    if(p==='/api/timer'){
     if(j.action==='reset'){timer.running=false;timer.base=0;}
     else if(timer.running){timer.base=elapsed();timer.running=false;}
     else{timer.running=true;timer.startedAt=Date.now();}
     return send(200,state());
    }
    send(404,{error:'unknown api'});
   }catch(e){send(400,{error:String(e.message||e)});}
  });
 }};
}

export default defineConfig({base:'./',plugins:[api()],build:{target:'es2017'}});
