import {waitForEvenAppBridge,TextContainerProperty,CreateStartUpPageContainer,TextContainerUpgrade,OsEventTypeList as EV} from '@evenrealities/even_hub_sdk';
const $=s=>document.querySelector(s);
const status=$('#status'), feedback=$('#feedback');

// --- 설정(이 기기에만 저장) ---
const load=(k,d)=>{try{const v=localStorage.getItem(k);return v===null?d:+v;}catch{return d;}};
const cfg={lineChars:load('lineChars',24),pageLines:load('pageLines',6)};
for(const k of ['lineChars','pageLines']){const el=$('#'+k);el.value=cfg[k];el.onchange=()=>{cfg[k]=Math.max(+el.min,Math.min(+el.max,+el.value||cfg[k]));try{localStorage.setItem(k,cfg[k]);}catch{}render();};}

// --- 서버(PC) 통신: 개발 서버로 열면 같은 주소, 설치형(EHPK)이면 입력한 PC 주소 ---
const DEFAULT_SERVER=import.meta.env.VITE_SERVER||'http://172.30.1.72:5174'; // 배포 스크립트가 현재 PC 주소를 주입
let server=(()=>{try{return localStorage.getItem('server');}catch{return null;}})()||(location.port==='5174'?'':DEFAULT_SERVER);
$('#server').value=server||location.origin;
$('#server').onchange=e=>{server=e.target.value.trim().replace(/\/+$/,'');if(server===location.origin)server='';try{localStorage.setItem('server',server);}catch{}poll();};
const api=async(p,body,type='application/json')=>{
 const r=await fetch(server+'/api/'+p,body===undefined?{cache:'no-store'}:{method:'POST',headers:{'Content-Type':type},body:type==='application/json'?JSON.stringify(body):body});
 const j=await r.json();if(!r.ok)throw new Error(j.error||r.status);return j;
};
let st=null, notePage=0, lastIndex=-1, editingIndex=-1;

// --- G2 화면 갱신: 0.5초 주기, 내용이 바뀐 경우에만 textContainerUpgrade ---
let bridge, ready=false, busy=false, desired='G2 SLIDES', sent='G2 SLIDES';
async function flush(){
 if(!ready||busy||desired===sent)return;
 busy=true; const snapshot=desired;
 try{const ok=await bridge.textContainerUpgrade(new TextContainerUpgrade({containerID:1,containerName:'main',content:snapshot}));if(ok)sent=snapshot;else status.textContent='안경 갱신 실패 — 연결 확인';}
 catch(e){status.textContent='전송 오류: '+e;}finally{busy=false;}
}
setInterval(flush,500);

