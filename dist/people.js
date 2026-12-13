'use strict';
const D = globalThis.ZUOZHUAN_DATA;
const $ = sel => document.querySelector(sel);
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const norm = value => String(value).normalize('NFKC').replace(/\s+/g,'').split('').map(c => D.convert[c] || c).join('');
const stateText = person => person.s || '国别待考';
const yearText = y => `前${722-y}年`;
const range = ys => ys.length ? ys.length === 1 ? yearText(ys[0]) : `前${722-ys[0]}—前${722-ys.at(-1)}年` : '暂无定位';
const caption = y => `${D.years[y][0]} · ${yearText(y)}`;
const relationText = r => `${D.people[r[0]].n} → ${D.people[r[1]].n} · ${r[3]}`;
const wikiURL = y => `https://zh.wikisource.org/wiki/${encodeURIComponent('春秋左氏傳/'+D.reigns[D.years[y][2]][0])}#${encodeURIComponent(D.years[y][1])}`;
const sourceLink = (y, label) => `<a class="primary-link" href="${wikiURL(y)}" target="_blank" rel="noopener">${esc(label ?? caption(y))} ↗</a>`;
const toList = new Map();
const byParagraph = new Map();
const explicit = D.people.map(() => []);
const nameKeys = D.people.map(p => [norm(p.n), ...p.a.map(norm)]);
D.people.forEach((p, i) => {
  p.s.split('/').filter(Boolean).forEach(s => {
    if (!toList.has(s)) toList.set(s, []);
    toList.get(s).push(i);
  });
  p.h.forEach(([part]) => {
    if (!byParagraph.has(part)) byParagraph.set(part, []);
    byParagraph.get(part).push(i);
  });
});
D.relations.forEach((r, i) => { explicit[r[0]].push(i); explicit[r[1]].push(i); });
const popular = D.people.map((_,i)=>i).sort((a,b)=> explicit[b].length-explicit[a].length || D.people[b].y.length-D.people[a].y.length || a-b);
const activeFlags = ['见出处', '索引候选', '名号或归属待核', '集体或泛称'];
let selected = D.start;
let tab = 'graph', mode = 'mixed', listLimit = 55, relLimit = 7, refLimit = 4, focusEdge = null;
let timeReign = null, timeYear = null, sameYear = false, country = '';
let previousMatch = [];
const stateNames = [...toList.keys()].sort((a,b)=>toList.get(b).length-toList.get(a).length || a.localeCompare(b,'zh'));
$('#state').insertAdjacentHTML('beforeend',stateNames.map(s=>`<option>${esc(s)}</option>`).join('')+'<option value="?">国别待考</option>');
$('#reign').insertAdjacentHTML('beforeend',D.reigns.map((r,i)=>`<option value="${i}">${r[1]}</option>`).join(''));
$('#stats').innerHTML = `<div><strong>${D.years.length}</strong><span>纪年条目</span></div><div><strong>${D.people.length.toLocaleString('zh-CN')}</strong><span>人物索引条目</span></div><div><strong>${D.relations.length}</strong><span>有出处的关系</span></div>`;
$('#examples').innerHTML = ['祭仲','重耳','子产','伍员','孔子'].map(n=>`<button class="chip" data-query="${n}">${n}</button>`).join('');
$('#footer').textContent = '纪年以鲁公年次为准。点人物或连线旁的名字，可以沿图继续查阅。';
$('#source-content').innerHTML = `<p>索引覆盖鲁隐公元年至鲁哀公二十七年（前722—前468年）。此处以公开原文定位，可按相同的鲁公年次回到手头译本。</p><ul><li>原文及链接采用<a href="https://zh.wikisource.org/wiki/春秋左氏傳" target="_blank" rel="noopener">维基文库《春秋左氏传》</a>。原作属公有领域，电子整理遵循来源的 <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener">CC BY-SA 4.0</a> 条款。</li><li>长尾姓名、别名、国别和纪年线索引自<a href="https://chunqiu-search.vercel.app/" target="_blank" rel="noopener">春秋三传检索</a>的人物候选，仅取有《左传》出处线索的条目。索引可有同名混并、异名重复、集体称呼、遗漏或归属误差。词面匹配只供定位。</li><li>明确的关系摘自 <a href="https://github.com/QuinnyXu/chunqiu" target="_blank" rel="noopener">QuinnyXu 等《经纬春秋》</a>（<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>），并标注出处。补查名号可用<a href="https://www.langsphere.com/zzsk/1.php" target="_blank" rel="noopener">南京师范大学《左传》人物检索</a>。</li></ul><p>纪年是原书出现时间。书中会追叙、引用传说或提及故人。虚线只表示同段出现，时间轴的每个点只表示在该年篇目有记录。</p>`;

