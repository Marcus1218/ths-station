(()=>{
  'use strict';
  const apiBase="https://ths-study-hk.marcus12184126.chatgpt.site";
  const pagesOrigin='https://marcus1218.github.io';
  const embedded=document.documentElement.dataset.credentialPanel==='true';
  const frame=document.getElementById('studentSignIn');
  let frameSalt=null,loginPort=null;
  const panel=document.getElementById('loginPanel'),status=document.getElementById('status'),form=document.getElementById('login');
  const fullName=document.getElementById('fullName');
  const pass=document.getElementById('password'),phone=document.getElementById('phone'),show=document.getElementById('showPassword');
  const button=document.getElementById('submit'),label=document.getElementById('submitLabel'),message=document.getElementById('message');
  const sessionName='stella:month:v1', signoutKey='stella:signed-out',saltName='stella:device:v2';
  const session=embedded?null:(()=>{try{return JSON.parse(sessionStorage.getItem(sessionName))}catch{return null}})();
  const openDay=document.documentElement.dataset.openDay==='on';
  const manual=new URLSearchParams(location.search).get('login')==='1';
  const guestProfile='guest-20261220';
  const tryAgain=document.getElementById('tryAgain');
  if(tryAgain)tryAgain.hidden=!openDay;
  let active=null,locked=false,timer,lastCheck=0,checking=null,wall=0,start=0,duration=0;
  function error(text){message.textContent=text;panel.hidden=false;status.hidden=true}
  function clear(){try{sessionStorage.removeItem(sessionName)}catch{}}
  function exit(reason,notify=false){
    if(locked)return;
    locked=true;clearTimeout(timer);clear();
    try{
      if(active?.profile===guestProfile)sessionStorage.removeItem('stella:quiz:v2:'+guestProfile);
      if(reason)sessionStorage.setItem('stella:message',reason);
      if(notify&&active?.profile!==guestProfile)localStorage.setItem(signoutKey,String(Date.now()));
    }catch{}
    document.body.textContent='';
    // Explicit logout must lead to the normal form, even on the open day.
    if(openDay&&!manual){location.replace(location.pathname+'?login=1#plan');return}
    location.replace(location.pathname+location.search+'#plan');
    location.reload();
  }
  function expired(){return active&&(performance.now()-start>=duration||Date.now()-wall>=duration)}
  const denied='此帳戶暫時無法登入，請聯絡老師。';
  const trialEnded='限時試玩已結束，請使用老師提供的本期班級密碼登入。';
  const dayEnded='今日限定密碼已到期，請使用本期班級密碼重新登入。';
  const expiredMessage=()=>active?.dayPass?dayEnded:active?.trial?trialEnded:'新一期已開始，請輸入老師提供的新密碼。';
  class DeviceError extends Error{
    constructor(){super('未能儲存或使用裝置憑證。請使用最新版瀏覽器的普通視窗，並允許此網站儲存資料。')}
  }
  function accessError(e,trial,dayPass){
    if(e instanceof DeviceError||[403,409,428].includes(e.status))return e.message;
    if(e.status===401)return dayPass?dayEnded:trial?trialEnded:'登入已過期，請使用本期密碼重新登入。';
  }
  let offset=0,syncedAt=null,periodPending=null;
  function syncTime(clock){
    if(!Number.isSafeInteger(clock.now))return;
    syncedAt=Date.now();offset=clock.now-syncedAt;
  }
  function getPeriod(){
    if(!periodPending)periodPending=request('period').then(clock=>{
      syncTime(clock);return clock;
    }).finally(()=>{periodPending=null});
    return periodPending;
  }
  function arm(clock,requestedAt){
    syncTime(clock);
    clearTimeout(timer);
    duration=clock.ends-clock.now;start=requestedAt;wall=Date.now()-(performance.now()-start);
    function tick(){
      if(expired())return exit(expiredMessage());
      timer=setTimeout(tick,Math.min(3600000,Math.max(1,duration-(performance.now()-start)+5)));
    }
    tick();
  }
  const encode64=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  let devicePending=null;
  async function loadDevice(){
    // Generate outside the transaction. The read and conditional insert share
    // one write lock so simultaneous first visits settle on the same key.
    const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},false,['sign','verify']);
    const candidate={privateKey:pair.privateKey,key:encode64(await crypto.subtle.exportKey('raw',pair.publicKey))};
    return new Promise((resolve,reject)=>{
      const open=indexedDB.open('stella:device-signing',1);
      const timeout=setTimeout(()=>reject(new DeviceError()),10000);
      function fail(){clearTimeout(timeout);reject(new DeviceError())}
      open.onupgradeneeded=()=>open.result.createObjectStore('credentials');
      open.onerror=open.onblocked=fail;
      open.onsuccess=()=>{
        const db=open.result;
        try{
          const tx=db.transaction('credentials','readwrite');
          tx.onabort=fail;
          const store=tx.objectStore('credentials');
          let record=store.get('browser');
          record.onsuccess=()=>{
            if(record.result!==undefined)return;
            try{
              store.add(candidate,'browser');
              // Sign only with a key successfully read back from storage.
              record=store.get('browser');
            }catch{tx.abort()}
          };
          tx.oncomplete=()=>{clearTimeout(timeout);resolve(record.result)};
        }catch{fail()}finally{db.close()}
      };
    });
  }
  async function deviceProof(path,data){
    try{
      if(!devicePending){
        if(embedded)throw new DeviceError();
        devicePending=loadDevice();
      }
      const {key,privateKey}=await devicePending;
      if(privateKey.extractable!==false||!key)throw new DeviceError();
      // Use the server clock even when the device's date is set incorrectly.
      if(syncedAt===null||Math.abs(Date.now()-syncedAt)>60000){
        try{await getPeriod()}catch{} // Fall back to the last known offset.
      }
      const at=Date.now()+offset;
      const payload=path==='login'?[data.name,data.phone,data.code]:[data.token];
      const bytes=new TextEncoder().encode(JSON.stringify(['ths-device-v1',path,at,payload]));
      const sig=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},privateKey,bytes);
      return {key,at,sig:encode64(sig)};
    }catch{if(!embedded)devicePending=null;throw new DeviceError()}
  }
  async function request(path,data){
    if(path==='login'||((path==='check'||path==='bank')&&!data.token.startsWith('t20261220.'))){
      data={...data,proof:await deviceProof(path,data)};
    }
    const ctrl=typeof AbortController==='function'?new AbortController():null;
    const timeout=ctrl?setTimeout(()=>ctrl.abort(),path==='bank'?55000:16000):null;
    try{
      const res=await fetch(apiBase+'/api/'+path,{method:data?'POST':'GET',cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'same-origin',
       headers:data?{'Content-Type':'application/json'}:{},body:data?JSON.stringify(data):undefined,signal:ctrl?.signal});
      if(!res.ok){
        const waitMinutes=Math.max(1,Math.ceil((Number(res.headers.get('retry-after'))||60)/60));
        const e=new Error(res.status===429?'嘗試次數過多，請在 '+waitMinutes+' 分鐘後再試。':
          res.status===409?'此電話號碼的 2 個班級登入名額已滿。請使用已綁定的瀏覽器，或聯絡老師解除舊裝置。':
          res.status===428?'裝置驗證失敗。請檢查日期和時間，重新載入頁面後再登入。':
          res.status===422?'請核對你的全名及 8 位香港電話號碼。':
          res.status===403?denied:
          res.status===401?'密碼錯誤、已過期，或一次性密碼已用過。請向老師確認。':'暫時未能連接練習站，請稍後再試。');
        e.status=res.status;throw e;
      }
      if(!res.headers.get('content-type')?.includes('application/json'))throw new Error('未能連接驗證服務。');
      return await res.json();
    }finally{clearTimeout(timeout)}
  }
  function browserSalt(){
    try{
      // Require working storage before sending a one-time code. Keep the
      // existing phone-based profile independent of the browser signing key.
      for(const storage of [sessionStorage,localStorage]){
        storage.setItem('stella:storage-check','1');storage.removeItem('stella:storage-check');
      }
      let salt=localStorage.getItem(saltName);
      if(!salt){
        salt=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
        localStorage.setItem(saltName,salt);
      }
      return salt;
    }catch{throw new DeviceError()}
  }
  async function profile(localNumber){
    try{
      const salt=embedded?frameSalt:browserSalt();
      const bytes=new TextEncoder().encode('stella-learner-'+salt+'-'+localNumber);
      const hash=await crypto.subtle.digest('SHA-256',bytes);
      return [...new Uint8Array(hash)].map(n=>n.toString(16).padStart(2,'0')).join('');
    }catch{throw new DeviceError()}
  }
  async function recheck(force=false){
    if(!active||locked)return;
    if(expired())return exit(expiredMessage());
    if(checking||!force&&Date.now()-lastCheck<30000)return checking;
    const started=performance.now();
    checking=request('check',{token:active.token}).then(clock=>{
      if(!locked){lastCheck=Date.now();arm(clock,started)}
    }).catch(e=>exit(accessError(e,active.trial,active.dayPass)||'登入已到期或連線中斷，請重新登入。')).finally(()=>{checking=null});
    return checking;
  }
  async function loadStudy(grant,clock,requestedAt){
    active={profile:grant.profile,token:grant.token,trial:clock.trial===true,dayPass:clock.dayPass===true};lastCheck=Date.now();arm(clock,requestedAt);
    if(locked)return;
    try{sessionStorage.setItem(sessionName,JSON.stringify(active))}catch{}
    panel.hidden=true;status.hidden=false;status.textContent='正在載入練習…';
    const shell="\n<a class=\"skip\" href=\"#main\">跳到練習</a>\n<header><div class=\"wrap header\">\n<a href=\"#plan\" class=\"brand\"><img alt=\"\" src=\"brand.svg\" width=\"46\" height=\"46\"><strong>THS station</strong><span>DSE 旅遊與款待</span></a>\n<nav id=\"nav\" aria-label=\"溫習功能\"></nav>\n<div class=\"account-actions\">\n<button class=\"streak\" id=\"streak\" data-act=\"report\" aria-label=\"查看學習紀錄\"></button>\n<button class=\"sign-out\" data-act=\"logout\" type=\"button\">登出</button>\n</div>\n</div></header>\n<div id=\"warning\" role=\"status\"></div>\n<main id=\"main\" class=\"wrap\" tabindex=\"-1\"><div class=\"loading\">正在載入練習…</div></main>\n<footer class=\"wrap\"><span>THS station　·　DSE 旅遊與款待</span><div><button data-act=\"about\">題庫及資料來源</button><span>·</span><button data-act=\"privacy\">進度儲存說明</button></div></footer>\n<div role=\"status\" aria-live=\"polite\" id=\"toast\"></div>\n<dialog id=\"modal\" aria-labelledby=\"dialogTitle\"></dialog>\n<noscript>請啟用 JavaScript 作答。</noscript>\n";
    const api=Object.freeze({
      profile:grant.profile,guest:active.trial&&grant.profile===guestProfile,get locked(){return locked||!!expired()},
      logout:()=>exit('已登出。',true),
      async loadBank(){
        try{
          const content=await request('bank',{token:grant.token});
          if(!Array.isArray(content)||!content.length)throw new Error();
          return content;
        }catch(e){
          const reason=accessError(e,active.trial,active.dayPass);
          if(reason)exit(reason);
          throw new Error('未能載入練習，請檢查網絡後重試。')
        }
      }
    });
    Object.defineProperty(window,'stellaAccess',{value:api});
    try{
      const css=document.createElement('link');css.rel='stylesheet';css.href='./style.css?v=6';
      await new Promise((ok,no)=>{css.onload=ok;css.onerror=no;document.head.append(css)});
      if(locked)return;
      document.querySelector('link[href*="login.css"]')?.remove();
      document.body.innerHTML=shell;
      if(active.trial||active.dayPass){
        const notice=document.createElement('div');
        notice.className='trial-note';
        notice.setAttribute('role','status');
        notice.textContent=active.dayPass?'今日限定登入 · 香港時間今晚午夜自動登出':
          '今日試玩 · 12 月 20 日 23:59 截止（香港時間）';
        document.querySelector('header').after(notice);
      }
      if(api.guest)document.querySelector('.sign-out').textContent='結束試玩';
      for(const name of ['bank','app']){
        const script=document.createElement('script');script.src='./'+name+'.js?v=7';
        await new Promise((ok,no)=>{script.onload=ok;script.onerror=no;document.head.append(script)});
      }
    }catch{exit('練習介面載入失敗，請檢查網絡後重試。')}
  }
  let retryPeriod,requestId=0;
  async function refreshPeriod(){
    if(active||locked||frame)return;
    clearTimeout(retryPeriod);
    const id=++requestId,el=document.getElementById('period');
    try{
      const period=await getPeriod();
      if(active||locked||id!==requestId)return;
      el.textContent=period.label;
      retryPeriod=setTimeout(refreshPeriod,Math.max(1000,Math.min(86400000,period.ends-period.now+150)));
    }catch{
      if(active||locked||id!==requestId)return;
      el.textContent='每 4 星期更新';
      retryPeriod=setTimeout(refreshPeriod,60000);
    }
  }
  show?.addEventListener('click',()=>{
    const visible=pass.type==='password';
    pass.type=visible?'text':'password';
    show.setAttribute('aria-pressed',String(visible));show.setAttribute('aria-label',visible?'隱藏密碼':'顯示密碼');
  });
  form?.addEventListener('submit',async e=>{
    e.preventDefault();
    if(button.disabled||active||(embedded&&!loginPort))return;
    const name=fullName.value.normalize('NFKC').trim().replace(/\s+/g,' ');
    if(!/^\p{L}[\p{L}\p{M} '.’·・‐-]*$/u.test(name)||(name.match(/\p{L}/gu)||[]).length<2||[...name].length>80){
      error('請輸入中文或英文全名，長度為 2 至 80 個字。');fullName.focus();return
    }
    const number=phone.value.normalize('NFKC').replace(/[\s()-]/g,'').replace(/^\+?852(?=\d{8}$)/,'');
    if(!/^[0-9]{8}$/.test(number)){error('請輸入 8 位香港電話號碼。');phone.focus();return}
    if(!pass.value.trim()){error('請輸入班級密碼或一次性密碼。');pass.focus();return}
    const code=pass.value.trim().normalize('NFKC');
    button.disabled=true;label.textContent='驗證中…';message.textContent='';
    try{
      const id=await profile(number),t=performance.now();
      const auth=await request('login',{code,phone:number,name});
      pass.value='';phone.value='';fullName.value='';
      if(embedded){
        // No phone, name or code is included in the response to the study page.
        active={profile:id};
        loginPort.postMessage({kind:'signed-in',profile:id,auth});
        return;
      }
      await loadStudy({profile:id,token:auth.token},auth,t);
    }catch(e){
      pass.value='';error(e.status||e instanceof DeviceError?e.message:'未能連接驗證服務，請檢查網絡後重試。');(e.status===422?fullName:pass).focus();
    }finally{button.disabled=false;label.textContent='登入溫習'}
  });
  // The login form cannot read GitHub storage. Its first-party parent
  // supplies a structured clone of its non-exportable browser key and salt.
  if(embedded){
    if(window===parent||parent!==top)return;
    function connect(e){
      if(e.source!==parent||e.origin!==pagesOrigin||e.data?.kind!=='ths-connect'||
        !e.ports[0]||e.data.device?.privateKey?.extractable!==false||
        !/^[a-f0-9]{32}$/.test(e.data.salt))return;
      window.removeEventListener('message',connect);
      loginPort=e.ports[0];
      frameSalt=e.data.salt;
      devicePending=Promise.resolve(e.data.device);
      error(typeof e.data.note==='string'?e.data.note:'');
      const wrapper=document.querySelector('.credentials');
      // Some webviews report the inner viewport in device pixels. Cap
      // layout width at the parent panel's measured width in CSS pixels.
      function applyWidth(width){
        if(!Number.isFinite(width)||width<1||width>4096)return;
        document.body.style.maxWidth=width+'px';
        document.body.classList.toggle('compact',width<=384);
      }
      applyWidth(e.data.width);
      loginPort.onmessage=({data})=>{if(data?.kind==='width')applyWidth(data.width)};
      const resize=()=>loginPort.postMessage({kind:'height',height:Math.ceil(wrapper.getBoundingClientRect().height)+2});
      new ResizeObserver(resize).observe(wrapper);
      resize();refreshPeriod();
    }
    window.addEventListener('message',connect);
    parent.postMessage({kind:'ths-ready'},pagesOrigin);
    return;
  }
  window.addEventListener('storage',e=>{if(e.key===signoutKey&&active)exit('已登出。')});
  function resume(){
    syncedAt=null;
    if(active)recheck(true);else refreshPeriod();
  }
  window.addEventListener('pageshow',e=>{if(e.persisted)resume()});
  window.addEventListener('focus',()=>recheck());
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)resume()});
  document.addEventListener('click',e=>{if(expired()){e.stopImmediatePropagation();e.preventDefault();exit(expiredMessage())}},true);
  setInterval(()=>{if(active&&!document.hidden)recheck(true)},30000);
  async function begin(){
    let note='';
    try{note=sessionStorage.getItem('stella:message')||'';sessionStorage.removeItem('stella:message')}catch{}
    const guest=session?.profile===guestProfile;
    if(session&&(guest||/^[0-9a-f]{64}$/.test(session.profile))&&typeof session.token==='string'){
      if(guest&&manual)clear();
      else{
        const t=performance.now();
        try{
          const clock=await request('check',{token:session.token});
          if(!guest||clock.trial===true)return loadStudy(session,clock,t);
        }catch(e){
          note=accessError(e,session.trial,session.dayPass)||'請輸入全名、電話號碼及有效密碼重新登入。';
        }
        clear();
      }
    }
    if(openDay&&!manual){
      const t=performance.now();
      try{
        const clock=await request('trial',{});
        if(clock.trial!==true||!clock.token)throw new Error();
        return loadStudy({profile:guestProfile,token:clock.token},clock,t);
      }catch(e){
        if(e.status===401){tryAgain.hidden=true;note=trialEnded}
        else{note='試玩連線未成功，請按「免登入試玩」重試。'}
      }
    }
    document.title='學生登入｜THS station · DSE 旅遊與款待';
    if(frame)return signInHere(note);
    error(note);refreshPeriod();
  }
  async function signInHere(note){
    const retry=document.getElementById('retry');
    const timeout=setTimeout(()=>fail('未能載入登入表格。請檢查網絡，然後再試。'),20000);
    function fail(text){
      clearTimeout(timeout);
      status.textContent=text;status.hidden=false;retry.hidden=false;
      retry.onclick=()=>location.reload();
    }
    let device,salt;
    try{
      salt=browserSalt();
      if(!devicePending)devicePending=loadDevice();
      device=await devicePending;
      if(device.privateKey?.extractable!==false)throw new DeviceError();
    }catch{return fail(new DeviceError().message)}
    function ready(e){
      if(e.origin!==apiBase||e.source!==frame.contentWindow||e.data?.kind!=='ths-ready')return;
      window.removeEventListener('message',ready);
      const pipe=new MessageChannel();
      const available=()=>Math.floor(frame.closest('.access-panel').getBoundingClientRect().width);
      let width=available();
      const watch=new ResizeObserver(()=>{
        const next=available();
        if(next>0&&next!==width){
          width=next;
          pipe.port1.postMessage({kind:'width',width});
        }
      });
      pipe.port1.onmessage=({data})=>{
        if(active||locked)return;
        if(data?.kind==='height'&&Number.isFinite(data.height)){
          clearTimeout(timeout);status.hidden=true;retry.hidden=true;
          panel.hidden=false;
          frame.style.height=Math.min(4000,Math.max(200,data.height))+'px';
        }else if(data?.kind==='signed-in'&&typeof data.auth?.token==='string'&&
          Number.isSafeInteger(data.auth.ends)&&Number.isSafeInteger(data.auth.now)&&
          /^[a-f0-9]{64}$/.test(data.profile)){
          clearTimeout(timeout);watch.disconnect();pipe.port1.close();
          loadStudy({profile:data.profile,token:data.auth.token},data.auth,performance.now());
        }
      };
      try{
        frame.contentWindow.postMessage({kind:'ths-connect',salt,device,note,width},apiBase,[pipe.port2]);
        watch.observe(frame.closest('.access-panel'));
      }catch{pipe.port1.close();fail(new DeviceError().message)}
    }
    window.addEventListener('message',ready);
    frame.src=apiBase+'/student-login';
  }
  begin();
})();
