'use strict';
const D=globalThis.ZUOZHUAN_DATA;
const $=sel=>document.querySelector(sel);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=s=>[...String(s).normalize('NFKC').replace(/\s+/g,'')].map(c=>D.convert[c]||c).join('');
const fmt=n=>n.toLocaleString('zh-CN');
const date=y=>`前${722-y}年`;
const period=(first,last)=>`${date(first).slice(0,-1)}—${date(last-1)}`;
const scopes=[['全书',0,255],['隐公至闵公',0,63],['僖公至文公',63,114],['宣公至成公',114,150],['襄公至昭公',150,213],['定公至哀公',213,255]];
const modeLabels=[['mixed','关系与同段'],['explicit','有出处的关系'],['text','原文同段']];
const partPeople=D.paragraphs.map(()=>[]);
const keyNames=D.people.map((p,i)=>{
  if(p.k!==3) for(const [part] of p.h) partPeople[part].push(i);
  return [norm(p.n), ...p.a.map(norm)];
});
const key=(a,b)=>Math.min(a,b)*D.people.length+Math.max(a,b);
const neighbor=(edge,id)=>edge.a===id?edge.b:edge.a;
const active=new Set();
const cache=new Map();
let scope=0, mode='mixed', model, focus=null, edgeFocus=null, hover=null, matches=[], detailLimit=14;
let backing, width=0, height=0, ratio=1, scale=1, shiftX=0, shiftY=0, paintFrame=0;
const canvas=$('#chart'), ctx=canvas.getContext('2d'), stage=$('#stage');

function collect(index){
  if(cache.has(index)) return cache.get(index);
  const [_,first,last]=scopes[index];
  const includes=y=>y>=first && y<last;
  const people=new Set(D.people.flatMap((p,i)=>index===0||p.y.some(includes)?[i]:[]));
  const edges=new Map();
  function pair(a,b){
    const id=key(a,b);
    if(!edges.has(id)) edges.set(id,{a:Math.min(a,b),b:Math.max(a,b),id,e:[],h:[]});
    return edges.get(id);
  }
  D.relations.forEach((rel,i)=>{
    const [a,b,,,,year]=rel;
    if(index!==0&&(year===null||!includes(year))) return;
    people.add(a);people.add(b);pair(a,b).e.push(i);
  });
  partPeople.forEach((ids,part)=>{
    if(!includes(D.paragraphs[part][0])||ids.length<2) return;
    ids.forEach(id=>people.add(id));
    for(let i=0;i<ids.length-1;i++) for(let j=i+1;j<ids.length;j++) pair(ids[i],ids[j]).h.push(part);
  });
  const result={people,edges:[...edges.values()]};
  cache.set(index,result);
  return result;
}

function topology(){
  const {people,edges}=collect(scope);
  const adj=new Map([...people].map(id=>[id,[]]));
  const unique=edges.filter(e=>mode==='explicit'?e.e.length:mode==='text'?e.h.length:true);
  for(const edge of unique){adj.get(edge.a).push(edge);adj.get(edge.b).push(edge);}
  const ids=[...people].sort((a,b)=>adj.get(b).length-adj.get(a).length||a-b);
  const lastConnected=ids.findIndex(id=>adj.get(id).length===0);
  const connected=lastConnected===-1?ids.length:lastConnected;
  const maximum=adj.get(ids[0])?.length||0;
  const loc=new Map(ids.map((id,i)=>[id,place(i,ids.length,connected,adj.get(id).length,maximum)]));
  const skeleton=new Map();
  for(const e of unique) if(mode!=='text'&&e.e.length) skeleton.set(e.id,e);
  for(const id of ids.slice(0,Math.min(115,connected))){
    const top=[...adj.get(id)].sort((a,b)=>b.h.length-a.h.length||b.e.length-a.e.length||Math.abs(a.b-a.a)-Math.abs(b.b-b.a));
    for(const e of top.slice(0,2)) skeleton.set(e.id,e);
  }
  return {adj,ids,edges:unique,loc,connected,skeleton:[...skeleton.values()]};
}