const mmss=ms=>{const s=Math.floor(ms/1000);return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');};
function wrap(text,w){const out=[];for(const line of String(text).split('\n')){const cs=Array.from(line);if(!cs.length){out.push('');continue;}for(let i=0;i<cs.length;i+=w)out.push(cs.slice(i,i+w).join(''));}return out;}
const shown=s=>s.notes||(s.body?'[슬라이드 내용]\n'+s.body:'(노트 없음)'); // 노트가 없으면 슬라이드 본문 표시
function noteLines(){return wrap(shown(st.slides[st.index]),cfg.lineChars);}
function pages(){return Math.max(1,Math.ceil(noteLines().length/cfg.pageLines));}

function render(){
 if(!st)return;
 const n=st.slides.length, s=st.slides[st.index];
 if(st.index!==lastIndex){notePage=0;lastIndex=st.index;}
 notePage=Math.min(notePage,pages()-1);
 const lines=noteLines().slice(notePage*cfg.pageLines,(notePage+1)*cfg.pageLines);
 const next=st.slides[st.index+1];
 const head=`[${st.index+1}/${n}] ${mmss(st.elapsedMs)}${st.timerRunning?'':' ∥'}`+(pages()>1?`  p${notePage+1}/${pages()}`:'');
 const g2=[head,Array.from(s.title).slice(0,cfg.lineChars).join(''),'─'.repeat(Math.min(cfg.lineChars,16)),...lines,'',next?('다음: '+Array.from(next.title).slice(0,cfg.lineChars-4).join('')):'— 마지막 장 —'].join('\n');
 desired=g2; $('#g2').textContent=g2;
 $('#now').textContent=`${st.index+1} / ${n}`; $('#timer').textContent=mmss(st.elapsedMs)+(st.timerRunning?'':' ∥');
 $('#ntitle').textContent=s.title; $('#notes').textContent=shown(s);
 const jump=$('#jump');
 if(jump.options.length!==n||jump.dataset.title!==st.title){jump.innerHTML=st.slides.map((x,i)=>`<option value="${i}">${i+1}. ${x.title.replace(/[<&]/g,c=>c==='<'?'&lt;':'&amp;')}</option>`).join('');jump.dataset.title=st.title;}
 jump.value=st.index;
 if(editingIndex!==st.index&&document.activeElement!==$('#enotes')&&document.activeElement!==$('#etitle')){$('#etitle').value=s.title;$('#enotes').value=s.notes;editingIndex=st.index;}
 $('#deckinfo').textContent=`현재 자료: ${st.title} (${n}장)`;
 $('#keys').checked=st.sendKeys; if(document.activeElement!==$('#wtitle'))$('#wtitle').value=st.windowTitle;
}
async function poll(){try{st=await api('state');render();}catch(e){status.textContent='PC 서버 연결 끊김: '+e.message;}}
setInterval(poll,500);poll();

// --- 조작 ---
async function go(to,keys=true){try{st=await api('go',{to,keys});render();if(st.keys==='unsupported')feedback.textContent='이 PC에서는 키 전송을 지원하지 않습니다.';}catch(e){feedback.textContent='이동 실패: '+e.message;}}
const timerAct=async action=>{st=await api('timer',{action});render();};
$('#next').onclick=()=>go('next'); $('#prev').onclick=()=>go('prev');
$('#jump').onchange=e=>go(+e.target.value);
$('#sync').onclick=()=>go('next',false);
$('#tToggle').onclick=()=>timerAct('toggle'); $('#tReset').onclick=()=>timerAct('reset');
$('#keys').onchange=e=>api('settings',{sendKeys:e.target.checked});
$('#wtitle').onchange=e=>api('settings',{windowTitle:e.target.value.trim()});
// --- 링크 / G 드라이브에서 불러오기 ---
const loaded=r=>{feedback.textContent=`불러오기 완료: ${r.title} ${r.count}장 (노트 있는 장 ${r.withNotes})`+(r.withNotes?'':' — 노트가 없어 슬라이드 본문을 안경에 표시합니다');editingIndex=-1;poll();};
$('#gload').onclick=async()=>{const u=$('#glink').value.trim();if(!u)return;feedback.textContent='링크에서 내려받는 중…';try{loaded(await api('deck/link',{url:u}));}catch(e){feedback.textContent='불러오기 실패: '+e.message;}};
let driveFiles=[];
async function driveList(refresh){
 feedback.textContent=refresh?'G 드라이브 목록 새로 읽는 중… (파일이 많으면 1분 정도 걸릴 수 있음)':'목록 읽는 중…';
 try{
  const r=await fetch(server+'/api/drive/list?q='+encodeURIComponent($('#dq').value)+(refresh?'&refresh=1':''),{cache:'no-store'}).then(x=>x.json());
  driveFiles=r.files||[];
  $('#dlist').innerHTML=driveFiles.map((f,i)=>`<option value="${i}">${f.name.replace(/[<&]/g,c=>c==='<'?'&lt;':'&amp;')}</option>`).join('');
  feedback.textContent=`${r.root} 에서 pptx ${r.total}개 중 ${driveFiles.length}개 표시`;
 }catch(e){feedback.textContent='목록 오류: '+e.message;}
}
$('#dsearch').onclick=()=>driveList(false); $('#dq').onkeydown=e=>{if(e.key==='Enter')driveList(false);};
$('#drefresh').onclick=()=>driveList(true);
$('#dload').onclick=async()=>{const f=driveFiles[+$('#dlist').value];if(!f){feedback.textContent='목록에서 파일을 고르세요';return;}feedback.textContent=f.name+' 불러오는 중…';try{loaded(await api('deck/drivefile',{rel:f.rel}));}catch(e){feedback.textContent='불러오기 실패: '+e.message;}};
$('#openPc').onclick=async()=>{try{const r=await api('open',{});feedback.textContent=r.result==='opened'?'PC에서 발표 자료를 열었습니다. 발표 모드(F5)로 전환하세요.':'이 PC에서는 지원하지 않습니다.';}catch(e){feedback.textContent='열기 실패: '+e.message;}};
setTimeout(()=>driveList(false),800);
$('#esave').onclick=async()=>{try{await api('deck/slide',{index:st.index,title:$('#etitle').value,notes:$('#enotes').value});feedback.textContent=`${st.index+1}장 노트 저장 완료`;editingIndex=-1;poll();}catch(e){feedback.textContent='저장 실패: '+e.message;}};
$('#pptx').onchange=async e=>{const f=e.target.files[0];if(!f)return;feedback.textContent='pptx 분석 중…';try{const r=await api('deck/pptx?name='+encodeURIComponent(f.name),await f.arrayBuffer(),'application/octet-stream');feedback.textContent=`불러오기 완료: ${r.count}장 (노트 있는 장 ${r.withNotes})`;editingIndex=-1;poll();}catch(err){feedback.textContent='불러오기 실패: '+err.message;}};
$('#dapply').onclick=async()=>{try{const r=await api('deck/text',{title:$('#dtitle').value.trim(),text:$('#dtext').value});feedback.textContent=`적용 완료: ${r.count}장`;editingIndex=-1;poll();}catch(e){feedback.textContent='적용 실패: '+e.message;}};
document.addEventListener('keydown',e=>{if(/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName))return;if(e.key==='ArrowRight'||e.key===' ')go('next');if(e.key==='ArrowLeft')go('prev');});

