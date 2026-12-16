"""Makes public/ from the PhysioLearn app plus the website files in site/."""
import os,re,shutil,json,hashlib,sys
SRC=sys.argv[1];O='public';shutil.rmtree(O,ignore_errors=True)
for d in('css','js','vendor'):shutil.copytree(f'{SRC}/{d}',f'{O}/{d}')
shutil.copy(f'{SRC}/index.html',O);os.makedirs(O+'/fonts');F='/home/claude/vend/node_modules/@fontsource-variable/';css=''
for n,subs in(('latin',['latin','latin-ext']),('gujarati',['gujarati']),('devanagari',['devanagari'])):
  t=open(f'{F}anek-{n}/index.css').read()
  for s in subs:
    b=re.search(r'@font-face \{[^}]*anek-%s-%s-wght-normal[^}]*\}'%(n,s),t).group(0);css+=b.replace(f'Anek {n.title()} Variable',f'Anek {n.title()}').replace('./files/','/fonts/')+'\n';shutil.copy(f'{F}anek-{n}/files/anek-{n}-{s}-wght-normal.woff2',O+'/fonts/')
open(O+'/css/fonts.css','w').write(css)
def ed(p,*rs):
  s=open(f'{O}/{p}').read()
  for a,b in rs:
    assert s.count(a)==1,(p,s.count(a),a[:80]);s=s.replace(a,b)
  open(f'{O}/{p}','w').write(s)
ed('js/ai.js',("not_granted:'Claude is not allowed for this app yet. Reload the page and choose Allow when asked.',sampling_disabled:'Claude is not available on this account.',","...PL.say,"),("session_expired:'Please sign in to Claude again.',",""),("no_ai:'AI is not available in this view. Open the app while signed in to Claude.',",""),
 ("e?.reason==='usage_limit')throw e;","['day_limit','month_limit','busy','login','offline'].includes(e?.code))throw e;"))
ed('js/books.js',('async add(file,{subject,kind,ocr},old)','async add(file,{subject,kind,ocr,shared},old)'),('if(!this.assets)stored=false;else{',"if(shared)parts=[{a:shared,from:1,to:n}];else if(!this.assets)stored=false;else{"),('MAXPART=30*1048576','MAXPART=23*1048576'),('larger than 30 MB','larger than 23 MB'))
ed('js/voice.js',("Speaking works in Chrome or Edge and in the Claude desktop app. You can keep typing here.","Speaking works in Chrome or Edge. You can keep typing here."))
ed('js/tools.js',("'YouTube videos open on YouTube in a new tab, because Claude pages cannot embed other sites. Your own uploads and AI lessons play here.'","'Found videos play here, from YouTube. You can also upload your own video or make an AI lesson.'"))
ed('js/dict.js',("check(){if(this.hold||this.touch)return;","check(){if(this.hold||this.touch||PL.isOff('dictionary')&&!Reader.root)return;"))
ed('js/parts.js',("async function findVideos(topic,subject,lang='en',signal){","async function findVideos(topic,subject,lang='en',signal){if(PL.info.yt)return PL.videos(topic,subject,lang);"),("intent==='video'){if(AI.web){","intent==='video'){if(AI.web||PL.info.yt){"),("iconBtn('Previous conversations',","PL.info.voice===false?null:iconBtn('Talk by voice',()=>{const s=this.s;this.hide();Talk.open({subject:s})},'mic'),iconBtn('Previous conversations',"))
t=open(O+'/js/tools.js').read()
assert t.count("if(!AI.web){out.replace")==1;t=t.replace("if(!AI.web){out.replace","if(!AI.web&&!PL.info.yt){out.replace")
t=t.replace('32*1048576','24*1048576').replace('over 32 MB','over 24 MB')
a="else stage=h('div',{class:'outlink'}";assert t.count(a)==1
t=t.replace(a,"else if(yt=PL.youtube(v))stage=h('div',{},yt,v.why&&h('p',{},v.why),h('p',{class:'mut'},'Speed, captions and full screen are in the video’s own buttons. ',h('a',{href:v.url,target:'_blank',rel:'noopener'},'Open on YouTube')));else stage=h('div',{class:'outlink'}")
a="trans.value=v.transcript||'';let vid=null;";assert t.count(a)==1;t=t.replace(a,a[:-1]+",yt=null;")
a="const u=v.url&&normUrl";assert t.count(a)==1;t=t.replace(a,"if(yt)return h('button',{type:'button',onclick:()=>{yt.seek(s);yt.scrollIntoView({block:'center',behavior:'smooth'})}},h('b',{},lab),t);"+a)
a="iconBtn('Close video',()=>{vid?.pause();";assert t.count(a)==1
open(O+'/js/tools.js','w').write(t)
ed('js/app.js',("(async()=>{Chat.init();","(async()=>{await PL.begin();Chat.init();"),("'Books, notes, chats, tests and progress are saved to your Claude account, so you can continue on another device.'","'Books, notes, chats, words and progress are saved in your account on this site. Log in on any phone or computer to continue.'"),
 ("'Uses your own Claude account, within its usage limits.'","'Within your daily allowance.'"),("'Stored with this app. Anyone you share the app with may be able to open uploaded files.'","'Private to your account.'"),
 ("['subjects','profile','status','help'].includes(a)","['subjects','profile','status','help','courses',...(PL.user?.role==='admin'?['admin']:[])].includes(a)"),("const tabsOf=s=>TABS.filter(t=>!(t[0]==='rehab'&&s==='biostat'));","const tabsOf=s=>TABS.filter(t=>!(t[0]==='rehab'&&s==='biostat')&&!PL.isOff(t[0]));"),("if(a==='learning')return","if(a==='item'&&/^[a-f0-9]{16}$/.test(b||''))return{view:a,tab:b};if(a==='admin'&&PL.user?.role==='admin')return{view:a,tab:['content','settings'].includes(b)?b:null};if(a==='learning')return"),("const v=route.view==='sub'?'subjects'","const v=['sub','courses','item'].includes(route.view)?'subjects':['admin'].includes(route.view)?'profile'"),("{progress:()=>this.progress(),","{progress:()=>h('div',{},this.progress(),Learn.mine()),"),("subjects(){return h('div',{class:'slist'},","subjects(){return h('div',{},Learn.home(),h('div',{class:'slist',style:'margin-top:14px'},"),("questions`:''}`)),ic('right'))}))},","questions`:''}`)),ic('right'))})))},"),(",box,\n",",box,Talk.card(),\n"),("  h('div',{class:'tiles'},","  Talk.card(id),\n  h('div',{class:'tiles'},"),("  !load&&h('div',{class:'cols2'}","  !load&&Learn.home(),\n  !load&&h('div',{class:'cols2'}"),("  h('section',{},h('h2',{},'Your books')","  Learn.subject(id),\n  h('section',{},h('h2',{},'Your books')"),("help:()=>['Help',Pages.help(),'profile']}","help:()=>['Help',Pages.help(),'profile'],admin:()=>['Admin',PL.admin(r.tab),'profile'],courses:()=>['Courses',Learn.courses(),'subjects'],item:()=>['Course',Learn.item(r.tab),'courses']}"),
 (",credit())},",",PL.account(),credit())},"),("Store.pref('name','')","(Store.pref('name','')||PL.user.name.split(' ')[0])") if 0 else ("JSON.stringify([D.prog,","JSON.stringify([Learn.items.map(i=>[i.id,i.pub,i.title,!!i.me]),D.prog,"),("if(['home','subjects','learning'].includes(route.view)","if(['home','subjects','learning','courses'].includes(route.view)"),("nm=Store.pref('name','');","nm=Store.pref('name','')||PL.user.name.split(' ')[0];"))
