'use strict';
const topicNames=['','旅遊導論','款待導論','地理名勝','客務關係及服務','旅遊與款待業趨勢及議題','會議、獎勵及展覽業務','主題公園'];
const manuals=['','Introduction%20to%20Tourism_Chi_Final','Hospitality_Chi_12_07_2024','M3_Destination_Geography_Chi_202508','Customer_Chinese_23_08_2024_final','Trend_and_Issue_Chinese_final','MICE/MICE_Chinese_05_08_2024','Theme_Park/Theme_Park_Chinese_05_08_2024'];
const sourceURL=(topic,page=1)=>'https://www.edb.gov.hk/attachment/tc/curriculum-development/kla/pshe/references-and-resources/tourism/'+manuals[topic]+'.pdf#page='+page;
const letters='ABCD';
function parseBank(data) {
  const rows=[]; let row=[], field='', quote=false;
  data=data.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')+'\n';
  for(let i=0;i<data.length;i++){
    const c=data[i];
    if(c==='"' && quote && data[i+1]==='"'){field+='"';i++}
    else if(c==='"' && (quote || !field)){quote=!quote}
    else if(!quote && (c===','||c==='\n')){
      row.push(field.trim());field='';
      if(c==='\n'){if(row.some(Boolean))rows.push(row);row=[]}
    } else field+=c;
  }
  if(quote||rows.length<2||![16,18].includes(rows.shift().length))throw Error('無法讀取題庫，請核對 CSV 格式。');
  const ids=new Set();
  return rows.map((r,i)=>{
    const [id,t,concept,question,...rest]=r;
    const options=rest.slice(0,4), correct=letters.indexOf(r[8]?.toUpperCase());
    const hint=r[9], notes=r.slice(10,14),page=+r[14],related=+r[15];
    if(![16,18].includes(r.length) || !/^[a-zA-Z0-9_-]{1,48}$/.test(id)||ids.has(id)||Object.prototype.hasOwnProperty.call(Object.prototype,id)||!topicNames[+t] || r.slice(0,14).some(s=>!s) || new Set(options).size!==4 || correct<0 || r[8].length!==1 || !/^\d*$/.test(r[14]) || !/^\d*$/.test(r[15]))throw Error('請核對題庫第 '+(i+2)+' 行的欄位、題號和答案。');
    ids.add(id);
    return {id,topic:+t,concept,question,options,correct,hint,notes,page,related,section:r[16]||'',kind:r[17]||'綜合'};
  });
}

// Day numbers represent Hong Kong calendar dates, including across month/year boundaries.
const reviewDelay = 2;
const groupSize = 5;
function updateReview(history, day, correct) {
  history.lastDay = day;
  // Practising early is useful, but it cannot replace the scheduled recall attempt.
  if (history.due > day) return;
  if (correct) delete history.due;
  else history.due = day + reviewDelay;
}

// A cohort has the same calendar checkpoints. No daily quota or reset.
// Round intermediate milestones to a five-question group, and count each ID once.
const planStart = Date.UTC(2026,11,20)/86400000;
const planEnds = [Date.UTC(2026,11,31), Date.UTC(2027,0,31), Date.UTC(2027,1,28),
                  Date.UTC(2027,2,31), Date.UTC(2027,3,24)].map(d=>d/86400000);
function targets(total, day, completed){
  const end=planEnds[planEnds.length-1], index=planEnds.findIndex(d=>d>=day);
  let from=0;
  const rows=planEnds.map((date,i)=>{
    const quota=(date-planStart+1)*total/(end-planStart+1);
    const goal=i===planEnds.length-1 ? total : Math.min(total,Math.round(quota/groupSize)*groupSize);
    const row={date,from,goal,count:goal-from,remaining:Math.max(0,goal-completed)};
    from=goal;
    return row;
  });
  return {rows,now:rows[index<0?rows.length-1:index],end,over:day>end};
}
const doneCount=(items,h)=>items.reduce((n,q)=>n+Number(!!h[q.id]?.n),0);
function dueList(all,day,h){
  return all.filter(q=>h[q.id]?.due<=day).sort((a,b)=>h[a.id].due-h[b.id].due).map(q=>q.id);
}
// Group the bank once. IDs of the original questions keep bookmarks and old attempts.
function indexBank(all){
  const byId=new Map(), units=new Map(), concepts=new Map();
  for(const q of all){
    if(byId.has(q.id))throw Error('題號重複，請核對題庫。');
    byId.set(q.id,q);
    const k=JSON.stringify([q.topic,q.section,q.concept]);
    if(!units.has(q.topic))units.set(q.topic,[]);
    if(!concepts.has(k)){
      const group={id:q.id,topic:q.topic,section:q.section,name:q.concept,items:[],rank:concepts.size};
      concepts.set(k,group);
      units.get(q.topic).push(group);
    }
    const group=concepts.get(k);
    group.items.push(q);
    q.group=group.id;
  }
  // Offset the first variant and spread neighbouring textbook entries across sets.
  for (const g of concepts.values()){
    const offset=[0,1,0,2,1][g.rank%5];
    g.order=g.items.slice(offset,3).concat(g.items.slice(0,offset),g.items.slice(3));
    g.rank=(g.rank*137)%9973;
  }
  return {byId,units,groups:new Map([...concepts.values()].map(g=>[g.id,g]))};
}
// Serve an unseen concept before its second/third variant. Mix chapters, not near-identical cases.
function freshList(groups,h,topic=0,limit=groupSize){
  const buckets=new Map(),chosen=[];
  for(const g of groups.values()){
    if(topic&&g.topic!==topic)continue;
    const n=doneCount(g.items,h);
    if(!buckets.has(g.topic))buckets.set(g.topic,{seen:0,choices:[]});
    const b=buckets.get(g.topic);
    b.seen+=n;
    g.order.filter(q=>!h[q.id]?.n).forEach((q,i)=>b.choices.push({q,level:n+i,rank:g.rank}));
  }
  const queues=[...buckets.values()].filter(b=>b.choices.length);
  for(const b of queues)b.choices.sort((a,b)=>a.level-b.level||a.rank-b.rank);
  while(chosen.length<limit&&queues.length){
    queues.sort((a,b)=>a.choices[0].level-b.choices[0].level||a.seen-b.seen);
    const b=queues.shift();
    chosen.push(b.choices.shift().q.id);
    b.seen++;
    if(b.choices.length)queues.push(b);
  }
  return chosen;
}