function personRow(id, showRange = true) {
  const p = D.people[id];
  const aliases = p.a.slice(0,3).join('、');
  const date = p.b || (p.y.length ? `见载 ${range(p.y)}` : '');
  return `<button class="row${id===selected?' current':''}" data-person="${id}" ${id===selected?'aria-current="true"':''}><span><strong>${esc(p.n)}</strong><small>${esc(showRange ? [date,aliases].filter(Boolean).join(' · ') : aliases)}</small></span><span class="state">${esc(stateText(p))}</span></button>`;
}

function renderSearch() {
  const q = norm($('#search').value.trim());
  const s = $('#state').value;
  const d = $('#reign').value;
  const pool = (s === '?' ? popular.filter(i => !D.people[i].s) : popular).filter(i => {
    const p = D.people[i];
    return (!s || s==='?' || p.s.split('/').includes(s)) && (d==='' || p.y.some(y=>D.years[y][2]===Number(d)));
  });
  const score = i => {
    const [name,...alias] = nameKeys[i];
    return name===q ? 4 : alias.includes(q) ? 3 : name.includes(q) ? 2 : alias.some(a=>a.includes(q)) ? 1 : 0;
  };
  previousMatch = q ? pool.filter(i => score(i)).sort((a,b)=>score(b)-score(a)) : pool;
  $('#count').textContent = `找到 ${previousMatch.length.toLocaleString('zh-CN')} 条${q?'':' · 常见人物优先'}`;
  $('#results').innerHTML = previousMatch.length ? previousMatch.slice(0,listLimit).map(i=>personRow(i)).join('') + (previousMatch.length>listLimit?'<button class="action more" data-more="list">显示更多</button>':'') : '<p class="empty">没有匹配。可试试去掉国名、换用名或字，或放宽国别和纪年。</p>';
}

function related(id) {
  const p = D.people[id];
  const confirmed = new Map();
  explicit[id].forEach(i=>{
    const r = D.relations[i];
    const other = r[0]===id?r[1]:r[0];
    if (!confirmed.has(other)) confirmed.set(other,[]);
    confirmed.get(other).push(i);
  });
  const coincident = new Map();
  p.h.forEach(([part])=>{
    byParagraph.get(part).forEach(other=>{
      if (other===id || D.people[other].k===3 || D.people[other].k===4) return;
      if (!coincident.has(other)) coincident.set(other,[]);
      coincident.get(other).push(part);
    });
  });
  const common = [...coincident.entries()].sort((a,b)=>b[1].length-a[1].length || explicit[b[0]].length-explicit[a[0]].length || a[0]-b[0]);
  return { confirmed:[...confirmed.entries()].map(([i,e])=>({i,e})), common:common.map(([i,h])=>({i,h,e:confirmed.get(i)})) };
}

function render() {
  document.querySelectorAll('.tab').forEach(b=>b.setAttribute('aria-pressed',b.dataset.tab===tab));
  const relations = related(selected);
  if (tab==='graph') drawGraph(relations);
  if (tab==='time') drawTime();
  if (tab==='countries') drawCountries();
  renderDetail(relations);
}

