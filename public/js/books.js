/* Library: PDF reading, OCR, storage and page-level search */
const openPdf=async data=>{await lib('pdf.min.js');pdfjsLib.GlobalWorkerOptions.workerSrc=url('vendor/pdf.worker.min.js');return pdfjsLib.getDocument({data,isEvalSupported:false}).promise};
const SHARD=15,MAXPART=23*1048576;
const STOP=new Set('a an the of and or in on to for is are was were be been with by from as at that this these those it its what which who how why when where explain describe write define discuss answer mark marks detail about give me my please tell show into than then can could should does do did not no i you we they their his her also such using use between'.split(' '));
const stem=w=>/^[a-z]{5,}$/.test(w)?w.replace(/ies$/,'y').replace(/(sses|shes|ches|xes)$/,m=>m.slice(0,-2)).replace(/([^su])s$/,'$1'):w;
const toks=t=>(t.toLowerCase().match(/[\p{L}\p{N}\p{M}]+/gu)||[]).filter(w=>w.length>1||/\d/.test(w)).map(stem);

const Books={text:new Map(),idx:new Map(),docs:new Map(),job:{},assets:null,
 async init(){this.assets=await use('assets')},
 of(s){return Store.list('books',s)},get(id){return Store.data.books.find(b=>b.id===id)},
 async pageText(page){const tc=await page.getTextContent({includeMarkedContent:false});const L=[];let cur=null;
  for(const it of tc.items){if(!('str'in it))continue;const hgt=Math.abs(it.height||it.transform[3])||10,X=it.transform[4],Y=it.transform[5];
   if(!cur||cur.br||Math.abs(Y-cur.y)>hgt*.7){if(cur?.s.trim())L.push(cur);cur={s:'',y:Y,end:X,h:0,br:false}}
   if(it.str){const gap=X-cur.end;if(cur.s&&gap>hgt*2.2)cur.s+=' | ';else if(cur.s&&gap>hgt*.18&&!/\s$/.test(cur.s)&&!/^\s/.test(it.str))cur.s+=' ';cur.s+=it.str;cur.end=X+(it.width||0);if(it.str.trim())cur.h=Math.max(cur.h,hgt)}
   if(it.hasEOL)cur.br=true}
  if(cur?.s.trim())L.push(cur);
  const hs=L.flatMap(l=>Array(Math.ceil(l.s.length/20)).fill(l.h)).sort((a,b)=>a-b),med=hs[hs.length>>1]||10;
  const big=[];const t=L.map(l=>{const s=l.s.replace(/\s+/g,' ').trim();if(l.h>med*1.22&&s.length<110&&/\p{L}{3}/u.test(s)){big.push({s,h:l.h/med});return '# '+s}return s}).join('\n').replace(/(\p{Ll})-\n(\p{Ll})/gu,'$1$2');
  return{t:t.slice(0,14000),big}},
 needsOcr(t){const c=t.replace(/\s/g,'');return c.length<40||(c.match(/[-�\u0000-\u001f]/g)||[]).length/c.length>.1},
 async add(file,{subject,kind,ocr,shared},old){
  const id=old?.id||newId(),J=this.job[id]={id,subject,name:file.name,msg:'Opening',pct:0};emit('job');const halt=()=>{if(J.stop)throw new Error('Upload cancelled.')};
  const say=(m,p)=>{halt();J.msg=m;J.pct=p;emit('job')};const fresh=[];let key=id+'-'+newId().slice(-5);const pend={id:'p'+key,key,subject,name:file.name,pages:0,assets:fresh,at:Date.now()};
  try{if(Store.state==='error'||Store.state==='loading')throw new Error('Your library could not be reached, so this was not saved. Reload and try again.');const buf=await file.arrayBuffer();let doc;
   try{doc=await openPdf(new Uint8Array(buf.slice(0)))}catch(e){if(/could not be downloaded/.test(e?.message))throw e;throw new Error(e?.name==='PasswordException'?'This PDF is password protected. Remove the password, then upload it again.':'This file could not be opened as a PDF.')}
   const n=doc.numPages,pages=[],todo=[],heads=[];let labels=null;try{labels=await doc.getPageLabels()}catch{}
   for(let p=1;p<=n;p++){const pg=await doc.getPage(p);const{t,big}=await this.pageText(pg);pg.cleanup();
    if(this.needsOcr(t)){todo.push(p);pages.push({p,t:''})}else pages.push({p,t});
    for(const b of big)if(b.h>1.45||/^(chapter|unit|section|part)\b/i.test(b.s))heads.push({title:b.s.slice(0,90),p,h:b.h});
    if(p%4===0||p===n)say(`Reading page ${p} of ${n}`,p/n*70)}
   const chapters=await this.outline(doc)||this.guess(heads,n);doc.destroy();pend.pages=n;await Store.put('pend',pend);this.mine.add(pend.id);
   let parts=[],stored=true;
   if(shared)parts=[{a:shared,from:1,to:n}];else if(!this.assets)stored=false;else{say('Saving the original PDF',72);parts=await this.upload(buf,n,(m,p)=>say(m,72+p*18),fresh).catch(e=>{if(J.stop)throw e;stored=false;J.warn=e.message;return[]})}
   say('Saving the searchable text',91);const shards=Math.ceil(n/SHARD);
   
   for(let i=0;i<shards;i++){await this.saveShard(key,i,pages);say('Saving the searchable text',91+9*(i+1)/shards)}
   const b={...(old||{}),id,key,subject,kind,ocr:ocr||'eng',name:old?old.name:file.name.replace(/\.pdf$/i,''),file:file.name,pages:n,size:file.size,parts,stored,chapters,labels:labels&&labels.some((l,i)=>l!==String(i+1))&&labels.length<=3000?labels:null,todo,ocrd:0,at:Date.now(),opened:null,last:1,marks:[],hl:[]};halt();
   await Store.put('books',b);this.text.set(id,pages);this.idx.delete(id);
   if(old)await this.wipe(old,true);
   toast(stored?`${b.name} is ready`:`${b.name}: text saved and searchable, but the original could not be stored. ${J.warn||''}`,!stored);
   delete this.job[id];await Store.del('pend',pend.id).catch(()=>{});emit('data');if(todo.length)this.runOcr(id);return b
  }catch(e){delete this.job[id];for(const a of fresh)this.assets?.delete(a).catch(()=>{});if(pend.pages){this.dropText(key,pend.pages);Store.del('pend',pend.id).catch(()=>{})}toast(`${file.name}: ${e?.message||'upload failed'}`,true);emit('job')}},
 async upload(buf,n,say,fresh){const put=async bytes=>{const b=new Blob([bytes],{type:'application/pdf'});for(let t=0;;t++){try{const r=await this.assets.upload(b);fresh.push(r.id);const p=Store.data.pend.find(x=>x.assets===fresh);if(p)await Store.put('pend',p);return r.id}catch(e){if(t>1||!['store_unavailable','upstream_error'].includes(e?.code))throw e;say('Connection dropped, trying again',0);await new Promise(r=>setTimeout(r,2500*(t+1)))}}};
  if(buf.byteLength<=MAXPART)return[{a:await put(buf),from:1,to:n}];
  let src;await lib('pdf-lib.min.js');try{src=await PDFLib.PDFDocument.load(buf,{updateMetadata:false})}catch{throw new Error('It is over 30 MB and this PDF cannot be split.')}
  const out=[];let from=1,step=Math.max(1,Math.floor(MAXPART*.8/buf.byteLength*n));
  while(from<=n){const to=Math.min(n,from+step-1);say(`Saving original, pages ${from} to ${to} of ${n}`,from/n);const d=await PDFLib.PDFDocument.create();(await d.copyPages(src,Array.from({length:to-from+1},(_,i)=>from-1+i))).forEach(p=>d.addPage(p));const bytes=await d.save();
   if(bytes.length>MAXPART){if(step===1)throw new Error('A single page is larger than 23 MB.');step=Math.max(1,step>>1);continue}
   out.push({a:await put(bytes),from,to});from=to+1}
  return out},
 async outline(doc){try{const o=await doc.getOutline();if(!o?.length)return null;const out=[];for(const it of o.slice(0,150)){let d=it.dest;if(typeof d==='string')d=await doc.getDestination(d);if(!d)continue;const r=d[0];const p=typeof r==='number'?r+1:await doc.getPageIndex(r)+1;out.push({title:it.title.replace(/\s+/g,' ').trim().slice(0,90),p})}return out.length>1?out:null}catch{return null}},
 guess(hs,n){const ch=hs.filter(x=>/^(chapter|unit)\b/i.test(x.s||x.title));const l=ch.length>1?ch:hs;const out=[];for(const x of l)if(!out.length||x.title!==out.at(-1).title&&x.p>=out.at(-1).p)out.push({title:x.title,p:x.p});return out.slice(0,150)},
 async saveShard(key,i,pages){if(!Store.db)return;const body={pages:pages.slice(i*SHARD,(i+1)*SHARD)};await Store.q(()=>Store.write('text',`${key}_${i}`,body))},
 async pagesOf(id){if(this.text.has(id))return this.text.get(id);const b=this.get(id);if(!b)return[];if(!Store.db)return[];
  const pr=(async()=>{const n=Math.ceil(b.pages/SHARD),got=Array(n);let k=0;await Promise.all(Array.from({length:4},async()=>{while(k<n){const i=k++;const s=await Store.coll('text').doc(`${b.key}_${i}`).get();got[i]=s.exists?structuredClone(s.data().pages):[]}}));return got.flat()})();
  this.text.set(id,pr);try{const v=await pr;this.text.set(id,v);return v}catch(e){this.text.delete(id);throw e}},
 mine:new Set(),
 async dropText(key,n,bx){if(Store.db)for(const p of bx||[])await Store.q(()=>Store.coll('box').doc(`${key}_${p}`).delete()).catch(()=>{});if(Store.db)for(let i=0;i<Math.ceil(n/SHARD);i++)await Store.q(()=>Store.coll('text').doc(`${key}_${i}`).delete()).catch(()=>{})},
 /* uploads cut off by a closed app or lost connection */
 broken(sub){return Store.list('pend',sub).filter(p=>!this.mine.has(p.id)&&Date.now()-p.at>6e5)},
 async clearBroken(p){for(const a of p.assets||[])await this.assets?.delete(a).catch(()=>{});await this.dropText(p.key,p.pages||0);await Store.del('pend',p.id).catch(()=>{})},
 /* photos of pages become one PDF, then go through OCR like any scan */
 async fromPhotos(files,opts){try{await lib('pdf-lib.min.js');const d=await PDFLib.PDFDocument.create();for(const f of files){const im=await createImageBitmap(f,{imageOrientation:'from-image'}).catch(()=>{throw new Error(`${f.name} is not a picture this browser can read. Try JPG or PNG.`)});const s=Math.min(1,2200/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=im.width*s;c.height=im.height*s;c.getContext('2d').drawImage(im,0,0,c.width,c.height);im.close();const b=await new Promise(r=>c.toBlob(r,'image/jpeg',.85));const j=await d.embedJpg(await b.arrayBuffer());const w=595,hh=w*c.height/c.width;d.addPage([w,hh]).drawImage(j,{x:0,y:0,width:w,height:hh})}
  const name='Page photos '+new Date().toLocaleDateString(undefined,{day:'numeric',month:'short'})+'.pdf';return await this.add(new File([await d.save()],name,{type:'application/pdf'}),opts)}catch(e){toast(e?.message||'The photos could not be added.',true)}},
 async wipe(b,keepText){for(const p of b.parts||[])await this.assets?.delete(p.a).catch(()=>{});await this.dropText(b.key,b.pages,b.bx);for(const p of b.bx||[])this.boxes.delete(b.key+'_'+p);this.docs.delete(b.id);if(!keepText){this.text.delete(b.id);this.idx.delete(b.id)}},
 async remove(b){await Store.del('books',b.id);await this.wipe(b);toast('Deleted')},
 /* original pages */
 async doc(b,p,prog){const part=(b.parts||[]).find(x=>p>=x.from&&p<=x.to);if(!part)throw new Error('The original PDF is not stored for this document.');const k=part.a;if(!this.docs.has(k)){if(this.docs.size>2){const[o]=this.docs.keys();this.docs.get(o).then(d=>d.destroy()).catch(()=>{});this.docs.delete(o)}
   const pr=fetch('/_blob/'+k).catch(()=>{throw new Error('No connection to your library. Check the internet, then try again.')}).then(async r=>{if(!r.ok)throw new Error('The stored PDF could not be loaded.');if(!r.body?.getReader)return new Uint8Array(await r.arrayBuffer());const rd=r.body.getReader(),ch=[];let n=0;for(;;){const{done,value}=await rd.read();if(done)break;ch.push(value);n+=value.length;prog?.(n)}const u=new Uint8Array(n);let o=0;for(const x of ch){u.set(x,o);o+=x.length}return u}).then(openPdf);this.docs.set(k,pr);pr.catch(()=>this.docs.delete(k))}
  return{doc:await this.docs.get(k),n:p-part.from+1}},
 async render(b,p,width,canvas=document.createElement('canvas')){const{doc,n}=await this.doc(b,p);const pg=await doc.getPage(n);const v1=pg.getViewport({scale:1});const v=pg.getViewport({scale:Math.min(width/v1.width,4)});canvas.width=Math.round(v.width);canvas.height=Math.round(v.height);const c=canvas.getContext('2d');c.fillStyle='#fff';c.fillRect(0,0,canvas.width,canvas.height);await pg.render({canvasContext:c,viewport:v}).promise;return canvas},
 async pageBlob(b,p){const c=await this.render(b,p,1300);return new Promise(r=>c.toBlob(r,'image/jpeg',.88))},
 /* OCR */
 async ocrWorker(langs){if(this.w&&this.wl===langs)return this.w;await lib('tesseract.min.js');if(this.w){await this.w.terminate();this.w=null}
  const data=await Promise.all(langs.split('+').map(async l=>{const j=await(await fetch(url(`vendor/ocr-${l}.json`))).json();const s=atob(j[0].gz),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return{code:l,data:u}}));
  this.w=await Promise.race([new Promise((_,no)=>setTimeout(()=>no(new Error('The OCR reader did not start.')),90000)),Tesseract.createWorker(data,1,{workerPath:url('vendor/tess-worker.min.js'),corePath:url('vendor/tess-core.wasm.js'),workerBlobURL:false,cacheMethod:'none'})]);this.wl=langs;return this.w},
 /* where each word sits on a scanned page, so it can be pressed: [x,y,w,h,text] in 1/10000 of the page */
 boxes:new Map(),
 packBoxes(data,c){const ws=data.words||[];const o=[];for(const w of ws){const t=(w.text||'').trim();if(!t||w.confidence<30)continue;const b=w.bbox,L=w.line?.bbox||b;o.push([Math.round(b.x0/c.width*1e4),Math.round(L.y0/c.height*1e4),Math.round((b.x1-b.x0)/c.width*1e4),Math.round((L.y1-L.y0)/c.height*1e4),t])}return o.slice(0,2500)},
 async putBoxes(b,p,bx){const k=b.key+'_'+p;this.boxes.set(k,bx);if(Store.db)await Store.q(()=>Store.write('box',k,{w:bx.map(x=>x.join('\t')).join('\n')})).catch(()=>{});b.bx||=[];if(!b.bx.includes(p))b.bx.push(p)},
 async boxesOf(b,p){const k=b.key+'_'+p;if(this.boxes.has(k))return this.boxes.get(k);if(!(b.bx||[]).includes(p)||!Store.db)return null;const s=await Store.coll('box').doc(k).get();if(!s.exists)return null;const v=s.data().w.split('\n').filter(Boolean).map(l=>{const a=l.split('\t');return[+a[0],+a[1],+a[2],+a[3],a.slice(4).join(' ')]});this.boxes.set(k,v);return v},
 async readPage(b,p){const w=await this.ocrWorker(b.ocr||'eng');const c=await this.render(b,p,1700);const{data}=await w.recognize(c);const bx=this.packBoxes(data,c);c.width=1;const pages=await this.pagesOf(b.id),g=pages[p-1],cf=Math.round(data.confidence||0);await this.putBoxes(b,p,bx);if(!g?.t&&cf>=25){pages[p-1]={p,t:(data.text||'').replace(/\n{2,}/g,'\n').trim().slice(0,14000),o:1,c:cf};await this.saveShard(b.key,(p-1)/SHARD|0,pages);this.idx.delete(b.id);if((b.todo||[]).includes(p)){b.todo=b.todo.filter(x=>x!==p);b.ocrd=(b.ocrd||0)+1}}await Store.put('books',b).catch(()=>{});return bx},
 ocrQ:Promise.resolve(),ocrOn:new Set(),
 runOcr(id){if(this.ocrOn.has(id))return;this.ocrOn.add(id);emit('job');this.ocrQ=this.ocrQ.then(()=>this.ocrBook(id)).catch(e=>{console.warn('ocr',e);toast('Reading the scanned pages stopped. Use "Continue reading scans" to carry on.',true)}).finally(()=>{this.ocrOn.delete(id);emit('job')});return this.ocrQ},
 stopOcr(id){this.ocrOn.delete(id);emit('job')},
 async ocrBook(id){let b=this.get(id);if(!b?.todo?.length)return;const pages=await this.pagesOf(id);const w=await this.ocrWorker(b.ocr||'eng');const key=b.key;let dirty=new Set(),done=0;
  const flush=async()=>{for(const i of dirty)await this.saveShard(key,i,pages);dirty=new Set();await Store.put('books',b);this.idx.delete(id)};
  while(b.todo.length&&this.ocrOn.has(id)){if(this.get(id)?.key!==key)return;const p=b.todo[0];const c=await this.render(b,p,1700);const{data}=await w.recognize(c);const bx=this.packBoxes(data,c);c.width=1;
   if(this.get(id)?.key!==key)return;const conf=Math.round(data.confidence||0);pages[p-1]={p,t:conf<25?'':(data.text||'').replace(/\n{2,}/g,'\n').trim().slice(0,14000),o:1,c:conf};b.todo=b.todo.slice(1);b.ocrd=(b.ocrd||0)+1;if(conf>=25)await this.putBoxes(b,p,bx);dirty.add((p-1)/SHARD|0);emit('job');if(++done%5===0)await flush()}
  if(this.get(id)?.key===key&&dirty.size)await flush();if(!b.todo.length)toast(`Scanned pages of ${b.name} are now searchable`)},
 async setPage(b,p,t){const pages=await this.pagesOf(b.id);pages[p-1]={p,t:t.slice(0,14000),o:2,c:95};b.todo=(b.todo||[]).filter(x=>x!==p);await this.saveShard(b.key,(p-1)/SHARD|0,pages);await Store.put('books',b);this.idx.delete(b.id)},
 chapter(b,p){let r='';for(const c of b.chapters||[])if(c.p<=p)r=c.title;return r},
 /* search */
 async index(id){if(this.idx.has(id))return this.idx.get(id);const pages=await this.pagesOf(id);const m=new Map(),len=[];pages.forEach((g,i)=>{const t=toks(g.t);len[i]=t.length;for(const w of t){let e=m.get(w);if(!e)m.set(w,e=new Map());e.set(i,(e.get(i)||0)+1)}});const x={pages,m,len};this.idx.set(id,x);return x},
 async search(subject,terms,{book,from,to,k=8,core=[]}={}){const bs=this.of(subject).filter(b=>!book||b.id===book);const ix=await Promise.all(bs.map(b=>this.index(b.id)));let N=0,T=0;ix.forEach(x=>{N+=x.pages.length;x.len.forEach(l=>T+=l)});const avg=T/(N||1)||1;
  const q=new Map();for(const t of terms)for(const w of toks(t))if(!STOP.has(w))q.set(w,Math.max(q.get(w)||0,core.some(c=>toks(c).includes(w))?2:1));
  const phr=[...new Set([...terms,...core])].map(t=>t.toLowerCase().trim()).filter(t=>t.includes(' ')&&t.length>6);const sc=[];const df=new Map();for(const w of q.keys())df.set(w,ix.reduce((a,x)=>a+(x.m.get(w)?.size||0),0));
  ix.forEach((x,bi)=>{const s=new Map();for(const[w,wt]of q){const e=x.m.get(w);if(!e)continue;const idf=Math.log(1+(N-df.get(w)+.5)/(df.get(w)+.5));for(const[i,f]of e)s.set(i,(s.get(i)||0)+wt*idf*f*2.2/(f+1.2*(.25+.75*x.len[i]/avg)))}
   for(const[i,v]of s){const g=x.pages[i];if(from&&(g.p<from||g.p>to))continue;const low=g.t.toLowerCase().replace(/\s+/g,' ');let z=v;for(const p of phr)if(low.includes(p))z+=2.2;if(/^\s*#?\s*(index|contents|bibliography|references)\b/i.test(g.t))z*=.35;sc.push({b:bs[bi],p:g.p,t:g.t,z,o:g.o,c:g.c})}});
  sc.sort((a,b)=>b.z-a.z);return sc.slice(0,k)},
 hasCore(hits,core){if(!core?.length)return true;const C=core.map(c=>toks(c).filter(w=>!STOP.has(w))).filter(c=>c.length);if(!C.length)return true;return hits.some(x=>{const s=new Set(toks(x.t));return C.some(c=>c.every(w=>s.has(w)))})},
 async find(subject,q,book){const s=q.toLowerCase().trim(),out=[];for(const b of this.of(subject).filter(b=>!book||b.id===book))for(const g of await this.pagesOf(b.id)){const t=g.t.replace(/\s+/g,' '),i=t.toLowerCase().indexOf(s);if(i>=0)out.push({b,p:g.p,s:t.slice(Math.max(0,i-70),i+s.length+110),n:t.toLowerCase().split(s).length-1})}return out},
 async figures(subject,terms,book){const re=/^\W*(fig(?:ure)?|plate|diagram|flow ?chart)\b\.?\s*[\dA-Z]/i,q=new Set(terms.flatMap(toks).filter(w=>!STOP.has(w)));const out=[];for(const b of this.of(subject).filter(b=>!book||b.id===book))for(const g of await this.pagesOf(b.id))for(const l of g.t.split('\n'))if(re.test(l.replace(/^# /,''))){const z=toks(l).filter(w=>q.has(w)).length;if(z&&!out.some(o=>o.b===b&&o.p===g.p&&o.cap===l.replace(/^# /,'').slice(0,160)))out.push({b,p:g.p,cap:l.replace(/^# /,'').slice(0,160),z})}return out.sort((a,b)=>b.z-a.z).slice(0,8)},
 async questions(b){const out=[];for(const g of await this.pagesOf(b.id))for(let l of g.t.split('\n')){l=l.replace(/^#\s*/,'').trim();if(l.length<12||l.length>260)continue;if(/\?\s*$/.test(l)||/^(q(uestion)?\s*\.?\s*\d+|\d{1,2}[.)]\s*(define|describe|explain|discuss|write|enumerate|list|what|how|why|classify|outline|differentiate|state)\b)/i.test(l)||/\(\s*\d{1,2}\s*marks?\s*\)/i.test(l))out.push({q:l.replace(/^(q(uestion)?\s*\.?\s*\d+[.:)]?|\d{1,2}[.)])\s*/i,''),p:g.p})}return out.slice(0,200)}};
