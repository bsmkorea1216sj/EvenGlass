import {waitForEvenAppBridge,TextContainerProperty,CreateStartUpPageContainer,TextContainerUpgrade} from '@evenrealities/even_hub_sdk';
import {formatBilingualG2} from './bilingual-display.js';
const status=document.querySelector('#status'), input=document.querySelector('#input');
let bridge, ready=false, busy=false, desired='G2 READY', sent='G2 READY', timer=null;
async function flush(){
 if(!ready||busy||desired===sent)return;
 busy=true; const snapshot=desired;
 try {
  const ok=await bridge.textContainerUpgrade(new TextContainerUpgrade({containerID:1,containerName:'main',content:snapshot}));
  if(ok){sent=snapshot;status.textContent='SDK 갱신 성공 — 안경에서 확인';}else status.textContent='SDK 갱신 실패 — 연결 상태 확인';
 }catch{status.textContent='전송 오류 — 연결 상태를 확인하세요.';}
 finally{busy=false;}
}
function submit(s){desired=Array.from(s).slice(-240).join('')||'G2 READY';}
input.addEventListener('input',()=>submit(input.value));
const samples=['G2 English display test','안녕하세요. G2 한글 출력 시험입니다.','안경 버튼 없이 자동으로 갱신합니다.'];
document.querySelector('#demo').onclick=()=>{clearInterval(timer);let i=0;submit(samples[i++]);timer=setInterval(()=>submit(samples[i++%samples.length]),500);};
document.querySelector('#stop').onclick=()=>{clearInterval(timer);timer=null;};
setInterval(flush,500);
async function connect(){
const watchdog=setTimeout(()=>{status.textContent='G2 연결 대기 중 · Even Realities 앱에서 열어 주세요.';},12000);
try{
 bridge=await waitForEvenAppBridge();clearTimeout(watchdog);
 status.textContent='브리지 연결 완료, 초기 화면 생성 중';
 const result=await bridge.createStartUpPageContainer(new CreateStartUpPageContainer({containerTotalNum:1,textObject:[new TextContainerProperty({xPosition:0,yPosition:0,width:576,height:288,borderWidth:2,borderColor:5,paddingLength:4,containerID:1,containerName:'main',content:'G2 READY',isEventCapture:1})]}));
 if(result!==0)throw new Error('초기 화면 생성 오류 코드 '+result);
 ready=true;attachGlassesControls();status.textContent='초기 화면 SDK 성공 — G2 READY 표시 확인';
}catch{clearTimeout(watchdog);status.textContent='G2 연결 실패 · Even Realities 앱에서 다시 실행하세요.';}
}

const provider=document.querySelector('#provider'), mode=document.querySelector('#mode'), prompt=document.querySelector('#prompt'), feedback=document.querySelector('#feedback');
provider.addEventListener('change',()=>{document.querySelector('#open').href=provider.value==='Claude'?'https://claude.ai/':'https://chatgpt.com/';});
document.querySelector('#copy').onclick=async()=>{if(!prompt.value.trim()){feedback.textContent='질문 또는 개발 지시를 입력하세요.';return;}try{await navigator.clipboard.writeText('['+mode.value+'] '+prompt.value);feedback.textContent='복사 완료 — 선택한 AI에 붙여넣으세요.';}catch(e){feedback.textContent='복사 권한 없음 — 직접 선택하여 복사하세요.';}};

let selectedMode=0, menuIndex=0, lastTap=0, menuActive=true;
const choices=['ChatGPT','Claude','대화','개발 지시','코드 검토','답변 보기'];
function renderMenu(){submit('G2 AI Workspace\n'+choices.map((v,i)=>(i===menuIndex?'▶ ':'  ')+v).join('\n')+'\n위/아래 이동 · 탭 선택');}
function attachGlassesControls(){
 if(typeof bridge.onEvenHubEvent!=='function'){feedback.textContent='안경 이벤트 API 미지원';return;}
 bridge.onEvenHubEvent(event=>{
  const e=event.textEvent??event.listEvent??event.sysEvent;
  if(!e)return;
  const type=e.eventType??0;
  if(type===4){if(menuActive)renderMenu();return;}
  if(type===1||type===2){if(!menuActive)return;menuIndex=(menuIndex+(type===1?-1:1)+choices.length)%choices.length;renderMenu();return;}
  if(type!==0)return;
  const now=Date.now();if(now-lastTap<450)return;lastTap=now;
  if(!menuActive){menuActive=true;renderMenu();return;}
  if(menuIndex<2){provider.value=choices[menuIndex];provider.dispatchEvent(new Event('change'));}
  else if(menuIndex<5){mode.value=choices[menuIndex];}
  else{menuActive=false;submit(input.value||'아직 표시할 답변이 없습니다.');return;}
  feedback.textContent='G2 선택: '+provider.value+' / '+mode.value;
  submit('선택 완료\n'+provider.value+' / '+mode.value+'\n탭 또는 스크롤로 메뉴 이동');
 });
 if(menuActive && desired==='G2 READY')renderMenu();
}
document.querySelector('#menu').onclick=()=>{menuActive=true;clearInterval(timer);renderMenu();};

const bilingualForm = document.querySelector('#bilingual');
const preview = document.querySelector('#bilingual-preview');
bilingualForm.addEventListener('submit', event => {
  event.preventDefault();
  const fields = new FormData(bilingualForm);
  const [english, korean, first, second] = ['english', 'korean', 'first', 'second']
    .map(field => fields.get(field).trim());
  if (![english, korean, first, second].every(Boolean)) {
    preview.textContent = '영어 원문, 한국어 번역, 영어 답변 2개를 모두 입력하세요.';
    return;
  }
  const panel = formatBilingualG2({english, korean, replies: [{english: first}, {english: second}]});
  clearInterval(timer);
  menuActive = false;
  input.value = panel;
  preview.textContent = panel;
  submit(panel);
});

void connect();