function drawGraph({confirmed,common}) {
  const p = D.people[selected];
  const byFirstChapter = (a,b) => (D.relations[a.e[0]][5] ?? 999) - (D.relations[b.e[0]][5] ?? 999);
  const known = [...confirmed].sort(byFirstChapter);
  const nearby = common.filter(e=>!e.e);
  const graphEdges = mode==='known' ? known : mode==='common' ? common.map(e=>({...e,e:null})) : [...known,...nearby];
  const shown = mode==='mixed' && nearby.length ? [...known.slice(0,Math.max(6,8-nearby.length)),...nearby].slice(0,8) : graphEdges.slice(0,8);
  const rows = [[],[]];
  shown.forEach((entry,i)=>rows[i%2].push(entry));
  const pos = rows.flatMap((col,i)=>col.map((edge,j)=>({...edge,x:i===0?17:83,y:100*(j+1)/(col.length+1)})));
  const node = edge=>{
    const neighbor = D.people[edge.i];
    return `<button class="node ${edge.e?'confirmed':'mention'}${focusEdge?.i===edge.i?' target':''}" style="left:${edge.x}%;top:${edge.y}%" data-edge="${edge.i}" aria-label="${esc(neighbor.n)}，${edge.e?'查关系':'查同段原文'}"><b>${esc(neighbor.n)}</b><small>${esc(stateText(neighbor))}</small><i>${esc(edge.e?D.relations[edge.e[0]][2]:`同段 ${edge.h.length} 次`)}</i></button>`;
  };
  const focus = focusEdge && (graphEdges.find(e=>e.i===focusEdge.i) || confirmed.find(e=>e.i===focusEdge.i) || common.find(e=>e.i===focusEdge.i));
  const subtitle = focus ? edgeInsight(focus) : shown.length ? '<p class="notice">点连接人物查看关系或同段原文。右栏可展开更多关联。</p>' : '<p class="notice">这个视图下暂无连线，可切换关系类型或查看原文出处。</p>';
  const period = p.b || (p.y.length ? `见载于${range(p.y)}` : '暂无篇次');
  $('#view').innerHTML = `<div class="pad"><div class="chart-intro"><div><h2>${esc(p.n)}周围的人</h2><p class="sub">${esc(stateText(p))} · ${esc(period)}</p></div></div><div class="modes">${[['mixed','关系与同段'],['known','有出处的关系'],['common','原文同段']].map(([k,n])=>`<button class="pill" data-mode="${k}" aria-pressed="${mode===k}">${n}</button>`).join('')}</div></div><div class="graph" id="net"><canvas aria-hidden="true"></canvas>${pos.map(node).join('')}<div class="node center" style="left:50%;top:50%"><b>${esc(p.n)}</b><small>${esc(stateText(p))}</small></div></div><div class="legend"><span><i></i>有出处的关系</span><span><i class="dash"></i>同段出现</span></div>${subtitle}`;
  requestAnimationFrame(()=>paint(pos));
}

function paint(pos) {
  const canvas = $('#net canvas');
  if (!canvas) return;
  const {width,height}=canvas.getBoundingClientRect();
  const scale=Math.min(devicePixelRatio||1,2);
  canvas.width=Math.round(width*scale);canvas.height=Math.round(height*scale);
  const c=canvas.getContext('2d');
  c.scale(scale,scale);
  for (const p of pos) {
    const x=width*p.x/100,y=height*p.y/100,mid=width*(p.x<50?.32:.68);
    c.beginPath();c.moveTo(width/2,height/2);c.bezierCurveTo(mid,height/2,mid,y,x,y);
    c.lineWidth=focusEdge?.i===p.i?2.5:1.5;
    c.strokeStyle=focusEdge?.i===p.i?'#a34e34':p.e?'#789181':'#a0a899';
    c.setLineDash(p.e?[]:[4,4]);c.stroke();
  }
}

function edgeInsight(edge) {
  const person = D.people[edge.i];
  const go = `<button class="chip" data-person="${edge.i}">查看${esc(person.n)} →</button>`;
  if (edge.e) {
    return `<div class="insight">${edge.e.map(i=>{
      const r=D.relations[i];
      return `<div><b>${esc(relationText(r))}</b><span>${esc(r[4])}</span>${r[5]!==null?` · ${sourceLink(r[5],'原文')}`:''}</div>`;
    }).join('')}<div class="examples">${go}</div></div>`;
  }
  return `<div class="insight"><b>同段出现 ${edge.h.length} 次</b>${go}${edge.h.slice(0,4).map(part=>excerpt(part,selected,edge.i)).join('')}</div>`;
}

function highlight(text, labels) {
  const words = labels.filter(Boolean).sort((a,b)=>b.length-a.length);
  if (!words.length) return esc(text);
  const pattern=new RegExp('('+words.map(w=>w.replace(/[.*+?^$\{\}()|[\]\\]/g,'\\$&')).join('|')+')','g');
  return text.split(pattern).map((word,i)=>i%2?`<mark>${esc(word)}</mark>`:esc(word)).join('');
}

function excerpt(part,id,other=null) {
  const [y,section,text] = D.paragraphs[part];
  const a = D.people[id].h.find(h=>h[0]===part)?.[1];
  const b = other===null?'':D.people[other].h.find(h=>h[0]===part)?.[1];
  let first=a?text.indexOf(a):-1;
  const second=b?text.indexOf(b):-1;
  if (first<0 || (second>=0 && second<first)) first=second;
  const start=Math.max(0,first-37);
  const end=Math.min(text.length,Math.max(start+105,second+20));
  const phrase = `${start?'…':''}${text.slice(start,Math.min(end,start+190))}${end<text.length||end>start+190?'…':''}`;
  return `<div class="ref">${sourceLink(y,`${caption(y)} · ${section}`)}<p class="quote">${highlight(phrase,[a,b])}</p></div>`;
}

