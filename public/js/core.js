/* Core: helpers, subjects, private storage, Markdown, PDF export */
const $=(s,r=document)=>r.querySelector(s);
function h(tag,attrs,...kids){const e=document.createElement(tag);for(const[k,v]of Object.entries(attrs||{})){if(v==null||v===false)continue;
 if(k.startsWith('on'))e.addEventListener(k.slice(2),v);else if(k==='class')e.className=v;else if(k==='html')e.innerHTML=v;else if(k in e&&typeof v!=='string')e[k]=v;else e.setAttribute(k,v===true?'':v)}
 for(const c of kids.flat(9))if(c!=null&&c!==false)e.append(c.nodeType?c:String(c));return e}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const newId=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const day=t=>new Date(t).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'});
const mb=b=>b>1048576?(b/1048576).toFixed(1)+' MB':Math.max(1,Math.round(b/1024))+' KB';
const shuffle=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a};

const ICON={user:'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c1-5 4-7 8-7s7 2 8 7',grid:'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',mark:'M6 3h12v18l-6-5-6 5z',list:'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',find:'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zm5 12 5 5',cam:'M4 8h3l2-3h6l2 3h3v11H4zM12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z',pen:'M4 20h6M14 4l6 6-9 9H6v-5z',full:'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',text:'M5 6V4h14v2M12 4v16M9 20h6',fire:'M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4 3-6 1 1 2 2 2 3 1-2 1-5 1-8z',help:'M9 9a3 3 0 1 1 4 3c-1 .5-1 1-1 2M12 18h.01M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z',gear:'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',book:'M4 5a2 2 0 0 1 2-2h13v15H6a2 2 0 0 0-2 2V5zm0 15a2 2 0 0 0 2 2h13',ask:'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zm5 12 5 5',exam:'M6 3h9l4 4v14H6zM9 11h7M9 15h7M9 7h3',rehab:'M3 18h5v-5h5V8h5V3h3',visual:'M4 4h16v16H4zM4 15l5-5 5 5 3-3 3 3',video:'M4 5h16v14H4zM10 9l5 3-5 3z',quiz:'M4 12l5 5L20 6',revise:'M4 7h12v13H4zM8 7V4h12v13h-4',note:'M5 3h14v18H5zM9 8h6M9 12h6',chart:'M4 20V10M10 20V4M16 20v-7M21 20H3',home:'M4 11l8-7 8 7v9h-5v-6H9v6H4z',play:'M7 4l13 8-13 8z',pause:'M8 5v14M16 5v14',stop:'M6 6h12v12H6z',replay:'M4 12a8 8 0 1 0 3-6M4 4v5h5',mic:'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3',send:'M4 12l16-8-6 16-3-6z',x:'M6 6l12 12M18 6L6 18',copy:'M9 9h11v11H9zM5 15H4V4h11v1',save:'M6 3h12v18l-6-5-6 5z',down:'M12 3v12M7 11l5 5 5-5M4 21h16',trash:'M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14',edit:'M4 20l1-5L16 4l4 4L9 19z',up:'M12 16V4M7 9l5-5 5 5M4 20h16',lang:'M3 6h10M8 3v3M5 6c1 4 4 7 7 8M11 6c-1 4-4 7-8 9M12 21l4-10 4 10M14 17h5',more:'M5 12h.01M12 12h.01M19 12h.01',left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7',swap:'M4 8h14l-4-4M20 16H6l4 4',teach:'M2 9l10-5 10 5-10 5zM6 11v5c3 3 9 3 12 0v-5'};
const ic=n=>{const s=document.createElementNS('http://www.w3.org/2000/svg','svg');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('class','ic');s.setAttribute('aria-hidden','true');const p=document.createElementNS(s.namespaceURI,'path');p.setAttribute('d',ICON[n]);s.append(p);return s};
const btn=(label,fn,cls='',icon)=>h('button',{type:'button',class:'btn '+cls,onclick:fn},icon&&ic(icon),label);
const iconBtn=(label,fn,icon,cls='')=>h('button',{type:'button',class:'ib '+cls,'aria-label':label,title:label,onclick:fn},ic(icon));
function toast(msg,bad){const t=h('div',{class:'toast'+(bad?' bad':''),role:'status'},msg);const T=$('#toasts');while(T.children.length>2)T.firstChild.remove();T.append(t);/* stay above open sheets */if(T.showPopover){try{T.matches(':popover-open')&&T.hidePopover();T.showPopover()}catch{}}setTimeout(()=>t.remove(),bad?8000:3800)}
function dialog(title,build){return new Promise(res=>{const d=h('dialog',{class:'dlg',onclick:e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientY<r.top||e.clientY>r.bottom||e.clientX<r.left||e.clientX>r.right)close(null)}}});const close=v=>{if(!d.isConnected)return;const pl=$('#player');if(d.contains(pl))document.body.append(pl);d.close();d.remove();Voice.draw();res(v)};d.append(h('h2',{},title),...[build(close)].flat());d.addEventListener('cancel',e=>{e.preventDefault();close(null)});document.body.append(d);d.showModal()})}
const confirmBox=(title,text,yes='Delete')=>dialog(title,c=>[h('p',{},text),h('div',{class:'row end'},btn('Cancel',()=>c(false)),btn(yes,()=>c(true),'danger'))]);
const askText=(title,val='',label='Name')=>dialog(title,c=>{const i=h('input',{id:'dlg-in',value:val,'aria-label':label});return h('form',{onsubmit:e=>{e.preventDefault();c(i.value.trim()||null)}},i,h('div',{class:'row end'},btn('Cancel',()=>c(null)),h('button',{class:'btn pri'},'Save')))});
const thinking=t=>h('div',{class:'thinking',role:'status'},h('i'),h('span',{},t));

