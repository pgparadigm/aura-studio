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
  const TOKEN=new RegExp("(?<![a-z0-9'])(?:(?<away>"+AWAY+')|(?<back>'+BACK+')|(?<whole>'+WHOLE+')|(?<or>n?or)|'+NAMES.map(([r],i)=>'(?<n'+i+'>'+r.source+')').join('|')+")(?![a-z0-9'])|(?<comma>,)|(?<stop>[.;])",'g');

  // "four bars", "twenty five seconds": numbers in words, as figures.
  const ONES='zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
  const TENS={twenty:20,thirty:30,forty:40,fifty:50,sixty:60,ninety:90};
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
    [new RegExp(' (?:in|on|just) (bar \\d+)\\b'),(m,a)=>({from:moment(a),len:{bars:1}})],
    [new RegExp(' '+FROM+' ('+MOMENT+')(?: on(?:wards?)?\\b)?'),(m,a)=>({from:moment(a)})] ];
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
    s=s.replace(/ (?:take|leave|cut|strip|keep) ([^,.;]*?) out(?= |[,.;])/g,' without $1 ;');
    let section='', later=false; const notes=[], note=t=>{ if(!notes.includes(t)) notes.push(t); };
    s=s.replace(SECTION,(m,w)=>{ section=w; return ' '; }).replace(LATER,()=>{ later=true; return ' '; });
    const tokens=[...s.matchAll(TOKEN)].map(m=>{ const k=Object.keys(m.groups).find(g=>m.groups[g]!==undefined), n=/^n\d/.test(k)?NAMES[+k.slice(1)]:null;
      if(n&&n[2]) note(n[2](m[0])); return {k,w:m[0],of:n?n[1]:null}; });
    if(later) note('Chops, pitch and speed come after this, under Flip it.');
    const missed=[...new Set(s.replace(TOKEN,' ').replace(/ (?:loop(?:s|ed|ing)?|on repeat|repeat(?:ed|ing)?|and)(?= )/g,' ').split(/[^\p{L}\p{N}':]+/u).filter(w=>w&&!FILLER.has(w)))].slice(0,4);
    if(missed.length) note('I didn\u2019t catch '+missed.map(w=>'\u201c'+w+'\u201d').join(', ')+'.');
    const want=new Set(), not=new Set(); let away='', whole=false;
    tokens.forEach((t,i)=>{
      if(t.k==='away') away=t.w; else if(t.k==='back'||t.k==='stop') away='';
      else if(t.k==='whole'){ if(!away) whole=true; }
      // "no vocals, drums and bass" asks for drums and bass; "no drums, bass or vocals" asks for neither. The "or" tells them apart.
      else if(t.k==='comma'){ if(away==='no'||away==='not'){ let j=i+1; while(tokens[j]&&!/^(away|back|stop|or)$/.test(tokens[j].k)) j++; if(!tokens[j]||tokens[j].k!=='or') away=''; } }
      else if(t.of) t.of.forEach(x=>(away?not:want).add(x)); });
    if(!want.size&&(whole||not.size)) ATOMS.forEach(x=>want.add(x));
    const left=new Set([...want].filter(x=>!not.has(x))), out={parts:named(left),without:named(not),range,loop,notes,problem:''};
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

  // ---------- the name of an export ----------
  // Artist - Title (Part) | Vibe Vibe | BPM BPM. Nothing is filled in for him: a field he has not given stops the name.
  const tidy=s=>String(s||'').replace(/[\\/:*?"<>|\u0000-\u001f\u007f]+/g,' ').replace(/\s+/g,' ').trim().replace(/^\.+/,'').trim();
  const nameNeeds=n=>['artist','title','vibe'].filter(k=>!tidy(n[k])).concat(+n.bpm>0?[]:['bpm']);
  function fileName(n){
    if(nameNeeds(n).length) return '';
    const vibe=tidy(n.vibe).replace(/(^| )(\p{L})/gu,(m,a,b)=>a+b.toUpperCase()), tail=' ('+tidy(n.part)+') | '+vibe+' | '+Math.round(n.bpm)+' BPM.'+n.ext, size=s=>new TextEncoder().encode(s).length;
    let head=tidy(n.artist)+' - '+tidy(n.title); while(size(head+tail)>240) head=[...head].slice(0,-1).join('').trimEnd();     // a Mac's limit is 255 bytes
    return head+tail; }

  root.AuraSampleDesk={ pure:{ classifyLink, oembedUrl, parseTitle, parseFile, matchSongs, PARTS, parseRequest, sayRequest, fileName, nameNeeds } };
})(typeof globalThis!=='undefined'?globalThis:window);