function place(i,count,connected,degree,max){
  const golden=Math.PI*(3-Math.sqrt(5));
  let radius=0, angle=i*golden;
  if(i>0&&i<9){radius=124+((i%3)*15);angle=-Math.PI/2+(i-1)*Math.PI/4;}
  if(i>=9&&i<24){radius=214+((i%3)*11);angle=(i-9)*Math.PI*2/15-.17;}
  if(i>=24&&i<connected){
    const share=(i-23)/Math.max(1,connected-23);
    radius=Math.sqrt(144*144+(362*362-144*144)*share);
  }
  if(i>=connected) radius=connected===0?42+318*Math.sqrt((i+1)/count):373+29*Math.sqrt((i-connected+1)/(count-connected));
  const share=max?degree/max:0;
  const density=count>1400?.67:count>700?.82:1;
  const r=degree===0?1.3:i<24?2.2+16.5*share**.65:(1.25+Math.min(4.9,9*share**.69))*density;
  return {x:Math.cos(angle)*radius*1.42,y:Math.sin(angle)*radius,i,r,degree};
}

function view(id){
  const p=model.loc.get(id);
  const basis=Math.min((width-36)/1190,(height-28)/850);
  const basisY=width<515?Math.min((height-46)/850,basis*1.6):basis;
  return [width/2+shiftX+p.x*basis*scale,height/2+shiftY+p.y*basisY*scale,Math.max(1,Math.min(25,p.r*Math.min(1.13,Math.sqrt(scale)) * (width<515?.79:1)))];
}

function render(){
  $('#eras').innerHTML=scopes.map(([title,lo,hi],i)=>`<button class="era" data-scope="${i}" aria-pressed="${scope===i}"><strong>${title}</strong><small>${period(lo,hi)}</small></button>`).join('');
  $('#modes').innerHTML=modeLabels.map(([k,title])=>`<button class="mode" data-mode="${k}" aria-pressed="${k===mode}">${title}</button>`).join('');
  $('#metrics').innerHTML=[[model.ids.length,'索引条目'],[model.edges.length,'连接对数'],[model.connected,'有连线条目']].map(([n,label])=>`<div class="metric"><strong>${fmt(n)}</strong><small>${label}</small></div>`).join('');
  renderPanels();schedule();
}

function schedule(){if(!paintFrame) paintFrame=requestAnimationFrame(()=>{paintFrame=0;paint();});}

function resize(){
  const bounds=canvas.getBoundingClientRect();
  width=bounds.width;height=bounds.height;ratio=Math.min(devicePixelRatio||1,2);
  canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);
  schedule();
}

function paint(){
  if(!model||!width||!height) return;
  ctx.setTransform(ratio,0,0,ratio,0,0);
  ctx.clearRect(0,0,width,height);
  const drawn=new Map(model.ids.map(id=>[id,view(id)]));
  const hasOpen=active.size>0;
  const near=new Set();
  const shown=new Map();
  for(const id of active) for(const e of model.adj.get(id)||[]){shown.set(e.id,e);near.add(neighbor(e,id));}

  function line(edge,on){
    const [x,y]=drawn.get(edge.a),[xx,yy]=drawn.get(edge.b);
    const certain=mode!=='text'&&edge.e.length;
    ctx.strokeStyle=certain?(on?'#39775d9c':'#64937b4a'):(on?'#7c8a73a3':'#879a8140');
    ctx.lineWidth=(on&&certain)?1.7:(on?1.04:.73);
    ctx.setLineDash(certain?[]:[3,4]);
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(xx,yy);ctx.stroke();
  }
  for(const e of model.skeleton) if(!shown.has(e.id)){
    ctx.globalAlpha=hasOpen?.35:1;
    line(e,false);
  }
  ctx.globalAlpha=1;
  for(const e of shown.values()) line(e,true);
  ctx.setLineDash([]);

  for(let j=model.ids.length-1;j>=0;j--){
    const id=model.ids[j], [x,y,r]=drawn.get(id), p=model.loc.get(id);
    if(x < -28 || x > width+28 || y < -28 || y > height+28) continue;
    const on=active.has(id), related=near.has(id);
    const ink=on?'#a14d34':related?'#426b55':p.degree===0?'#b7bfaf':p.i<12?'#28513f':p.i<110?'#6b917b':'#8b9f89';
    ctx.globalAlpha=hasOpen&&!on&&!related&&focus!==id&&hover!==id?(p.degree ? .37 : .46):1;
    ctx.fillStyle=ink;ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fill();
    if(on||focus===id||hover===id){
      ctx.strokeStyle=on?'#b25e42':'#456e59';ctx.lineWidth=1.2;
      ctx.beginPath();ctx.arc(x,y,r+3,0,2*Math.PI);ctx.stroke();
    }
  }
  ctx.globalAlpha=1;
  const neighbors=active.has(focus)?[...(model.adj.get(focus)||[])].sort((a,b)=>linkScore(b)-linkScore(a)).slice(0,width<515?4:8).map(e=>neighbor(e,focus)):[];
  const labels=[...new Set([hover,focus,...active,...neighbors,...model.ids.slice(0,Math.min(model.connected,width<515?8:16))])].filter(id=>id!==null&&drawn.has(id));
  const boxes=[];
  for(const id of labels){
    const [x,y,r]=drawn.get(id);
    if(x<0||x>width||y<-12||y>height) continue;
    const central=model.loc.get(id).i<5, opened=active.has(id), pin=focus===id||hover===id;
    const label=D.people[id].n;
    ctx.font=`${opened||central?'700 ':'500 '}${width<515?12:13}px 'Microsoft YaHei UI',sans-serif`;
    const textWidth=ctx.measureText(label).width+8;
    const cx=Math.min(width-textWidth-2,Math.max(2,x-textWidth/2));
    const bottom=y+r+3, top=y-r-21;
    const box=[bottom,top].map(cy=>[cx,cy,textWidth,18]).find(([xx,yy,w,h])=>yy>=0&&yy+h<=height&&!boxes.some(([a,b,c,d])=>xx<a+c&&xx+w>a&&yy<b+d&&yy+h>b));
    if(!box) continue;
    boxes.push([...box,id]);const [xx,yy,w,h]=box;
    ctx.fillStyle=opened?'#f6eaddf0':pin?'#fffff4':'#f8f8eee8';ctx.beginPath();ctx.roundRect(xx,yy,w,h,3);ctx.fill();
    ctx.fillStyle=opened?'#88422e':'#244735';ctx.textBaseline='middle';ctx.textAlign='center';ctx.fillText(label,xx+w/2,yy+h/2+.5);
  }
  backing={drawn,labels:boxes};
}