const SUBJECTS=[
{id:'ortho',name:'Orthopaedics',line:'Bones, joints, special tests',topics:['Orthopaedic conditions','Fractures and dislocations','Joint disorders','Muscle and ligament injuries','Bone disorders','Orthopaedic assessment','Special tests','Physiotherapy protocols','Orthopaedic rehabilitation','Therapeutic exercises'],ex:'Explain ACL injury in detail'},
{id:'neuro',name:'Neurology',line:'Stroke, reflexes, motor control',topics:['Stroke','Spinal cord injuries',"Parkinson's disease",'Cerebral palsy','Multiple sclerosis','Neurological assessment','Reflexes and muscle tone','Motor and sensory examination','Neurophysiotherapy','Neurological rehabilitation'],ex:'Write a 20-mark answer on stroke'},
{id:'cardio',name:'Cardiorespiratory',line:'Heart, lungs, ECG, breathing',topics:['Cardiac conditions','Respiratory conditions','Heart and lung anatomy and physiology','ECG basics','Pulmonary rehabilitation','Cardiac rehabilitation','Breathing exercises','Exercise tolerance testing','Cardiopulmonary assessment','Physiotherapy management'],ex:'Describe the phases of cardiac rehabilitation'},
{id:'surgery',name:'Surgery',line:'Pre-op, post-op, wounds, ICU',topics:['General surgery','Preoperative care','Postoperative care','Surgical procedures','Wound healing','Post-surgical complications','Post-surgical physiotherapy','ICU physiotherapy','Surgical rehabilitation'],ex:'Explain the stages of wound healing'},
{id:'biostat',name:'Biostatistics',line:'Data, p-values, study design',topics:['Introduction to biostatistics','Types of data','Descriptive statistics','Mean, median and mode','Standard deviation and variance','Probability','Sampling methods and techniques','Hypothesis testing','Normal distribution','Correlation and regression','Research methodology','Sensitivity and specificity','P-value and confidence intervals','Statistical tests in medical research','Interpretation of research results','Data collection and presentation','Graphs, charts and tables','Parametric and non-parametric tests'],ex:'Explain the sampling methods in biostatistics'},
{id:'rehab',name:'Rehabilitation',line:'Strength, balance, function, ADLs',topics:['Rehabilitation principles','Functional rehabilitation','Sports rehabilitation','Geriatric rehabilitation','Exercise therapy','Strength training','Balance training','Functional assessment','Activities of daily living (ADLs)','Rehabilitation planning and progression'],ex:'Explain the physiotherapy management of frozen shoulder'}];
const SUB=Object.fromEntries(SUBJECTS.map(s=>[s.id,s]));
const LANGS={en:'English',gu:'ગુજરાતી (Gujarati)',hi:'हिन्दी (Hindi)'},LNAME={en:'English',gu:'Gujarati',hi:'Hindi'};