// --- G2 터치 ---
let clickTimer=null;
function attachGlassesControls(){
 bridge.onEvenHubEvent(event=>{
  const e=event.textEvent??event.listEvent??event.sysEvent; if(!e)return;
  const type=e.eventType??EV.CLICK_EVENT; // protobuf JSON은 0(CLICK)을 생략할 수 있음
  if(type===EV.FOREGROUND_ENTER_EVENT){sent=null;return;}
  if(type===EV.SCROLL_TOP_EVENT){if(notePage>0){notePage--;render();}return;}
  if(type===EV.SCROLL_BOTTOM_EVENT){if(notePage<pages()-1){notePage++;render();}return;}
  if(type===EV.LONG_PRESS_EVENT){timerAct('toggle');return;}
  // 더블탭 직전에 탭 이벤트가 먼저 올 수 있으므로 탭은 350ms 늦게 처리
  if(type===EV.DOUBLE_CLICK_EVENT){clearTimeout(clickTimer);clickTimer=null;go('prev');return;}
  if(type===EV.CLICK_EVENT){if(clickTimer)return;clickTimer=setTimeout(()=>{clickTimer=null;go('next');},350);}
 });
}

// --- 브리지 연결 → 초기 화면 생성 ---
(async()=>{
 const watchdog=setTimeout(()=>{status.textContent='브리지 없음 — PC/폰 브라우저 리모컨 모드로 동작 중';},8000);
 try{
  bridge=await waitForEvenAppBridge();clearTimeout(watchdog);
  status.textContent='브리지 연결 완료, 초기 화면 생성 중';
  const result=await bridge.createStartUpPageContainer(new CreateStartUpPageContainer({containerTotalNum:1,textObject:[new TextContainerProperty({xPosition:0,yPosition:0,width:576,height:288,borderWidth:0,paddingLength:4,containerID:1,containerName:'main',content:'G2 SLIDES',isEventCapture:1})]}));
  if(result!==0)throw new Error('초기 화면 생성 오류 코드 '+result+' (1=invalid,2=oversize,3=outOfMemory)');
  ready=true;attachGlassesControls();status.textContent='G2 연결됨 — 탭: 다음 · 더블탭: 이전';
 }catch(e){clearTimeout(watchdog);status.textContent='G2 미연결 — 리모컨 모드로 동작 중 (Even 앱에서 QR로 열면 안경 연결). '+e.message;}
})();
