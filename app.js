'use strict';
const $=s=>document.querySelector(s);
const main=$('#main'), modal=$('#modal');
const escapeText=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=(name,size=20)=>`<svg class="icon" width="${size}" height="${size}" aria-hidden="true"><use href="icons.svg#${name}"/></svg>`;
const topicIcons=['','Plane','Hotel','Earth','Headset','ChartNoAxesCombined','Presentation','FerrisWheel'];
const topicIcon=(n)=>`<span class="tile t${n}">${icon(topicIcons[n],20)}</span>`;
const tabs={plan:['Target','每月進度'],topics:['Layers3','課題練習'],mistakes:['BookOpen','錯題簿'],saved:['Bookmark','我的收藏']};
const access=window.stellaAccess;
if(typeof access?.profile!=='string'||!access.profile)throw new Error('請重新登入。');
const key='stella:quiz:v2:'+access.profile, dayLength=86400000;
const hkDay=()=>Math.floor((Date.now()+8*3600000)/dayLength);
const dateFor=d=>new Date(d*dayLength), days='日一二三四五六';
const formatDate=d=>{const dt=dateFor(d);return `${dt.getUTCMonth()+1} 月 ${dt.getUTCDate()} 日　星期${days[dt.getUTCDay()]}`};


const percent=(n,total)=>total?Math.round(100*n/total)+'%':'—';
const empty=()=>({saved:[],missed:[],days:{},history:{},runs:{},last:{},mix:0});
const runFor=ids=>({ids,i:0,answers:[],done:false,pick:null,hint:false});
let today=hkDay(), all=[], byId=new Map(),groups=new Map(),units=new Map(),state=empty(),route='plan',place='plan',timer,saving=true;
const setWarning=()=>{$('#warning').textContent='此瀏覽器未能儲存進度。關閉頁面後，今次的紀錄可能會消失。'};
// Guest answers belong to this tab only. Never read or import a student's history.
const progressStore=()=>access.guest?sessionStorage:localStorage;
function save(){if(access.locked)return;try{progressStore().setItem(key,JSON.stringify(state))}catch{saving=false;setWarning()}}
function read(){
  if(access.locked)return;
  try{
    const obj=JSON.parse(progressStore().getItem(key));
    if(obj){
      state={...empty(),...obj};
      for(const prop of ['saved','missed'])state[prop]=state[prop].filter(id=>byId.has(id));
      // Older installations stored a last active day but no per-question dates.
      const previousDay = Number.isInteger(obj.day) ? Math.min(obj.day, hkDay()) : hkDay();
      for (const id of state.missed) {
        const history = state.history[id] || (state.history[id]={n:1,c:0});
        if (!Number.isInteger(history.due)) history.due = previousDay + reviewDelay;
      }
      for(const [k,r] of Object.entries(state.runs)){
        if(!Array.isArray(r.ids)||!r.ids.length||r.ids.some(id=>!byId.has(id))||r.i<0||r.i>=r.ids.length)delete state.runs[k];
      }
    }
  } catch {state=empty();saving=false;setWarning()}
}
// Previous editions did not distinguish learners. Only copy after explicit
// confirmation, once per browser, into a profile without a progress record.
const oldKey='ths-study-v1', claimedKey='stella:legacy-claimed';
function canImport(){
  if(access.guest||!saving||access.locked)return false;
  try{
    return !localStorage.getItem(claimedKey) && localStorage.getItem(key)===null &&
      localStorage.getItem(oldKey)!==null && !state.saved.length && !state.missed.length &&
      !Object.keys(state.history).length && !Object.keys(state.runs).length;
  }catch{return false}
}
function copyPrevious(){
  if(!canImport()){modal.close();toast('這個瀏覽器沒有可匯入的舊紀錄。');return}
  try{
    const v=JSON.parse(localStorage.getItem(oldKey)),next=empty();
    const validDay=d=>Number.isInteger(d)&&d>0&&d<=hkDay()+reviewDelay+1;
    const validCount=r=>Number.isSafeInteger(r?.n)&&r.n>0&&Number.isSafeInteger(r.c)&&r.c>=0&&r.c<=r.n;
    const validIds=xs=>[...new Set((Array.isArray(xs)?xs:[]).filter(id=>byId.has(id)))];
    next.saved=validIds(v.saved);
    const wrong=new Set(validIds(v.missed));
    for(const [id,r] of Object.entries(v.history||{})){
      if(!byId.has(id)||!validCount(r))continue;
      const h=next.history[id]={n:r.n,c:r.c};
      if(validDay(r.lastDay))h.lastDay=r.lastDay;
      if(validDay(r.due)){h.due=r.due;wrong.add(id)}
      const answer=v.last?.[id];
      if(Number.isInteger(answer)&&answer>=0&&answer<=3)next.last[id]=answer;
    }
    next.missed=[...wrong];
    for(const [d,r] of Object.entries(v.days||{})){
      if(String(+d)===d&&validDay(+d)&&validCount(r))next.days[d]={n:r.n,c:r.c};
    }
    if(validDay(v.day))next.day=v.day;
    if([5,10,20,40].includes(v.batchSize))next.batchSize=v.batchSize;
    if(!next.saved.length&&!next.missed.length&&!Object.keys(next.history).length){
      modal.close();toast('未找到可以匯入的作答紀錄。');return;
    }
    if(!canImport())return;
    localStorage.setItem(key,JSON.stringify(next));
    localStorage.setItem(claimedKey,'1');
    read();modal.close();navigate('plan');toast('已匯入舊版紀錄');
  }catch{
    modal.close();toast('未能完成匯入。舊版紀錄仍然保留。');
  }
}
function reviewDate(id) {
  const due = state.history[id]?.due;
  if (!Number.isInteger(due)) return '';
  if (due <= today) return '已到期 · 優先重溫';
  const date = dateFor(due);
  return (date.getUTCMonth()+1) + ' 月 ' + date.getUTCDate() + ' 日重溫';
}
function answerNote(q, pick, r) {
  const next = reviewDate(q.id);
  if (next) return '<span>' + (pick===q.correct?'已答對':'已加入錯題簿') + '<br>' + next + '</span>';
  if (pick===q.correct && r.reviews?.includes(q.id)) return '已移出錯題簿';
  return pick===q.correct ? '已記錄' : '已完成重溫';
}
function toast(msg){
  const t=$('#toast');t.textContent=msg;t.classList.add('show');clearTimeout(timer);timer=setTimeout(()=>t.classList.remove('show'),2200);
}
function navigate(dest) {
  if(location.hash==='#'+dest)render();else location.hash=dest;
}
function header(){
  $('#nav').innerHTML=Object.entries(tabs).map(([id,[ico,label]])=>`<a href="#${id}" ${place===id?'aria-current="page"':''}>${icon(ico,19)}<span>${label}</span></a>`).join('');
  $('#streak').innerHTML=icon('ChartColumnIncreasing',19)+'<span>學習紀錄</span>';
  $('#streak').setAttribute('aria-label','查看學習紀錄');
}
const batchSize=()=>[5,10,20,40].includes(state.batchSize)?state.batchSize:5;
const counted=()=>doneCount(all,state.history);
const dueNow=()=>dueList(all,today,state.history);
const checkpoint=d=>{const t=dateFor(d);return (t.getUTCMonth()+1)+' 月 '+t.getUTCDate()+' 日'};
const bar=(n,total)=>`<div class="bar"><span style="width:${Math.min(100,n*100/Math.max(1,total))}%"></span></div>`;
function banner(){
  const m=dateFor(today),p=targets(all.length,today,counted());
  return `<section class="hero"><div class="herotext">
    <div class="hero-date">${icon('CalendarDays',17)}${p.over?'2026 / 27 學年':m.getUTCFullYear()+' 年 '+(m.getUTCMonth()+1)+' 月'}</div>
    <h1>每月進度<svg aria-hidden="true" viewBox="0 0 42 44"><path d="M6 19 10 4M17 23 31 10M21 34 38 32" stroke="#ffb64f" stroke-width="5" stroke-linecap="round"/></svg></h1>
    <div class="hero-meta">${icon('ListChecks',19)}自由安排<b></b>不限次數</div></div></section>`;
}
function currentPlan(compact=false){
  const n=counted(), {now,over}=targets(all.length,today,n);
  const due=dueNow().length, complete=n===all.length, met=!now.remaining;
  const r=state.runs.daily,active=r&&!r.done&&(r.pick!=null||r.answers.length>0);

  const label=complete?'已完成所有新題':met?'本月已達標':over?'繼續完成首輪':('尚欠 '+now.remaining+' 題');
  const control=`<div class="learnbuttons">
  <label class="setsize">每組<select id="setsize" aria-label="每組題數">${[5,10,20,40].map(v=>`<option value="${v}" ${v===batchSize()?'selected':''}>${v} 題</option>`).join('')}</select></label>
  ${active||!complete||due?`<button class="primary" data-act="practice">${icon('CirclePlay',19)}${active?'繼續上次練習':due?'開始練習 · 先溫錯題':'開始練習'}</button>`:'<button class="primary" data-act="mix">混合重溫</button>'}
  ${(!complete&&(due||active||state.runs.fresh&&!state.runs.fresh.done))?`<button class="outline" data-act="fresh">只做新題</button>`:`<a href="#topics" class="outline">自選課題</a>`}</div>`;
  return `<section class="card side quota ${compact?'compact':''}">
    <div class="sidehead"><h2>${icon(met?'CircleCheck':'Target',22)}${over?'首輪目標':'本月目標'}</h2>${compact?'<a class="textlink" href="#plan">每月進度</a>':`<span class="tag">${label}</span>`}</div>
    <div class="row countline"><div><strong>${n}</strong> / ${now.goal} 題</div><span>${over?'累計已做':checkpoint(now.date)+' 累計目標'}</span></div>
    ${bar(n,now.goal)}
    <p class="small">${compact?label:complete?'所有題目均已作答，可集中重溫錯題。':met?'超前完成的題目已計入之後的目標。':'每題首次提交答案計一次，重做不會增加進度。'}</p>
    ${compact?'':control}
    ${due?`<button class="duecall" data-act="due">${icon('RotateCcw',17)}${due} 題已到期，可立即重溫 ${icon('ChevronRight',16)}</button>`:''}
    </section>`;
}
function monthly(){
 const n=counted(),p=targets(all.length,today,n), covered=[...groups.values()].filter(g=>doneCount(g.items,state.history)).length;
 const lines=p.rows.map(r=>{
   const here=r===p.now&&!p.over,done=n>=r.goal;
   return `<tr class="${here?'now':''}"><th scope="row">${checkpoint(r.date)}${here?'<i>本月</i>':''}</th>
     <td>${r.count}</td><td>${r.goal}</td><td>${done?`<span class="met">${icon('Check',16)}已達標</span>`:r.remaining}</td></tr>`;
 }).join('');
 return banner()+`${canImport()?'<section class="card legacy-cta"><span>曾在這個瀏覽器使用舊版？可在開始練習前匯入個人紀錄。</span><button class="textlink" data-act="askImport">匯入舊版紀錄</button></section>':''}<div class="layout"><div class="planmain">${currentPlan()}
  <section class="card side calendarplan"><div class="sidehead"><h2>${icon('Flag',21)}首輪溫習計劃</h2><span>2026.12.20 – 2027.04.24</span></div>
  <table><thead><tr><th>截止日</th><th>當月新題</th><th>累計目標</th><th>尚欠題數</th></tr></thead><tbody>${lines}</tbody></table>
  <p class="small">按香港日期計算，截止日當天仍可作答。可以預先完成，未做的題目會帶到下一個月。每次可連做多組，沒有每日限額。</p></section></div>
  <aside><section class="card side overview"><div class="sidehead"><h2>${icon('ChartColumnIncreasing',21)}整體進度</h2><button class="textlink" data-act="report">學習紀錄</button></div>
  <div class="row"><span>已做新題</span><b>${n} / ${all.length}</b></div>${bar(n,all.length)}
  <div class="row"><span>已接觸概念</span><b>${covered} / ${groups.size}</b></div>${bar(covered,groups.size)}
  <a class="row booklink" href="#mistakes"><span>${icon('BookOpen',18)} 錯題簿</span><b>${state.missed.length} 題 ${icon('ChevronRight',16)}</b></a>
  <p class="small">答錯兩天後優先重溫。錯題會保留至到期後答對為止。</p></section>
  ${quickTopics()}<button class="textlink device" data-act="privacy">${icon('Info',15)}進度只儲存在此瀏覽器</button></aside></div>`;
}
function directory(t){
 const list=units.get(t),items=list.flatMap(g=>g.items), n=doneCount(items,state.history), k='topic-'+t, run=state.runs.unit?.topic===t?state.runs.unit:state.runs[k];
 const learn=run&&!run.done&&(run.answers.length||run.pick!=null);
 const title=topicNames[t];
 const blocks=new Map();
 for(const g of list){
    if(!blocks.has(g.section))blocks.set(g.section,[]);
    blocks.get(g.section).push(g);
 }
 let rows='';
 for(const [section,gs] of blocks){
   const fields=gs.map(g=>{
     const tried=doneCount(g.items,state.history),err=g.items.some(q=>state.history[q.id]?.due!=null);
     const r=state.runs.concept;
     const label=r&&!r.done&&r.concept===g.id?'繼續':err?'待重溫':!tried?'未做':tried===g.items.length?'已做完':'進行中';
     return `<button class="skillrow" data-act="concept" data-id="${g.id}" data-status="${!tried?'none':err?'errors':tried===g.items.length?'full':'part'}"><span>${escapeText(g.name)}</span><small>${label}</small><b>${tried} / ${g.items.length}</b>${icon('ChevronRight',16)}</button>`;
   }).join('');
   rows+=`<section class="card unit"><h2>${escapeText(section||title)}</h2>${fields}</section>`;
 }
 return `<a href="#topics" class="textlink backlink">${icon('LayoutGrid',17)}全部課題</a>`+
 subheading(escapeText(title),`${list.length} 個概念　·　已做 ${n} / ${items.length} 題`,
 `<button class="primary" data-act="unit" data-id="${t}">${icon('CirclePlay',18)}${learn?'繼續上次練習':n===items.length?'重溫本課題':'練習本課題新題'}</button>`)+
 `<div class="filterbox"><input id="search" type="search" aria-label="搜尋本課題" placeholder="搜尋概念或章節"><select id="scope" aria-label="篩選進度"><option value="">所有進度</option><option value="none">未做</option><option value="left">未做完</option><option value="errors">待重溫</option><option value="full">已做完</option></select></div>
 <div class="unitgrid">${rows}</div><p hidden id="nomatch">沒有符合條件的概念。</p>`;
}
function filterDirectory(){
 const term=$('#search').value.trim().toLowerCase(), scope=$('#scope').value;
 let shown=0;
 for(const section of main.querySelectorAll('.unit')){
   let count=0;
   const heading=section.querySelector('h2').textContent.toLowerCase();
   for(const b of section.querySelectorAll('.skillrow')){
     const match=scope==='left'?b.dataset.status!=='full'&&doneCount(groups.get(b.dataset.id).items,state.history)<groups.get(b.dataset.id).items.length:!scope||scope===b.dataset.status;
     b.hidden=!match||!(heading+' '+b.firstChild.textContent.toLowerCase()).includes(term);
     if(!b.hidden)count++;
   }
   section.hidden=!count;
   shown+=count;
 }
 $('#nomatch').hidden=!!shown;
}
function quickTopics(){
  return `<section class="card side topics-short"><div class="sidehead"><h2>${icon('Layers3',21)}課題練習</h2><a class="textlink" href="#topics">全部課題</a></div>
  <div class="shortlist">${topicNames.slice(1).map((name,i)=>`<a href="#topic-${i+1}">${topicIcon(i+1)}<span>${name}</span>${icon('ChevronRight',17)}</a>`).join('')}</div></section>`;
}
const saveButton=id=>`<button class="bookmark ${state.saved.includes(id)?'marked':''}" aria-label="${state.saved.includes(id)?'取消收藏':'收藏題目'}" aria-pressed="${state.saved.includes(id)}" data-act="save" data-id="${id}">${icon('Bookmark',20)}<span>${state.saved.includes(id)?'已收藏':'收藏'}</span></button>`;
function source(q){
  return `<div class="ref"><span>${escapeText(q.section)} · ${escapeText(q.kind)}</span>${q.page?`<a href="${sourceURL(q.topic,q.page)}" rel="noopener" target="_blank">${icon('BookOpen',16)}教育局手冊 · PDF 第 ${q.page} 頁 ${icon('ExternalLink',14)}</a>`:''}${q.related?`<span>相關考點 · 2026 卷一甲部第 ${q.related} 題</span>`:''}</div>`;
}
function feedback(q,pick,summary=false){
  const ok=pick===q.correct;
  return `<section ${summary?'':'id="explain"'} class="explain ${ok?'yes':'no'}" aria-live="polite">
    <h3>${icon(ok?'CircleCheck':'CircleX',22)}${ok?'答對了！':'正確答案是 '+letters[q.correct]}<span>${escapeText(q.concept)}</span></h3>
    ${!ok?`<p><b>你選了 ${letters[pick]}</b>　${escapeText(q.notes[pick])}</p>`:''}
    <p><b>${letters[q.correct]} · ${escapeText(q.options[q.correct])}</b>　${escapeText(q.notes[q.correct])}</p>
    <details><summary>其他選項解說 ${icon('ChevronDown',17)}</summary>
    ${q.notes.map((s,i)=>i!==q.correct&&i!==pick?`<p><b>${letters[i]} · ${escapeText(q.options[i])}</b>　${escapeText(s)}</p>`:'').join('')}</details>${source(q)}
  </section>`;
}
function quiz(r){
  if(r.done)return result(r);
  const q=byId.get(r.ids[r.i]),n=r.ids.length,answered=r.answers[r.i]!=null, pick=answered?r.answers[r.i]:r.pick;
  return `<article id="quiz" class="card quiz">
    <div class="qtop"><div class="qnum">第 <strong>${r.i+1}</strong> 題 <span>/ ${n}</span></div>
      <div class="track" aria-hidden="true">${n<=10?r.ids.map((id,i)=>`<i class="${i<=r.i?'active':''}"></i>`).join(''):`<div class="bar"><span style="width:${100*(r.i+1)/n}%"></span></div>`}</div>
      ${saveButton(q.id)}
    </div>
    <div class="qbody">
      <div class="question-tags"><div class="tag">${icon(topicIcons[q.topic],16)}${topicNames[q.topic]}</div>
        ${r.reviews?.includes(q.id)?`<span class="tag recall">${icon('RotateCcw',15)}錯題重溫</span>`:''}
      </div>
      <h2 id="question" tabindex="-1">${escapeText(q.question)}</h2>
      <div class="opts" role="group" aria-labelledby="question">
      ${q.options.map((s,i)=>{
        const selected=pick===i,good=answered&&i===q.correct,bad=answered&&selected&&!good;
        return `<button data-act="pick" data-i="${i}" class="option ${selected?'picked':''} ${good?'good':bad?'bad':''}" aria-pressed="${selected}" ${answered?'disabled':''}>
          <b>${letters[i]}</b><span>${escapeText(s)}</span>${good||bad?`<span class="judge">${good?'正確':'答錯'}${icon(good?'CircleCheck':'CircleX',21)}</span>`:'<i></i>'}</button>`}).join('')}
      </div>
      ${answered?feedback(q,pick):r.hint?`<div id="hint" class="hint" role="status">${icon('Lightbulb')}<span>${escapeText(q.hint)}</span></div>`:''}
      <div class="actions">
        ${answered?`<span class="note">${icon('Check',17)}${answerNote(q,pick,r)}</span>
        <button data-act="next" class="primary">${r.i+1===n?'查看結果':'下一題'}</button>`:`
        <button class="tip" data-act="hint" aria-expanded="${r.hint}">${icon('Lightbulb',19)}${r.hint?'收起提示':'查看提示'}</button>
        <button data-act="submit" class="primary" ${pick==null?'disabled':''}>${icon('CircleCheck',19)}確認答案</button>`}
      </div>
    </div></article>`;
}
function result(r){
  const missed=r.ids.filter((id,i)=>byId.get(id).correct!==r.answers[i]);
  return `<article id="quiz" class="card result"><div class="medal">${icon('Trophy',35)}</div>
    <h2 tabindex="-1" id="question">本組完成</h2><p>答對 <strong>${r.ids.length-missed.length} / ${r.ids.length}</strong> 題</p>
    <div class="buttons">${missed.length?`<button class="primary" data-act="retry">${icon('RotateCcw',18)}重做本次錯題</button>`:''}
    ${route==='unit'?`<button class="primary" data-act="unit" data-id="${r.topic}">再練本課題</button>`:counted()<all.length||dueNow().length?`<button class="primary" data-act="${route==='fresh'&&counted()<all.length?'fresh':route==='due'&&dueNow().length?'due':'practice'}">${icon('CirclePlay',18)}再練一組</button>`:''}<a class="outline" href="#plan">每月進度</a></div>
    <h3>逐題回顧</h3>${r.ids.map((id,i)=>reviewRow(byId.get(id),r.answers[i],i+1)).join('')}</article>`;
}
function reviewRow(q,pick,n){
  const ok=pick===q.correct;
  return `<details class="review"><summary><span class="${ok?'success':'fail'}">${icon(ok?'CircleCheck':'CircleX',20)}</span><span>${n}. ${escapeText(q.question)}</span>${icon('ChevronDown',18)}</summary>
  ${feedback(q,pick,true)}${saveButton(q.id)}</details>`;
}
function subheading(title,desc,extra=''){
  return `<div class="subhead"><div><h1>${title}</h1><p>${desc}</p></div>${extra}</div>`;
}
function topics(){
  function cards(ns){
    return ns.filter(n=>all.some(q=>q.topic===n)).map(n=>{
      const list=all.filter(q=>q.topic===n),count=list.filter(q=>state.history[q.id]).length;
      const r=state.runs.unit?.topic===n?state.runs.unit:state.runs['topic-'+n],partial=r&&!r.done&&(r.answers.length||r.pick!=null);
      return `<a class="card course" href="#topic-${n}"><div class="row">${topicIcon(n)}<span>${n<6?'課題'+('一二三四五'[n-1]) :n===6?'課題一 · 專題':'課題三 · 專題'}</span>${icon('ChevronRight',18)}</div>
        <h2>${topicNames[n]}</h2><p>${units.get(n).length+' 個概念　·　已接觸 '+units.get(n).filter(g=>doneCount(g.items,state.history)>0).length+' 個'}</p>
        <div class="bottom"><div class="bar"><span style="width:${100*count/list.length}%"></span></div><div class="row"><span>已練習 ${count} / ${list.length} 題</span><b>${partial?'繼續練習':count===list.length?'再練一次':'查看概念'}</b></div></div></a>`
    }).join('');
  }
  const mix=state.runs.mix;
  return subheading('課題練習','選擇一個課題，集中溫習相關概念。',`<button class="primary" data-act="${mix&&!mix.done?'resumeMix':'mix'}">${icon('Shuffle',19)}${mix&&!mix.done?'繼續混合練習':'混合練習'}</button>`)+
   '<section class="courses">'+cards([1,2,3,4,5])+'</section><h2 class="sectiontitle">課題一及三的專題手冊</h2><section class="courses">'+cards([6,7])+'</section>';
}
function collection(which){
  const mistakes=which==='mistakes', title=tabs[which][1], list=mistakes?[...state.missed].sort((a,b)=>state.history[a].due-state.history[b].due):state.saved;
  const desc=mistakes?'答錯兩天後會優先編入練習。到期後答對就會移出，提前練習仍會保留。':'按題目旁的書籤，就可以在這裏再練習。';
  const dest=mistakes?'errors':'stars', resume=state.runs[dest]&&!state.runs[dest].done&&state.runs[dest].ids.slice(state.runs[dest].i).every(id=>list.includes(id));
  return subheading(title,desc,list.length?`<button class="primary" data-act="batch" data-id="${dest}">${icon('RotateCcw',18)}${resume?'繼續練習':'全部重溫（'+list.length+'）'}</button>`:'')+
  (mistakes&&dueNow().length?`<button class="outline duebtn" data-act="due">優先重溫已到期的 ${dueNow().length} 題</button>`:'')+
  (list.length?`<section class="collection">${list.map(id=>{
    const q=byId.get(id);
    return `<article class="card item"><div class="row"><span class="tag">${icon(topicIcons[q.topic],16)}${topicNames[q.topic]}</span>${saveButton(id)}</div>
    <h2>${escapeText(q.question)}</h2><div class="row">${mistakes?`<span class="review-date"><b>${reviewDate(id)}</b>上次選了 ${letters[state.last[id]]}${state.last[id]===q.correct?'（已答對）':''}</span>`:'<span></span>'}<button class="outline" data-act="one" data-id="${id}">練習這題</button></div></article>`
  }).join('')}</section>`:`<section class="card empty"><div>${icon(tabs[which][0],45)}</div><h2>${mistakes?'暫時沒有錯題':'尚未收藏題目'}</h2><a class="primary" href="#plan">每月進度</a></section>`);
}
function report(){
 const counts=Object.values(state.days),c=counts.reduce((s,x)=>s+x.c,0),n=counts.reduce((s,x)=>s+x.n,0);
 return `<div class="stats"><div><strong>${counts.length}</strong>溫習天數</div><div><strong>${n}</strong>累計作答</div><div><strong>${percent(c,n)}</strong>正確率</div></div>
 <h3>各課題表現</h3>${topicNames.slice(1).map((name,i)=>{
   const a=all.filter(q=>q.topic===i+1).map(q=>state.history[q.id]).filter(Boolean);
   const total=a.reduce((s,x)=>s+x.n,0), pass=a.reduce((s,x)=>s+x.c,0);
   return `<a class="row reportline" href="#topic-${i+1}">${topicIcon(i+1)}${name}<span>${total?pass+' / '+total+' 答對':'未作答'}</span></a>`
 }).join('')}<p class="small">累計作答包括重做。每月進度只計每題第一次提交的答案。</p>`;
}
function popup(type){
 const body={
  report:['學習紀錄',report],
  about:['題庫及資料來源',()=>`<p>按教育局五個課題及兩本專題手冊整理，共 ${groups.size} 個概念、${all.length} 道原創練習。每個概念有基礎、應用及辨析題。已接觸代表至少做過一題，並不等於掌握。部分題目列出 2026 年 DSE 卷一的相關考點，並非試卷原題或官方答案。</p><p>範圍按章節歸納，未逐項列出歷年數據、所有例子及延伸活動。題庫未經考評局審定。</p><a class="textlink" target="_blank" rel="noopener" href="https://www.edb.gov.hk/attachment/tc/curriculum-development/kla/pshe/6.THS_C%26A_Chi_Guide_c%282015.11.24%29PSHE%20section.pdf#page=13">課程及評估指引 ↗</a><h3>教育局學與教資源</h3>${topicNames.slice(1).map((s,i)=>`<a class="row reportline" href="${sourceURL(i+1)}" target="_blank" rel="noopener">${topicIcon(i+1)}${s}${icon('ExternalLink',16)}</a>`).join('')}`],
  askImport:['匯入舊版紀錄？',()=>'<p>僅在這部裝置和舊版紀錄都屬於你時才繼續。共用裝置請選擇取消。</p><p>已提交的作答進度、錯題及收藏會複製到目前登入號碼的本機紀錄。未完成的練習組別不會一併匯入。此瀏覽器只能匯入一次。</p><div class="buttons"><button class="outline" data-act="close">取消</button><button class="primary" data-act="copyPrevious">確認匯入</button></div>'],
  privacy:['進度儲存說明',()=>access.guest?'<p>試玩進度只留在這個分頁。關閉分頁或結束試玩後，進度不會計入正式紀錄。</p>':`<p>${saving?'練習進度、錯題及收藏只儲存在這部裝置的瀏覽器。使用其他裝置或瀏覽器時，紀錄不會同步。':'這個瀏覽器未能儲存進度。'}</p><p>清除網站資料或關閉私密瀏覽視窗，可能令紀錄消失。電話號碼用來區分本機紀錄，並無短訊驗證。老師可查看你的全名、電話末 4 位及登入時間。伺服器不會儲存完整電話號碼。共用裝置上，使用相同號碼及本期密碼的人也可能讀取你的紀錄。使用後請登出。</p><button class="danger" data-act="askReset">清除此號碼的本機紀錄</button>`],
  askReset:['清除此號碼的本機紀錄？',()=>'<p>這會永久移除此號碼在本瀏覽器的練習進度、錯題和收藏。</p><div class="buttons"><button data-act="close" class="outline">取消</button><button class="danger" data-act="reset">確認清除</button></div>']
 }[type];
 modal.innerHTML=`<div class="dialoghead"><h2 id="dialogTitle">${body[0]}</h2><button data-act="close" aria-label="關閉">${icon('X',23)}</button></div>${body[1]()}`;
 if(!modal.open)modal.showModal();
}