const bus=new EventTarget(),emit=n=>bus.dispatchEvent(new Event(n));
const use=async n=>{try{return window.claude?.use?await window.claude.use(n):null}catch{return null}};

/* Everything lives under data/users/<me>/ : private to the signed-in student */
const LISTS=['books','notes','chats','prog','decks','visuals','videos','plans','prefs','pend','sess','words'];
const Store={db:null,base:null,state:'loading',chain:Promise.resolve(),data:Object.fromEntries(LISTS.map(l=>[l,[]])),
 async init(){const [db,user]=await Promise.all([use('db'),use('user')]);const uid=user?await user.id().catch(()=>null):null;
  /* visitors from a shared link may look and study but not save: keep their work on their screen only */
  const may=user?.can?await user.can('data.write').catch(()=>null):null;if(!db||!uid||may===false){this.state='memory';return}
  this.db=db;this.base=`data/users/${uid}/l/`;
  const slow=setTimeout(()=>{if(this.state==='loading')toast('Your saved work is taking a while to load. It will appear when the connection recovers.',true)},10000);
  try{await Promise.all(LISTS.map(async l=>{let q=this.coll(l);if(l==='chats')q=q.orderBy('updated','desc').limit(80);const s=await q.get();this.data[l]=s.docs.map(d=>({...structuredClone(d.data()),id:d.id}))}));this.state='ok'}
  catch(e){this.state='error';this.err=e?.code}
  clearTimeout(slow)},
 coll(l){return this.db.collection(this.base+l)},
 q(job){const p=this.chain.then(job);this.chain=p.catch(()=>{});return p},
 list(l,sub){return this.data[l].filter(x=>!sub||x.subject===sub)},
 async put(l,item){if(this.state==='loading'||this.state==='error'){toast('Not saved: your library could not be reached. Reload the page and try again.',true);throw{code:'offline'}}
  item.id||=newId();const a=this.data[l],i=a.findIndex(x=>x.id===item.id);i<0?a.push(item):a[i]=item;
  if(this.db){const{id,...body}=JSON.parse(JSON.stringify(item));await this.q(()=>this.write(l,id,body))}emit('data');return item},
 async write(l,id,body){if(!this.db)return;const ref=this.coll(l).doc(id);try{await ref.set(body);this.wrote=true}catch(e){if(e?.code==='invalid_argument'&&!this.wrote&&JSON.stringify(body).length<2e5){this.db=null;this.state='memory';emit('guest');return}if(e?.code==='unavailable'||e?.code==='resource_exhausted'){await new Promise(r=>setTimeout(r,1500+Math.random()*1500));return ref.set(body)}
  toast(e?.code==='quota_exceeded'?'Storage is full. Delete an old book or some notes, then try again.':'That could not be saved.',true);throw e}},
 async del(l,id){if(this.db)await this.q(()=>this.coll(l).doc(id).delete());this.data[l]=this.data[l].filter(x=>x.id!==id);emit('data')},
 pref(k,d=undefined){return this.data.prefs[0]?.[k]??d},
 setPref(k,v){const p=this.data.prefs[0]||{id:'me'};p[k]=v;return this.put('prefs',p).catch(()=>{})}};