function hit(x,y){
  if(!backing) return null;
  const label=backing.labels.find(([a,b,w,h])=>x>=a&&x<=a+w&&y>=b&&y<=b+h);
  if(label) return label[4];
  let min=Infinity, result=null;
  for(const id of model.ids){
    const [xx,yy,r]=backing.drawn.get(id)||[];
    const distance=Math.hypot(xx-x,yy-y);
    if(distance>Math.max(r+4,7)) continue;
    const score=distance/Math.max(r,5);
    if(score<min){min=score;result=id;}
  }
  return result;
}

function degree(id){return model.adj.get(id)?.length||0;}

function renderPanels(){
  const ranked=model.ids.slice(0,Math.min(model.connected,10));
  const top=degree(ranked[0]);
  $('#ranking').innerHTML=`<div class="panel-head"><h2>连接最多的人</h2><span class="minor">${scopes[scope][0]}</span></div>${ranked.map((id,i)=>{
    const p=D.people[id], n=degree(id);
    return `<button class="rank-line" data-toggle="${id}" style="--share:${100*n/top}%" aria-expanded="${active.has(id)}"><span class="rank-number">${i+1}</span><b>${esc(p.n)} <small>${esc(p.s)}</small></b><span class="rank-total">${fmt(n)} 人</span></button>`;
  }).join('')||'<p class="empty">当前筛选下暂无连线。</p>'}<div class="links-title"><span class="minor">已展开 ${active.size} 人</span><button class="btn" data-clear ${active.size?'':'disabled'}>收起全部</button></div>${active.size?`<div class="open-list">${[...active].map(id=>`<button class="chip ${id===focus?'current':''}" data-focus="${id}" title="查看连线详情">${esc(D.people[id].n)}</button>`).join('')}</div>`:''}`;
  $('#status').textContent=`${fmt(model.ids.length-model.connected)} 条暂无连线 · 拖动平移，滚轮缩放`;
  renderPerson();
}

function linkScore(e){return (mode!=='text'?100*e.e.length:0)+e.h.length;}

function renderPerson(){
  const panel=$('#person');
  panel.hidden=focus===null;
  if(focus===null) return;
  const p=D.people[focus];
  const links=[...(model.adj.get(focus)||[])].sort((a,b)=>linkScore(b)-linkScore(a)||degree(neighbor(b,focus))-degree(neighbor(a,focus)));
  const selected=links.find(link=>link.id===edgeFocus);
  const direct=mode==='text'?0:links.filter(e=>e.e.length).length;
  panel.innerHTML=`<div class="person-title"><div><h2>${esc(p.n)}</h2><p class="identity">${esc([p.s||'国别待考',p.b||p.r].filter(Boolean).join(' · '))}</p></div><button class="btn" data-toggle="${focus}" aria-expanded="${active.has(focus)}">${active.has(focus)?'收起':'展开'}</button></div>${p.a.length?`<p class="identity">别名 ${esc(p.a.slice(0,6).join('、'))}</p>`:''}<div class="links-title"><h3>相连人物</h3><span class="minor">${fmt(links.length)} 人${direct?` · ${fmt(direct)} 位有出处`:''}</span></div><div class="links">${links.slice(0,detailLimit).map(e=>{
    const i=neighbor(e,focus);const other=D.people[i];
    const personRelation=mode!=='text'&&e.e.length?D.relations[e.e[0]][2]:`同段 ${e.h.length} 次`;
    return `<button class="link ${e.id===edgeFocus?'sel':''}" data-edge="${e.id}"><span class="whom">${esc(other.n)}</span><small>${esc(personRelation)} ›</small></button>`;
  }).join('')||'<p class="empty">这个时段或筛选下暂无可绘制的连接。</p>'}${links.length>detailLimit?'<button class="btn" data-more>显示全部相连人物</button>':''}</div>${selected?edgeDetail(selected):''}`;
}

