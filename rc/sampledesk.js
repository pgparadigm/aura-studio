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

  root.AuraSampleDesk={ pure:{ classifyLink, oembedUrl, parseTitle, parseFile, matchSongs } };
})(typeof globalThis!=='undefined'?globalThis:window);