const dayKey=(d=new Date())=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
/* Heavy libraries load only when first needed, so the app opens fast on a phone */
const LIBS={};const lib=f=>LIBS[f]||=new Promise((ok,no)=>{const s=document.createElement('script');s.src=url('vendor/'+f);s.onload=ok;s.onerror=()=>{delete LIBS[f];s.remove();no(new Error('Part of the app could not be downloaded. Check your internet connection and try again.'))};document.head.append(s)});
const url=p=>new URL(p,document.baseURI).href;
const phone=()=>innerWidth<1000;
/* Progress: one record per subject */
const Prog={get(s){return Store.data.prog.find(x=>x.id===s)||{id:s,n:0,ok:0,topics:{},tests:[],studied:[],days:{}}},
 async update(s,fn){const p=this.get(s);fn(p);await Store.put('prog',p).catch(()=>{})},
 touch(p,n=0){const d=p.days||={},k=dayKey();d[k]=(d[k]||0)+n;const ks=Object.keys(d).sort();for(const x of ks.slice(0,-150))delete d[x]},
 today(){const k=dayKey();return Store.data.prog.reduce((a,p)=>a+(p.days?.[k]||0),0)},
 streak(){const all=new Set(Store.data.prog.flatMap(p=>Object.keys(p.days||{})));let n=0,t=new Date();if(!all.has(dayKey(t)))t.setDate(t.getDate()-1);while(all.has(dayKey(t))){n++;t.setDate(t.getDate()-1)}return n},
 studied(s,topic){if(!topic)return;return this.update(s,p=>{this.touch(p);p.studied=[{t:topic.slice(0,90),at:Date.now()},...p.studied.filter(x=>x.t.toLowerCase()!==topic.toLowerCase())].slice(0,40)})},
 answers(s,list){return this.update(s,p=>{this.touch(p,list.length);for(const a of list){p.n++;p.ok+=a.ok;const k=(a.topic||'General').slice(0,80);const t=p.topics[k]||={n:0,ok:0};t.n++;t.ok+=a.ok}
  const ks=Object.keys(p.topics);if(ks.length>250)for(const k of ks.slice(0,ks.length-250))delete p.topics[k]})},
 test(s,t){return this.update(s,p=>{p.tests=[{...t,at:Date.now()},...p.tests].slice(0,200)})},
 weak(s){return Object.entries(this.get(s).topics).filter(([,t])=>t.n>=2&&t.ok/t.n<.6).sort((a,b)=>a[1].ok/a[1].n-b[1].ok/b[1].n).map(([k,t])=>({topic:k,pct:Math.round(100*t.ok/t.n),n:t.n}))}};