function renderDetail({confirmed,common}) {
  const p = D.people[selected];
  const entries = [...confirmed,...common.filter(e=>!e.e)];
  const covered = new Set(p.h.map(([part])=>D.paragraphs[part][0]));
  const pending = p.y.filter(y=>!covered.has(y));
  const refs = [...p.h.map(([part])=>({part,y:D.paragraphs[part][0]})), ...pending.map(y=>({y}))].sort((a,b)=>a.y-b.y);
  $('#detail').innerHTML = `<section class="person pad"><div class="state">${esc(stateText(p))}</div><h2>${esc(p.n)}</h2>${p.k?`<span class="label">${activeFlags[p.k]}</span>`:''}${p.r?`<p class="role">${esc(p.r)}</p>`:''}${p.a.length?`<p class="aka">别名 ${esc(p.a.join('、'))}</p>`:''}${p.b?`<p class="aka"><strong>历史年代</strong> ${esc(p.b)}</p>`:''}</section>
    <section class="pad"><div class="sectionhead"><h3>书中见载</h3><span class="sub">${p.y.length} 年次</span></div><p class="ranges">${esc(range(p.y))}</p>${p.y.length?`<p class="sub">${esc(D.years[p.y[0]][0])}${p.y.length>1?' 至 '+esc(D.years[p.y.at(-1)][0]):''}。篇次含追叙。</p>`:'<p class="sub">参看关系所附的出处。</p>'}</section>
    <section class="pad"><div class="sectionhead"><h3>相关人物</h3><span class="sub">${entries.length} 位</span></div><div class="rel-list">${entries.slice(0,relLimit).map(e=>`<button class="rel-item" data-edge="${e.i}"><span class="whom">${esc(D.people[e.i].n)}</span><span>${esc(e.e?D.relations[e.e[0]][2]:`同段 ${e.h.length} 次`)} ›</span></button>`).join('')||'<p class="quiet">暂无有出处的关联，可按原文篇次查看。</p>'}</div>${entries.length>relLimit?'<button class="action more" data-more="rel">展开更多关联</button>':''}</section>
    <section class="pad"><div class="sectionhead"><h3>原文定位</h3><span class="sub">${refs.length} 条</span></div><div class="refs">${refs.slice(0,refLimit).map(e=>e.part!==undefined?excerpt(e.part,selected):`<div class="ref">${sourceLink(e.y)} <span class="sub">索引线索</span></div>`).join('')||'<p class="quiet">暂无原文定位。</p>'}</div>${refs.length>refLimit?'<button class="action more" data-more="ref">展开更多出处</button>':''}</section>`;
}

function drawTime() {
  const p=D.people[selected];
  const available=timeReign===null?D.years.map((_,i)=>i):D.years.map((_,i)=>i).filter(y=>D.years[y][2]===timeReign);
  const included = new Set(timeYear===null?available:[timeYear]);
  const focusYears = new Set(p.y);
  const pool=popular.filter(i=>D.people[i].y.some(y=>included.has(y) && (!sameYear || focusYears.has(y))));
  const poolSet = new Set(pool);
  const nearby=related(selected);
  const others=[...new Set([selected,...nearby.confirmed.map(e=>e.i),...nearby.common.map(e=>e.i),...pool])].filter(i=>i===selected||poolSet.has(i)).slice(0,34);
  const yearsFor=h=>D.people[h].y.filter(y=>available.includes(y));
  const position=y=>available.length===1?50:100*(y-available[0])/(available.length-1);
  $('#view').innerHTML = `<div class="pad"><h2>鲁公纪年</h2><p class="sub">选鲁公与年次，对照各人在书中出现的年份。</p><div class="year-grid">${D.reigns.map((r,i)=>`<button class="year-cell ${i===timeReign?'active':''}" data-period="${i}" aria-pressed="${i===timeReign}">${r[1]}<small>${yearText(r[2])}</small></button>`).join('')}</div><div class="examples"><button class="chip" data-period="all">全书</button><select class="chip" id="time-year" aria-label="选择纪年"><option value="">${timeReign===null?'选择任一年次':'全部年次'}</option>${available.map(y=>`<option value="${y}" ${y===timeYear?'selected':''}>${caption(y)}</option>`).join('')}</select><button class="pill" data-same="true" aria-pressed="${sameYear}">同年记载</button>${timeYear!==null?sourceLink(timeYear,'该年原文'):''}</div><div class="time-labels"><span>${yearText(available[0])}</span><span>${yearText(available.at(-1))}</span></div><div class="table-scroll">${others.map(i=>`<button class="time-row" data-person="${i}" title="${esc(D.people[i].b || range(D.people[i].y))}"><span><b>${esc(D.people[i].n)}</b> <small class="sub">${esc(stateText(D.people[i]))}</small></span><span class="year-track" aria-label="${esc(yearsFor(i).map(yearText).join('、')||'该时段无见载')}">${yearsFor(i).map(y=>`<i class="year-dot ${i===selected||y===timeYear?'focus':''}" style="left:${position(y)}%"></i>`).join('')}</span></button>`).join('')}</div><p class="quiet">${sameYear?`与${esc(p.n)}有相同的见载年次共 ${Math.max(0,pool.length-Number(poolSet.has(selected)))} 条。`:`这个范围共 ${pool.length} 条索引。`}时间轴列出 ${others.length} 条，每个点代表一处书中纪年。</p></div>`;
}

