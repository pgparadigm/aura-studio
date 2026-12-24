// Sample Desk: bring in a song, say in plain words what you want from it, take only that.
//
// This file is in two halves. `pure` holds the rules, with no page, no network and no sound card around them, so they can be
// tested on their own (qa/desk/pure.test.cjs). `mount` is the desk on the screen, and gets everything it needs of Aura from
// the object app.js hands it.
//
// What may leave this Mac from here, and when, is in docs/NETWORK-RULE.md. Nothing else does.
(function(root){ 'use strict';

  // ---------- links ----------
  // Services that stream music, and the hosts their audio comes from. A link to any of them is only ever a clue to which song is
  // meant. Nothing here is asked for sound, and app.js refuses the same services again before its one request.
  const STREAM_HOSTS=['youtube.com','youtu.be','youtube-nocookie.com','googlevideo.com','spotify.com','spotify.link','spoti.fi','scdn.co',
    'music.apple.com','itunes.apple.com','soundcloud.com','snd.sc','sndcdn.com','tidal.com','deezer.com','deezer.page.link','dzcdn.net',
    'pandora.com','bandcamp.com','bcbits.com','audiomack.com','mixcloud.com','qobuz.com','napster.com','iheart.com','audius.co','anghami.com',
    'jiosaavn.com','gaana.com','boomplay.com','tiktok.com','instagram.com','facebook.com','fb.watch','twitter.com','x.com','vimeo.com',
    'dailymotion.com','twitch.tv','song.link','album.link','odesli.co'];
  const at=(host,h)=>host===h||host.endsWith('.'+h);

  const VIDEO_ID=/^[A-Za-z0-9_-]{11}$/;
  const oembedUrl=id=>VIDEO_ID.test(id||'')?'https://www.youtube.com/oembed?format=json&url='+encodeURIComponent('https://www.youtube.com/watch?v='+id):'';
  const AUDIO_FILE=/\.(wav|wave|mp3|m4a|aac|aif|aiff|aifc|flac|ogg|oga|opus|mp4|webm|caf)$/i;
  const lastName=path=>{ const seg=path.split('/').filter(Boolean).pop()||''; try{ return decodeURIComponent(seg); }catch(e){ return seg; } };

  // The few services that write the song's name into the address. Everything else is asked for, never guessed.
  function nameInLink(host,path){
    const p=path.split('/').filter(Boolean), words=(...a)=>a.map(x=>{ try{ x=decodeURIComponent(x); }catch(e){} return x.replace(/[-_]+/g,' ').trim(); }).join(' ').trim();
    if(/^(www\.|m\.)?soundcloud\.com$/.test(host)&&p.length>=2&&p[1]!=='sets') return words(p[0],p[1]);
    if(at(host,'bandcamp.com')&&p[0]==='track'&&p[1]) return words(host.split('.')[0],p[1]);
    if(at(host,'music.apple.com')&&/^(album|song)$/.test(p[1])&&p[2]&&!/^\d+$/.test(p[2])) return words(p[2]);
    if(at(host,'audiomack.com')&&p[1]==='song'&&p[2]) return words(p[0],p[2]);
    if(at(host,'mixcloud.com')&&p.length===2) return words(p[0],p[1]);
    return ''; }

  function classifyLink(text){
    const s=String(text||'').trim(), scheme=(s.match(/^([a-z][a-z0-9+.-]*):\S/i)||[])[1];
    if(!s) return {kind:'none'};
    if(!scheme&&(!/^[^\s/]+\.[a-z]{2,}(:\d+)?(\/\S*)?$/i.test(s)||(AUDIO_FILE.test(s)&&!s.includes('/')))) return {kind:'name',name:s};   // words, not an address
    let u; try{ u=new URL(scheme?s:'https://'+s); }catch(e){ return {kind:'bad'}; }
    if(!/^https?:$/.test(u.protocol)||!u.hostname) return {kind:'bad'};
    const host=u.hostname.toLowerCase().replace(/\.+$/,''), path=u.pathname;
    if(at(host,'youtube.com')||at(host,'youtu.be')||at(host,'youtube-nocookie.com')){
      const id=at(host,'youtu.be')?path.slice(1).split('/')[0]:u.searchParams.get('v')||(path.match(/^\/(?:shorts|live|embed|v)\/([^/]+)/)||[])[1];
      if(VIDEO_ID.test(id||'')) return {kind:'youtube',id}; }
    if(STREAM_HOSTS.some(h=>at(host,h))||/^music\.amazon\./.test(host)) return {kind:'stream',name:nameInLink(host,path)};
    // Dropbox gives a page at the address it shares and the file itself on another host, with the same path and key. A folder, or
    // any other Dropbox page, has no one file to give.
    if(at(host,'dropbox.com')||at(host,'dropboxusercontent.com')){
      if(!/^\/(s|scl\/fi)\/[^/]+\/[^/]+/.test(path)) return {kind:'dropbox',url:'',name:''};
      u.searchParams.delete('dl'); u.searchParams.delete('raw');
      return {kind:'dropbox',url:'https://dl.dropboxusercontent.com'+path+u.search,name:lastName(path)}; }
    if(/^(drive|docs|drive\.usercontent)\.google\.com$/.test(host)) return {kind:'gdrive'};
    if(/\.(m3u8?|mpd|pls)$/i.test(path)) return {kind:'manifest'};
    return {kind:'audio',url:u.href,name:lastName(path)}; }

  // ---------- names ----------
  // What uploaders add to a title that is not part of the song's name. A producer is dropped too and never carried on: a name in a
  // title is not a credit.
  const NOISE=/^(the )?(official|music|lyrics?|audio|video|visuali[sz]er|hd|hq|4k|8k|uhd|m\/?v|explicit|clean|full|song|\d{4}|remaster(ed)?|version|with|on screen| )+$/i;
  const PROD=/^(prod\b|produced by\b)/i;
  function parseTitle(text,channel){
    let t=String(text||'').replace(/\s+/g,' ').trim();
    t=t.replace(/[([{]([^)\]}]*)[)\]}]/g,(all,inside)=>NOISE.test(inside.trim())||PROD.test(inside.trim())?' ':all)
       .replace(/\s\|.*$/,'').replace(/\s+(hd|hq|4k)$/i,'').replace(/\s+/g,' ').trim();
    const quoted=t.match(/^(.{2,}?) ["\u201c\u201d](.+?)["\u201c\u201d](?: (.*))?$/);
    if(quoted&&(!quoted[3]||NOISE.test(quoted[3]))) return {artist:quoted[1].replace(/\s*[-\u2013\u2014:]$/,''),title:quoted[2]};
    const parts=t.split(/ [-\u2013\u2014] /).map(x=>x.trim()).filter(Boolean);
    while(parts.length>1&&(NOISE.test(parts[parts.length-1])||PROD.test(parts[parts.length-1]))) parts.pop();
    if(parts.length>1) return {artist:parts[0],title:parts.slice(1).join(' - ')};
    // YouTube itself names a channel "Artist - Topic". Any other channel is whoever uploaded it, which is not the same thing.
    const topic=String(channel||'').match(/^(.+) - Topic$/);
    return {artist:topic?topic[1].trim():'',title:parts[0]||''}; }

  function parseFile(name){
    let n=String(name||'').replace(AUDIO_FILE,'');
    if(/_/.test(n)&&!/ /.test(n)){ n=n.replace(/_/g,' '); if((n.match(/-/g)||[]).length===1) n=n.replace(/\s*-\s*/,' - '); }
    n=n.replace(/^\s*(\d-\d\d\s+|\d{1,3}\s*[-.)]\s+|0\d\s+)(?=\S)/,'');
    return parseTitle(n); }

  // ---------- finding a song by name ----------
  // Only names are compared. A file is opened after he has said which one it is.
  const VARIANT=new Set(['live','remix','instrumental','karaoke','cover','acapella','acappella','demo','slowed','sped','reverb','nightcore','edit','acoustic','mix','reprise']);
  const SMALL=new Set(['the','a','an','of','and','in','on','to','my','feat','ft','featuring']);
  const words=s=>String(s||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/&/g,' and ').replace(/['\u2019]/g,'').match(/[\p{L}\p{N}]+/gu)||[];
  function near(a,b){                                      // one letter wrong, missing, extra, or two swapped, in a word long enough to tell
    if(a===b) return 1; if(Math.min(a.length,b.length)<5||Math.abs(a.length-b.length)>1) return 0;
    let i=0; while(i<a.length&&a[i]===b[i]) i++;
    const x=a.slice(i), y=b.slice(i);
    return x.slice(1)===y||x===y.slice(1)||x.slice(1)===y.slice(1)||(x[0]===y[1]&&x[1]===y[0]&&x.slice(2)===y.slice(2))?.85:0; }
  function covered(want,have){                             // the share of `want` that is in `have`, small words counting for little
    let got=0,all=0; for(const w of want){ const k=SMALL.has(w)?.25:1; all+=k; got+=k*Math.max(0,...have.map(h=>near(w,h))); }
    return all?got/all:0; }
  function matchSongs(query,files,n=3){
    const title=words(query.title), artist=words(query.artist); if(!title.length) return [];
    const plain=title.filter(w=>!VARIANT.has(w)), variants=w=>new Set(w.filter(x=>VARIANT.has(x)));
    return files.filter(f=>AUDIO_FILE.test(f.name)).map(f=>{
      const name=words(f.name.replace(AUDIO_FILE,'')), all=[...name,...words(String(f.path||'').split('/').slice(0,-1).join(' '))];
      const t=covered(plain.length?plain:title,artist.length?name:all), a=artist.length?covered(artist,all):t;
      const mine=variants(title), theirs=variants(name); let differ=0;
      for(const v of new Set([...mine,...theirs])) if(mine.has(v)!==theirs.has(v)) differ++;
      return {file:f,t,score:.7*t+.3*a-.15*differ-.005*Math.max(0,name.length-title.length-artist.length)}; })
      .filter(m=>m.t>=.6&&m.score>=.5).sort((x,y)=>y.score-x.score||x.file.name.localeCompare(y.file.name)).slice(0,n).map(({file,score})=>({file,score})); }

  // ---------- what he asks for ----------
  // Local rules, no cloud. Everything is worked out in the five things a song can be split into here, and named again afterwards.
  const ATOMS=['lead','adlibs','drums','bass','melody'], MUSIC=['drums','bass','melody'], VOICE=['lead','adlibs'];
  const PARTS={
    instrumental:{label:'Full Instrumental',say:'the full instrumental',of:MUSIC}, lead:{label:'Lead Vocal',say:'the lead vocal',of:['lead']},
    vocals:{label:'All Vocals',say:'all the vocals',of:VOICE}, adlibs:{label:'Ad-Libs',say:'the ad-libs',of:['adlibs']},
    drums:{label:'Drums',say:'the drums',of:['drums']}, bass:{label:'Bass',say:'the bass',of:['bass']}, melody:{label:'Melody',say:'the melody',of:['melody']} };
  const VOCAL='(?:vocals?|voices?|vox|singing|singers?)';
  // Read in this order: a longer name before the shorter one inside it.
  const KIT='bass drums?|kicks?(?: drums?)?|snares?(?: drums?)?|(?:hi ?)?hats?|claps?|cymbals?|toms?|shakers?|rim ?shots?';
  const INSTRUMENT='(?:(?:electric|acoustic|lead|rhythm) )?(?:pianos?|keys|keyboards?|guitars?|synths?|strings?|violins?|cellos?|horns?|brass|sax(?:ophone)?s?|trumpets?|flutes?|organs?|harps?)(?: leads?)?';
  const NAMES=[
    [new RegExp(KIT),['drums'],()=>'Aura can\u2019t split the drum kit, so this is all the drums.'],
    [new RegExp(INSTRUMENT),['melody'],w=>'Aura can\u2019t pick out one instrument, so the '+w+' comes with the rest of the melody.'],
    [new RegExp('(?:back(?:ing|ground|up)|bg) '+VOCAL+'|harmon(?:y|ies)|doubles?|ad libs?|adlibs?'),['adlibs']],
    [new RegExp('(?:lead|main) '+VOCAL),['lead']],
    [new RegExp(VOCAL+'|a ?capp?ell?as?'),VOICE],
    [/drum (?:beat|kit|track|part|break|loop)s?|drums?|drumming|percussion/,['drums']],
    [/bass ?lines?|sub ?bass|bass|808s?/,['bass']],
    [/(?:full )?instrumentals?|karaoke|(?:backing|instrumental) track|beat|music/,MUSIC],
    [/melod(?:y|ies)|chords?/,['melody']] ];
  const named=set=>{                                        // five things back to the fewest names that say them
    const out=[], has=a=>a.every(x=>set.has(x));
    if(has(VOICE)) out.push('vocals'); else for(const x of VOICE) if(set.has(x)) out.push(x);
    if(has(MUSIC)) out.unshift('instrumental'); else for(const x of MUSIC) if(set.has(x)) out.push(x);
    return out; };

  // Words that turn what follows away, words that turn it back, and words for the whole song.
  const AWAY="don't (?:want|include|need|give me|keep|play)|do not (?:want|include|need|keep|play)|get rid of|leave out|take out|take away|cut out|without|w/o|minus|less|except(?: for)?|excluding|besides|but|remov(?:e|ing)|cut|drop|lose|mute|kill|strip|not|no";
  const BACK='only|just|solo|isolate|keep|give me|extract|get|want|with|pull out|grab|use|plus|add';
  const WHOLE='everything(?: else)?|all of it|(?:the )?(?:whole|full|entire) (?:song|track|mix|thing)|the (?:song|track|mix|original|rest)';
  const TOKEN=new RegExp("(?:^|[^a-z0-9'])(?:(?<away>"+AWAY+')|(?<back>'+BACK+')|(?<whole>'+WHOLE+')|(?<or>n?or)|'+NAMES.map(([r],i)=>'(?<n'+i+'>'+r.source+')').join('|')+")(?![a-z0-9'])|(?<comma>,)|(?<stop>[.;])",'g');

  // "four bars", "twenty five seconds": numbers in words, as figures.
  const ONES='zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
  const TENS={twenty:20,thirty:30,forty:40,fifty:50,sixty:60,seventy:70,eighty:80,ninety:90};
  const figures=s=>s.replace(new RegExp('\\b('+Object.keys(TENS).join('|')+')(?: ('+ONES.slice(1,10).join('|')+'))?\\b','g'),(m,t,o)=>TENS[t]+(o?ONES.indexOf(o):0))
    .replace(new RegExp('\\b('+ONES.join('|')+')\\b(?= (?:bars?|seconds?|minutes?)\\b)','g'),(m,o)=>ONES.indexOf(o));

  // A moment: 0:42, 1:02:03.5, 42s, 42 seconds, 1 minute 5 seconds, bar 9. A bare number counts as seconds, but only where the words around it say a time.
  const CLOCK='\\d{1,2}:\\d{2}:\\d{2}(?:\\.\\d+)?|\\d{1,3}:\\d{2}(?:\\.\\d+)?', SECS='(?:seconds?|secs?|s)\\b', MINS='(?:minutes?|mins?|m)\\b';
  const MOMENT='(?:'+CLOCK+'|\\d+(?:\\.\\d+)? ?'+MINS+'(?: (?:and )?\\d+(?:\\.\\d+)? ?'+SECS+')?|\\d+(?:\\.\\d+)? ?'+SECS+'|bar \\d+)', NUM='\\d+(?:\\.\\d+)?';
  function moment(x,unit){
    let m; if((m=x.match(/^bar (\d+)$/))) return {bar:+m[1]};
    if(x.includes(':')) return {t:x.split(':').reduce((a,v)=>a*60+ +v,0)};
    if((m=x.match(new RegExp('^('+NUM+') ?'+MINS+'(?: (?:and )?('+NUM+'))?')))) return {t:+m[1]*60+(+m[2]||0)};
    return {t:parseFloat(x)*(/^m/.test(unit||'')?60:1)}; }
  const length=(n,unit)=>/^b/.test(unit)?{bars:+n}:{t:+n*(/^m/.test(unit)?60:1)};
  const UNIT='bars?|seconds?|secs?|s|minutes?|mins?', FROM='(?:starting (?:at|from)|from|at|after|since|past)', TO='(?:to|until|till|through|thru)';
  // Each rule takes its words out of the sentence, so that nothing in a time is read again as a part.
  const STRETCH=[
    [new RegExp(' (?:from |between )?('+MOMENT+') (?:'+TO+'|and) ('+MOMENT+')'),(m,a,b)=>({from:moment(a),to:moment(b)})],
    [new RegExp(' (?:from |between )?('+NUM+') (?:'+TO+'|and) ('+NUM+') ?(seconds?|secs?|s|minutes?|mins?)\\b'),(m,a,b,u)=>({from:moment(a,u),to:moment(b,u)})],
    [new RegExp(' bars? (\\d+) (?:'+TO+'|and) (?:bar )?(\\d+)'),(m,a,b)=>({from:{bar:+a},to:{bar:+b+1}})],
    [new RegExp(' (?:from|between) ('+MOMENT+'|'+NUM+') (?:'+TO+'|and) ('+MOMENT+'|'+NUM+')'),(m,a,b)=>({from:moment(a),to:moment(b)})],
    [new RegExp(' '+FROM+' ('+MOMENT+'),? (?:for )?('+NUM+') ?('+UNIT+')\\b'),(m,a,n,u)=>({from:moment(a),len:length(n,u)})],
    [new RegExp(' ('+NUM+') ?('+UNIT+')\\b((?: of)?(?: [a-z,&\']+)*?) '+FROM+' ('+MOMENT+')'),(m,n,u,mid,a)=>({from:moment(a),len:length(n,u),keep:mid})],
    [new RegExp(' (?:the )?(first|opening|last|final) (?:('+NUM+') ?)?('+UNIT+')\\b'),(m,w,n,u)=>{ const len=length(n||1,u); return w==='last'||w==='final'?{end:true,len}:{from:len.bars?{bar:1}:{t:0},len}; }],
    [new RegExp(' (?:before|up to|'+TO+') ('+MOMENT+')'),(m,a)=>({to:moment(a)})],
    [new RegExp(' '+FROM+' ('+MOMENT+')(?: on(?:wards?)?\\b)?'),(m,a)=>({from:moment(a)})],
    [/ (bar \d+)\b/,(m,a)=>({from:moment(a),len:{bars:1}})] ];
  function takeStretch(s){
    for(const [re,make] of STRETCH){ const m=s.match(re); if(!m) continue;
      const {keep='',...range}=make(...m); return {s:s.replace(re,keep+' '),range}; }
    return {s,range:null}; }

  const SECTION=/ the (hook|chorus|verse|bridge|intro|outro|pre ?chorus|refrain|break ?down|drop)(?= |[,.;])/;
  const LATER=/ (?:slow(?:ed|er)?|sp(?:ed|eed)|faster|pitch(?:ed)?|transposed?|revers(?:e|ed)|backwards|chop(?:ped|s)?|stretch(?:ed)?|flip(?:ped)?|half ?time|double ?time)(?: it)?(?: up| down)?(?: (?:by )?\d+)?(?: (?:semitones?|octaves?))?(?= |[,.;])/g;
  const FILLER=new Set(("a an the of my me us it its it's own this that these those some any all whole full entire part parts section bit piece track song file one in on to at for from as is are be been so then "+
    "i i'd i'll im i'm you your we can could would will please pls like need let let's make making sound sounds version thing stuff now here there also too really very ok okay hey aura do does did have has got no's out off up bars bar").split(' '));
  const TRY='Try \u201conly the ad-libs\u201d, \u201cdrums and bass, no vocals\u201d, \u201cthe vocal from 0:42 to 0:58\u201d or \u201cloop the best 4 bars\u201d.';
  const LOOPS=[1,2,4,8];
  function parseRequest(text){
    let s=' '+String(text||'').toLowerCase().replace(/[\u2018\u2019]/g,"'").replace(/(\d) ?[-\u2013\u2014] ?(?=\d)/g,'$1 to ').replace(/[-_\u2013\u2014]/g,' ').replace(/\s+/g,' ')+' ';
    s=figures(s);
    let best=0; s=s.replace(/ (?:the )?(?:best|strongest|catchiest|tightest|nicest)(?: (\d+) ?bars?| (?:bar|part|bit|section|loop))?(?= |[,.;])/,(m,n)=>{ best=+n||4; return ' '; });
    const cut=takeStretch(s), range=cut.range; s=cut.s;
    let bars=0; const looped=/ (?:loop(?:s|ed|ing)?|on repeat|repeat(?:ed|ing)?)(?= |[,.;])/.test(s);
    if(looped) s=s.replace(/ (\d+) ?bars?(?= |[,.;])/,(m,n)=>{ bars=+n; return ' '; });
    const closed=range&&(range.to||range.len), loop=best||(looped&&!closed)?{bars:LOOPS.reduce((a,b)=>Math.abs(b-(best||bars||4))<=Math.abs(a-(best||bars||4))?b:a),best:true}:looped?{best:false}:null;
    s=s.replace(/\s*([,.;])\s*/g,' $1 ').replace(/ (?:take|leave|cut|strip|keep) ([^,.;]*?) out(?= )/g,' without $1 ;');
    let section='', later=false; const notes=[], note=t=>{ if(!notes.includes(t)) notes.push(t); };
    s=s.replace(SECTION,(m,w)=>{ section=w; return ' '; }).replace(LATER,()=>{ later=true; return ' '; });
    const tokens=[...s.matchAll(TOKEN)].map(m=>{ const k=Object.keys(m.groups).find(g=>m.groups[g]!==undefined), n=/^n\d/.test(k)?NAMES[+k.slice(1)]:null;
      if(n&&n[2]) note(n[2](m[0].trim())); return {k,w:m[0].trim(),of:n?n[1]:null}; });
    if(later) note('Chops, pitch and speed come after this, under Flip it.');
    const missed=[...new Set(s.replace(TOKEN,' ').replace(/ (?:loop(?:s|ed|ing)?|on repeat|repeat(?:ed|ing)?|and)(?= )/g,' ').split(/[^\p{L}\p{N}':]+/u).filter(w=>w&&!FILLER.has(w)))].slice(0,4);
    if(missed.length) note('I didn\u2019t catch '+missed.map(w=>'\u201c'+w+'\u201d').join(', ')+'.');
    const want=new Map(), not=new Map(), put=(m,x,n)=>m.set(x,Math.min(n,m.get(x)||9)); let away='', whole=false;     // each part, and how narrow the word was that named it
    tokens.forEach((t,i)=>{
      if(t.k==='away') away=t.w; else if(t.k==='back'||t.k==='stop') away='';
      else if(t.k==='whole'){ if(!away) whole=true; }
      // "no vocals, drums and bass" asks for drums and bass; "no drums, bass or vocals" asks for neither. The "or" tells them apart.
      else if(t.k==='comma'){ if(away==='no'||away==='not'){ let j=i+1; while(tokens[j]&&!/^(away|back|stop|or)$/.test(tokens[j].k)) j++; if(!tokens[j]||tokens[j].k!=='or') away=''; } }
      else if(t.of) t.of.forEach(x=>put(away?not:want,x,t.of.length)); });
    if(!want.size&&(whole||not.size)) ATOMS.forEach(x=>put(want,x,5));
    // "The ad-libs, no vocals": the ad-libs were asked for by name, so what goes is the rest of the voice.
    const left=new Set([...want.keys()].filter(x=>!(not.get(x)<=want.get(x)))), out={parts:named(left),without:named(new Set([...not.keys()].filter(x=>!left.has(x)))),range,loop,notes,problem:''};
    if(section&&!range) out.problem='Aura can\u2019t tell where the '+section+' is. Say a time, like \u201cfrom 0:42 to 0:58\u201d.';
    else if(!want.size&&!range&&!loop) out.problem='I didn\u2019t catch a part of the song in that. '+TRY;
    else if(want.size&&!left.size) out.problem='That leaves nothing. Name at least one part to keep.';
    else if(range&&range.from&&range.to&&(range.from.t>=range.to.t||range.from.bar>=range.to.bar)) out.problem='That stretch ends before it starts.';
    return out; }

  const list=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' and '+a[a.length-1];
  const clock=t=>{ const m=Math.floor(t/60), s=Math.round((t-m*60)*10)/10; return m+':'+(s<10?'0':'')+s; };
  const count=(n,unit)=>n+' '+unit+(n===1?'':'s'), span=len=>len.bars?count(len.bars,'bar'):count(len.t,'second');
  const NAMED={instrumental:'full instrumental',lead:'lead vocal',vocals:'vocals',adlibs:'ad-libs',drums:'drums',bass:'bass',melody:'melody'};
  function sayStretch(r){
    if(!r) return 'the whole song';
    if(r.end) return 'the last '+span(r.len);
    const one=p=>p.bar?'bar '+p.bar:clock(p.t);
    if(r.from&&r.to) return r.from.bar&&r.to.bar?(r.to.bar-1===r.from.bar?one(r.from):'bars '+r.from.bar+' to '+(r.to.bar-1)):'from '+one(r.from)+' to '+one(r.to);
    if(r.from&&r.len) return r.from.bar&&r.len.bars===1?one(r.from):(r.from.t===0||r.from.bar===1)?'the first '+span(r.len):'from '+one(r.from)+' for '+span(r.len);
    return r.from?'from '+one(r.from)+' to the end':'from the start to '+one(r.to); }
  function sayRequest(q){
    const names=q.parts.map(p=>NAMED[p]), all=!names.length, best=q.loop&&q.loop.best;
    let t=best?'The best '+count(q.loop.bars,'bar')+' of '+(all?'everything':'the '+list(names)):all?'Everything':names.length===1?'Only the '+names[0]:list(names);
    if(q.without.length&&names.length>1) t+=', without the '+list(q.without.map(p=>NAMED[p]));
    if(q.range||!q.loop) t+=', '+sayStretch(q.range);
    if(q.loop) t+=', as a loop';
    return t[0].toUpperCase()+t.slice(1)+'.'; }

  // ---------- listening: where the beats are ----------
  const median=a=>{ if(!a.length) return 0; const s=Float64Array.from(a).sort(); return s.length&1?s[s.length>>1]:(s[s.length/2-1]+s[s.length/2])/2; };
  const FFTS={};
  function fft(n){                                          // in place, n a power of two, the turning factors worked out once
    if(FFTS[n]) return FFTS[n];
    const cos=new Float64Array(n/2), sin=new Float64Array(n/2), rev=new Uint32Array(n), bits=Math.log2(n);
    for(let i=0;i<n/2;i++){ cos[i]=Math.cos(2*Math.PI*i/n); sin[i]=Math.sin(2*Math.PI*i/n); }
    for(let i=0;i<n;i++){ let r=0; for(let b=0;b<bits;b++) r|=((i>>b)&1)<<(bits-1-b); rev[i]=r; }
    return FFTS[n]=(re,im)=>{
      for(let i=0;i<n;i++){ const j=rev[i]; if(j>i){ let t=re[i]; re[i]=re[j]; re[j]=t; t=im[i]; im[i]=im[j]; im[j]=t; } }
      for(let len=2;len<=n;len<<=1){ const h=len>>1, step=n/len;
        for(let i=0;i<n;i+=len) for(let k=0,w=0;k<h;k++,w+=step){ const a=i+k, b=a+h, c=cos[w], s=sin[w], x=re[b]*c+im[b]*s, y=im[b]*c-re[b]*s; re[b]=re[a]-x; im[b]=im[a]-y; re[a]+=x; im[a]+=y; } } }; }
  const hann=n=>Float64Array.from({length:n},(x,i)=>.5-.5*Math.cos(2*Math.PI*i/n));
  // How loud each pitch is, piece by piece. Two pieces go through each transform, one in each half of it.
  function eachSpectrum(x,size,hop,see){
    const go=fft(size), win=hann(size), re=new Float64Array(size), im=new Float64Array(size), h=size/2, A=new Float64Array(h), B=new Float64Array(h), total=Math.max(0,Math.floor((x.length-size)/hop)+1);
    for(let f=0;f<total;f+=2){ const p=f*hop, q=p+hop;
      for(let i=0;i<size;i++){ re[i]=x[p+i]*win[i]; im[i]=(x[q+i]||0)*win[i]; } go(re,im);
      for(let k=1;k<h;k++){ const j=size-k, a=re[k]+re[j], b=im[k]-im[j], c=im[k]+im[j], d=re[j]-re[k]; A[k]=Math.sqrt(a*a+b*b)/2; B[k]=Math.sqrt(c*c+d*d)/2; }
      see(A,f); if(f+1<total) see(B,f+1); }
    return total; }
  function halfMono(ch,sr){                                 // one channel at half the rate: enough for everything below 10 kHz
    const n=ch[0].length>>1, o=new Float32Array(n), k=1/(2*ch.length); for(const c of ch) for(let i=0;i<n;i++) o[i]+=(c[2*i]+c[2*i+1])*k; return {x:o,rate:sr/2}; }
  // The straight line through points that mostly lie on one, whatever the few others do.
  function line(xs,ys,near){
    let a=0,b=0,use=xs.map(()=>true);
    for(let pass=0;pass<4;pass++){ let n=0,sx=0,sy=0,sxx=0,sxy=0; xs.forEach((x,i)=>{ if(use[i]){ n++; sx+=x; sy+=ys[i]; sxx+=x*x; sxy+=x*ys[i]; } });
      if(n<3) return null; b=(n*sxy-sx*sy)/(n*sxx-sx*sx||1); a=(sy-b*sx)/n; const miss=xs.map((x,i)=>Math.abs(ys[i]-a-b*x)), lim=Math.max(near,2.5*median(miss.filter((m,i)=>use[i]))/(pass+1)); use=miss.map(m=>m<=lim); }
    return {a,b}; }

  // Where things start in the song: how much each hundredth of a second rises above the one before it, and how much of that is low.
  function pulse(ch,sr){
    const {x,rate}=halfMono(ch,sr), size=1024, hop=Math.round(rate/100), fps=rate/hop, hz=rate/size;
    const edges=[30,150,600,2400,9500].map(f=>Math.max(1,Math.round(f/hz))), weight=[2,1,1,.7], frames=Math.max(0,Math.floor((x.length-size)/hop)+1), rise=new Float64Array(frames), low=new Float64Array(frames), was=weight.map(()=>0);
    eachSpectrum(x,size,hop,(m,f)=>{ for(let b=0;b<4;b++){ let s=0; for(let k=edges[b];k<edges[b+1];k++) s+=m[k]; const v=Math.log(1+30*s/(edges[b+1]-edges[b])), up=f?Math.max(0,v-was[b]):0; rise[f]+=weight[b]*up; if(!b) low[f]=up; was[b]=v; } });
    const local=new Float64Array(frames), W=Math.round(fps*.4); let run=0,sq=0; for(let f=0;f<Math.min(W,frames);f++) run+=rise[f];
    for(let f=0;f<frames;f++){ if(f+W<frames) run+=rise[f+W]; if(f-W-1>=0) run-=rise[f-W-1]; local[f]=Math.max(0,rise[f]-run/(2*W+1)); sq+=local[f]**2; }
    // The spectrum says roughly when something starts; the sound itself says exactly: the steepest rise in level nearby.
    const s=Math.round(rate*.002), level=i=>{ let e=0; for(let k=Math.max(0,i);k<i+s*2;k++) e+=(x[k]||0)**2; return Math.sqrt(e/(2*s)); };
    const attack=(b,ms=60)=>{ let at=null,most=0; for(let d=-(ms>>1);d<=ms>>1;d++){ const i=Math.round(b*rate)+d*s, up=level(i+s)-level(i-3*s); if(up>most){ most=up; at=(i+s)/rate; } } return {at,most}; };
    return {x,rate,size,hop,fps,frames,local,low,sd:Math.sqrt(sq/(frames||1))||1,attack,time:f=>(f*hop+size/2)/rate}; }

  // Beats, found by following the song from start to end with a sense of its pulse, not by laying an even ruler over it. When they do
  // turn out even, as in anything made to a click, the ruler is then drawn through all of them, which places each one far better than
  // any single drum hit could. `guess` is Aura's own first reading of the tempo.
  function findBeats(ch,sr,guess,p=pulse(ch,sr)){
    const {fps,frames,local,sd}=p, dur=ch[0].length/sr, P=60/guess*fps, none={bpm:guess,beats:[],steady:false,conf:0}; if(frames<P*4) return none;
    const best=new Float64Array(frames), from=new Int32Array(frames).fill(-1), lo=Math.round(P/2), hi=Math.round(P*2), cost=new Float64Array(hi+1);
    for(let d=lo;d<=hi;d++) cost[d]=100*Math.log(d/P)**2;
    for(let f=0;f<frames;f++){ let top=0; for(let d=lo;d<=hi&&d<=f;d++){ const v=best[f-d]-cost[d]; if(v>top){ top=v; from[f]=f-d; } } best[f]=top+(local[f]+.5*(local[f-1]||0)+.5*(local[f+1]||0))/sd; }
    let end=frames-1; for(let f=Math.max(0,Math.floor(frames-P*1.5));f<frames;f++) if(best[f]>best[end]) end=f;
    const t=[]; for(let f=end;f>=0;f=from[f]) t.push(p.time(f)); t.reverse(); if(t.length<8) return none;
    const hits=t.map(b=>p.attack(b)), strong=.25*median(hits.map(h=>h.most));
    const step=median(t.slice(1).map((v,i)=>v-t[i])), num=[0]; for(let i=1;i<t.length;i++) num.push(num[i-1]+Math.max(1,Math.round((t[i]-t[i-1])/step)));
    const ok=t.map((v,i)=>i).filter(i=>hits[i].at!==null&&hits[i].most>strong), fit=ok.length>7&&line(ok.map(i=>num[i]),ok.map(i=>hits[i].at),.02), on=fit?ok.filter(i=>Math.abs(hits[i].at-fit.a-fit.b*num[i])<.03).length/ok.length:0;
    if(fit&&on>=.6){ const beats=[]; for(let k=Math.ceil((-.03-fit.a)/fit.b);fit.a+k*fit.b<dur;k++) beats.push(Math.max(0,fit.a+k*fit.b)); return {bpm:60/fit.b,beats,steady:true,conf:on}; }
    // Played by hand: each beat from the few around it, so one early or late hit does not move it.
    if(ok.length<8) return none;
    const beats=[]; for(let k=0;k<=num[num.length-1];k++){ const w=ok.filter(i=>Math.abs(num[i]-k)<=4), l=w.length>3&&line(w.map(i=>num[i]),w.map(i=>hits[i].at),.015); beats.push(l?l.a+l.b*k:t[0]+k*step); }
    for(let i=1;i<beats.length;i++) if(beats[i]<=beats[i-1]) beats[i]=beats[i-1]+step*.5;
    while(beats[0]-step>0) beats.unshift(beats[0]-step); while(beats[beats.length-1]+step<dur) beats.push(beats[beats.length-1]+step);
    return {bpm:60/median(beats.slice(1).map((v,i)=>v-beats[i])),beats,steady:false,conf:.6*ok.length/t.length}; }

  const dot=(a,b)=>{ let s=0; for(let k=0;k<a.length;k++) s+=a[k]*b[k]; return s; };
  // What sounds in each beat, of the whole song or of any part of it.
  function hear(ch,sr,g,p=pulse(ch,sr)){
    const n=g.beats.length, {x,rate}=p;
    // `notes`: how strong each of the 53 notes from A2 up is in each beat, against that beat's own average, so that two beats are alike
    // only when the same notes sound. `rhythm`: what is struck on each quarter of the beat, the low end counted on its own.
    const notes=Array.from({length:n},()=>new Float64Array(53)), rhythm=Array.from({length:n},()=>new Float64Array(8)), energy=new Float64Array(n), size=4096, hop=2048, key=[]; for(let k=0;k<size/2;k++) key.push(k?Math.round(12*Math.log2(k*rate/size/110)):-1);
    let b=0; eachSpectrum(x,size,hop,(m,f)=>{ const t=(f*hop+size/2)/rate; while(b+1<n&&g.beats[b+1]<=t) b++; if(!n||t<g.beats[0]) return; for(let k=1;k<size/2;k++) if(key[k]>=0&&key[k]<53) notes[b][key[k]]+=Math.sqrt(m[k]); });
    const even=v=>{ const a=v.reduce((s,q)=>s+q,0)/v.length; let l=0; for(let k=0;k<v.length;k++){ v[k]-=a; l+=v[k]*v[k]; } l=Math.sqrt(l)||1; for(let k=0;k<v.length;k++) v[k]/=l; };
    for(let i=0;i<n;i++){ even(notes[i]); const t0=g.beats[i], t1=g.beats[i+1]||t0+60/g.bpm, a=Math.round(t0*rate), z=Math.min(x.length,Math.round(t1*rate)); let e=0; for(let k=a;k<z;k++) e+=x[k]*x[k]; energy[i]=Math.sqrt(e/Math.max(1,z-a));
      for(let q=0;q<4;q++){ const f=Math.round(((t0+(t1-t0)*q/4)*rate-size/8)/p.hop); for(let k=f-3;k<=f+3;k++){ rhythm[i][q]=Math.max(rhythm[i][q],p.local[k]||0); rhythm[i][q+4]=Math.max(rhythm[i][q+4],3*(p.low[k]||0)); } } even(rhythm[i]); }
    return {notes,rhythm,energy}; }

  // Everything the desk needs to know about how a song goes: its beats, which of them starts a bar, where things are struck, and what
  // sounds in each beat.
  function listen(ch,sr,guess){
    const p=pulse(ch,sr), g=findBeats(ch,sr,guess,p), n=g.beats.length, {rate}=p, heard=hear(ch,sr,g,p), {notes,energy}=heard;
    const hits=[]; for(let f=1;f<p.frames-1;f++) if(p.local[f]>p.sd&&p.local[f]>=p.local[f-1]&&p.local[f]>p.local[f+1]){ const h=p.attack(p.time(f),30); if(h.at===null) continue;
      const last=hits[hits.length-1]; if(last&&h.at-last.t<.06){ if(p.local[f]>last.s){ last.t=h.at; last.s=p.local[f]; } } else hits.push({t:h.at,s:p.local[f]}); }
    // A bar starts where the low end lands and where the harmony changes. Both are averaged over the whole song for each of the four choices.
    const lowAt=i=>{ let v=0; const f=Math.round((g.beats[i]*rate-512)/p.hop); for(let k=f-4;k<=f+4;k++) v=Math.max(v,p.low[k]||0); return v; }, four=[0,0,0,0].map((z,q)=>{ let l=0,h=0,c=0; for(let i=q;i<n;i+=4){ if(!i) continue; l+=lowAt(i); h+=1-dot(notes[i],notes[i-1]); c++; } return c?[l/c,h/c]:[0,0]; });
    const share=k=>{ const s=four.reduce((a,v)=>a+v[k],0)||1; return four.map(v=>v[k]/s); }, lo=share(0), ha=share(1), score=lo.map((v,q)=>v+ha[q]); let one=score.indexOf(Math.max(...score));
    const quiet=.05*median([...energy]); while(one+8<n&&Math.max(energy[one],energy[one+1],energy[one+2],energy[one+3])<quiet) one+=4;      // silence before the song is not bar one
    return {...g,one,hits,heard}; }
  const beatTime=(g,i)=>{ const last=g.beats.length-1; return i<=last?g.beats[i]:g.beats[last]+(i-last)*60/g.bpm; };
  const barTime=(g,n)=>beatTime(g,g.one+(n-1)*4);
  const barCount=g=>Math.max(0,Math.floor((g.beats.length-g.one)/4));

  // What he said, in seconds of this song. Anything past the end stops at the end; anything wholly past it is told to him.
  function stretchOf(range,g,dur){
    if(!range) return {from:0,to:dur};
    const at=p=>p.bar?barTime(g,p.bar):p.t, bars=barCount(g), bar=240/g.bpm, starts=range.from?at(range.from):0;
    if(range.from&&range.from.bar>bars) return {problem:'The song has '+count(bars,'bar')+'.'};
    if(starts>=dur) return {problem:'The song is '+clock(Math.round(dur))+' long.'};
    if(range.end) return range.len.bars?{from:Math.max(0,barTime(g,bars+1-range.len.bars)),to:Math.min(dur,barTime(g,bars+1))}:{from:Math.max(0,dur-range.len.t),to:dur};
    const to=range.to?at(range.to):range.len?(range.len.bars?(range.from.bar?barTime(g,range.from.bar+range.len.bars):starts+range.len.bars*bar):starts+range.len.t):dur;
    return {from:starts,to:Math.min(dur,to)}; }

  // The best place for a loop: bars that the song itself plays again, that are not near silence, and whose last beat leads back to the
  // first. Bars are only compared here, to choose some. Nothing is separated by repetition.
  function bestLoops(g,heard,bars,within,n=3){
    const total=barCount(g), len=bars*4, loud=median([...heard.energy]), alike=(a,b)=>.6*dot(heard.notes[a],heard.notes[b])+.4*dot(heard.rhythm[a],heard.rhythm[b]);
    const all=[];
    for(let bar=1;bar+bars-1<=total;bar++){ const i=g.one+(bar-1)*4; if(within&&(g.beats[i]<within.from-.05||barTime(g,bar+bars)>within.to+.05)) continue;
      let back=-1; for(let o=1;o+bars-1<=total;o++) if(Math.abs(o-bar)>=bars||(bars>total/2&&o!==bar)){ const j=g.one+(o-1)*4; let s=0; for(let k=0;k<len;k++) s+=alike(i+k,j+k); back=Math.max(back,s/len); }
      let e=0; for(let k=0;k<len;k++) e+=heard.energy[i+k]/len; const seam=i>0?alike(i+len-1,i-1):.5;
      all.push({bar,bars,score:(back+.1*seam)*Math.min(1,e/(.6*loud||1))}); }      // only a stretch well below the song's usual level is marked down
    const out=[]; for(const x of all.sort((a,b)=>b.score-a.score||a.bar-b.bar)) if(out.length<n&&out.every(y=>Math.abs(y.bar-x.bar)>=bars)) out.push(x);
    return out; }

  // ---------- stretch and pitch ----------
  // Sound cut into overlapping pieces, two channels at once: one rides in the real half of the transform, the other in the imaginary.
  // `see(re,im,at)` is given each piece's spectrum; what it leaves there is what comes back, laid down centred on sample `at` of `out`.
  function pieces(ch,size,hop,outLen,where,see){
    const go=fft(size), win=hann(size), h=size/2, l=ch[0], r=ch[1]||ch[0], n=l.length, out=[new Float32Array(outLen),new Float32Array(outLen)], re=new Float64Array(size), im=new Float64Array(size), gain=1/(1.5*size/hop/4*size);
    const load=(c,a,b)=>{ for(let i=0,p=c-h;i<size;i++,p++){ const w=p>=0&&p<n?win[i]:0; a[i]=w?l[p]*w:0; b[i]=w?r[p]*w:0; } go(a,b); };
    for(let j=0,at=hop-h;at<outLen+h;j++,at+=hop){ load(Math.round(where(at)),re,im); see(re,im,j,load,Math.round(where(at)));
      for(let i=0;i<size;i++) im[i]=-im[i]; go(re,im);                       // back again: the inverse is the forward one, mirrored
      for(let i=0,p=at-h;i<size;i++,p++) if(p>=0&&p<outLen){ const w=win[i]*gain; out[0][p]+=re[i]*w; out[1][p]-=im[i]*w; } }
    return ch.length>1?out:[out[0]]; }
  // What rings: sound that stays the same from moment to moment. What is left over is what strikes. The two add back up exactly.
  function ringing(ch){
    const size=2048, hop=512, h=size/2, n=ch[0].length, frames=[], mid=17, half=8;
    pieces(ch,size,hop,n,a=>a,(re,im)=>{ const m=new Float32Array(h+1); for(let k=0;k<=h;k++){ const j=(size-k)%size; m[k]=Math.hypot(re[k]+re[j],im[k]-im[j])+Math.hypot(im[k]+im[j],re[j]-re[k]); } frames.push(m); });
    const run=(get,len,set)=>{ const w=[]; const add=v=>{ let i=w.length; while(i&&w[i-1]>v) i--; w.splice(i,0,v); }; for(let i=0;i<Math.min(half,len);i++) add(get(i));
      for(let i=0;i<len;i++){ if(i+half<len) add(get(i+half)); if(i-half-1>=0) w.splice(w.indexOf(get(i-half-1)),1); set(i,w[w.length>>1]); } };
    const long=frames.map(()=>new Float32Array(h+1)), mask=frames.map(()=>new Float32Array(h+1));
    for(let k=0;k<=h;k++) run(f=>frames[f][k],frames.length,(f,v)=>{ long[f][k]=v; });
    frames.forEach((m,f)=>run(k=>m[k],h+1,(k,v)=>{ const a=long[f][k]**2; mask[f][k]=a/(a+v*v+1e-12); }));
    return pieces(ch,size,hop,n,a=>a,(re,im,j)=>{ const m=mask[j]; for(let k=0;k<size;k++){ const g=m[k<=h?k:size-k]; re[k]*=g; im[k]*=g; } }); }
  // Ringing sound at a new speed: each piece is turned so that every tone in it carries on from where the piece before left it. A tone and
  // the smear around it turn together, and both speakers turn by the same amount, so nothing goes hollow and nothing moves.
  function turned(ch,ratio,outLen){
    const size=4096, hop=1024, h=size/2, bre=new Float64Array(size), bim=new Float64Array(size), A=[0,1].map(()=>[new Float64Array(h+1),new Float64Array(h+1)]), B=[0,1].map(()=>[new Float64Array(h+1),new Float64Array(h+1)]), Y=[0,1].map(()=>[new Float64Array(h+1),new Float64Array(h+1)]), mag=new Float64Array(h+1);
    const apart=(re,im,o)=>{ for(let k=0;k<=h;k++){ const j=(size-k)%size; o[0][0][k]=(re[k]+re[j])/2; o[0][1][k]=(im[k]-im[j])/2; o[1][0][k]=(im[k]+im[j])/2; o[1][1][k]=(re[j]-re[k])/2; } };
    return pieces(ch,size,hop,outLen,a=>a/ratio,(re,im,j,load,at)=>{
      apart(re,im,A); if(!j){ for(const c of [0,1]) for(const q of [0,1]) Y[c][q].set(A[c][q]); return; }
      load(at-hop,bre,bim); apart(bre,bim,B);
      for(let k=0;k<=h;k++) mag[k]=A[0][0][k]**2+A[0][1][k]**2+A[1][0][k]**2+A[1][1][k]**2;
      const tops=[]; for(let k=1;k<h;k++) if(mag[k]>mag[k-1]&&mag[k]>=mag[k+1]&&(k<2||mag[k]>mag[k-2])&&(k>h-2||mag[k]>=mag[k+2])) tops.push(k); if(!tops.length) tops.push(1);
      let k=0; tops.forEach((p,i)=>{ const next=tops[i+1]; let to=h+1; if(next){ to=p; for(let q=p;q<=next;q++) if(mag[q]<mag[to]) to=q; }
        const c=A[0][0][p]**2+A[0][1][p]**2>=A[1][0][p]**2+A[1][1][p]**2?0:1, yr=Y[c][0][p], yi=Y[c][1][p], xr=B[c][0][p], xi=B[c][1][p]; let cr=yr*xr+yi*xi, ci=yi*xr-yr*xi; const l=Math.hypot(cr,ci); if(l>1e-20){ cr/=l; ci/=l; } else { cr=1; ci=0; }
        for(;k<to;k++) for(const s of [0,1]){ const a=A[s][0][k], b=A[s][1][k]; A[s][0][k]=a*cr-b*ci; A[s][1][k]=a*ci+b*cr; } });
      for(const c of [0,1]) for(const q of [0,1]) Y[c][q].set(A[c][q]);
      for(let i=0;i<=h;i++){ const m=(size-i)%size, lr=A[0][0][i], li=i&&i<h?A[0][1][i]:0, rr=A[1][0][i], ri=i&&i<h?A[1][1][i]:0; re[i]=lr-ri; im[i]=li+rr; if(m!==i){ re[m]=lr+ri; im[m]=rr-li; } } }); }

  // Struck sound at a new speed: laid down in short grains. For a moment after each strike the clock runs at its own pace, so the hit
  // itself is copied whole, and the time is made up in what follows it. Each grain is slid a little to where it best carries on from the
  // one before, so a drum that rings on keeps its note.
  function grains(ch,ratio,outLen,sr){
    const n=ch[0].length, step=Math.round(sr*.003), size=2*Math.round(sr*.01), hop=size/2, slide=Math.round(sr*.008), level=[], sum=ch[0].map((v,i)=>ch.length>1?v+ch[1][i]:v); for(let i=0;i+step<=n;i+=step){ let e=0; for(const c of ch) for(let k=i;k<i+step;k++) e+=c[k]*c[k]; level.push(Math.sqrt(e/step)); }
    const rise=level.map((v,i)=>v-Math.max(level[i-1]||0,level[i-2]||0,level[i-3]||0)), big=.12*Math.max(...rise), hits=[]; rise.forEach((v,i)=>{ if(v>big&&(!hits.length||i-hits[hits.length-1]>13)) hits.push(i); });
    const marks=[[0,0]], lead=2*step; hits.forEach((i,q)=>{ const a=Math.max(0,i*step-lead), b=(hits[q+1]===undefined?n:hits[q+1]*step-lead), keep=Math.min(Math.round(sr*.05),Math.floor(.7*(b-a)*Math.min(1,ratio))), o=Math.round(a*ratio); if(o>marks[marks.length-1][0]) marks.push([o,a]); marks.push([o+keep,a+keep]); }); marks.push([outLen,n]);
    const win=hann(size), out=ch.map(()=>new Float32Array(outLen)); let m=0, was=null;
    for(let at=0;at<outLen+hop;at+=hop){ while(m<marks.length-2&&marks[m+1][0]<=at) m++; const [o0,i0]=marks[m], [o1,i1]=marks[m+1], whole=i1-i0===o1-o0; let from=Math.round(i0+(at-o0)*(i1-i0)/Math.max(1,o1-o0))-hop;
      if(was!==null&&!whole){ const next=was+hop; let top=-Infinity, best=from; const room=Math.min(slide,Math.max(0,i1-hop-from));      // never slid into the next hit
        for(let d=-slide;d<=room;d+=4){ let s=0,e=1e-9; for(let i=0;i<hop;i+=4){ const a=sum[next+i]||0, b=sum[from+d+i]||0; s+=a*b; e+=b*b; } const v=s/Math.sqrt(e)-Math.abs(d)*1e-6; if(v>top){ top=v; best=from+d; } } from=best; }
      ch.forEach((c,q)=>{ for(let i=0;i<size;i++){ const p=at-hop+i, s=from+i; if(p>=0&&p<outLen&&s>=0&&s<n) out[q][p]+=c[s]*win[i]; } }); was=from; }
    return out; }

  // Longer or shorter without changing a note. Drums on their own ('beat') are struck sound through and through. In anything else, what
  // rings and what strikes are re-timed apart, because each is ruined by the way the other has to be done.
  function stretch(ch,ratio,sr,kind){
    const out=Math.round(ch[0].length*ratio); if(Math.abs(ratio-1)<1e-4) return ch.map(c=>c.slice());
    if(kind==='beat') return grains(ch,ratio,out,sr);
    const ring=ringing(ch), strike=ch.map((c,i)=>c.map((v,k)=>v-ring[i][k])), a=turned(ring,ratio,out), b=grains(strike,ratio,out,sr);
    return a.map((c,i)=>{ for(let k=0;k<out;k++) c[k]+=b[i][k]; return c; }); }

  // The same sound read `step` times as fast, between the samples too. Whatever would end up above what the file can hold is taken out first.
  function readAt(c,step,outLen){
    const cut=Math.min(1,1/step)*.97, half=Math.ceil(16/cut), fine=256, table=new Float64Array((half+1)*fine+1); for(let i=0;i<table.length;i++){ const x=i/fine, w=x<half?.5+.5*Math.cos(Math.PI*x/half):0; table[i]=(x?Math.sin(Math.PI*x*cut)/(Math.PI*x):cut)*w; }
    const out=new Float32Array(outLen), n=c.length;
    for(let i=0;i<outLen;i++){ const at=i*step, k0=Math.floor(at); let s=0; for(let k=Math.max(0,k0-half+1);k<=k0+half&&k<n;k++){ const d=Math.abs(at-k)*fine, j=d|0; s+=c[k]*(table[j]+(d-j)*(table[j+1]-table[j])); } out[i]=s; }
    return out; }
  // Higher or lower without changing the length: stretched by as much as it will then be sped up.
  function pitch(ch,semis,sr,kind){
    if(!semis) return ch.map(c=>c.slice()); const f=2**(semis/12);
    return stretch(ch,f,sr,kind).map(c=>readAt(c,f,ch[0].length)); }

  // ---------- chops ----------
  // Where to cut a stretch of bars: seconds of the song, and how many of its beats each piece is worth. Sixteen at most, one for each pad.
  function chopsOf(g,{bar,bars,by}){
    const first=g.one+(bar-1)*4, total=bars*4, at=b=>beatTime(g,first+b);
    if(by!=='hit'){ let unit={beat:1,half:2,bar:4}[by]||total; while(total/unit>16) unit*=2; return Array.from({length:total/unit},(x,k)=>({from:at(k*unit),to:at((k+1)*unit),beats:unit})); }
    // By hit: the strongest strikes, each cut just ahead of its sound and counted to the nearest sixteenth note.
    const place=t=>{ let k=0; while(k+1<total&&at(k+1)<=t) k++; return Math.round(4*(k+(t-at(k))/(at(k+1)-at(k))))/4; }, cuts=[{t:at(0),b:0}];
    for(const h of g.hits.filter(h=>h.t>at(0)&&h.t<at(total)).sort((a,b)=>b.s-a.s)){ const b=place(h.t); if(cuts.length<16&&b>0&&b<total&&cuts.every(c=>c.b!==b)) cuts.push({t:h.t-.004,b}); }
    cuts.sort((a,b)=>a.b-b.b); return cuts.map((c,i)=>{ const n=cuts[i+1]||{t:at(total),b:total}; return {from:c.t,to:n.t,beats:n.b-c.b}; }); }

  // The order he set, played out as one loop: whole bars at his tempo, to the sample. `slots` is a list of {c: which chop, semis, rev} and
  // {rest: beats}. Chops that already follow each other in the song are kept in one piece. Drums keep their own pitch.
  function renderFlip(flip,chops,{parts,sr,bpm}){
    const speed=flip.speed||1, runs=[]; let beat=0;
    for(const s of flip.slots){ if(s.rest){ beat+=s.rest; continue; } const c=chops[s.c], semis=(s.semis||0)+(flip.semis||0), last=runs[runs.length-1];
      if(last&&last.end===beat&&last.c+1===s.c&&last.semis===semis&&!last.rev&&!s.rev){ last.c=s.c; last.to=c.to; last.end+=c.beats; } else runs.push({c:s.c,from:c.from,to:c.to,semis,rev:!!s.rev,start:beat,end:beat+c.beats}); beat+=c.beats; }
    let when=0; const spots=[], bars=Math.max(1,Math.ceil(beat/speed/4-1e-6)), at=b=>Math.round(b/speed*60/bpm*sr), loop=Math.round(bars*240/bpm*sr), fade=Math.round(sr*.005), tail=Math.round(sr*.1), out=[new Float32Array(loop+tail),new Float32Array(loop+tail)];
    for(const s of flip.slots){ const n=s.rest||chops[s.c].beats; if(!s.rest) spots.push({from:at(when),to:at(when+n)}); when+=n; }      // where each piece sits, for the pads
    for(const run of runs){ const a=at(run.start), len=at(run.end)-a, src=Math.round(run.from*sr), n=Math.round((run.to-run.from)*sr), edge=Math.ceil(sr*.06), ratio=len/n;
      for(const name in parts){ const ch=parts[name], got=[0,1].map(k=>{ const c=ch[k]||ch[0], x=new Float32Array(n+2*edge), lo=Math.max(0,src-edge); x.set(c.subarray(lo,Math.min(c.length,src+n+edge)),lo-(src-edge)); return run.rev?x.reverse():x; });
        const drums=name==='drums', semis=drums?0:run.semis, f=2**(semis/12); let y=stretch(got,ratio*f,sr,drums?'beat':'tone'); if(semis) y=y.map(c=>readAt(c,f,Math.round((n+2*edge)*ratio)));
        // Each piece fades in over the last few thousandths of a second of the one before it, so its own first sound is already at full level.
        const lead=Math.round(edge*ratio); for(let i=-fade;i<len;i++){ const g=i<0?(i+fade)/fade:i>=len-fade?(len-i)/fade:1, p=((a+i)%loop+loop)%loop; for(const k of [0,1]) out[k][p]+=g*(y[k][lead+i]||0); } } }
    let peak=0; for(const c of out) for(let i=0;i<loop;i++) peak=Math.max(peak,Math.abs(c[i])); if(peak>.98) for(const c of out) for(let i=0;i<loop;i++) c[i]*=.98/peak;
    for(const c of out) c.copyWithin(loop,0,tail);                       // the start again, so a player that reads a little past the end finds the right sound there
    return {ch:out,loop,bars,spots}; }

  // ---------- three ideas ----------
  // How far to move one key into another, the short way round. A minor key counts as the major key that shares its notes.
  const keyShift=(from,to)=>{ if(!from||!to) return 0; const home=k=>k.key+(k.mode==='minor'?3:0), d=((home(to)-home(from))%12+12)%12; return d>6?d-12:d; };
  // Ways to use this song and nothing else, each worked out from what was heard in it: which bars come back, which part is playing where,
  // how far its key is from his. Every one of them leaves the voice room: rests, or nothing playing where a voice sits.
  function ideas({g,heard,from,to}){
    const total=barCount(g), level=n=>median([...heard[n].energy].filter((v,i)=>i>=g.one)), loudest=Math.max(1e-9,...Object.keys(heard).map(level)), here=n=>heard[n]&&Math.max(...heard[n].energy)>.03*loudest, shift=keyShift(from,to);
    const sum=names=>({notes:heard[names[0]].notes,rhythm:heard[names[0]].rhythm,energy:heard[names[0]].energy.map((v,i)=>names.reduce((a,n)=>a+heard[n].energy[i],0))});
    const best=(names,bars)=>{ let n=bars; while(n>1&&n>total) n/=2; const b=bestLoops(g,sum(names),n)[0]||{bar:1,bars:n}; return {bar:b.bar,bars:n}; };
    const out=[], split=here('drums')||here('bass')||here('melody'), tune=['melody','instrumental','vocals'].filter(here)[0], atoms=ns=>new Set(ns.flatMap(n=>PARTS[n].of)),
      push=i=>{ if(out.length<3){ const used=atoms(i.parts); out.push({semis:0,speed:1,...i,without:named(new Set([...atoms(Object.keys(heard))].filter(x=>!used.has(x))))}); } };
    const pocket=['drums','bass'].filter(here);
    if(split&&pocket.length){ const b=best(pocket,4); push({name:'The pocket',parts:pocket,...b,by:'whole',slots:[{c:0}],how:'as they are. The whole middle is yours'}); }
    else if(tune){ const b=best([tune],4); if(b.bars===4) push({name:'Three and a gap',parts:[tune],...b,by:'bar',slots:[{c:0},{c:1},{c:2},{rest:4}],how:'for three bars. The fourth is yours'}); }
    if(tune){ const b=best([tune],2), half=[]; for(let k=0;k<b.bars;k++) half.push({c:2*k},{rest:2}); push({name:'Call and answer',parts:[tune],...b,by:'half',slots:half,semis:shift,how:'for half of each bar, then silence for your answer'}); }
    const shout=here('adlibs')&&here('drums');
    if(shout){ const e=heard.adlibs.energy; let k=g.one; for(let i=g.one;i<g.one+total*4;i++) if(e[i]>e[k]) k=i; const bar=Math.floor((k-g.one)/4)+1, beat=(k-g.one)%4;
      push({name:'One shout',parts:['adlibs'],bar,bars:1,by:'beat',slots:[{c:beat},{rest:1},{rest:1},{c:beat,semis:-5}],how:'on the first beat, and lower on the last. The rest of the bar is yours'}); }
    if(tune){ const names=[tune,...(tune==='melody'&&here('bass')?['bass']:[])], b=best(names,1); push({name:'Turned around',parts:names,...b,by:'beat',slots:[{c:2},{c:0},{rest:1},{c:1,rev:true}],semis:shift,speed:.5,how:'at half speed, its beats in a new order and the last one backwards. One beat in four is yours'}); }
    if(tune&&out.length<3){ const b=best([tune],1); push({name:'One bar on, one bar off',parts:[tune],...b,by:'whole',slots:[{c:0},{rest:4}],semis:shift,how:'for one bar, then a bar for you'}); }
    return out; }
  function sayIdea(i){
    const name=n=>PARTS[n].say, bars=i.bars===1?'Bar '+i.bar:'Bars '+i.bar+' to '+(i.bar+i.bars-1);
    return bars+'. '+(t=>t[0].toUpperCase()+t.slice(1))(list(i.parts.map(name)))+' '+i.how+'.'+(i.semis?' Moved '+(i.semis>0?'up ':'down ')+Math.abs(i.semis)+' to sit in your song\u2019s key.':'')+(i.without.length?' Leaves out '+list(i.without.map(n=>'the '+NAMED[n]))+'.':' Leaves out nothing.'); }

  // ---------- ad-libs ----------
  // What the voice holds besides the lead, told apart by plain rules and no model: it answers in a gap, quieter than the singing around it,
  // or it stands off to one side while the lead stands in the middle. The result is a list of clips for him to judge, never a verdict.
  const loudness=e=>10*Math.log10(e+1e-12), share=(a,p)=>a.length?Float64Array.from(a).sort()[Math.min(a.length-1,Math.floor(p*a.length))]:null;
  // The voice as middle and sides at half the rate, with the lead brought to the exact middle first if it stands a little off it.
  function middleAndSides(ch){
    const l=ch[0], r=ch[1]||ch[0], n=l.length>>1, mid=new Float32Array(n), side=new Float32Array(n), blocks=[]; for(let i=0;i+2048<=l.length;i+=2048){ let a=0,b=0; for(let k=i;k<i+2048;k+=2){ a+=l[k]*l[k]; b+=r[k]*r[k]; } blocks.push([a+b,a,b]); }
    const loud=share(blocks.map(b=>b[0]),.95)*.1, lean=median(blocks.filter(b=>b[0]>loud&&b[2]>0).map(b=>Math.sqrt(b[1]/b[2]))), even=lean>.5&&lean<2?lean:1;
    for(let i=0;i<n;i++){ const a=(l[2*i]+l[2*i+1])/4, b=even*(r[2*i]+r[2*i+1])/4; mid[i]=a+b; side[i]=a-b; } return {mid,side,even}; }
  // Both at once, piece by piece: how loud each pitch is in the middle and at the sides, and whether the two move together (`both`).
  function eachPair(x,y,size,hop,frames,see){
    const go=fft(size), win=hann(size), re=new Float64Array(size), im=new Float64Array(size), h=size/2, X=new Float64Array(h), Y=new Float64Array(h), both=new Float64Array(h);
    for(const f of frames){ const p=f*hop; for(let i=0;i<size;i++){ re[i]=x[p+i]*win[i]; im[i]=y[p+i]*win[i]; } go(re,im);
      for(let k=1;k<h;k++){ const j=size-k, a=re[k]+re[j], b=im[k]-im[j], c=im[k]+im[j], d=re[j]-re[k]; X[k]=(a*a+b*b)/4; Y[k]=(c*c+d*d)/4; both[k]=(a*c+b*d)/4; } see(X,Y,f,both); } }
  // How much of the lead comes back from the sides, as every room does: the usual share, over the moments where the voice is loud.
  function roomOf(mid,side,size,hop){
    const loud=[]; for(let p=0,f=0;p+size<=mid.length;p+=4*hop,f+=4){ let e=0; for(let i=p;i<p+size;i+=4) e+=mid[i]*mid[i]; loud.push([f,e]); } const past=.1*(share(loud.map(x=>x[1]),.98)||0), use=loud.filter(x=>x[1]>past), step=Math.max(1,Math.floor(use.length/500)), some=[];
    eachPair(mid,side,size,hop,use.filter((x,i)=>i%step===0).map(x=>x[0]),(X,Y)=>{ let most=0, a=0, b=0; for(let k=4;k<X.length;k++) most=Math.max(most,X[k]); for(let k=4;k<X.length;k++) if(X[k]>.04*most){ a+=X[k]; b+=Y[k]; } if(a) some.push(b/a); });
    return some.length?median(some):0; }
  function findAdlibs(ch,sr){
    const {mid,side}=middleAndSides(ch), rate=sr/2, size=1024, hop=256, fps=rate/hop, total=Math.max(0,Math.floor((mid.length-size)/hop)+1), all=new Float64Array(total), secs=s=>Math.round(s*fps), at=f=>(f*hop+size/2)/rate; if(total<8) return [];
    for(let f=0;f<total;f++){ let e=0; for(let i=f*hop+size/2-hop,to=i+2*hop;i<to;i++) e+=mid[i]*mid[i]+side[i]*side[i]; all[f]=loudness(e/(2*hop)); }
    const top=share(all,.99), sung=f=>all[f]>top-45, near=8; if(top<-70) return [];
    // How loud the lead is around each moment: the quieter of what came before and what comes after, so a soft verse next to a loud chorus is still the lead.
    const grid=secs(.25), refs=[]; for(let f=0;f<total+grid;f+=grid){ const look=(a,b)=>{ const v=[]; for(let i=Math.max(0,a);i<Math.min(total,b);i+=2) if(sung(i)) v.push(all[i]); return v.length>.2*fps?share(v,.7):Infinity; }, r=Math.min(look(f-secs(near),f),look(f,f+secs(near))); refs.push(r<Infinity?r:top-3); }
    const lead=f=>refs[Math.round(f/grid)], wide=5, smooth=all.map((v,f)=>{ let m=v; for(let i=Math.max(0,f-wide);i<=Math.min(total-1,f+wide);i++) m=Math.max(m,all[i]); return m; });
    const said=new Uint8Array(total), loud=f=>f>=0&&f<total&&!said[f]&&smooth[f]>lead(f)-5, runs=(on,hole,least)=>{ const out=[]; for(let f=0;f<total;f++) if(on(f)){ const r=out[out.length-1]; if(r&&f-r[1]<=hole&&!r.shut) r[1]=f; else out.push([f,f]); } return out.filter(r=>r[1]-r[0]>=least); };
    const clips=[], top2=(a,b,v)=>{ const s=[]; for(let f=a;f<=b;f++) s.push(v[f]); return share(s,.8); };
    // A word that stands by itself is judged whole: one loud moment in it comes close to the lead, and all of it still stands lower than the
    // lead's own words do.
    for(const [a,b] of runs(f=>all[f]>lead(f)-22,secs(.25),secs(.2))) if(b-a<secs(3)&&lead((a+b)>>1)-top2(a,b,all)>=3) said.fill(1,a,b+1);
    // In a gap: sung, but well under the lead. Next to a loud phrase only what rises again counts, so the lead dying away is not an answer.
    // A stop of under 0.4 s inside a phrase is no gap: what sounds in it is an s or a t of the lead, or its echo.
    const pause=secs(.4), low=f=>said[f]||all[f]<=lead(f)-5;
    for(let [a,b] of runs(f=>all[f]>lead(f)-30&&!loud(f),secs(.15),secs(.1))){
      let p=a, q=b; while(p>=0&&b-p<pause&&low(p)) p--; while(q<total&&q-a<pause&&low(q)) q++; if(p>=0&&q<total&&q-p<pause) continue;
      if(loud(a-1)){ let low=Math.max(0,a-wide), f=low; for(;f<=b&&all[f]<all[low]+4;f++) if(all[f]<all[low]) low=f; if(f>b) continue; a=low; }
      if(loud(b+1)){ let low=Math.min(total-1,b+wide), f=low; for(;f>=a&&all[f]<all[low]+4;f--) if(all[f]<all[low]) low=f; if(f<a) continue; b=low; }
      const level=top2(a,b,all), under=lead((a+b)>>1)-level; while(a<b&&all[a]<level-26) a++; while(b>a&&all[b]<level-26) b--;
      if(b-a>=secs(.12)&&under>=(said[(a+b)>>1]?3:5)&&under<=25) clips.push({from:at(a),to:at(b),how:'gap',db:-under,conf:Math.max(.2,.9-(under<9?(9-under)*.1:(under-9)*.06))}); }
    // Off to one side: more at the sides, at some pitch, than the lead and the room around it would put there. A room scatters every pitch
    // its own way; one singer off to the side leans the same way at all of them. Short of that, only far more than any room does will count.
    if(ch.length>1){ const h=size/2, first=4, scale=2/(size*size*.375), room=roomOf(mid,side,size,hop), held=new Float64Array(h), fade=10**(-4/fps), extra=new Float64Array(total), far=new Float64Array(total), lean=new Float64Array(total), votes=new Float64Array(total);
      eachPair(mid,side,size,hop,Array.from({length:total},(x,f)=>f),(X,Y,f,both)=>{ let e=0, g=0; for(let k=first;k<h;k++){ held[k]=Math.max(X[k],held[k]*fade); const d=Y[k]-4*room*held[k]; if(d>0){ e+=d; g+=Math.max(0,Y[k]-16*room*held[k]); const w=Math.sqrt(d); votes[f]+=w; lean[f]+=w*both[k]/Math.sqrt(X[k]*Y[k]+1e-20); } } extra[f]=loudness(e*scale); far[f]=loudness(g*scale); });
      for(const [a,b] of runs(f=>extra[f]>lead(f)-26,secs(.15),secs(.2))){ const level=top2(a,b,extra), over=level-lead((a+b)>>1)+26; if(over<3) continue;
        let l=0, v=0; for(let f=a;f<=b;f++){ l+=lean[f]; v+=votes[f]; } if(Math.abs(l)<.66*v&&top2(a,b,far)<level-6) continue;
        const from=at(a), to=at(b), same=clips.filter(c=>Math.min(c.to,to)-Math.max(c.from,from)>0); if(same.some(c=>c.to-c.from>=to-from-.1)) continue; for(const c of same) clips.splice(clips.indexOf(c),1);
        clips.push({from,to,how:'side',db:level-lead((a+b)>>1),conf:Math.min(1,.4+(over-3)*.05)}); } }
    return clips.sort((a,b)=>a.from-b.from); }
  // The sides without the echo of the lead: at each pitch, what the lead has just sung there leaves an echo of about its usual share, and
  // only what stands above that is kept.
  function withoutRoom(side,lead,room,sr){
    const size=2048, hop=512, h=size/2, held=new Float64Array(h+1), fade=10**(-4*hop/sr);
    return pieces([side,lead],size,hop,side.length,a=>a,(re,im)=>{ for(let k=0;k<=h;k++){ const j=(size-k)%size, a=(re[k]+re[j])/2, b=(im[k]-im[j])/2, c=(im[k]+im[j])/2, d=(re[j]-re[k])/2;
      held[k]=Math.max(c*c+d*d,held[k]*fade); const own=a*a+b*b, g=Math.max(0,1-2.5*room*held[k]/(own+1e-20)); re[k]=a*g; im[k]=b*g; re[j]=re[k]; im[j]=-im[k]; } })[0]; }
  // The voice in two: what is in the clips, and the rest. In a gap everything belongs to the clip. Over the lead, left minus right leaves
  // nothing of what stands in the middle; what remains is put back where the ad-lib stood, and taken off the lead.
  function splitAdlibs(ch,sr,clips){
    const n=ch[0].length, ad=ch.map(()=>new Float32Array(n)), fade=Math.round(sr*.005), size=2048, hop=512, l=ch[0], r=ch[1]||ch[0]; let place=null;
    for(const c of clips){ const a=Math.max(0,Math.round(c.from*sr)-fade), b=Math.min(n,Math.round(c.to*sr)+fade), len=b-a; if(len<2*fade) continue; const edge=i=>Math.min(1,i/fade,(len-i)/fade);
      if(c.how!=='side'||ch.length<2){ ch.forEach((x,q)=>{ for(let i=0;i<len;i++) ad[q][a+i]=x[a+i]*edge(i); }); continue; }
      place=place||(()=>{ const v=middleAndSides(ch); return {...v,room:roomOf(v.mid,v.side,size/2,hop/2)}; })();
      // How far to the side it stands: the middle over the sides, at the pitches where the sides are strong.
      const votes=[], frames=[]; for(let f=Math.ceil(a/hop);f*hop+size<=b;f++) frames.push(f); eachPair(place.mid,place.side,size/2,hop/2,frames,(X,Y,f,both)=>{ let most=0; for(let k=4;k<Y.length;k++) most=Math.max(most,Y[k]); for(let k=4;k<Y.length;k++) if(Y[k]>.02*most) votes.push([both[k]/Y[k],Y[k]]); });
      votes.sort((x,y)=>x[0]-y[0]); let half=votes.reduce((s,x)=>s+x[1],0)/2, k=1; for(const [q,w] of votes){ k=q; half-=w; if(half<=0) break; } k=Math.max(-8,Math.min(8,k));
      const pad=size, mid=new Float32Array(len+2*pad); let side=new Float32Array(len+2*pad); for(let i=0;i<side.length;i++){ const p=a-pad+i; if(p>=0&&p<n){ side[i]=(l[p]-place.even*r[p])/2; mid[i]=(l[p]+place.even*r[p])/2-k*side[i]; } }
      if(place.room>1e-6) side=withoutRoom(side,mid,place.room,sr);
      for(let i=0;i<len;i++){ const s=side[pad+i]*edge(i); ad[0][a+i]=s*(k+1); ad[1][a+i]=s*(k-1)/place.even; } }
    return {ad,lead:ch.map((x,q)=>x.map((v,i)=>v-ad[q][i]))}; }

  // ---------- the name of an export ----------
  // Artist - Title (Part) | Vibe Vibe | BPM BPM. Nothing is filled in for him: a field he has not given stops the name.
  const tidy=s=>String(s||'').replace(/[\\/:*?"<>|\u0000-\u001f\u007f]+/g,' ').replace(/\s+/g,' ').trim().replace(/^\.+/,'').trim();
  const nameNeeds=n=>['artist','title','vibe'].filter(k=>!tidy(n[k])).concat(+n.bpm>0?[]:['bpm']);
  function fileName(n){
    if(nameNeeds(n).length) return '';
    const vibe=tidy(n.vibe).replace(/(^| )(\p{L})/gu,(m,a,b)=>a+b.toUpperCase()), tail=' ('+tidy(n.part)+') | '+vibe+' | '+Math.round(n.bpm)+' BPM.'+n.ext, size=s=>new TextEncoder().encode(s).length;
    let head=tidy(n.artist)+' - '+tidy(n.title); while(size(head+tail)>240) head=[...head].slice(0,-1).join('').trimEnd();     // a Mac's limit is 255 bytes
    return head+tail; }

  const TAGS={mine:'Mine',licensed:'Licensed',demo:'Demo Only'};       // what he says about a recording; Demo Only until he says otherwise
  // ---------- what stays in this browser ----------
  // The loops he put in his songs, by id, and the parts he ticked of the latest song. Both in this browser's own store, sent nowhere.
  let shelf=null;
  const shelves=()=>shelf||(shelf=new Promise((ok,no)=>{ const r=indexedDB.open('aura-desk',1); r.onupgradeneeded=()=>{ for(const s of ['loops','parts']) r.result.createObjectStore(s); }; r.onsuccess=()=>ok(r.result); r.onerror=()=>no(r.error); r.onblocked=()=>no(new Error('blocked')); }).catch(e=>{ shelf=null; throw e; }));
  const inStore=(name,mode,work)=>shelves().then(d=>new Promise((ok,no)=>{ const t=d.transaction(name,mode), out={}; work(t.objectStore(name),out); t.oncomplete=()=>ok(out); t.onerror=()=>no(t.error); t.onabort=()=>no(t.error||new Error('stopped')); }));
  // Every loop stays: a song of last year asks for its own by id, and Aura cannot see which songs he has saved elsewhere.
  const loops={ put:(id,f)=>inStore('loops','readwrite',st=>{ st.put({ch:f.ch,sr:f.sr,loop:f.loop},id); }),
    get:id=>inStore('loops','readonly',(st,out)=>{ const q=st.get(id); q.onsuccess=()=>{ out.f=q.result; }; }).then(o=>o.f||null) };
  // The ticked parts of the latest song: each under a name of its own, and one card that names them. The card is written last and clears
  // away what it does not name, so a page that closes half way leaves the card before it, whole.
  const shelved={ get:k=>inStore('parts','readonly',(st,out)=>{ const q=st.get(k); q.onsuccess=()=>{ out.f=q.result; }; }).then(o=>o.f||null), put:(k,ch)=>inStore('parts','readwrite',st=>{ st.put(ch,k); }), clear:()=>inStore('parts','readwrite',st=>{ st.clear(); }),
    card:c=>inStore('parts','readwrite',(st,out)=>{ const q=st.getAllKeys(); q.onsuccess=()=>{ const named=Object.values(c.at); out.whole=named.every(k=>q.result.includes(k)); if(!out.whole) return; st.put(c,'latest'); for(const k of q.result) if(k!=='latest'&&!named.includes(k)) st.delete(k); }; }).then(o=>o.whole) };

  // ---------- the desk on the screen ----------
  // One element with its properties and what goes in it. Text goes in as text, so a name in a file or a title can never become part of the page.
  function el(tag,props,...kids){ const e=document.createElement(tag);
    for(const [k,v] of Object.entries(props||{})){ if(v==null||v===false) continue; if(k==='on') for(const n in v) e.addEventListener(n,v[n]); else if(k==='class') e.className=v; else if(k==='data') Object.assign(e.dataset,v); else if(k in e&&typeof v!=='string') e[k]=v; else e.setAttribute(k,v===true?'':v); }
    e.append(...kids.flat(9).filter(x=>x!=null&&x!==false)); return e; }
  const nameOf=n=>(n.artist?n.artist+' \u2013 ':'')+n.title, KEYS=['C','C\u266f','D','E\u266d','E','F','F\u266f','G','A\u266d','A','B\u266d','B'];
  const fine=t=>{ const m=Math.floor(t/60), s=(Math.round((t-m*60)*100)/100).toFixed(2); return m+':'+(s.length<5?'0':'')+s; };       // a time to a hundredth, for trimming
  const paint=()=>new Promise(r=>requestAnimationFrame(()=>setTimeout(r,0)));      // lets the page show a line before the work that holds it up
  const howSure=c=>c>.6?'sure':c>.35?'fairly sure':'not sure, check it';

  // The title of a YouTube video, asked of YouTube's public oEmbed address when he presses Load, with the video's id and nothing else.
  // One of the two places in this file that can reach the network (docs/NETWORK-RULE.md). The answer is used once and not kept.
  async function askTitle(id,signal){
    try{ const r=await fetch(oembedUrl(id),{signal,credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'}); if(!r.ok) return null; const d=await r.json(), n=parseTitle(d.title,d.author_name); return n.title?n:null; }catch(e){ return null; } }

  // The splitter on this Mac (aura-engine/), spoken to after a button press only, and only by a page that came from this Mac itself: a
  // browser lets no other page reach it. The other place in this file that can reach the network, and it stays on this machine.
  const LOCAL=/^(127\.0\.0\.1|localhost)$/, atHome=()=>LOCAL.test(location.hostname); let engineAt='';
  async function engine(path,opt){
    if(!atHome()) throw new Error('not from this page');
    for(const base of path==='/health'?[location.origin,'http://127.0.0.1:8798']:[engineAt]){ let r=null; try{ r=await fetch(base+path,{credentials:'omit',cache:'no-store',...opt}); }catch(e){ if(e.name==='AbortError') throw e; }
      if(r&&path==='/health'){ const d=r.ok?await r.json().catch(()=>null):null; if(d&&d.name==='aura-engine'){ engineAt=base; return d; } } else if(r) return r; }
    return null; }
  // A WAV file as numbers, sample for sample: what the splitter writes, and nothing a browser would resample on the way in.
  function readWav(arr){
    const v=new DataView(arr), tag=p=>String.fromCharCode(v.getUint8(p),v.getUint8(p+1),v.getUint8(p+2),v.getUint8(p+3)); let kind=0, chans=0, sr=0, bits=0;
    if(arr.byteLength<44||tag(0)!=='RIFF'||tag(8)!=='WAVE') return null;
    for(let p=12;p+8<=arr.byteLength;){ const t=tag(p), size=v.getUint32(p+4,true); p+=8;
      if(t==='fmt '){ kind=v.getUint16(p,true); chans=v.getUint16(p+2,true); sr=v.getUint32(p+4,true); bits=v.getUint16(p+14,true); if(kind===0xFFFE) kind=v.getUint16(p+24,true); }
      if(t==='data'){ const by=bits/8, n=Math.floor(Math.min(size,arr.byteLength-p)/(by*chans)), read=kind===3&&bits===32?o=>v.getFloat32(o,true):kind===1&&bits===16?o=>v.getInt16(o,true)/32768:kind===1&&bits===24?o=>(v.getUint8(o)|v.getUint8(o+1)<<8|v.getInt8(o+2)<<16)/8388608:null; if(!read||!n) return null;
        const ch=Array.from({length:chans},()=>new Float32Array(n)); for(let i=0,o=p;i<n;i++) for(let c=0;c<chans;c++,o+=by) ch[c][i]=read(o); return {ch,sr}; }
      p+=size+(size&1); }
    return null; }

  // `api` is everything the desk may ask of Aura; app.js makes it (wireSampleDesk). The steps stand one under the other, and each
  // shows itself when the one before it is done.
  function mount(api){
    let busy=null;                                         // what Load is waiting for, so a second press can stop it
    let song=null, opening=0;                              // the song on the desk: {name, artist, title, buf, ch, sr, dur, g (its beats), key, mode, sure}
    let making=null; const makes=p=>{ const m=making=Promise.all([making,p]).finally(()=>{ if(making===m) making=null; }); };     // what he asked to have written or placed; the next song waits for it
    const button=(id,text,click,cls)=>el('button',{type:'button',class:'refbtn '+(cls||'ghost'),id,on:{click}},text), step=(id,...kids)=>el('section',{class:'dkstep',id,hidden:true},...kids), show=(e,on)=>{ e.hidden=!on; };
    const link=el('input',{id:'dkLink',type:'text',autocomplete:'off',spellcheck:'false',placeholder:'Paste a link or drop a song',on:{keydown:e=>{ if(e.key==='Enter'){ e.preventDefault(); load(); } }}}),
      loadBtn=el('button',{type:'button',class:'refbtn primary',id:'dkLoad',on:{click:()=>load()}},'Load'),
      status=el('p',{class:'refhint',id:'dkSay',role:'status','aria-live':'polite'});
    const say=t=>{ status.textContent=t; };
    const picker=el('input',{type:'file',id:'dkFile',multiple:true,hidden:true,accept:'audio/*,video/*,.wav,.aif,.aiff,.mp3,.m4a,.flac,.ogg,.opus,.mp4,.mov',on:{change:()=>{ const f=[...picker.files]; picker.value=''; if(f.length) take(f); }}});
    const bring=el('section',{class:'dkstep',id:'dkBring'},el('label',{for:'dkLink',class:'dkq'},'Paste a link or drop a song'),el('div',{class:'dkrow'},link,loadBtn),el('div',{class:'dkrow'},button('dkPick','Choose a file',()=>{ api.ctx(); picker.click(); }),picker),status), card=step('dkCard');
    // ----- what he wants: a line of words and a row of buttons that always say the same thing -----
    let ask=null, was=null, custom=false, chosen=[];        // `ask` is what was understood; `was` is the one the parts on the screen were made for; `chosen` is what the buttons hold
    const heard=el('p',{class:'dkheard',id:'dkHeard',role:'status','aria-live':'polite'}), words=el('textarea',{id:'dkAsk',rows:2,autocomplete:'off',placeholder:'Or say it: only the ad-libs, or loop the best 4 bars',on:{input:()=>{ custom=false; read(); },keydown:e=>{ if(e.key==='Enter'){ e.preventDefault(); if(!goBtn.disabled) goBtn.click(); } }}});
    // As tall as his words need, so none of them slide out of sight.
    const tall=()=>{ words.style.height='auto'; if(words.scrollHeight) words.style.height=words.scrollHeight+2+'px'; };
    const partBtns=Object.keys(PARTS).concat('custom').map(p=>el('button',{type:'button',class:'createopt',data:{part:p},on:{click:()=>choose(p)}},p==='custom'?'Custom':PARTS[p].label)), goBtn=button('dkGo','Split it',()=>go(),'primary');
    const want=step('dkWant',el('label',{for:'dkAsk',class:'dkq'},'What do you want from it?'),el('div',{class:'createopts',id:'dkParts',role:'group','aria-label':'Parts of the song'},partBtns),el('div',{class:'dkrow'},words),heard,el('div',{class:'dkrow'},goBtn));
    const holds=(a,b)=>PARTS[a].of.some(x=>PARTS[b].of.includes(x));
    // One tap, one part. With Custom on, taps add and take away, and a part that is already inside another one replaces it.
    function choose(p){
      if(p==='custom') custom=!custom; else if(!custom) chosen=[p]; else chosen=chosen.includes(p)?chosen.filter(x=>x!==p):chosen.filter(x=>!holds(x,p)).concat(p);
      const order=Object.keys(PARTS); chosen.sort((a,b)=>order.indexOf(a)-order.indexOf(b)); words.value=''; ask={parts:chosen,without:[],range:null,loop:null,notes:[],problem:chosen.length?'':'Pick at least one part.'}; drawWant(); }
    function read(){ if(!words.value.trim()){ ask=chosen.length?{parts:chosen,without:[],range:null,loop:null,notes:[],problem:''}:null; return drawWant(); }
      ask=parseRequest(words.value); if(ask.parts.length) chosen=ask.parts; drawWant(); }
    function drawWant(){
      const on=ask?ask.parts:[]; for(const b of partBtns) b.setAttribute('aria-pressed',String(b.dataset.part==='custom'?custom:on.includes(b.dataset.part)));
      const bad=ask&&(ask.problem||(ask.range&&stretchOf(ask.range,song.g,song.dur).problem)); heard.textContent=!ask?'Pick a part, or say it in your own words.':bad||[sayRequest(ask),...ask.notes].join(' '); goBtn.disabled=!ask||!!bad; tall(); }
    // ----- the split -----
    // What a part is made of. `bank` holds the song, what the splitter gave back, and the ad-libs found in the voice; every part is one of
    // those or a difference between two, so they always start where it starts. The instrumental and the voice add back up to the song
    // exactly, and so do the lead and the ad-libs to the voice; drums, bass and melody are the splitter's own, and together only nearly.
    let bank=null, clips=[], picked=[], job=null, kept=null;             // `kept`: these are the parts from last time, and the song itself is not here
    const MADE={instrumental:{song:1,vocals:-1},lead:{vocals:1,ads:-1},vocals:{vocals:1},adlibs:{ads:1},drums:{drums:1},bass:{bass:1},melody:{melody:1}}, STEMS={vocals:'vocals',drums:'drums',bass:'bass',melody:'other'};
    // Taking the voice out gives the first four parts. The other three are a second piece of work, as long again, so they wait until he wants one.
    const LATER=['drums','bass','melody'], later3=()=>!!bank&&!rough&&!kept&&!bank.drums;
    // Without the splitter: the app's own Backing, which only knows the middle of the stereo picture from its sides.
    const ROUGH={instrumental:{music:1},vocals:{vocals:1}}; let rough=false; const made=()=>kept||(rough?ROUGH:later3()?Object.fromEntries(Object.entries(MADE).filter(([p])=>!LATER.includes(p))):MADE), picks=()=>{ const p=was.parts.filter(x=>made()[x]); return p.length?p:['instrumental','vocals']; };
    const doing=el('p',{class:'refhint',id:'dkDoing',role:'status','aria-live':'polite'}), bar=el('progress',{id:'dkBar',max:1,value:0,'aria-label':'How far the split has come'}), stopBtn=button('dkStop','Cancel',()=>cancel()), work=step('dkWork',bar,doing,el('div',{class:'dkrow'},stopBtn));
    const why=el('p',{class:'dkheard',id:'dkWhy',role:'status'}), again=button('dkAgain','Try again',()=>go(),'primary'), without=step('dkNo',why,el('div',{class:'dkrow'},button('dkRough','Use the approximate split',()=>go(true)),again));
    const tell=(t,p)=>{ doing.textContent=t; if(p!=null) bar.value=p; }, wait=ms=>new Promise(r=>setTimeout(r,ms));
    async function go(roughly,all){
      const music=!!all||ask.parts.some(p=>LATER.includes(p)); if(job) return; if(bank&&(roughly||!rough&&!(music&&later3()))){ show(without,false); return showParts(); }
      const mine=job={}, on=song, more=!roughly&&later3(); halt(); show(work,true); show(want,false); show(without,false); show(hearing,false); tell(roughly?'Working through the recording\u2026':'Looking for the splitter on this Mac\u2026',0);
      // Until the new parts are all there, he keeps the ones he had: from the last look at `job` on, nothing can come in between.
      try{ const got=await (roughly?splitRough:splitHere)(mine,on,music); if(job===mine&&!roughly&&!more){ tell('Finding the ad-libs\u2026',1); await paint(); } if(job!==mine||song!==on) return; bank=got; rough=!!roughly; if(!more){ clips=[]; if(!rough) findAds(); } show(work,false); show(want,true); showParts(); }
      catch(e){ if(job===mine){ show(work,false); show(want,true); if(bank) drawHear(); why.textContent=e.plain||'The split stopped before it finished. Nothing has changed.'; show(without,true); show(again,atHome()); if(!e.plain) console.error(e); } }
      finally{ if(job===mine) job=null; } }
    const plain=t=>Object.assign(new Error(t),{plain:t});
    async function splitRough(mine,on){
      if(api.mono(on.buf)) throw plain('This recording is the same on both sides, so there is no middle to take out. It needs the real splitter.');
      const two=b=>[b.getChannelData(0),b.getChannelData(1)], got={song:[on.ch[0],on.ch[1]]}; await paint(); got.music=two(api.rough(on.buf,'music')); bar.value=.5; await paint(); if(job!==mine) return null; got.vocals=two(api.rough(on.buf,'lead')); return got; }
    async function splitHere(mine,on,music){
      const have=later3()?bank:null, need=[...(have?[]:['vocals']),...(music?LATER:[])];             // with the voice already here, the splitter gets the song without it
      if(!atHome()) throw plain('This page cannot make real parts. For those, open Aura on your Mac with \u201cStart Sample Desk\u201d.'); const e=await engine('/health'); if(!e) throw plain('The splitter is not running on this Mac. Open Aura with \u201cStart Sample Desk\u201d and it runs by itself.'); const b=e.backends||[]; if(!b.some(x=>x.available)) throw plain('The splitter cannot work yet. '+(b.map(x=>x.why).filter(Boolean)[0]||'It has no model.'));
      tell('Handing the song to the splitter\u2026',0); const r=await engine('/jobs',{method:'POST',headers:{'Content-Type':'audio/wav','X-Aura-Want':need.map(k=>STEMS[k]).join(',')},body:api.floatWav(have?buffer(api.ctx(),have.vocals.map((v,c)=>{ const x=have.song[c], y=new Float32Array(x.length); for(let i=0;i<y.length;i++) y[i]=x[i]-(v[i]||0); return y; })):on.buf)});
      if(!r||!r.ok) throw plain('The splitter did not take the song.'); let j=await r.json(); mine.id=j.id; if(job!==mine){ erase(mine); return null; }
      try{ while(j.state==='queued'||j.state==='running'){ tell(j.message,j.progress); await wait(250); if(job!==mine) return null; const s=await engine('/jobs/'+j.id); if(!s||!s.ok) throw plain('The splitter stopped answering.'); j=await s.json(); }
        if(job!==mine) return null; if(j.state!=='done') throw plain(j.message);
        const got=have?{...have}:{song:[on.ch[0],on.ch[1]||on.ch[0]]}; for(const k of need){ tell('Taking the parts back\u2026',1); const s=await engine('/jobs/'+j.id+'/stems/'+STEMS[k]); const w=s&&s.ok?readWav(await s.arrayBuffer()):null; if(job!==mine) return null;
          if(!w||w.sr!==on.sr||Math.abs(w.ch[0].length-on.ch[0].length)>1) throw plain('The splitter gave back a part that does not line up with the song, so Aura has not used it.'); got[k]=[w.ch[0],w.ch[1]||w.ch[0]]; }
        return got; }
      finally{ await erase(mine); } }
    async function erase(j){ if(!j||!j.id||j.gone) return; j.gone=true; try{ await engine('/jobs/'+j.id,{method:'DELETE'}); }catch(e){} }
    // The page is going: the song must not stay on the Mac waiting for it. `keepalive` lets this one small message out after the page has gone.
    root.addEventListener('pagehide',()=>{ if(job&&job.id&&!job.gone){ job.gone=true; engine('/jobs/'+job.id,{method:'DELETE',keepalive:true}).catch(()=>{}); } });
    async function cancel(){ const j=job; job=null; show(work,false); show(want,true); drawWant(); if(bank) drawHear(); await erase(j); }
    function findAds(){ clips=findAdlibs(bank.vocals,song.sr).map((c,i)=>({...c,id:i+1,keep:true})); placeAds(); }
    function placeAds(){ song.turn++; ears={}; lastLoop=null; quiet(); bank.ads=splitAdlibs(bank.vocals,song.sr,clips.filter(c=>c.keep)).ad; }     // a loop made with the old ones no longer holds
    // Dropped or trimmed: the ad-lib part is made again, and what is no longer in it is in the lead, because the lead is the voice without it.
    function changeClip(c,to){ Object.assign(c,to); placeAds(); const on=playing&&!playing.only, t=spot(); if(playing) halt(); drawHear(); if(on) play(t); }
    const trim=(c,end,by)=>()=>{ const v=Math.max(0,Math.min(song.dur,c[end]+by)); if((end==='from'?c.to-v:v-c.from)>=.08) changeClip(c,{[end]:v}); };
    const sideOf=c=>{ const [a,b]=[0,1].map(k=>{ let e=1e-12; const x=bank.ads[k]; for(let i=Math.round(c.from*song.sr),to=Math.min(x.length,Math.round(c.to*song.sr));i<to;i+=3) e+=x[i]*x[i]; return e; }), d=10*Math.log10(a/b); return d>3?'to the left':d<-3?'to the right':'at both sides'; };

    // ----- listening -----
    // Everything plays at once, in step, and only the levels change: so a solo, a mute or the original is heard at the same moment of the
    // song. `where` is that moment. This has its own way to the loudspeaker and never touches the song Aura is working on.
    let playing=null, where=0, original=false; const solo=new Set(), muted=new Set();
    const levels=()=>{ const g={}, on=original?null:solo.size?[...solo]:picked.filter(p=>!muted.has(p)); if(!on) g.song=1; else for(const p of on) for(const k in made()[p]) g[k]=(g[k]||0)+made()[p][k]; return g; };
    const spot=()=>playing?Math.min(song.dur,playing.from+playing.ctx.currentTime-playing.t0):where;
    // The instrumental of a stretch, with the song itself around it: what is heard changes over where the stretch begins and ends, as in the file.
    const EDGE=.003, heardWith=()=>original?[]:solo.size?[...solo]:picked.filter(p=>!muted.has(p)), around=()=>heardWith().includes('instrumental')&&keepsSong()?asked():null;
    function steer(p,g,at,soft){ const r=around(), out=r?{song:1}:g, now=!r||at>=r.from&&at<r.to?g:out, when=t=>p.t0+t-p.from;
      for(const k in p.gains){ const v=p.gains[k].gain, a=out[k]||0, b=g[k]||0, start=now[k]||0; if(soft){ v.cancelScheduledValues(p.ctx.currentTime); v.setTargetAtTime(start,p.ctx.currentTime,.006); } else v.value=start;
        if(!r||a===b) continue; if(at<r.from){ v.setValueAtTime(a,when(r.from)); v.linearRampToValueAtTime(b,when(r.from+EDGE)); } if(at<r.to-EDGE){ v.setValueAtTime(b,when(r.to-EDGE)); v.linearRampToValueAtTime(a,when(r.to)); } } }
    function buffer(ctx,ch){ const b=ctx.createBuffer(ch.length,ch[0].length,song.sr); ch.forEach((x,i)=>b.copyToChannel(x,i)); return b; }
    function play(from,only){
      halt(); quiet(); api.hush(); const ctx=api.ctx(), t0=ctx.currentTime+.03, g=levels(), out=ctx.createGain(), gains={}; out.connect(ctx.destination); if(from>=song.dur-.05) from=0; if(only){ for(const k in g) delete g[k]; g[only.of]=1; }
      // Asked for a time, it stops where that ends and waits at its start. Played from anywhere else, it plays on.
      const r=only?null:asked(), within=r&&from>=r.from-.05&&from<r.to-.05?r:null, end=only?only.to:within?within.to:0;
      const srcs=Object.keys(bank).map(k=>{ const s=ctx.createBufferSource(), v=gains[k]=ctx.createGain(); s.buffer=k==='song'?song.buf:heardAs(k,ctx); v.gain.value=g[k]||0; s.connect(v); v.connect(out); s.start(t0,from); return s; });
      if(end) for(const s of srcs) s.stop(t0+end-from);
      playing={ctx,t0,from,srcs,gains,out,only}; if(!only) steer(playing,g,from); srcs[0].onended=()=>{ if(playing&&playing.srcs===srcs){ halt(); if(!only) where=within?within.from:0; drawTime(); } }; drawTime(); tick(); }
    function halt(){ if(!playing) return; where=spot(); const p=playing; playing=null; p.srcs[0].onended=null; for(const s of p.srcs) try{ s.stop(); }catch(e){} p.out.disconnect(); drawTime(); }
    function relevel(){ if(playing&&!playing.only) steer(playing,levels(),spot(),true); }
    const bufs={}; function heardAs(k,ctx){ if(!bufs[k]||bufs[k].of!==bank[k]) bufs[k]={of:bank[k],b:buffer(ctx,bank[k])}; return bufs[k].b; }
    const playBtn=button('dkPlay','Play',()=>playing?halt():play(where),'primary'), slide=el('input',{type:'range',id:'dkAt',min:'0',step:'0.01',value:'0','aria-label':'Where in the song',on:{change:()=>{ if(playing) play(+slide.value); else where=+slide.value; drawTime(); }}}), time=el('span',{id:'dkTime',class:'dksoft'});
    const ab=['parts','original'].map(k=>el('button',{type:'button',class:'createopt',data:{ab:k},on:{click:()=>{ original=k==='original'; relevel(); drawTime(); }}},k==='parts'?'What I picked':'The original'));
    function drawTime(){ if(!song) return; const t=spot(); slide.max=String(song.dur); if(document.activeElement!==slide||playing) slide.value=String(t); time.textContent=clock(Math.floor(t))+' of '+clock(Math.round(song.dur)); playBtn.textContent=playing?'Stop':'Play'; for(const b of ab) b.setAttribute('aria-pressed',String((b.dataset.ab==='original')===original)); }
    function tick(){ if(!playing) return; drawTime(); setTimeout(tick,120); }

    const rows=el('div',{id:'dkRows',role:'group','aria-label':'Parts'}), more=el('div',{class:'dkrow',id:'dkMoreRow',hidden:true},el('span',{class:'dksoft',id:'dkMoreSay'},'Want the drums, bass and melody too? That is a second split, about as long again.'),button('dkMore','Split the music',()=>go(false,true))), clipBox=el('div',{id:'dkClips'}), how=el('p',{class:'dkheard',id:'dkHow'}), compare=el('div',{class:'createopts',id:'dkCompare',role:'group','aria-label':'Compare'},ab), staysSay=el('span',{class:'dksoft'}), eraseBtn=button('dkErase','Erase them',()=>forget()), stays=el('div',{class:'dkrow',id:'dkStays',hidden:true},staysSay,eraseBtn),
      hearing=step('dkHear',el('h3',{class:'dkq'},'Listen, and tick what you want to keep'),how,el('div',{class:'dkrow'},playBtn,slide,time),compare,rows,more,clipBox,stays);
    const toggle=(set,p)=>()=>{ if(!set.delete(p)) set.add(p); if(original){ original=false; drawTime(); } relevel(); drawHear(); };
    // The parts are there, for this request: what he types after it counts when he presses the button again. A request for a loop
    // goes straight on to the loop table, with those bars on it.
    function showParts(){ was=ask; picked=picks(); const r=asked(); if(r&&!playing) where=r.from; drawHear(); drawOut(); if(flip&&!table.hidden) drawTable(); if(was.loop) lay(null).then(()=>flipping.scrollIntoView({block:'start'})); }
    function drawHear(){
      const lost=was?was.parts.filter(p=>!made()[p]).map(p=>PARTS[p].label):[]; show(how,rough||!!kept); show(compare,!kept); how.textContent=(kept?'These are the parts from last time. The song itself is not here: drop it again to compare with it, or to take another part. ':'')+(rough?'Approximate split: Aura kept, or took out, what sits in the middle of the stereo picture, and some of the kick and bass goes with the voice.'+(lost.length?' '+lost.join(', ')+': only the real splitter can give you that.':''):'');
      rows.replaceChildren(...Object.keys(made()).map(p=>el('div',{class:'dkpart',data:{row:p}},el('label',null,el('input',{type:'checkbox',checked:picked.includes(p),on:{change:e=>{ picked=e.target.checked?picked.filter(x=>!holds(x,p)).concat(p):picked.filter(x=>x!==p); relevel(); drawHear(); drawOut(); }}}),' '+partName(p)),
        el('button',{type:'button',class:'refbtn ghost dksolo','aria-pressed':String(solo.has(p)),'aria-label':'Hear only '+PARTS[p].say,on:{click:toggle(solo,p)}},'Solo'),el('button',{type:'button',class:'refbtn ghost dkmute','aria-pressed':String(muted.has(p)),'aria-label':'Mute '+PARTS[p].say,on:{click:toggle(muted,p)}},'Mute'))));
      show(more,later3()); drawTime();
      if(rough||kept) clipBox.replaceChildren(); else clipBox.replaceChildren(el('p',{class:'refhint'},clips.length?'Ad-libs, found by where they sit, how loud they are and the gaps between lead phrases. Approximate: keep, drop or trim each one.':'No ad-libs found in this voice. Approximate: a quiet one in the middle, under the lead, cannot be told apart.'),...clips.map(c=>{ const small=(end,by,text,what)=>el('button',{type:'button',class:'refbtn ghost',data:{trim:end+(by>0?'+':'-')},'aria-label':what,disabled:!c.keep,on:{click:trim(c,end,by)}},text); if(c.keep) c.side=c.how==='gap'?'in a gap':sideOf(c)+', over the lead';
        return el('div',{class:'dkclip'+(c.keep?'':' off'),data:{clip:String(c.id)}},el('span',{class:'dkwhen'},fine(c.from)+' to '+fine(c.to)),el('span',{class:'dksoft'},c.side+(c.conf<.5?', maybe':'')),
          el('button',{type:'button',class:'refbtn ghost dkhear',disabled:!c.keep,on:{click:()=>play(c.from,{of:'ads',to:c.to+.02})}},'Hear'),el('button',{type:'button',class:'refbtn ghost dkkeep',on:{click:()=>changeClip(c,{keep:!c.keep})}},c.keep?'Drop':'Keep'),
          el('span',{class:'dktrim'},'Start ',small('from',-.05,'\u2212','Start earlier'),small('from',.05,'+','Start later'),' End ',small('to',-.05,'\u2212','End earlier'),small('to',.05,'+','End later'))); }));
      show(hearing,true); show(flipping,true); if(saving.hidden) drawOut(); else drawName(); }

    // ----- saving -----
    // Only what is ticked, made from the same sums he heard, at the song's own length and rate. Nothing here goes through the loudspeaker's rate.
    const labelOf=(p,r)=>r?(p==='vocals'?'Approximate Vocals':'Approximate Instrumental'):PARTS[p].label, partName=p=>labelOf(p,rough), said=()=>was&&was.range?stretchOf(was.range,song.g,song.dur):null,
      gone=()=>{ const r=said(); return r&&r.problem||''; }, asked=()=>gone()?null:said();      // a new tempo can leave the song without the bars he named
    const field=(id,label,key,hint)=>{ const i=el('input',{id,type:'text',autocomplete:'off',spellcheck:'false',placeholder:hint||'',on:{input:()=>{ song[key]=i.value; drawName(); }}}); i.fill=()=>{ i.value=song[key]||''; }; i.box=el('label',{class:'dkfield'},label,i); return i; };
    const fields=[field('dkArtist','Artist','artist'),field('dkTitleIn','Title','title'),field('dkVibe','Vibe','vibe','like dark moody')], NEEDS={artist:'the artist',title:'the title',vibe:'a vibe',bpm:'the tempo'};
    const pick=(id,label,opts)=>{ const s=el('select',{id,'aria-label':label,on:{change:()=>drawName()}},opts.map(([v,t])=>el('option',{value:v},t))); return s; }, fmt=pick('dkFmt','File type',[['wav','WAV, 24-bit'],...(api.mp3?[['mp3','MP3, 320 kbps']]:[])]), how2=pick('dkEach','Files',[['each','Each part its own file'],['mix','Mixed into one file']]);
    // Outside the stretch he named there is nothing to take out, so the instrumental keeps the song there as it is, unless he wants silence.
    const aroundBox=el('input',{type:'checkbox',id:'dkAround',checked:true,on:{change:()=>drawName()}}), aroundLine=el('label',{id:'dkAroundLine',hidden:true},aroundBox,' Keep the original song outside it'),
      canKeep=()=>!!asked()&&!!bank.song&&!cutBox.checked&&picked.includes('instrumental'), keepsSong=()=>canKeep()&&aroundBox.checked;
    const cutBox=el('input',{type:'checkbox',id:'dkCut',on:{change:()=>drawName()}}), cutLine=el('label',{id:'dkCutLine',hidden:true},cutBox,' Cut to the part I asked for'), nameLine=el('p',{class:'dkheard',id:'dkName'}), savedLine=el('p',{class:'refhint',id:'dkSaved',role:'status','aria-live':'polite'}), saveBtn=button('dkSave','Save',()=>makes(save()),'primary');
    const saving=step('dkOut',el('h3',{class:'dkq'},'Save it'),el('div',{class:'dkfacts'},fields.map(f=>f.box)),el('div',{class:'dkrow'},fmt,how2,cutLine,aroundLine),nameLine,el('div',{class:'dkrow'},saveBtn),savedLine);
    const listed=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' and '+a[a.length-1];
    // The files he would get now: what is in each, and its name.
    function files(){ const order=Object.keys(made()).filter(p=>picked.includes(p)), of=part=>fileName({artist:song.artist,title:song.title,vibe:song.vibe||'',bpm:song.g.bpm,part,ext:fmt.value}); return how2.value==='mix'&&order.length>1?[{parts:order,name:of(listed(order.map(partName)))}]:order.map(p=>({parts:[p],name:of(partName(p))})); }
    function drawOut(){ for(const f of fields) f.fill(); savedLine.textContent=''; drawName(); show(saving,true); }
    function drawName(){ keepSoon(); show(cutLine,!!asked()); show(aroundLine,canKeep()); relevel(); const f=files(), need=nameNeeds({artist:song.artist,title:song.title,vibe:song.vibe||'',bpm:song.g.bpm}); nameLine.textContent=!f.length?'Tick at least one part above.':need.length?'The name still needs '+listed(need.map(k=>NEEDS[k]))+'.':f.length>1?f.length+' files in one zip: '+f.map(x=>x.name).join(', '):f[0].name; return {f,need}; }
    // `now` is what the parts are made of. Whoever takes a while takes it once, when he presses: what he changes during it counts for the next one.
    const asIs=()=>({bank:{...bank},made:made(),n:song.n,sr:song.sr});
    function render(parts,r,now=asIs(),song=null){
      const {n,sr}=now, a=r?Math.round(r.from*sr):0, b=r?Math.min(n,Math.round(r.to*sr)):n, out=[new Float32Array(n),new Float32Array(n)], g={}; for(const p of parts) for(const k in now.made[p]) g[k]=(g[k]||0)+now.made[p][k];
      for(const k in g) if(g[k]) for(const c of [0,1]){ const s=now.bank[k][c], o=out[c], v=g[k]; for(let i=a;i<b;i++) o[i]+=v*s[i]; }
      if(r){ const f=Math.min(Math.round(EDGE*sr),(b-a)>>1); for(const o of out) for(let i=0;i<f;i++){ o[a+i]*=i/f; o[b-1-i]*=i/f; }
        if(song) out.forEach((o,c)=>{ const s=song[c]; for(let i=0;i<a;i++) o[i]=s[i]; for(let i=b;i<n;i++) o[i]=s[i]; for(let i=0;i<f;i++){ o[a+i]+=s[a+i]*(1-i/f); o[b-1-i]+=s[b-1-i]*(1-i/f); } }); } return out; }
    const blobOf=async (ch,sr,ext)=>{ const b={numberOfChannels:2,sampleRate:sr,length:ch[0].length,getChannelData:c=>ch[c]}; return ext==='mp3'?api.mp3(b):new Blob([api.wav24(b)],{type:'audio/wav'}); };
    const stillNeeds=(need,say)=>{ say.textContent='Aura never guesses a name. Fill in '+listed(need.map(k=>NEEDS[k]))+' and press Save again.'; const i=fields[['artist','title','vibe'].indexOf(need[0])]; if(i) i.focus(); };
    async function save(){
      const {f,need}=drawName(); if(!f.length) return; if(gone()){ savedLine.textContent=gone()+' Say again which part you want, press \u201cSplit it\u201d, and then Save.'; return; } if(need.length) return stillNeeds(need,savedLine);
      const r=asked(), cut=r&&cutBox.checked, now=asIs(), song0=keepsSong()?now.bank.song:null, make=x=>render(x.parts,r,now,x.parts.includes('instrumental')?song0:null), sr=now.sr, ext=fmt.value, zip=f.length>1?fileName({artist:song.artist,title:song.title,vibe:song.vibe,bpm:song.g.bpm,part:'Parts',ext:'zip'}):''; saveBtn.disabled=true; savedLine.textContent='Writing\u2026'; await paint();
      try{ let peak=0; for(const x of f) for(const o of make(x)) for(let i=0;i<o.length;i++){ const v=Math.abs(o[i]); if(v>peak) peak=v; }
        // A part can be louder than the song it was in. All files are then turned down by the same amount, so they still fit together.
        const down=peak>.999?.999/peak:1, done=[];
        for(const x of f){ await paint(); let ch=make(x); if(down<1) for(const o of ch) for(let i=0;i<o.length;i++) o[i]*=down; if(cut) ch=ch.map(o=>o.slice(Math.round(r.from*sr),Math.round(r.to*sr)));
          done.push({name:x.name,blob:await blobOf(ch,sr,ext)}); }
        api.download(zip||done[0].name,zip?await api.zip(done):done[0].blob);
        savedLine.textContent='In your downloads: '+(zip||done[0].name)+(down<.995?'. Turned down '+(-20*Math.log10(down)).toFixed(1)+' dB so that nothing clips.':''); }
      catch(e){ console.error(e); savedLine.textContent='Aura could not write that file. Nothing was saved.'; }
      finally{ saveBtn.disabled=false; } }

    // ----- flipping -----
    // The loop on the table: pieces of this song in his order, and nothing else. `flip` is {parts, bar, bars, by, slots, semis, speed}.
    // Aura's own song is not touched here at all; it hears of the loop only when he presses "Into the song" or "To the pads".
    let flip=null, slot=0, ears={}, looping=null, lastLoop=null;
    const CUTS={whole:'In one piece',bar:'By bar',half:'By half bar',beat:'By beat',hit:'By hit'}, signed=n=>n>0?'+'+n:n<0?'\u2212'+(-n):'0', inRange=b=>{ while(b>160) b/=2; while(b<60) b*=2; return Math.round(b); };
    const fit=pick('dkFit','Tempo of the loop',[['mine',''],['own','']]), tempoOf=()=>fit.value==='own'?inRange(song.g.bpm):api.bpm();
    // A song counted twice as fast as his is played at half the count, not dragged to half its speed; and the other way round.
    const countOf=bpm=>2**Math.round(Math.log2(song.g.bpm/bpm)), pieces=f=>chopsOf(song.g,f), earOf=names=>{ const k=names.join(); return ears[k]||(ears[k]=hear(render(names),song.sr,song.g)); };
    const fresh=(parts,bar,bars,by)=>{ const f={parts,bar,bars,by,semis:0,speed:1}; f.slots=pieces(f).map((x,c)=>({c})); return f; };
    // "Loop bars 5 to 8" names its bars; "loop 0:10 to 0:21" means the bars nearest to those times. No loop is longer than sixteen bars.
    const barsAsked=()=>{ const s=asked(), total=barCount(song.g), near=t=>{ let b=1; while(b<=total&&Math.abs(barTime(song.g,b+1)-t)<Math.abs(barTime(song.g,b)-t)) b++; return b; }, bar=Math.min(total,near(s.from)); return {bar,bars:Math.max(1,Math.min(16,total-bar+1,near(s.to)-bar))}; };
    const bestFor=(parts,bars)=>{ const total=barCount(song.g); while(bars>1&&bars>total) bars>>=1; const within=asked(), b=(within&&bestLoops(song.g,earOf(parts),bars,within,1)[0])||bestLoops(song.g,earOf(parts),bars,null,1)[0]; return {bar:b?b.bar:1,bars}; };
    // The loop as sound, kept until something in it changes. A loop that would end inside a bar is played twice, so it comes out whole.
    async function sound(flip){
      const f={...flip}, bpm=tempoOf(), key=JSON.stringify([f,bpm]); if(lastLoop&&lastLoop.key===key) return lastLoop; const on=song, now=asIs(), mine=lastLoop={}, cut=pieces(f), speed=f.speed*countOf(bpm), beats=f.slots.reduce((a,s)=>a+(s.rest||cut[s.c].beats),0);
      let slots=f.slots; for(let k=0;k<3&&beats%4===0&&(beats*slots.length/f.slots.length/speed)%4;k++) slots=slots.concat(slots);
      const a=Math.max(0,cut[0].from-.1), b=Math.min(on.dur,cut[cut.length-1].to+.1), parts={}; for(const p of f.parts){ await paint(); parts[p]=render([p],null,now).map(c=>c.slice(Math.round(a*on.sr),Math.round(b*on.sr))); } await paint(); const shift=Math.round(a*on.sr)/on.sr;
      const r=renderFlip({slots,semis:f.semis,speed},cut.map(c=>({...c,from:c.from-shift,to:c.to-shift})),{parts,sr:on.sr,bpm}), got={...r,key,bpm}; if(lastLoop===mine) lastLoop=got; return got; }      // not kept if the parts or the count changed while it was made
    function quiet(){ if(!looping) return; const l=looping; looping=null; try{ l.src.stop(); }catch(e){} l.src.disconnect(); l.btn.textContent=l.was; }
    async function repeat(f,btn){
      const mine=looping&&looping.btn===btn, on=song; quiet(); if(mine) return; halt(); api.hush(); const ctx=api.ctx(), was=btn.textContent; btn.disabled=true; btn.textContent='Making it\u2026';
      try{ const r=await sound(f); btn.textContent=was; if(song!==on) return; quiet(); const src=ctx.createBufferSource(); src.buffer=buffer(ctx,r.ch); src.loop=true; src.loopStart=0; src.loopEnd=r.loop/song.sr; src.connect(ctx.destination); src.start(); looping={src,btn,was}; btn.textContent='Stop'; }
      catch(e){ console.error(e); btn.textContent=was; flipSay.textContent='Aura could not make that loop.'; } finally{ btn.disabled=false; } }

    const flipSay=el('p',{class:'refhint',id:'dkFlipSay',role:'status','aria-live':'polite'}), ideaBox=el('div',{id:'dkIdeas'}), table=el('div',{id:'dkTable',hidden:true}), chips=(id,label,kids)=>el('div',{class:'createopts',id,role:'group','aria-label':label},kids);
    const block=(cap,...kids)=>el('div',{class:'dkblock'},el('p',{class:'dkcap','aria-hidden':'true'},cap),...kids), pair=(what,...kids)=>el('span',{class:'dkpair'},what,...kids);
    const small=(id,text,what,click,off)=>el('button',{type:'button',class:'refbtn ghost',id,'aria-label':what,disabled:!!off,on:{click}},text), loopBtn=button('dkLoop','Hear the loop',()=>repeat(flip,loopBtn),'primary');
    const placed=el('div',{id:'dkPlaced',hidden:true},el('p',{class:'dkheard'},'It is in your song, muted. Your export leaves it out until you include it.'),el('div',{class:'dkrow'},button('dkInclude','Include it in my track',()=>{ api.include(true); api.close(); },'primary'),button('dkDone','Leave it muted',()=>api.close())));
    const swapSay=el('p',{class:'dkheard'}), swap=el('div',{id:'dkSwap',hidden:true},swapSay,el('div',{class:'dkrow'},button('dkSwapNo','Keep it',()=>show(swap,false),'primary'),button('dkSwapYes','Put the loop there instead',()=>makes(into(true)))));
    const flipping=step('dkFlip',el('h3',{class:'dkq'},'Flip it'),el('p',{class:'refhint'},'Make a loop from these parts: pick the bars, cut them up, put them in your own order.'),el('div',{class:'dkrow'},button('dkFlipGo','Make a loop',()=>lay(null)),button('dkIdeasGo','Suggest three ideas',()=>suggest())),ideaBox,table,swap,placed,flipSay);
    async function suggest(){
      flipSay.textContent='Listening for ideas\u2026'; const on=song, heard={}; for(const p of Object.keys(made())){ await paint(); if(song!==on) return; heard[p]=earOf([p]); }
      const three=ideas({g:song.g,heard,from:{key:song.key,mode:song.mode},to:api.key()}); flipSay.textContent=three.length?'':'Aura found nothing in this song to build an idea on.';
      ideaBox.replaceChildren(...three.map((i,n)=>{ const hearBtn=el('button',{type:'button',class:'refbtn ghost dkhear',on:{click:()=>repeat(i,hearBtn)}},'Hear it'); return el('div',{class:'dkidea',data:{idea:String(n)}},el('b',null,i.name),el('p',null,sayIdea(i)),el('div',{class:'dkrow'},hearBtn,el('button',{type:'button',class:'refbtn ghost dkuse',on:{click:()=>lay(i)}},'Use this'))); })); }
    // On the table: an idea he chose, or the best bars of what he ticked (the very bars, where he named them).
    async function lay(i){
      quiet(); show(placed,false); show(swap,false); if(!i){ const on=song; flipSay.textContent='Finding the bars\u2026'; await paint(); if(song!==on) return; flipSay.textContent=''; } if(i) flip={parts:i.parts.slice(),bar:i.bar,bars:i.bars,by:i.by,slots:i.slots.map(s=>({...s})),semis:i.semis||0,speed:i.speed||1};
      else { const parts=picked.length?picked.slice():Object.keys(made()).slice(0,1), l=was&&was.loop, b=l&&!l.best&&asked()?barsAsked():bestFor(parts,l&&l.bars||4); flip=fresh(parts,b.bar,b.bars,'bar'); }
      slot=0; drawTable(); }
    function change(to){ quiet(); show(placed,false); show(swap,false); Object.assign(flip,to); if('bar' in to||'bars' in to||'by' in to) flip.slots=pieces(flip).map((x,c)=>({c})); slot=Math.min(slot,flip.slots.length-1); drawTable(); }
    // He corrected the tempo or where bar 1 is: what was worked out from the old count no longer holds, and the table is cut anew.
    // His order stays while the pieces it names are still there.
    function recount(){
      ears={}; lastLoop=null; quiet(); ideaBox.replaceChildren(); if(!flip) return; const total=barCount(song.g), was=flip.bars; while(flip.bars>1&&flip.bars>total) flip.bars>>=1; flip.bar=Math.max(1,Math.min(flip.bar,total-flip.bars+1));
      const n=pieces(flip).length; if(flip.bars!==was||flip.by==='hit'||flip.slots.some(s=>s.c>=n)) flip.slots=pieces(flip).map((x,c)=>({c})); slot=Math.min(slot,flip.slots.length-1); show(placed,false); show(swap,false); if(!table.hidden) drawTable(); }
    const saySlot=s=>s.rest?'silence, '+s.rest+(s.rest===1?' beat':' beats'):'piece '+(s.c+1)+(s.rev?', backwards':'')+(s.semis?', pitch '+signed(s.semis):'');
    function drawTable(){
      const g=song.g, total=barCount(g), cut=pieces(flip), s=flip.slots[slot], n=flip.slots.length, set=to=>change({slots:flip.slots.map((x,i)=>i===slot?to:x)}), chip=(data,on,text,click)=>el('button',{type:'button',class:'createopt',data,'aria-pressed':String(on),on:{click}},text);
      const from=el('input',{id:'dkBarFrom',type:'number',min:'1',max:String(total),value:String(flip.bar),on:{change:()=>change({bar:Math.max(1,Math.min(total-flip.bars+1,Math.round(+from.value)||1))})}}), many=el('select',{id:'dkBars',on:{change:()=>{ const bars=+many.value; change({bars,bar:Math.max(1,Math.min(flip.bar,total-bars+1))}); }}},[...new Set([1,2,4,8,flip.bars])].sort((a,b)=>a-b).filter(b=>b<=total).map(b=>el('option',{value:String(b),selected:b===flip.bars},String(b))));
      fit.options[0].textContent='My song\u2019s ('+api.bpm()+')'; fit.options[1].textContent='Its own ('+inRange(g.bpm)+'), and my song follows';
      const was=document.activeElement&&table.contains(document.activeElement)&&document.activeElement.id; table.replaceChildren(
        block('Parts in the loop',chips('dkFrom','Parts in the loop',Object.keys(made()).map(p=>chip({from:p},flip.parts.includes(p),partName(p),()=>{ const parts=flip.parts.includes(p)?flip.parts.filter(x=>x!==p):flip.parts.filter(x=>!holds(x,p)).concat(p); if(parts.length) change({parts}); })))),
        block('Which bars',el('div',{class:'dkfacts dkbars'},el('label',null,'From bar ',from),el('label',null,'How many ',many),button('dkBest','Find the best',()=>change(bestFor(flip.parts,flip.bars))))),
        block('Cut it',chips('dkBy','Cut it',Object.keys(CUTS).map(b=>chip({by:b},flip.by===b,CUTS[b],()=>change({by:b}))))),
        block('Your order. Tap a place to change it.',el('div',{id:'dkSlots',role:'group','aria-label':'The order'},flip.slots.map((x,i)=>el('button',{type:'button',class:'dkslot',data:{slot:String(i+1)},'aria-pressed':String(i===slot),'aria-label':'Place '+(i+1)+': '+saySlot(x),on:{click:()=>{ slot=i; drawTable(); }}},x.rest?'\u2013':(x.c+1)+(x.rev?' \u21ba':'')+(x.semis?' '+signed(x.semis):'')))),
        el('div',{class:'dkrow',id:'dkSlot'},el('span',{id:'dkSlotSay'},'Place '+(slot+1)+': '+saySlot(s)),s.rest?small('dkSound','Sound','Put a piece here',()=>set({c:Math.min(slot,cut.length-1)})):[pair('Piece',small('dkPieceDown','\u2212','The piece before',()=>set({...s,c:(s.c+cut.length-1)%cut.length}),cut.length<2),small('dkPieceUp','+','The piece after',()=>set({...s,c:(s.c+1)%cut.length}),cut.length<2)),
            pair('Pitch',small('dkDown','\u2212','Lower by a half step',()=>set({...s,semis:(s.semis||0)-1}),(s.semis||0)<=-12),small('dkUp','+','Higher by a half step',()=>set({...s,semis:(s.semis||0)+1}),(s.semis||0)>=12)),small('dkBack',s.rev?'Forwards':'Backwards',s.rev?'Play it forwards':'Play it backwards',()=>set({...s,rev:!s.rev})),small('dkRest','Silence','Leave this place silent',()=>set({rest:cut[s.c].beats}))],
          small('dkMore','Repeat','The same again after this one',()=>{ const slots=flip.slots.slice(); slots.splice(slot+1,0,{...s}); slot++; change({slots}); },n>=32),small('dkLess','Remove','Take this place out',()=>change({slots:flip.slots.filter((x,i)=>i!==slot)}),n<2))),
        block('The whole loop',pair(el('span',{id:'dkAllSay'},'Pitch '+signed(flip.semis)),small('dkAllDown','\u2212','The whole loop lower by a half step',()=>change({semis:flip.semis-1}),flip.semis<=-12),small('dkAllUp','+','The whole loop higher by a half step',()=>change({semis:flip.semis+1}),flip.semis>=12)),
        chips('dkSpeed','Speed',[[.5,'Half speed'],[1,'Normal speed'],[2,'Double speed']].map(([v,t])=>chip({speed:String(v)},flip.speed===v,t,()=>change({speed:v})))),
        el('div',{class:'dkrow'},el('label',null,'Tempo ',fit))),el('div',{class:'dkrow'},loopBtn,button('dkIn','Into the song',()=>makes(into())),button('dkPads','To the pads',()=>makes(toPads())),button('dkLoopSave','Save the loop',()=>makes(saveLoop()))));
      show(table,true); if(was){ const again=document.getElementById(was); if(again&&!again.disabled) again.focus(); } }
    fit.addEventListener('change',()=>{ quiet(); show(placed,false); drawTable(); });
    // His pieces, as he laid them out and shaped them, one pad each and no more than the sixteen pads there are. A rest gets no pad.
    async function toPads(){
      flipSay.textContent='Cutting the pieces\u2026'; const on=song, f={...flip}; try{ const r=await sound(f); if(song!==on) return; flipSay.textContent='';
        const spots=r.spots.slice(0,Math.min(16,f.slots.filter(s=>!s.rest).length)), one=new Float32Array(spots.reduce((a,s)=>a+s.to-s.from,0)), cuts=[]; let at=0;
        for(const s of spots){ cuts.push({start:at/on.sr,end:(at+s.to-s.from)/on.sr}); for(let i=s.from;i<s.to;i++) one[at++]=(r.ch[0][i]+r.ch[1][i])/2; }
        song.pads.push(api.pads({ch:one,sr:on.sr,cuts,name:loopName(f),tag:on.tag})); }
      catch(e){ console.error(e); flipSay.textContent='Aura could not cut those pieces. Your song has not changed.'; } }
    // The loop as a file of its own: exactly its bars long, so it repeats without a gap, and named with the tempo it plays at.
    async function saveLoop(){
      const n={artist:song.artist,title:song.title,vibe:song.vibe||'',bpm:tempoOf(),part:listed(flip.parts.map(partName))+' Loop',ext:fmt.value}, need=nameNeeds(n); if(need.length) return stillNeeds(need,flipSay);
      flipSay.textContent='Writing\u2026'; const on=song; try{ const r=await sound(flip); if(song!==on) return; const blob=await blobOf(r.ch.map(c=>c.slice(0,r.loop)),on.sr,n.ext); if(song!==on) return; api.download(fileName(n),blob); flipSay.textContent='In your downloads: '+fileName(n); }
      catch(e){ console.error(e); flipSay.textContent='Aura could not write that file. Nothing was saved.'; } }
    const loopName=f=>nameOf(song)+' ('+listed(f.parts.map(partName))+' loop)';
    async function into(sure){
      const there=api.holds(); show(swap,false); if(there&&!sure){ swapSay.textContent='That lane already holds '+there+'. It holds one thing at a time.'; return show(swap,true); }
      flipSay.textContent='Making the loop\u2026'; const on=song, f={...flip}, setTempo=fit.value==='own'; try{ const r=await sound(f); if(song!==on) return; flipSay.textContent=''; const drums=f.parts.length===1&&f.parts[0]==='drums', k=((song.key+(drums?0:f.semis))%12+12)%12;
        song.made.add(api.place({tag:song.tag,ch:r.ch,loop:r.loop,sr:song.sr,bars:r.bars,bpm:r.bpm,name:loopName(f),key:k,mode:song.mode,setTempo})); if(!mine.hidden) drawMine(); drawTable(); show(placed,true); }
      catch(e){ console.error(e); flipSay.textContent='Aura could not make that loop. Your song has not changed.'; } }

    // ----- the loop that is in his song now, whatever is on the desk: whose it is, whether it is in the track, and the way out -----
    const mineName=el('b'), mineSay=el('span',{class:'dksoft'}), mineTags=el('div',{class:'dkrow'}), mineOn=button('dkMineOn','',()=>{ api.include(!api.loop().on); drawMine(); }), mine=step('dkMine',el('p',{class:'dkq'},'In your song now'),el('div',{class:'dkrow dkname'},mineName,mineSay),mineTags,el('div',{class:'dkrow'},mineOn,button('dkMineOut','Take it out',()=>{ api.remove(); drawMine(); })));
    function drawMine(){ const l=api.loop(); show(mine,!!l); if(!l||l.on) show(placed,false); if(!l) return; mineName.textContent=l.name; mineSay.textContent=l.bars+(l.bars===1?' bar':' bars')+', '+l.bpm+' BPM. '+(l.on?'In your track.':'Muted: your export leaves it out.'); mineOn.textContent=l.on?'Mute it':'Include it in my track';
      mineTags.replaceChildren(tagRow(l.tag,t=>{ if(song&&song.made.has(l.id)) return tag(t); api.tag(t); drawMine(); })); }
    const tagRow=(now,set)=>el('div',{class:'dkrow dktags',role:'group','aria-label':'Whose recording is it?'},el('span',{class:'dksoft'},'Whose recording is it?'),Object.keys(TAGS).map(t=>el('button',{type:'button',class:'createopt','aria-pressed':String(now===t),data:{tag:t},on:{click:e=>{ const host=e.target.closest('.dkstep'); set(t); const b=host.querySelector('[data-tag="'+t+'"]'); if(b) b.focus(); }}},TAGS[t])));

    // ----- the parts he ticked, kept in this browser for after a reload -----
    // Written a moment after the last change, one part at a time. The song itself is not kept, and neither is a part he has not ticked.
    let later=0, turn=Promise.resolve(), onShelf=null;
    function keepSoon(){ clearTimeout(later); if(song&&bank&&!song.forget) later=setTimeout(()=>{ turn=turn.then(keep); },700); }
    async function keep(){
      const on=song; if(!on||!bank||on.forget) return; if(job) return keepSoon(); const names=Object.keys(made()).filter(p=>kept||picked.includes(p)), at={}, keyOf=p=>kept?on.at[p]:on.id+'/'+p+'/'+(rough?'approximate':made()[p].ads?on.turn:0);
      try{ if(!names.length){ await shelved.clear(); on.there.clear(); return show(stays,false); }
        // Another tab of Aura may have cleared the shelf for a song of its own since; then they are simply put there again.
        for(let go=0;go<2;go++){ for(const p of names){ const k=at[p]=keyOf(p); if(on.there.has(k)) continue; await paint(); if(song!==on||on.forget) return; await shelved.put(k,render([p])); on.there.add(k); }
          if(song!==on||on.forget) return; const c={at,rough,picked:picked.slice(),made:[...on.made]}; for(const k of ['id','name','artist','title','vibe','tag','sr','n','dur','g','key','mode','sure','alt']) c[k]=on[k]; if(await shelved.card(c)) break; on.there.clear(); }
        staysSay.textContent='What you tick stays in this browser ('+Math.max(1,Math.round(names.length*on.n*8/1e6))+' MB), so a reload does not lose it.'; show(eraseBtn,true); show(stays,true); }
      catch(e){ console.error(e); if(song!==on) return; staysSay.textContent='This browser has no room to keep these parts. Save the ones you want before you close the page.'; show(eraseBtn,false); show(stays,true); } }
    async function forget(){ const on=song; on.forget=true; clearTimeout(later); await turn; try{ await shelved.clear(); staysSay.textContent='Erased from this browser. Save what you want before you close the page.'; show(eraseBtn,false); }catch(e){ console.error(e); staysSay.textContent='This browser did not let Aura erase them. Press it again.'; on.forget=false; } }
    const shelfName=el('b'), shelfSay=el('span',{class:'dksoft'}), last=step('dkKept',el('p',{class:'dkq'},'From last time'),el('div',{class:'dkrow dkname'},shelfName,shelfSay),el('div',{class:'dkrow'},button('dkKeptOpen','Open them',()=>reopen(),'primary'),button('dkKeptErase','Erase them',async()=>{ try{ await shelved.clear(); show(last,false); }catch(e){ console.error(e); } })));
    async function offer(){ if(song) return; const c=await shelved.get('latest').catch(()=>null); if(song||!c) return show(last,false); onShelf=c; shelfName.textContent=nameOf(c); shelfSay.textContent=listed(Object.keys(c.at).map(p=>labelOf(p,c.rough))); show(last,true); }
    async function reopen(){
      const c=onShelf, my=++opening, got={}; try{ api.ctx(); }catch(e){} try{ for(const p in c.at){ got[p]=await shelved.get(c.at[p]); if(!got[p]) throw new Error('gone'); } }catch(e){ if(my!==opening) return; show(last,false); return say('Those parts are no longer in this browser. Drop the song again.'); }
      if(my!==opening) return; clear(); ask=was=null; bank=got; rough=c.rough; kept=Object.fromEntries(Object.keys(c.at).map(p=>[p,{[p]:1}])); song={...c,buf:null,ch:null,made:new Set(c.made),pads:[],there:new Set(Object.values(c.at)),turn:0}; picked=c.picked.slice(); say(''); drawCard(); drawHear(); }

    api.body.append(mine,bring,last,card,want,without,work,hearing,flipping,saving);
    for(const kind of ['dragenter','dragover']) api.drop.addEventListener(kind,e=>{ if(e.dataTransfer&&[...e.dataTransfer.types].includes('Files')){ e.preventDefault(); e.stopPropagation(); e.dataTransfer.dropEffect='copy'; } });
    api.drop.addEventListener('drop',e=>{ const f=e.dataTransfer?[...e.dataTransfer.files]:[]; if(!f.length) return; e.preventDefault(); e.stopPropagation(); take(f); });

    // ----- the song -----
    // The songs behind it are named under the box from the moment he drops them, so one that cannot be read is no dead end.
    let waiting=[]; const lineSay=el('span',{class:'dksoft'}), line=el('div',{class:'dkrow',id:'dkLine',hidden:true},lineSay,button('dkNext','Next song',()=>{ const f=waiting.shift(); drawLine(); open(f); })); bring.append(line);
    function drawLine(){ show(line,!!waiting.length); lineSay.textContent=waiting.length+' more in line: '+waiting.map(f=>nameOf(parseFile(f.name))).join(', '); }
    function take(files){ try{ api.ctx(); }catch(e){} show(find,false); waiting=files.slice(1).concat(waiting); drawLine(); return open(files[0]); }
    // Nothing of the song before is left: not its parts, its ad-libs, what was soloed, or a split still under way.
    function clear(){ halt(); clearTimeout(later); show(last,false); show(stays,false); kept=null; if(job){ const j=job; job=null; erase(j); } bank=null; rough=false; clips=[]; picked=[]; solo.clear(); muted.clear(); original=false; where=0; for(const k in bufs) delete bufs[k]; quiet(); flip=null; ears={}; lastLoop=null; ideaBox.replaceChildren(); show(table,false); show(placed,false); show(swap,false); flipSay.textContent=''; for(const s of [work,hearing,without,flipping,saving]) show(s,false); }
    // Read here, on this device. The song already on the desk stays until the new one has been read.
    async function open(file,named){
      const mine=++opening; say('Reading '+file.name+'\u2026'); await paint();
      try{ const buf=await api.decode(await file.arrayBuffer()); if(mine!==opening) return; if(!(buf.duration>1)) throw Object.assign(new Error('too short'),{auraReason:'too-short'});
        if(buf.duration>600) return say(file.name+' is longer than ten minutes. The desk takes one song at a time, up to ten minutes.');
        const ch=Array.from({length:Math.min(2,buf.numberOfChannels)},(x,i)=>buf.getChannelData(i)), n=parseFile(file.name), guess=api.guess(buf);
        await paint(); if(making){ say('Finishing what you asked for first, then '+file.name+'.'); await making; } if(mine!==opening) return;
        clear(); song={id:Date.now().toString(36)+Math.random().toString(36).slice(2,8),n:buf.length,turn:0,there:new Set(),name:file.name,artist:n.artist||(named?named.artist:''),title:n.title||(named?named.title:''),buf,ch,sr:buf.sampleRate,dur:buf.duration,g:listen(ch,buf.sampleRate,guess.bpm),key:guess.key.key,mode:guess.key.mode,sure:{},alt:guess.key.alt,tag:'demo',made:new Set(),pads:[]};
        song.sure={bpm:howSure(song.g.conf),key:guess.key.alt?'close call, could be '+KEYS[guess.key.alt.key]+' '+guess.key.alt.mode:howSure(guess.key.conf)}; say(''); drawCard(); }
      catch(e){ if(mine!==opening) return; const why=await api.whyNot(file,e).catch(()=>null); say(why&&why.message||'Aura could not read '+file.name+' in this browser. Try a WAV or an MP3 of it.'); } }
    // What was read in it, each with how sure Aura is, and each his to correct.
    // One recording, one tag: a loop of it that is already in the song changes with it, and so do pieces of it on the pads.
    function tag(t){ song.tag=t; api.tagPads(song.pads,t); const l=api.loop(); if(l&&song.made.has(l.id)) api.tag(t); drawCard(); drawMine(); }
    function drawCard(){
      const g=song.g, tempo=el('input',{id:'dkBpm',type:'number',min:'40',max:'220',step:'0.1',value:String(Math.round(g.bpm*10)/10),'aria-label':'Tempo in BPM',on:{change:()=>{ const v=+tempo.value; if(!(v>=40&&v<=220)){ tempo.value=String(Math.round(song.g.bpm*10)/10); return; } song.g=listen(song.ch||render(Object.keys(kept)),song.sr,v); song.sure.bpm='yours'; recount(); drawCard(); }}});
      const key=el('select',{id:'dkKey','aria-label':'Key',on:{change:()=>{ song.key=parseInt(key.value,10); song.mode=/m$/.test(key.value)?'minor':'major'; song.sure.key='yours'; ideaBox.replaceChildren(); drawCard(); }}},['major','minor'].map(m=>KEYS.map((k,i)=>el('option',{value:i+(m==='minor'?'m':''),selected:i===song.key&&m===song.mode},k+' '+m))));
      const move=d=>()=>{ const to=g.one+d; if(to<0||to>=g.beats.length) return; g.one=to; song.sure.one='yours'; recount(); drawCard(); };
      const focus=document.activeElement&&document.activeElement.id; card.replaceChildren(el('div',{class:'dkrow dkname'},el('b',null,nameOf(song)),el('span',{class:'dksoft'},clock(Math.round(song.dur)))),
        el('div',{class:'dkfacts'},el('label',null,'Tempo ',tempo,' BPM ',el('span',{class:'dksoft'},song.sure.bpm)),el('label',null,'Key ',key,' ',el('span',{class:'dksoft'},song.sure.key)),
          el('span',null,'Bar 1 at ',el('span',{id:'dkOne'},clock(g.beats[g.one]||0)),' ',small('dkOneSooner','\u2212 1 beat','Bar 1 one beat sooner',move(-1)),small('dkOneLater','+ 1 beat','Bar 1 one beat later',move(1)))),
        tagRow(song.tag,tag));
      show(card,true); show(want,!kept); if(!kept) drawWant(); keepSoon(); if(focus&&/^dk(Bpm|Key|One)/.test(focus)){ const again=document.getElementById(focus); if(again) again.focus(); } }


    // The song a link stands for, looked for by name. Aura never takes the sound from a streaming service.
    // So he shows his music folder once a visit, and the three names that come closest are his to choose from. The folder is only ever read:
    // a list of names, and then the one file he picks.
    let folder=null, wanted=null; const SOUND=/\.(wav|aiff?|mp3|m4a|aac|flac|ogg|opus|mp4|mov)$/i, inFolder=f=>f.path.split('/').slice(0,-1).join(' / ');
    const folderIn=el('input',{type:'file',id:'dkFolderIn',webkitdirectory:true,multiple:true,hidden:true,on:{change:()=>{ const f=[...folderIn.files]; folderIn.value=''; if(f.length) shown(f.map(x=>({name:x.name,path:x.webkitRelativePath||x.name,get:async()=>x}))); }}});
    const findSay=el('p',{class:'dkheard',id:'dkFindSay',role:'status'}), matches=el('div',{id:'dkMatches',class:'dkmatches'}), folderBtn=button('dkFolder','Choose my music folder',()=>folderIn.click()), find=step('dkFind',findSay,matches,el('div',{class:'dkrow'},folderBtn,folderIn),el('p',{class:'refhint'},'Read only: Aura looks at the names, and changes nothing in it. Your browser may call this an upload. Nothing leaves this device.')); bring.after(find);
    function shown(files){ folder=files.filter(f=>SOUND.test(f.name)); if(wanted) look(wanted); }
    function look(name){
      wanted=name; say(''); matches.replaceChildren(); show(find,true); const best=folder?matchSongs(name,folder):[];
      findSay.textContent=!folder?'That is '+nameOf(name)+'. Show Aura your music folder and it looks for your own copy, or drop the file here.':best.length?'Is one of these '+nameOf(name)+'? Pick it, or drop another file.':'No song in that folder looks like '+nameOf(name)+'. Drop a file of it that you have the right to use.';
      matches.append(...best.map(({file},i)=>el('button',{type:'button',class:'createopt',data:{match:String(i+1)},on:{click:async()=>{ try{ api.ctx(); }catch(e){} const f=await file.get(); show(find,false); open(f,wanted); }}},el('b',null,file.name),' ',el('span',{class:'dksoft'},inFolder(file)))));
      folderBtn.textContent=folder?'Another folder':'Choose my music folder'; }

    async function load(){
      if(busy){ busy.abort(); busy=null; loadBtn.textContent='Load'; return say('Stopped. Nothing was loaded.'); }
      const l=classifyLink(link.value); show(find,false);
      if(l.kind==='none') return say('Paste a link, type a song\u2019s name, or drop a file.');
      if(l.kind==='bad') return say('That is not a web address Aura can read. Paste a link, or type the song\u2019s name.');
      if(l.kind==='name') return look(parseFile(l.name));
      if(l.kind==='stream') return l.name?look(parseTitle(l.name)):say('Aura never takes sound from a streaming service, and that link does not say which song it is. Type the song\u2019s name instead.');
      if(l.kind==='gdrive') return say('Google Drive does not let a page read that file. Download it, then drop it here.');
      if(l.kind==='manifest') return say('That is a stream, not a file. Drop a file you have the right to use.');
      if(l.kind==='dropbox'&&!l.url) return say('That Dropbox link is a folder. Open it, and paste the link of the song itself.');
      const mine=busy=new AbortController(); loadBtn.textContent='Cancel';
      try{ if(l.kind==='youtube'){ say('Asking YouTube for the title. Nothing else is asked for, and no sound.'); const n=await askTitle(l.id,mine.signal); if(busy!==mine) return;
          if(n) look(n); else say('YouTube did not give the title. Type the song\u2019s name instead.'); }
        // The sound has to be woken by this very press, or there is nothing to read the song with.
        else { try{ api.ctx(); }catch(e){} mine.signal.addEventListener('abort',api.unload); await api.load(l.url,{file:f=>{ if(busy===mine) return open(f,l.name?parseFile(l.name):null); }, say:t=>{ if(busy===mine) say(t.replace(/download the file, then use import\. the result is identical\./i,'Download the file, then drop it here.')); }}); } }
      finally{ if(busy===mine||!busy){ busy=null; loadBtn.textContent='Load'; } } }

    return { opened(){ drawMine(); offer(); }, closed(){ halt(); quiet(); if(busy) busy.abort(); busy=null; } }; }

  root.AuraSampleDesk={ mount, loops, pure:{ classifyLink, oembedUrl, parseTitle, parseFile, matchSongs, PARTS, parseRequest, sayRequest, fileName, nameNeeds, findBeats, listen, hear, barTime, barCount, stretchOf, bestLoops, stretch, pitch, chopsOf, renderFlip, keyShift, ideas, sayIdea, findAdlibs, splitAdlibs } };
})(typeof globalThis!=='undefined'?globalThis:window);