ix=open(O+'/index.html').read()
ix=re.sub(r'<meta name="claude:search"[^>]*>','<meta name="description" content="Study physiotherapy from your own textbooks, with an AI teacher in English, Gujarati and Hindi."><meta name="robots" content="noindex">',ix)
ix=re.sub(r'<link rel="preconnect"[^>]*><link rel="stylesheet" href="https://fonts[^>]*>','<link rel="stylesheet" href="css/fonts.css"><link rel="manifest" href="/manifest.webmanifest"><link rel="icon" href="/icon-192.png"><link rel="apple-touch-icon" href="/icon-180.png"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="PhysioLearn">',ix)
ix=ix.replace('href="css/app.css">','href="css/app.css"><link rel="stylesheet" href="css/web.css">').replace('<claude-share></claude-share>','').replace('<script src="js/core.js">','<script src="js/web.js"></script><script src="js/core.js">').replace('<script src="js/app.js">','<script src="js/talk.js"></script><script src="js/learn.js"></script><script src="js/app.js">')
assert 'googleapis' not in ix and 'js/web.js' in ix;open(O+'/index.html','w').write(ix)
shutil.copy('site/talk.js',O+'/js/');shutil.copy('site/learn.js',O+'/js/');shutil.copy('site/web.js',O+'/js/');shutil.copy('site/web.css',O+'/css/')
for p in('js/ai.js','js/app.js','js/tools.js','js/voice.js','js/parts.js','js/core.js'):
  for m in re.findall(r'.{40}signed in to Claude.{20}',open(f'{O}/{p}').read()):print('wording left:',p,m)
json.dump({"name":"PhysioLearn AI","short_name":"PhysioLearn","start_url":"/#home","scope":"/","display":"standalone","background_color":"#f5f8fb","theme_color":"#1a56cc","lang":"en","icons":[{"src":"/icon-192.png","sizes":"192x192","type":"image/png"},{"src":"/icon-512.png","sizes":"512x512","type":"image/png"},{"src":"/icon-mask.png","sizes":"512x512","type":"image/png","purpose":"maskable"}]},open(O+'/manifest.webmanifest','w'))
for f in os.listdir('site/icons'):shutil.copy('site/icons/'+f,O)
open(O+'/_headers','w').write("""/*
  Content-Security-Policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self' data:; connect-src 'self' data: blob:; worker-src 'self' blob:; frame-src https://www.youtube-nocookie.com; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: microphone=(self), camera=(self), geolocation=()
  Strict-Transport-Security: max-age=31536000
/vendor/*
  Cache-Control: public, max-age=604800
/fonts/*
  Cache-Control: public, max-age=2592000
""")
H=hashlib.sha256();shell=['/']
for r,_,fs in sorted(os.walk(O)):
  for f in sorted(fs):
    p=os.path.join(r,f);H.update(open(p,'rb').read());u='/'+os.path.relpath(p,O)
    if re.match(r'/(css|js)/|/icon-192|/manifest|/fonts/anek-latin-latin-w',u):shell.append(u)
open(O+'/sw.js','w').write(open('site/sw.js').read().replace('__BUILD__',H.hexdigest()[:10]).replace('__FILES__',json.dumps(shell)))
