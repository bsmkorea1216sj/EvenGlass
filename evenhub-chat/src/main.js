import {waitForEvenAppBridge,TextContainerProperty,CreateStartUpPageContainer,TextContainerUpgrade,OsEventTypeList as EV} from '@evenrealities/even_hub_sdk';
const $=s=>document.querySelector(s);
const status=$('#status'), input=$('#input'), provider=$('#provider'), mode=$('#mode'), prompt=$('#prompt'), feedback=$('#feedback');

// --- 0.5초 주기, 변경 감지 기반 G2 화면 갱신 (textContainerUpgrade) ---
let bridge, ready=false, busy=false, desired='G2 READY', sent='G2 READY', timer=null;
async function flush(){
 if(!ready||busy||desired===sent)return;
 busy=true; const snapshot=desired;
 try {
  const ok=await bridge.textContainerUpgrade(new TextContainerUpgrade({containerID:1,containerName:'main',content:snapshot}));
  if(ok){sent=snapshot;status.textContent='SDK 갱신 성공 — 안경에서 확인';}else status.textContent='SDK 갱신 실패 — 연결 상태 확인';
 }catch(e){status.textContent='전송 오류: '+String(e);}
 finally{busy=false;}
}
function submit(s){desired=Array.from(s).slice(-240).join('')||'G2 READY';}
setInterval(flush,500);

// --- 폰 화면 UI ---
input.addEventListener('input',()=>submit(input.value));
const samples=['G2 English display test','안녕하세요. G2 한글 출력 시험입니다.','안경 버튼 없이 자동으로 갱신합니다.'];
$('#demo').onclick=()=>{clearInterval(timer);let i=0;submit(samples[i++]);timer=setInterval(()=>submit(samples[i++%samples.length]),500);};
$('#stop').onclick=()=>{clearInterval(timer);timer=null;};
provider.addEventListener('change',()=>{$('#open').href=provider.value==='Claude'?'https://claude.ai/':'https://chatgpt.com/';});
$('#copy').onclick=async()=>{if(!prompt.value.trim()){feedback.textContent='질문 또는 개발 지시를 입력하세요.';return;}try{await navigator.clipboard.writeText('['+mode.value+'] '+prompt.value);feedback.textContent='복사 완료 — 선택한 AI에 붙여넣으세요.';}catch(e){feedback.textContent='복사 권한 없음 — 직접 선택하여 복사하세요.';}};

// --- G2 터치 메뉴 ---
let menuIndex=0, lastTap=0, menuActive=true;
const choices=['ChatGPT','Claude','대화','개발 지시','코드 검토','답변 보기'];
function renderMenu(){submit('G2 AI Workspace\n'+choices.map((v,i)=>(i===menuIndex?'▶ ':'  ')+v).join('\n')+'\n위/아래 이동 · 탭 선택 · 더블탭 메뉴');}
$('#menu').onclick=()=>{menuActive=true;clearInterval(timer);renderMenu();};
function attachGlassesControls(){
 if(typeof bridge.onEvenHubEvent!=='function'){feedback.textContent='안경 이벤트 API 미지원';return;}
 bridge.onEvenHubEvent(event=>{
  const e=event.textEvent??event.listEvent??event.sysEvent;
  if(!e)return;
  const type=e.eventType??EV.CLICK_EVENT; // protobuf JSON은 0(CLICK)을 생략할 수 있음
  if(type===EV.FOREGROUND_ENTER_EVENT){sent=null;if(menuActive)renderMenu();return;} // 복귀 시 강제 재전송
  if(type===EV.DOUBLE_CLICK_EVENT){menuActive=true;renderMenu();return;}
  if(type===EV.SCROLL_TOP_EVENT||type===EV.SCROLL_BOTTOM_EVENT){if(!menuActive)return;menuIndex=(menuIndex+(type===EV.SCROLL_TOP_EVENT?-1:1)+choices.length)%choices.length;renderMenu();return;}
  if(type!==EV.CLICK_EVENT)return;
  const now=Date.now();if(now-lastTap<450)return;lastTap=now;
  if(!menuActive){menuActive=true;renderMenu();return;}
  if(menuIndex<2){provider.value=choices[menuIndex];provider.dispatchEvent(new Event('change'));}
  else if(menuIndex<5){mode.value=choices[menuIndex];}
  else{menuActive=false;submit(input.value||'아직 표시할 답변이 없습니다.');return;}
  feedback.textContent='G2 선택: '+provider.value+' / '+mode.value;
  submit('선택 완료\n'+provider.value+' / '+mode.value+'\n탭 또는 스크롤로 메뉴 이동');
 });
 renderMenu();
}

// --- 브리지 연결 → 초기 화면 생성 (모든 선언 이후에 실행) ---
(async()=>{
const watchdog=setTimeout(()=>{status.textContent='브리지 응답 대기 중 — Even 앱 내부에서 실행했는지 확인';},12000);
try{
 bridge=await waitForEvenAppBridge();clearTimeout(watchdog);
 status.textContent='브리지 연결 완료, 초기 화면 생성 중';
 const result=await bridge.createStartUpPageContainer(new CreateStartUpPageContainer({containerTotalNum:1,textObject:[new TextContainerProperty({xPosition:0,yPosition:0,width:576,height:288,borderWidth:2,borderColor:5,paddingLength:4,containerID:1,containerName:'main',content:'G2 READY',isEventCapture:1})]}));
 if(result!==0)throw new Error('초기 화면 생성 오류 코드 '+result+' (1=invalid,2=oversize,3=outOfMemory)');
 ready=true;attachGlassesControls();status.textContent='초기 화면 SDK 성공 — G2 READY 표시 확인';
}catch(e){clearTimeout(watchdog);status.textContent=String(e)+' — Even 앱에서 다시 실행하세요.';}
})();