function drawCountries() {
  const pool=country==='?'?popular.filter(i=>!D.people[i].s):country?popular.filter(i=>D.people[i].s.split('/').includes(country)):[];
  $('#view').innerHTML = `<div class="pad"><h2>按国别浏览</h2><p class="sub">选择一国，查看相关人物及其见载年代。</p><div class="countries">${[...stateNames,'?'].map(s=>`<button class="country ${country===s?'active':''}" data-country="${esc(s)}" aria-pressed="${country===s}">${esc(s==='?'?'待考':s)}<small>${(s==='?'?D.people.filter(p=>!p.s).length:toList.get(s).length)} 条</small></button>`).join('')}</div>${country?`<div class="table-scroll scope-items">${pool.slice(0,80).map(i=>personRow(i)).join('')}</div>${pool.length>80?'<p class="quiet">这里显示前 80 条。左栏已按此国筛选，可继续展开。</p>':''}`:''}</div>`;
}

function choose(id, jump=false) {
  selected=id;focusEdge=null;relLimit=7;refLimit=4;
  if (jump) tab='graph';
  renderSearch();render();
  if (jump && matchMedia('(max-width: 620px)').matches) $('#chart').scrollIntoView({block:'start'});
}

function filter(reset=true) {
  listLimit=55;renderSearch();
  if (reset) $('#results').scrollTop=0;
}

$('#search').addEventListener('input',()=>filter());
$('#search').addEventListener('keydown',event=>{
  if (event.key==='Enter' && previousMatch.length) choose(previousMatch[0],true);
});
$('#state').addEventListener('change',()=>filter());
$('#reign').addEventListener('change',()=>filter());
$('#about').addEventListener('click',()=>$('#sources').showModal());
$('#view').addEventListener('change',event=>{
  if (event.target.id!=='time-year') return;
  timeYear=event.target.value===''?null:Number(event.target.value);
  drawTime();
});
document.addEventListener('click',event=>{
  const button=event.target.closest('button');
  if (!button) return;
  const data=button.dataset;
  if (data.tab) { tab=data.tab;render(); }
  if (data.person!==undefined) choose(Number(data.person),true);
  if (data.query) {
    $('#search').value=data.query;$('#state').value='';$('#reign').value='';filter();
    if (previousMatch.length) choose(previousMatch[0],true);
  }
  if (data.mode) { mode=data.mode;focusEdge=null;render(); }
  if (data.edge!==undefined) {
    focusEdge={i:Number(data.edge)};
    if (tab!=='graph' || button.classList.contains('rel-item')) mode='mixed';
    tab='graph';render();
    $('#view .insight')?.scrollIntoView({block:'nearest'});
  }
  if (data.more==='list') {listLimit+=65;const y=$('#results').scrollTop;renderSearch();$('#results').scrollTop=y;}
  if (data.more==='rel') {relLimit+=18;renderDetail(related(selected));}
  if (data.more==='ref') {refLimit+=15;renderDetail(related(selected));}
  if (data.period) {
    timeReign=data.period==='all'?null:Number(data.period);timeYear=null;
    $('#reign').value=timeReign===null?'':String(timeReign);filter();drawTime();
  }
  if (data.same) {sameYear=!sameYear;drawTime();}
  if (data.country) {country=data.country;$('#state').value=country;filter();drawCountries();}
});
let resizeTimer;
window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{if(tab==='graph')drawGraph(related(selected));},70);});
renderSearch();render();

if (location.hash === '#sources') document.querySelector('#sources').showModal();