function render(){
  if(access.locked||!all.length)return;
  if(modal.open)modal.close();
  today=hkDay();
  route=location.hash.slice(1)||'plan';
  const directoryId=/^topic-[1-7]$/.test(route)?+route.slice(-1):0;
  if(route==='daily'&&state.runs.daily?.done)route='plan';
  if(!Object.prototype.hasOwnProperty.call(tabs,route)&&!directoryId&&(!/^(unit|concept|mix|stars|errors|one|retry|daily|fresh|due)$/.test(route)||!state.runs[route]))route='plan';
  place=tabs[route]?route:['daily','fresh'].includes(route)?'plan':route==='stars'?'saved':['due','errors','retry'].includes(route)?'mistakes':route==='one'?state.from:'topics';
  header();
  document.title=tabs[place][1]+'｜THS station · DSE 旅遊與款待';
  const r=state.runs[route];
  let html;
  if(route==='plan')html=monthly();
  else if(directoryId)html=directory(directoryId);
  else if(route==='topics')html=topics();
  else if(route==='mistakes'||route==='saved')html=collection(route);
  else {
    const t=['unit','concept'].includes(route)?byId.get(r.ids[0]).topic:0;
    const name=t?topicNames[t]:({daily:'分組練習',fresh:'新題練習',due:'到期重溫',mix:'混合練習',retry:'錯題重做'})[route]||tabs[place][1];
    const top=`<div class="subhead session"><h1>${name}</h1><a href="#${t?'topic-'+t:place}" class="outline">${icon('LayoutGrid',17)}返回${t?'概念清單':tabs[place][1]}</a></div>`;
    html=top+`<div class="layout"><div id="play">${quiz(r)}</div><aside>${currentPlan(true)}${quickTopics()}</aside></div>`;
  }
  main.innerHTML=html;
  if(route==='plan')$('#setsize').onchange=e=>{state.batchSize=+e.target.value;save();if(state.runs.daily?.answers.length&&!state.runs.daily.done)toast('新題數將由下一組開始使用')};
  if(directoryId){
    $('#scope').onchange=filterDirectory;
    $('#search').oninput=filterDirectory;
  }
  window.scrollTo(0,0);
}
function launch(mode,topic=0){
  const old=state.runs[mode];
  // A partial set survives month boundaries. Replace stale unanswered slots if
  // the learner already finished them from the concept or bookmark view.
  const size=batchSize();
  const priority=mode==='daily'||mode==='due'?dueNow():[];
  const fresh=mode==='due'?[]:freshList(groups,state.history,topic,size);
  if(old&&!old.done&&(old.answers.length||old.pick!=null)&&(mode!=='unit'||old.topic===topic)){
    const open=old.ids.slice(old.answers.length);
    if(old.answers.length===old.ids.length||open.every(id=>!state.history[id]?.n||priority.includes(id))){
      navigate(mode);return;
    }
    if(old.answers.length){
      const more=priority.concat(fresh).filter(id=>!old.ids.slice(0,old.answers.length).includes(id));
      const next=old.ids.slice(0,old.answers.length).concat(more.slice(0,old.ids.length-old.answers.length));
      if(next[old.i]!==old.ids[old.i]){old.pick=null;old.hint=false}
      old.ids=next;
      old.reviews=[...new Set([...(old.reviews||[]),...next.filter(id=>priority.includes(id))])];
      if(old.i>=next.length){old.i=next.length-1;old.done=true}
      save();navigate(mode);return;
    }
  }
  let ids=priority.concat(fresh).slice(0,size);
  if(!ids.length&&topic)ids=all.filter(q=>q.topic===topic).sort((a,b)=>state.history[a.id].n-state.history[b.id].n).slice(0,size).map(q=>q.id);
  if(!ids.length){navigate('plan');return}
  state.runs[mode]={...runFor(ids),reviews:ids.filter(id=>priority.includes(id)),topic};
  save();navigate(mode);
}
function repaint(why){
 const r=state.runs[route];
 $('#play').innerHTML=quiz(r);
 if(why==='pick'){
   $('.option.picked').focus({preventScroll:true});
 }else if(why==='hint'){
   $('.tip').focus({preventScroll:true});
   if(r.hint)reveal($('.actions'));
 }else if(why==='submit'){
   $('.quota').outerHTML=currentPlan(true);header();
   $('[data-act="next"]').focus({preventScroll:true});
   reveal($('.actions'));
 }else if(why==='next'){
   $('#question').focus({preventScroll:true});
   if($('#play').getBoundingClientRect().top<0||window.innerWidth<800)$('#play').scrollIntoView({block:'start'});
 }
}
function reveal(el){
  const gap=window.innerWidth<801?98:18,delta=el.getBoundingClientRect().bottom+gap-innerHeight;
  if(delta>0)window.scrollBy({top:Math.min(delta,Math.max(0,($('#explain')||$('#hint')).getBoundingClientRect().top-15)),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
}
function start(dest,ids){
  if(!ids.length)return;
  state.runs[dest]=runFor([...ids]);save();navigate(dest);
}
function record(q,pick){
  const good=pick===q.correct;
  const d=state.days[today]||(state.days[today]={n:0,c:0});
  const hist=state.history[q.id]||(state.history[q.id]={n:0,c:0});
  for(const row of [d,hist]){row.n++;row.c+=Number(good)}
  state.last[q.id]=pick;
  state.missed=state.missed.filter(id=>id!==q.id);
  updateReview(hist, today, good);
  if (hist.due != null) state.missed.unshift(q.id);
}
function act(btn){
 if(!btn||btn.disabled)return;
 const {act:a,id}=btn.dataset;
 if(a==='logout'){access.logout();return}
 if(access.locked||!all.length)return;
 if(a==='askImport'&&canImport()){popup(a);return}
 if(a==='copyPrevious'&&modal.open){copyPrevious();return}
 if(hkDay()!==today)render();
 const r=state.runs[route];
 if(['report','about','privacy','askReset'].includes(a)){popup(a);return}
 if(a==='close'){modal.close();return}
 if(a==='reset'){state=empty();save();modal.close();navigate('plan');toast('已清除此號碼的本機紀錄');return}
 if(a==='save'){
   const was=state.saved.includes(id);
   if(was)state.saved=state.saved.filter(x=>x!==id);else state.saved.unshift(id);
   save();
   if(route==='saved'&&was)render();
   else {const parent=btn.parentNode;btn.outerHTML=saveButton(id);parent.querySelector('.bookmark').focus({preventScroll:true})}
   toast(was?'已取消收藏':'已加入我的收藏');return;
 }
 if(a==='one'){state.from=place;start('one',[id]);return}
 if(a==='batch'){
   const ids=id==='stars'?state.saved:state.missed;
   if(state.runs[id]&&!state.runs[id].done && state.runs[id].ids.slice(state.runs[id].i).every(q=>ids.includes(q)))navigate(id);
   else start(id,ids);
   return;
 }
 if(a==='practice'||a==='fresh'||a==='due'){launch(a==='practice'?'daily':a);return}
 if(a==='unit'){
    const k='topic-'+id,legacy=state.runs[k];
    if(legacy&&!legacy.done&&(legacy.answers.length||legacy.pick!=null)){
      state.runs.unit={...legacy,topic:+id};delete state.runs[k];save();navigate('unit');
    }else launch('unit',+id);
    return;
 }
 if(a==='concept'){
    const g=groups.get(id);
    if(!g)return;
    const existing=state.runs.concept;
    if(!existing||existing.done||existing.concept!==id){
      const items=[...g.items].sort((a,b)=>(state.history[a.id]?.n||0)-(state.history[b.id]?.n||0));
      state.runs.concept={...runFor(items.map(q=>q.id)),concept:id};
    }
    save();navigate('concept');return;
 }
 if(a==='resumeMix'){navigate('mix');return}
 if(a==='mix'){
   const other=all.filter(q=>!r?.ids.includes(q.id));
   const pool=other.length>=batchSize()?other:all;
   const shuffled=[...pool];
   for(let i=shuffled.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]]}
   shuffled.sort((a,b)=>(state.history[a.id]?.n||0)-(state.history[b.id]?.n||0));
   start('mix',shuffled.slice(0,batchSize()).map(q=>q.id));return;
 }
 if(!r)return;
 if(a==='retry'){start('retry',r.ids.filter((q,i)=>r.answers[i]!==byId.get(q).correct));return}

 if(r.done)return;
 const answered=r.answers[r.i]!=null;
 if(a==='next'&&answered){
    if(r.i===r.ids.length-1)r.done=true;else r.i++;
    r.pick=null;r.hint=false;
 }else if(a==='pick'&&!answered)r.pick=+btn.dataset.i;
 else if(a==='hint'&&!answered)r.hint=!r.hint;
 else if(a==='submit'&&!answered&&r.pick!=null){
    r.answers[r.i]=r.pick;
    record(byId.get(r.ids[r.i]),r.pick);
 }else return;
 save();repaint(a);
}
document.addEventListener('click',e=>{
  if(access.locked)return;
  if(e.target.closest('a[href^="#"]')&&modal.open)modal.close();
  const a=e.target.closest('a[href^="#topic-"]');
  if(a){
    const k=a.hash.slice(1);
    if(state.runs[k]?.done){delete state.runs[k];save()}
    if(a.hash===location.hash){e.preventDefault();render()}
  }
  act(e.target.closest('[data-act]'));
});
modal.addEventListener('click',e=>{
 if(e.target!==modal)return;
 const b=modal.getBoundingClientRect();
 if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)modal.close();
});
document.addEventListener('keydown',e=>{
 if(access.locked||e.ctrlKey||e.metaKey||e.altKey||modal.open||e.repeat||!$('#quiz'))return;
 const letter=letters.indexOf(e.key.toUpperCase());
 const i=letter>=0?letter:/^[1-4]$/.test(e.key)?+e.key-1:-1;
 if(i>=0){e.preventDefault();act($('[data-i="'+i+'"]'))}
 if(e.key==='Enter'&&e.target.matches('.option, body, #question')){
   e.preventDefault();act($('[data-act="submit"],[data-act="next"]'));
 }
});
window.addEventListener('hashchange',render);
window.addEventListener('storage',e=>{if(!access.locked&&e.key===key){state=empty();read();render()}});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&hkDay()!==today)render()});
async function init(){
 try{
  if(access.locked)return;
  const files=await access.loadBank();
  if(access.locked)return;
  all=files.flatMap(parseBank);
  if(!all.length)throw new Error('題庫暫時未能載入。');
  ({byId,units,groups}=indexBank(all));
  read();
  if(access.guest&&(!location.hash||(location.hash==='#daily'&&!state.runs.daily))){
    // Replace the QR entry so the Back button does not loop back into practice.
    history.replaceState(null,'','#daily');
    launch('daily');
  }else render();
 }catch(e){
  if(access.locked)return;
  main.innerHTML=`<div class="empty card"><h2>練習暫時未能載入</h2><p>${escapeText(e.message)}</p><button class="outline" id="reload">重新載入</button></div>`;
  $('#reload').onclick=()=>location.reload();
 }
}
init();