/* Markdown: parsed to blocks, then used for screen, voice and PDF */
function parseMd(src){const L=String(src||'').replace(/\r/g,'').split('\n'),out=[];let i=0,cur=out,ai=null;
 const isT=s=>/^\s*\|.*\|\s*$/.test(s||''),cells=s=>s.trim().replace(/^\||\|$/g,'').split(/(?<!\\)\|/).map(c=>c.trim());
 while(i<L.length){const s=L[i];let m;
  if(/^\s*:::\s*ai\b/i.test(s)){if(!ai){ai={t:'ai',b:[]};out.push(ai);cur=ai.b}i++;continue}
  if(/^\s*:::\s*$/.test(s)){ai=null;cur=out;i++;continue}
  if(!s.trim()){i++;continue}
  if(/^\s*```/.test(s)){const b=[];i++;while(i<L.length&&!/^\s*```/.test(L[i]))b.push(L[i++]);i++;cur.push({t:'pre',x:b.join('\n')});continue}
  if(m=s.match(/^\s*(#{1,6})\s+(.*)/)){cur.push({t:'h',l:m[1].length,x:m[2].replace(/#+\s*$/,'')});i++;continue}
  if(/^\s*([-*_])(\s*\1){2,}\s*$/.test(s)){i++;continue}
  if(isT(s)&&/^\s*\|?[\s:|-]+\|?\s*$/.test(L[i+1]||'')&&/-/.test(L[i+1])){const r=[cells(s)];i+=2;while(isT(L[i]))r.push(cells(L[i++]));cur.push({t:'table',r});continue}
  if(m=s.match(/^(\s*)([-*•]|\d+[.)])\s+(.*)/)){const it={t:'li',d:Math.min(3,Math.floor(m[1].replace(/\t/g,'  ').length/2)),n:/\d/.test(m[2])?m[2].replace(/\D/g,''):null,x:m[3]};i++;while(L[i]?.trim()&&/^\s{2,}\S/.test(L[i])&&!/^\s*([-*•]|\d+[.)])\s/.test(L[i])&&!/^\s*(:::|\|)/.test(L[i]))it.x+=' '+L[i++].trim();cur.push(it);continue}
  if(m=s.match(/^\s*>\s?(.*)/)){const b=[m[1]];i++;while(m=(L[i]||'').match(/^\s*>\s?(.*)/)){b.push(m[1]);i++}cur.push({t:'q',x:b.join(' ')});continue}
  const b=[s.trim()];i++;while(L[i]?.trim()&&!/^\s*(#{1,6}\s|[-*•]\s|\d+[.)]\s|>|```|:::|\|)/.test(L[i]))b.push(L[i++].trim());cur.push({t:'p',x:b.join(' ')})}
 return out}
const CITE=/\s*\[(S\d+(?:\s*[,;]\s*S\d+)*)\]/g;
const plain=x=>x.replace(CITE,'').replace(/\*\*|__|`/g,'').replace(/(^|\s)[*_](\S[^*_]*\S|\S)[*_]/g,'$1$2').replace(/\[([^\]]+)\]\([^)]*\)/g,'$1').replace(/<br\s*\/?>/gi,' ');
function inline(x,src){let s=esc(x).replace(/&lt;br\s*\/?&gt;/gi,'<br>').replace(/`([^`]+)`/g,'<code>$1</code>').replace(/\*\*(.+?)\*\*/g,'<b>$1</b>').replace(/(^|[\s(])[*_]([^*_\s][^*_]*)[*_]/g,'$1<i>$2</i>').replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g,'<a href="$2" target="_blank" rel="noopener">$1</a>');
 return s.replace(CITE,(m,g)=>g.split(/[,;]/).map(k=>{const o=(src||[]).find(q=>'S'+q.n===k.trim());return o?` <button type="button" class="cite" data-book="${esc(o.book)}" data-p="${+o.p}" title="${esc(o.name+', '+pageName(o))}">${esc(shortName(o.name))}, ${esc(pageName(o))}</button>`:''}).join(''))}
const shortName=n=>n.length>22?n.slice(0,20).trim()+'…':n;
const pageName=o=>'p. '+o.p+(o.label&&o.label!==String(o.p)?` (printed ${o.label})`:'');
function blocksHtml(bl,src){let out='',open=[];const close=d=>{while(open.length>d)out+=`</li></${open.pop()}>`};
 for(const b of bl){if(b.t!=='li')close(0);
  if(b.t==='h'){const l=clamp(b.l+1,2,5);out+=`<h${l}>${inline(b.x,src)}</h${l}>`}
  else if(b.t==='p')out+=`<p>${inline(b.x,src)}</p>`;else if(b.t==='q')out+=`<blockquote>${inline(b.x,src)}</blockquote>`;
  else if(b.t==='pre')out+=`<pre>${esc(b.x)}</pre>`;
  else if(b.t==='table')out+=`<div class="scroll"><table><thead><tr>${b.r[0].map(c=>`<th>${inline(c,src)}</th>`).join('')}</tr></thead><tbody>${b.r.slice(1).map(r=>`<tr>${r.map(c=>`<td>${inline(c,src)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  else if(b.t==='ai')out+=`<section class="aiblock"><span class="tag">AI explanation, not from your books</span>${blocksHtml(b.b,src)}</section>`;
  else{const k=b.n?'ol':'ul',d=Math.min(b.d,open.length);if(open.length>d+1)close(d+1);if(open.length===d+1&&open[d]!==k)close(d);
   if(open.length===d+1)out+='</li><li>';else{out+=`<${k}${b.n&&b.n!=='1'?` start="${b.n}"`:''}><li>`;open.push(k)}out+=inline(b.x,src)}}
 close(0);return out}
const mdHtml=(t,src)=>blocksHtml(parseMd(t),src);
function speechText(md){const o=[];const go=bl=>{for(const b of bl){if(b.t==='ai')go(b.b);else if(b.t==='table'){const hd=b.r[0].map(plain);for(const r of b.r.slice(1))o.push(r.map((c,i)=>(hd[i]?hd[i]+': ':'')+plain(c)).join('. ')+'.')}else if(b.t!=='pre'&&b.x){const x=plain(b.x).trim();if(x)o.push(/[.?!।:]$/.test(x)?x:x+'.')}}};go(parseMd(md));return o}
const langOf=t=>{const g=(t.match(/[\u0A80-\u0AFF]/g)||[]).length,d=(t.match(/[\u0900-\u097F]/g)||[]).length;return g>d&&g>3?'gu':d>3?'hi':'en'};

/* PDF export: drawn with the browser's own text shaping, so Gujarati and Hindi come out correctly */
async function exportPdf(title,md,sources=[],svgs=[]){const dl=await use('downloads');if(!dl){toast('Downloads are not available in this view. Open the app in a desktop browser while signed in to Claude.',true);return}
 const W=1240,H=1754,M=110,F='"Anek Latin","Anek Gujarati","Anek Devanagari",sans-serif';
 await Promise.all(['400','700'].map(w=>document.fonts.load(`${w} 26px ${F}`,title+md.slice(0,4000)).catch(()=>{})));
 const pages=[];let c,x,y;const add=()=>{c=document.createElement('canvas');c.width=W;c.height=H;x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,W,H);x.textBaseline='alphabetic';pages.push(c);y=M};add();
 const bottom=H-120,need=n=>{if(y+n>bottom)add()};
 const runs=t=>t.replace(CITE,(m,g)=>' ('+g.split(/[,;]/).map(k=>{const o=sources.find(q=>'S'+q.n===k.trim());return o?`${shortName(o.name)}, ${pageName(o)}`:''}).filter(Boolean).join('; ')+')').replace(/ \(\)/g,'').replace(/<br\s*\/?>/gi,' ').split(/(\*\*.+?\*\*)/).flatMap(p=>{const b=/^\*\*/.test(p);return plain(p).split(/\s+/).filter(Boolean).map(w=>({w,b}))});
 const wrap=(t,size,bold,width)=>{const lines=[[]];let w=0;for(const r of runs(t)){x.font=`${r.b||bold?700:400} ${size}px ${F}`;const rw=x.measureText(r.w).width,sp=size*.26;if(w+rw>width&&lines.at(-1).length){lines.push([]);w=0}lines.at(-1).push({...r,x:w});w+=rw+sp}return lines};
 const line=(l,px,size,bold,col)=>{for(const r of l){x.font=`${r.b||bold?700:400} ${size}px ${F}`;x.fillStyle=col;x.fillText(r.w,px+r.x,y)}};
 const text=(t,{size=25,bold=false,indent=0,col='#161a26',gap=12,mark}={})=>{const ls=wrap(t,size,bold,W-2*M-indent);ls.forEach((l,i)=>{need(size*1.5);y+=size*1.25;if(!i&&mark){x.font=`400 ${size}px ${F}`;x.fillStyle=col;x.fillText(mark,M+indent-34,y)}line(l,M+indent,size,bold,col);y+=size*.25});y+=gap};
 text(title,{size:42,bold:true,gap:26});
 const draw=(bl,ai)=>{for(const b of bl){if(b.t==='ai'){text('AI explanation, not from your books',{size:20,bold:true,col:'#0b6560',gap:4});draw(b.b,1);text('End of AI explanation',{size:18,col:'#0b6560',gap:16})}
  else if(b.t==='h'){y+=14;need(120);text(b.x,{size:b.l<=1?36:b.l===2?32:28,bold:true,col:'#1d3fae',gap:8})}
  else if(b.t==='li')text(b.x,{indent:40+b.d*36,mark:b.n?b.n+'.':'•',gap:6});
  else if(b.t==='table'){const n=b.r[0].length,cw=(W-2*M)/n,s=n>4?18:21;b.r.forEach((r,ri)=>{const cs=Array.from({length:n},(_,i)=>wrap(r[i]||'',s,!ri,cw-20));const rh=Math.max(...cs.map(a=>a.length))*s*1.45+16;need(Math.min(rh,bottom-M));const y0=y;if(!ri){x.fillStyle='#e9edfb';x.fillRect(M,y0,W-2*M,rh)}cs.forEach((ls,i)=>{y=y0+6;for(const l of ls){y+=s*1.25;line(l,M+i*cw+10,s,!ri,'#161a26');y+=s*.2}});y=y0+rh;x.strokeStyle='#b9c0d4';x.lineWidth=1.5;for(let i=0;i<n;i++)x.strokeRect(M+i*cw,y0,cw,rh)});y+=22}
  else text(b.x,{gap:14,indent:b.t==='q'?30:0})}};draw(parseMd(md));
 for(const s of svgs){const im=await svgImage(s.svg).catch(()=>null);if(!im)continue;const r=Math.min((W-2*M)/im.width,900/im.height),iw=im.width*r,ih=im.height*r;need(ih+70);x.drawImage(im,M+(W-2*M-iw)/2,y,iw,ih);y+=ih+10;text(s.title+' (AI-generated diagram)',{size:20})}
 if(sources.length){y+=10;text('Sources in your library',{size:26,bold:true});for(const o of sources)text(`${o.name}${o.chapter?', '+o.chapter:''}, ${pageName(o)}`,{size:21,gap:4})}
 try{await lib('pdf-lib.min.js')}catch(e){toast(e.message,true);return}const doc=await PDFLib.PDFDocument.create();doc.setTitle(title);
 for(const[i,p]of pages.entries()){const g=p.getContext('2d');g.font=`400 18px ${F}`;g.fillStyle='#5b6275';g.fillText('PhysioLearn AI. Study aid: check against your textbook and teachers.',M,H-60);g.fillText(`${i+1} / ${pages.length}`,W-M-50,H-60);
  const bytes=await new Promise(r=>p.toBlob(async b=>r(await b.arrayBuffer()),'image/jpeg',.86));doc.addPage([595.28,841.89]).drawImage(await doc.embedJpg(bytes),{x:0,y:0,width:595.28,height:841.89})}
 const data=new Blob([await doc.save()],{type:'application/pdf'});
 try{await dl.save({filename:(title.replace(/[^\p{L}\p{M}\p{N} _-]/gu,'').trim().slice(0,60)||'answer')+'.pdf',data});toast('PDF ready')}catch(e){if(!/cancel|declin|dismiss/i.test(e?.code||''))toast('The PDF could not be downloaded here.',true)}}
const svgImage=svg=>new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=no;i.src=svgUrl(svg)});
const svgUrl=s=>'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(s);
async function copyText(t){try{await navigator.clipboard.writeText(t);toast('Copied')}catch{toast('Copy was blocked by the browser.',true)}}
