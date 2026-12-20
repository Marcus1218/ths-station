/* Code and illustrations are public. Ordinary sign-in stays on the class server. */
(function () {
  'use strict';
  const server = 'https://ths-study-hk.marcus12184126.chatgpt.site';
  const start = Date.parse('2026-12-20T00:00:00+08:00');
  const end = Date.parse('2026-12-21T00:00:00+08:00');
  const profile = 'ths-pages-open-20261220';
  const get = id => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const open = () => Date.now() >= start && Date.now() < end;
  if (params.has('login') || !open()) {
    get('resume').hidden = !open();
    return;
  }
  const entry = get('entry'), loading = get('loading'), slow = get('slow');
  entry.hidden = true;
  loading.hidden = false;
  let ended = false, left = end - Date.now(), since = performance.now();
  const expired = () => ended || !open() || performance.now()-since >= left;
  function leave() {
    if (ended) return;
    ended = true;
    try { sessionStorage.removeItem('stella:quiz:v2:' + profile); } catch {}
    document.body.textContent = '';
    location.replace('./?login=1');
  }
  function monitor() {
    if (expired()) { leave(); return; }
    setTimeout(monitor, Math.min(60000, Math.max(20, left-(performance.now()-since)+10)));
  }
  monitor();
  ['pageshow','focus','visibilitychange'].forEach(name => window.addEventListener(name,()=>{if(expired())leave()},true));
  window.addEventListener('click', e => {
    if(expired()){ e.preventDefault(); e.stopImmediatePropagation(); leave(); }
  },true);
  // No telephone number, password, persistent grant or cross-site cookies.
  async function request(resource, data, wait) {
    const controller = typeof AbortController!=='undefined' ? new AbortController() : null;
    const timer = setTimeout(()=>{if(controller)controller.abort()},wait);
    try {
      const response=await fetch(server+'/api/'+resource, {
        method:'POST', mode:'cors', credentials:'omit', cache:'no-store', redirect:'error',
        headers:{'Content-Type':'application/json'}, body:JSON.stringify(data),
        signal:controller ? controller.signal : undefined
      });
      if(response.status===401)throw new Error('expired');
      if(!response.ok || !(response.headers.get('content-type')||'').includes('application/json')) throw new Error('offline');
      return await response.json();
    } finally { clearTimeout(timer); }
  }
  async function load() {
    const initial = performance.now();
    const grant = await request('trial',{},9000);
    if (grant.trial!==true || grant.ends!==end || !grant.token || !Number.isSafeInteger(grant.now) ||
        grant.now<start || grant.now>=end) throw new Error('expired');
    since=initial;
    left=grant.ends-grant.now;
    const bank = await request('bank',{token:grant.token},32000);
    if (!Array.isArray(bank) || !bank.length || bank.some(x=>typeof x!=='string')) throw new Error('offline');
    return bank;
  }
  function asset(file) {
    return new Promise((ok,no)=>{
      const css=file.endsWith('.css'), el=document.createElement(css?'link':'script');
      if(css){ el.rel='stylesheet'; el.href='./'+file; el.media='print'; }
      else el.src='./'+file;
      el.onload=()=>ok(el);
      el.onerror=()=>no(new Error('asset'));
      document.head.appendChild(el);
    });
  }
  const shell="\n<a class=\"skip\" href=\"#main\">跳到練習</a>\n<header><div class=\"wrap header\">\n<a href=\"#plan\" class=\"brand\"><img alt=\"\" src=\"brand.svg\" width=\"46\" height=\"46\"><strong>THS station</strong><span>DSE 旅遊與款待</span></a>\n<nav id=\"nav\" aria-label=\"溫習功能\"></nav>\n<div class=\"account-actions\">\n<button class=\"streak\" id=\"streak\" data-act=\"report\" aria-label=\"查看學習紀錄\"></button>\n<button class=\"sign-out\" data-act=\"logout\" type=\"button\">登出</button>\n</div>\n</div></header>\n<div id=\"warning\" role=\"status\"></div>\n<main id=\"main\" class=\"wrap\" tabindex=\"-1\"><div class=\"loading\">正在載入練習…</div></main>\n<footer class=\"wrap\"><span>THS station　·　DSE 旅遊與款待</span><div><button data-act=\"about\">題庫及資料來源</button><span>·</span><button data-act=\"privacy\">進度儲存說明</button></div></footer>\n<div role=\"status\" aria-live=\"polite\" id=\"toast\"></div>\n<dialog id=\"modal\" aria-labelledby=\"dialogTitle\"></dialog>\n<noscript>請啟用 JavaScript 作答。</noscript>\n";
  async function begin(){
    let delay, cap;
    const sample = new Promise(resolve=>{
      delay=setTimeout(()=>{slow.hidden=false},3500);
      cap=setTimeout(()=>resolve(null),42000);
      slow.onclick=()=>resolve(null);
    });
    let questions;
    try {
      const [css, bank] = await Promise.all([asset('style.css'), Promise.race([sample,load().catch(error=>{
        if(error.message==='expired') throw error;
        return null;
      })])]);
      questions=bank;
      if(expired())return leave();
      get('entryStyles').remove();
      css.media='all';
      if(!questions){showSample();return}
      const access=Object.freeze({profile,guest:true,logout:leave,get locked(){return expired()},
        async loadBank(){if(expired())throw new Error('expired');return questions}
      });
      Object.defineProperty(window,'stellaAccess',{value:access});
      document.body.innerHTML=shell;
      document.querySelector('.sign-out').textContent='結束試玩';
      const notice=document.createElement('div');
      notice.className='trial-note';
      notice.textContent='今日試玩 · 12 月 20 日 23:59 截止（香港時間）';
      document.querySelector('header').after(notice);
      await asset('bank.js');
      if(!expired())await asset('app.js');
    } catch(e) {
      if(expired()||e.message==='expired'){ leave();return; }
      if(get('entryStyles')){
        loading.hidden=true;entry.hidden=false;
        get('resume').hidden=false;
        get('resume').textContent='重新開啟試玩';
      } else showSample();
    } finally {clearTimeout(delay);clearTimeout(cap)}
  }
  // A separate set of five standalone examples keeps classroom practice available
  // when the student's network cannot reach the question service.
  function showSample(){
    const items=[
    {
        "topic": "旅遊導論",
        "question": "一名居於新加坡的旅客乘郵輪抵港，早上登岸觀光，傍晚乘原船離港。按他在香港的逗留情況，他屬於哪類訪客？",
        "options": [
            "入境過夜旅客",
            "入境不過夜旅客",
            "出境過夜旅客",
            "出境不過夜旅客"
        ],
        "correct": 1,
        "hint": "從香港的角度判斷旅遊方向，再看旅客有否在香港過夜。",
        "notes": [
            "他雖由外地來港，但當天已離港，沒有在香港過夜。",
            "他由外地來港觀光，並於同一天離港，符合入境不過夜旅客的定義。",
            "這名外地居民是來港遊覽的訪客，而且沒有在港過夜。",
            "他當天離港，但出境旅遊是指本地居民前往外地遊覽。"
        ]
    },
    {
        "topic": "款待導論",
        "question": "某酒店共有 200 間客房。昨晚有 20 間因維修而暫停出租，其餘客房中有 144 間售出。以當晚可供出租的客房數目計算，客房入住率是多少？",
        "options": [
            "10%",
            "20%",
            "72%",
            "80%"
        ],
        "correct": 3,
        "hint": "先從客房總數扣除暫停出租的客房，再計算已售客房所佔的百分比。",
        "notes": [
            "20 ÷ 200 × 100% 是暫停出租的客房佔客房總數的百分比。",
            "可供出租但未售出的客房有 36 間，36 ÷ 180 × 100% 是空置率。",
            "144 ÷ 200 × 100% 把維修中的客房也計入了可供出租的客房。",
            "當晚可供出租的客房有 200 − 20 ＝ 180 間。入住率為 144 ÷ 180 × 100% ＝ 80%。"
        ]
    },
    {
        "topic": "地理名勝",
        "question": "一班航機於香港時間星期五晚上 8 時 30 分起飛，直飛東京，航程為 4 小時。香港為 UTC+8，東京為 UTC+9。航機抵達時，東京當地是甚麼時間？",
        "options": [
            "星期六凌晨 1 時 30 分",
            "星期六凌晨 12 時 30 分",
            "星期五晚上 11 時 30 分",
            "星期六凌晨 2 時 30 分"
        ],
        "correct": 0,
        "hint": "先按香港時間加上航程，再按兩地時差換算東京時間。留意日期有否改變。",
        "notes": [
            "抵達時香港已是星期六凌晨 12 時 30 分。東京比香港快 1 小時，故當地為星期六凌晨 1 時 30 分。",
            "這是抵達時的香港時間，尚未換算成東京時間。",
            "這個結果把時差方向倒轉了。東京的時間比香港快 1 小時。",
            "這個結果多加了 1 小時。兩地的時差只有 9 − 8 ＝ 1 小時。"
        ]
    },
    {
        "topic": "客務關係及服務",
        "question": "住客到酒店前堂投訴房間有噪音。酒店職員已聆聽投訴、致歉，並按住客意願安排轉房。下列哪項行動最能直接確認補救措施是否奏效？",
        "options": [
            "把轉房安排記錄在交更簿內",
            "通知工程部檢查原房間的隔音設備",
            "待住客安頓後，致電了解新房間是否安靜",
            "在月底統計同類噪音投訴的宗數"
        ],
        "correct": 2,
        "hint": "題目要求確認這名住客轉房後的實際體驗。",
        "notes": [
            "交更紀錄有助同事跟進，但沒有反映住客轉房後的感受。",
            "檢查原房間有助找出噪音成因，仍未能確定新房間是否符合住客的需要。",
            "直接向住客跟進，可確認噪音問題是否已解決，以及他是否仍需協助。",
            "統計投訴有助分析整體服務表現，不能直接確認這名住客的問題是否已解決。"
        ]
    },
    {
        "topic": "會議、獎勵及展覽業務",
        "question": "一間公司為達到全年銷售目標的員工全費安排海外旅程，行程包括觀光、晚宴及一小時的業務簡報。按舉辦旅程的主要目的，這項活動屬於哪一類？",
        "options": [
            "企業會議",
            "獎勵旅遊",
            "大型會議",
            "商貿展覽"
        ],
        "correct": 1,
        "hint": "留意員工獲邀參加旅程的條件，以及公司安排旅程的目的。",
        "notes": [
            "企業會議以討論公司事務為主。這次旅程只安排了短時間的業務簡報。",
            "公司以旅程獎勵達標員工，藉此肯定表現和激勵員工，符合獎勵旅遊的目的。",
            "大型會議通常讓與會者就共同議題交流。這次旅程以獎勵銷售表現為主。",
            "商貿展覽以展示產品或服務、促成業務洽談為主。行程沒有安排這類活動。"
        ]
    }
];
    const letters='ABCD';
    document.title='示範練習｜THS station';
    document.body.className='sample';
    document.body.innerHTML='<header><div class="wrap header"><div class="brand"><img alt="" src="./brand.svg" width="42" height="40"><strong>THS station</strong></div><button class="sign-out" id="exit">結束試玩</button></div></header><div class="trial-note">示範練習 · 共 5 題，成績不會計入正式紀錄<a href="./">重試連接題庫</a></div><main class="wrap" id="practice"></main>';
    get('exit').onclick=leave;
    let order=items.slice(), index=0, missed=[], pick=null, checked=false, hint=false;
    const main=get('practice');
    function draw(){
      const q=order[index];
      if(!q){
        main.innerHTML='<section class="card result"><h2 id="question" tabindex="-1">本組完成</h2><p>答對 <strong>'+(order.length-missed.length)+' / '+order.length+'</strong> 題</p><div class="buttons">'+(missed.length?'<button id="retry" class="primary">重做錯題</button>':'')+'<button id="again" class="outline">再做一遍</button></div></section>';
        if(get('retry'))get('retry').onclick=()=>restart(missed);
        get('again').onclick=()=>restart(items);
        return;
      }
      let body='<article class="card quiz"><div class="qtop"><div class="qnum">第 <strong>'+(index+1)+'</strong> 題 <span>/ '+order.length+'</span></div><div class="track">'+order.map((_,i)=>'<i class="'+(i<=index?'active':'')+'"></i>').join('')+'</div></div>';
      body+='<div class="qbody"><span class="tag">'+q.topic+'</span><h2 id="question" tabindex="-1">'+q.question+'</h2><div class="opts" role="group" aria-labelledby="question">';
      q.options.forEach((answer,i)=>{
        const state=checked?(q.correct===i?'good':pick===i?'bad':''):(pick===i?'picked':'');
        body+='<button data-index="'+i+'" class="option '+state+'" aria-pressed="'+(pick===i)+'" '+(checked?'disabled':'')+'><b>'+letters[i]+'</b><span>'+answer+'</span>'+(checked?'':'<i></i>')+'</button>';
      });
      body+='</div>';
      if(checked){
        const right=pick===q.correct;
        body+='<section id="explain" aria-live="polite" class="explain '+(right?'yes':'no')+'"><h3>'+(right?'答對了！':'正確答案是 '+letters[q.correct])+'</h3>'+(right?'':'<p>你選了 '+letters[pick]+'。'+q.notes[pick]+'</p>')+'<p>'+q.notes[q.correct]+'</p><details><summary>其他選項解說</summary>'+q.notes.map((s,i)=>i!==q.correct&&i!==pick?'<p>'+letters[i]+' · '+s+'</p>':'').join('')+'</details></section>';
      }else if(hint)body+='<p class="hint" role="status">'+q.hint+'</p>';
      body+='<div class="actions">'+(checked?'<span class="note">'+(pick===q.correct?'已完成':'已記錄錯題')+'</span>':'<button class="tip" id="hint">'+(hint?'收起提示':'查看提示')+'</button>')+'<button class="primary" id="go" '+(pick===null?'disabled':'')+'>'+(checked?(index===order.length-1?'查看結果':'下一題'):'確認答案')+'</button></div></div></article>';
      main.innerHTML=body;
      main.querySelectorAll('button[data-index]').forEach(el=>el.onclick=()=>{
        if(checked)return;
        pick=Number(el.dataset.index);draw();
        main.querySelector('.picked').focus({preventScroll:true});
      });
      if(!checked)get('hint').onclick=()=>{hint=!hint;draw()};
      get('go').onclick=()=>{
        if(checked){index++;checked=false;pick=null;hint=false;draw();window.scrollTo(0,0)}
        else if(pick!==null){
          checked=true;if(pick!==q.correct)missed.push(q);draw();
          get('explain').scrollIntoView({block:'nearest'});
        }
      };
    }
    function restart(set){order=set.slice();index=0;pick=null;checked=false;hint=false;missed=[];draw();window.scrollTo(0,0)}
    draw();
  }
  begin();
})();