function source(year,label){
  const [name,anchor,reign]=D.years[year];
  const href=`https://zh.wikisource.org/wiki/${encodeURIComponent('春秋左氏傳/'+D.reigns[reign][0])}#${encodeURIComponent(anchor)}`;
  return `<a target="_blank" rel="noopener" href="${href}">${esc(label||name)}</a>`;
}

function edgeDetail(edge){
  const a=neighbor(edge,focus);
  const facts=mode==='text'?[]:edge.e;
  const clips=mode==='explicit'?[]:edge.h;
  const excerpt=part=>{
    const [year,section,text]=D.paragraphs[part];
    const first=D.people[focus].h.find(h=>h[0]===part)?.[1];
    const second=D.people[a].h.find(h=>h[0]===part)?.[1];
    const ix=[first,second].map(name=>name?text.indexOf(name):-1).filter(n=>n>=0);
    const start=ix.length?Math.max(0,Math.min(...ix)-30):0;
    const end=Math.min(text.length,Math.max(start+104,...ix.map(n=>n+24)),start+240);
    return `<p>${source(year,D.years[year][0]+' · '+section)}</p><p class="quote">${start?'…':''}${esc(text.slice(start,end))}${end<text.length?'…':''}</p>`;
  };
  return `<div class="edge-details"><h3>${esc(D.people[focus].n)} · ${esc(D.people[a].n)}</h3>${facts.map(i=>{
    const [a,b,_,label,note,year]=D.relations[i];
    return `<p><strong>${esc(D.people[a].n)} → ${esc(D.people[b].n)} · ${esc(label)}</strong></p><p>${esc(note)}${year===null?'':` · ${source(year,'原文')}`}</p>`;
  }).join('')}${clips.length?`<p class="minor">同段 ${clips.length} 次${clips.length>3?'，以下为前三段':''}</p>${clips.slice(0,3).map(excerpt).join('')}`:''}<button class="btn" data-toggle="${a}">${active.has(a)?'收起':'展开'}${esc(D.people[a].n)}</button></div>`;
}

function reset(){scale=1;shiftX=0;shiftY=0;schedule();}

function locate(id){
  const [x,y]=view(id);
  if(x<22||x>width-22||y<22||y>height-22||scale>1.2){shiftX+=width/2-x;shiftY+=height/2-y;}
}

function changeFocus(id){
  focus=id;edgeFocus=null;detailLimit=14;renderPanels();schedule();
}

function toggle(id,fromList=false){
  if(!model.adj.has(id)) return;
  if(active.has(id)) active.delete(id);else active.add(id);
  if(fromList) locate(id);
  changeFocus(id);
}

function updateSearch(){
  const q=norm($('#find').value);
  const score=i=>{
    const [main,...a]=keyNames[i];
    return q===main?4:a.includes(q)?3:main.includes(q)?2:a.some(s=>s.includes(q))?1:0;
  };
  matches=q?model.ids.filter(i=>score(i)).sort((a,b)=>score(b)-score(a)||degree(b)-degree(a)).slice(0,10):[];
  const list=$('#matches');
  list.hidden=!q;
  list.innerHTML=matches.map(i=>`<button class="match" data-find="${i}"><strong>${esc(D.people[i].n)}</strong><small>${esc(D.people[i].s||'国别待考')} · ${fmt(degree(i))} 人</small></button>`).join('')||'<p class="empty">当前时段没有匹配，可切换到全书试试。</p>';
}

function selectMatch(id){
  $('#find').value='';$('#matches').hidden=true;matches=[];
  locate(id);
  active.add(id);
  changeFocus(id);
}

