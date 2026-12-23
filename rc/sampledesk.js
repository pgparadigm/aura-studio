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

  root.AuraSampleDesk={ pure:{ classifyLink, oembedUrl } };
})(typeof globalThis!=='undefined'?globalThis:window);