function zoom(factor,x=width/2,y=height/2){
  const next=Math.min(9,Math.max(.65,scale*factor));
  const z=next/scale;
  shiftX=x-width/2-(x-width/2-shiftX)*z;
  shiftY=y-height/2-(y-height/2-shiftY)*z;
  scale=next;schedule();
}

$('#find').addEventListener('input',updateSearch);
$('#find').addEventListener('focus',updateSearch);
$('#find').addEventListener('keydown',event=>{
  if(event.key==='Enter'&&matches.length) selectMatch(matches[0]);
  if(event.key==='Escape') $('#matches').hidden=true;
});
document.addEventListener('click',event=>{
  if(!event.target.closest('.searchbox')) $('#matches').hidden=true;
  const b=event.target.closest('button');
  if(!b) return;
  const a=b.dataset;
  if(a.scope!==undefined&&scope!==Number(a.scope)){
    scope=Number(a.scope);active.clear();focus=null;edgeFocus=null;hover=null;model=topology();reset();render();return;
  }
  if(a.mode&&mode!==a.mode){mode=a.mode;edgeFocus=null;model=topology();render();return;}
  if(a.zoom==='reset') reset();
  if(a.zoom==='+') zoom(1.3);
  if(a.zoom==='-') zoom(1/1.3);
  if(a.clear!==undefined){active.clear();focus=null;edgeFocus=null;renderPanels();schedule();}
  if(a.find!==undefined) selectMatch(Number(a.find));
  if(a.toggle!==undefined) toggle(Number(a.toggle),true);
  if(a.focus!==undefined){locate(Number(a.focus));changeFocus(Number(a.focus));}
  if(a.edge!==undefined){const id=Number(a.edge);edgeFocus=edgeFocus===id?null:id;const y=$('.links').scrollTop;renderPerson();$('.links').scrollTop=y;}
  if(a.more!==undefined){detailLimit=Infinity;const y=$('.links').scrollTop;renderPerson();$('.links').scrollTop=y;}
});

function point(e){const b=canvas.getBoundingClientRect();return {x:e.clientX-b.left,y:e.clientY-b.top};}
const pointers=new Map();
let dragged=false;
canvas.addEventListener('pointerdown',e=>{
  if(e.button!==0&&e.pointerType==='mouse') return;
  if(!pointers.size) dragged=false;
  if(pointers.size) dragged=true;
  canvas.setPointerCapture(e.pointerId);const p=point(e);pointers.set(e.pointerId,{...p,origin:p});
  $('#tip').hidden=true;
});
canvas.addEventListener('pointermove',e=>{
  const p=point(e), old=pointers.get(e.pointerId);
  if(old){
    const companion=[...pointers].find(([id])=>id!==e.pointerId)?.[1];
    pointers.set(e.pointerId,{...p,origin:old.origin});
    if(companion){
      const before=Math.hypot(old.x-companion.x,old.y-companion.y);
      const after=Math.hypot(p.x-companion.x,p.y-companion.y);
      if(before>8&&after>8) zoom(after/before,(p.x+companion.x)/2,(p.y+companion.y)/2);
    }else if(dragged||Math.hypot(p.x-old.origin.x,p.y-old.origin.y)>4){
      dragged=true;canvas.classList.add('dragging');shiftX+=p.x-old.x;shiftY+=p.y-old.y;schedule();
    }
    return;
  }
  const id=hit(p.x,p.y);
  if(hover!==id){hover=id;schedule();}
  canvas.style.cursor=id===null?'grab':'pointer';
  const tip=$('#tip');
  tip.hidden=id===null;
  if(id!==null){
    tip.textContent=`${D.people[id].n} · ${fmt(degree(id))} 人 · 点按${active.has(id)?'收起':'展开'}`;
    tip.style.left=Math.min(width-tip.offsetWidth-5,p.x+12)+'px';
    tip.style.top=Math.max(3,p.y-31)+'px';
  }
});
function release(e){
  if(!pointers.has(e.pointerId)) return;
  pointers.delete(e.pointerId);canvas.classList.remove('dragging');
  if(e.type==='pointerup'&&!dragged&&!pointers.size){const p=point(e);const id=hit(p.x,p.y);if(id!==null) toggle(id);}
}
canvas.addEventListener('pointerup',release);
canvas.addEventListener('pointercancel',release);
canvas.addEventListener('pointerleave',()=>{hover=null;$('#tip').hidden=true;schedule();});
canvas.addEventListener('wheel',event=>{event.preventDefault();const p=point(event);zoom(Math.exp(-Math.min(150,Math.max(-150,event.deltaY))*.0027),p.x,p.y);},{passive:false});
new ResizeObserver(resize).observe(stage);
model=topology();render();resize();
