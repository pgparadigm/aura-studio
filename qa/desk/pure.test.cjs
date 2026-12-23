// The desk's rules with no page around them: links, names, requests, loops, chops and ad-libs.
//   node --test qa/desk/pure.test.cjs
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const RC = path.join(__dirname, '..', '..', 'rc');
vm.runInThisContext(fs.readFileSync(path.join(RC, 'sampledesk.js'), 'utf8'), { filename: 'sampledesk.js' });
const P = globalThis.AuraSampleDesk.pure;

// ---------- what a pasted link is ----------
// The break: a streaming link taken for a file, and asked for.
test('a streaming link is known for what it is, whichever way it is written', () => {
  for (const u of ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'https://youtu.be/dQw4w9WgXcQ?si=abc', 'https://m.youtube.com/watch?list=x&v=dQw4w9WgXcQ',
    'https://music.youtube.com/watch?v=dQw4w9WgXcQ&feature=share', 'https://www.youtube.com/shorts/dQw4w9WgXcQ', 'https://www.youtube.com/live/dQw4w9WgXcQ',
    'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ', 'youtu.be/dQw4w9WgXcQ', '  HTTPS://WWW.YOUTUBE.COM/watch?v=dQw4w9WgXcQ  ']) {
    const c = P.classifyLink(u); assert.deepEqual([u, c.kind, c.id], [u, 'youtube', 'dQw4w9WgXcQ']); }
  for (const u of ['https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC', 'https://spotify.link/abc', 'https://music.apple.com/us/album/a/1', 'https://soundcloud.com/a/b',
    'https://on.soundcloud.com/xYz', 'https://tidal.com/browse/track/1', 'https://listen.tidal.com/track/1', 'https://www.deezer.com/track/1', 'https://deezer.page.link/x',
    'https://www.pandora.com/artist/x', 'https://music.amazon.com/albums/B1', 'https://music.amazon.co.uk/albums/B1', 'https://someone.bandcamp.com/track/x', 'https://audiomack.com/a/song/b',
    'https://www.tiktok.com/@a/video/1', 'https://www.instagram.com/reel/x', 'https://vimeo.com/1', 'https://www.mixcloud.com/a/b', 'https://www.twitch.tv/videos/1'])
    assert.deepEqual([u, P.classifyLink(u).kind], [u, 'stream']);
});

// The break: a song on his own site refused because its address mentions a service, or a service let through because its name
// is dressed up.
test('neither a look-alike nor a disguise fools it', () => {
  for (const u of ['https://youtube.com.example.org/a.mp3', 'https://example.org/a.mp3?from=youtube.com', 'https://notyoutube.com/x.mp3', 'https://youtube.com@example.org/a.mp3',
    'https://example.org/spotify.com/a.wav', 'https://box.com/s/a.wav'])
    assert.deepEqual([u, P.classifyLink(u).kind], [u, 'audio']);
  for (const u of ['https://www.youtube.com./watch?v=dQw4w9WgXcQ', 'https://user:pw@www.youtube.com:443/watch?v=dQw4w9WgXcQ', 'https://ｙｏｕｔｕｂｅ.com/watch?v=dQw4w9WgXcQ'])
    assert.deepEqual([u, P.classifyLink(u).kind], [u, 'youtube']);
  assert.equal(P.classifyLink('https://open.spotify.com./track/1').kind, 'stream');
  assert.equal(P.classifyLink('https://rr3---sn-abc.googlevideo.com/videoplayback?id=1').kind, 'stream');
});

// The break: asking YouTube about a video that the link never named.
test('a YouTube link that names no video is a streaming link and nothing more', () => {
  for (const u of ['https://www.youtube.com/', 'https://www.youtube.com/@someone', 'https://www.youtube.com/playlist?list=PL123', 'https://youtu.be/', 'https://www.youtube.com/watch?v=short',
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ%26x%3D1', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ/../../x'])
    assert.deepEqual([u, P.classifyLink(u)], [u, { kind: 'stream', name: '' }]);
});

// The break: Aura's own refusal list gaining a service that the desk would then try to load.
test('every service app.js refuses, the desk knows as a streaming service', () => {
  const m = /const URL_REFUSED_HOSTS=\[([^\]]+)\]/.exec(fs.readFileSync(path.join(RC, 'app.js'), 'utf8')), hosts = m[1].match(/[a-z.]+\.[a-z]+/g);
  assert.ok(hosts.length > 9, 'the list was not found');
  for (const h of hosts) assert.deepEqual([h, P.classifyLink('https://' + h + '/a.mp3').kind], [h, 'stream']);
});

// The break: asking Dropbox for its web page instead of the file, or sending the link's key anywhere but Dropbox.
test('a Dropbox link becomes its direct address', () => {
  assert.deepEqual(P.classifyLink('https://www.dropbox.com/scl/fi/ab12/My%20Song.wav?rlkey=k1&st=x9&dl=0'),
    { kind: 'dropbox', url: 'https://dl.dropboxusercontent.com/scl/fi/ab12/My%20Song.wav?rlkey=k1&st=x9', name: 'My Song.wav' });
  assert.deepEqual(P.classifyLink('dropbox.com/s/ab12/beat.mp3?dl=1'), { kind: 'dropbox', url: 'https://dl.dropboxusercontent.com/s/ab12/beat.mp3', name: 'beat.mp3' });
  assert.equal(P.classifyLink('https://dl.dropboxusercontent.com/s/ab12/beat.mp3').url, 'https://dl.dropboxusercontent.com/s/ab12/beat.mp3');
  for (const u of ['https://www.dropbox.com/scl/fo/ab12/h?rlkey=k1', 'https://www.dropbox.com/sh/ab12/x', 'https://www.dropbox.com/home'])
    assert.deepEqual([u, P.classifyLink(u)], [u, { kind: 'dropbox', url: '', name: '' }]);
});

// The break: a Google Drive link asked for, though Google lets no page read it; or a list of pieces taken for a song.
test('Google Drive, a stream list and a plain audio link are told apart', () => {
  for (const u of ['https://drive.google.com/file/d/1AbC/view?usp=sharing', 'https://drive.google.com/open?id=1', 'https://docs.google.com/uc?id=1&export=download', 'https://drive.usercontent.google.com/download?id=1'])
    assert.deepEqual([u, P.classifyLink(u)], [u, { kind: 'gdrive' }]);
  for (const u of ['https://example.org/live/a.m3u8?x=1', 'https://example.org/a.MPD', 'https://example.org/radio.pls', 'https://example.org/a.m3u'])
    assert.deepEqual([u, P.classifyLink(u)], [u, { kind: 'manifest' }]);
  assert.deepEqual(P.classifyLink('https://example.org/songs/My%20Song.wav?k=1'), { kind: 'audio', url: 'https://example.org/songs/My%20Song.wav?k=1', name: 'My Song.wav' });
});

// The break: an error in the page's console where the box should have understood, or a link of another kind loaded.
test('nothing, a name and an address that is not a web address', () => {
  for (const u of ['', '   ', null, undefined]) assert.deepEqual(P.classifyLink(u), { kind: 'none' });
  for (const u of ['Artist Name - Song Title', 'midnight train', 'Mr. Blue', 'song.wav is on my desk', 'What?', 'love: the song'])
    assert.deepEqual([u, P.classifyLink(u)], [u, { kind: 'name', name: u }]);
  for (const u of ['file:///Users/me/song.wav', 'ftp://example.org/a.wav', 'javascript:alert(1)', 'data:audio/wav;base64,AA', 'blob:https://example.org/1', 'https://', 'http://exa mple.org/a.wav'])
    assert.deepEqual([u, P.classifyLink(u)], [u, { kind: 'bad' }]);
});

// The break: a request sent to a web address that is really the name of a file.
test('the name of a file is a name, not an address', () => {
  for (const u of ['midnight.mp3', 'My_Song.WAV', 'beat.aiff', 'take2.m4a']) assert.deepEqual([u, P.classifyLink(u)], [u, { kind: 'name', name: u }]);
  assert.equal(P.classifyLink('example.org/midnight.mp3').kind, 'audio');
});

// The break: asking him for a name that is written in the link, or making one up from an address that holds none.
test('a streaming link gives the name that is written in it, and no other', () => {
  const named = { 'https://soundcloud.com/some-artist/midnight-train?in=x/sets/y': 'some artist midnight train', 'https://someartist.bandcamp.com/track/midnight-train': 'someartist midnight train',
    'https://music.apple.com/us/album/midnight-train/1440857781?i=1440857782': 'midnight train', 'https://music.apple.com/us/song/midnight-train/1440857782': 'midnight train',
    'https://audiomack.com/some-artist/song/midnight-train': 'some artist midnight train', 'https://www.mixcloud.com/some-artist/midnight-train/': 'some artist midnight train' };
  for (const u in named) assert.deepEqual([u, P.classifyLink(u)], [u, { kind: 'stream', name: named[u] }]);
  for (const u of ['https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC?si=1', 'https://tidal.com/browse/track/1', 'https://www.deezer.com/track/1', 'https://music.amazon.com/albums/B1', 'https://soundcloud.com/some-artist',
    'https://on.soundcloud.com/xYz12', 'https://vimeo.com/12345', 'https://www.tiktok.com/@a/video/1'])
    assert.deepEqual([u, P.classifyLink(u)], [u, { kind: 'stream', name: '' }]);
});

// The break: the link itself sent to YouTube, with whatever else was in it, or a question built from something that is not an id.
test('the question to YouTube holds the video id and nothing else from the link', () => {
  const c = P.classifyLink('https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PLsecret&si=tracker&t=42');
  assert.equal(P.oembedUrl(c.id), 'https://www.youtube.com/oembed?format=json&url=https%3A%2F%2Fwww.youtube.com%2Fwatch%3Fv%3DdQw4w9WgXcQ');
  for (const bad of ['', undefined, 'short', 'dQw4w9WgXcQ&x=1', '../../../../x']) assert.equal(P.oembedUrl(bad), '');
});

// ---------- names ----------
// The break: "(Official Video)" or a producer's name ending up in the file's name, or the uploader taken for the artist.
test('a title is read into artist and song, and what is not known is left empty', () => {
  const T = (t, ch) => { const r = P.parseTitle(t, ch); return r.artist + ' / ' + r.title; };
  for (const t of ['Some Artist - Midnight Train (Official Music Video)', 'Some Artist \u2013 Midnight Train [Official Audio]', 'Some Artist \u2014 Midnight Train | Official Video', 'Some Artist - Midnight Train (Lyrics) HD',
    'Some Artist - Midnight Train (prod. Somebody Else)', 'Some Artist - Midnight Train [Prod by Somebody Else] (Visualizer)', 'Some Artist - Midnight Train - Remastered 2011', 'Some Artist - Midnight Train (2011 Remaster)',
    'Some Artist "Midnight Train" Official Video', 'Some Artist \u201cMidnight Train\u201d (Official Lyric Video)', '  Some Artist  -  Midnight Train  '])
    assert.deepEqual([t, T(t)], [t, 'Some Artist / Midnight Train']);
  assert.equal(T('Midnight Train', 'Some Artist - Topic'), 'Some Artist / Midnight Train');
  assert.equal(T('Midnight Train', 'Random Uploads 4U'), ' / Midnight Train');
  for (const keep of ['Midnight Train (feat. Guest)', 'Midnight Train (Remix)', 'Midnight Train (Live)', 'Midnight Train (Slowed)', 'Mid-Night Train'])
    assert.equal(T('Some-Artist - ' + keep + ' (Official Video)'), 'Some-Artist / ' + keep);
  assert.equal(T(''), ' / ');
});

// The break: a track number or underscores in the name of his export, or a song called 7 Rings losing its 7.
test('a file name is read the same way, without its number and its ending', () => {
  const F = n => { const r = P.parseFile(n); return r.artist + ' / ' + r.title; };
  const want = { 'Some Artist - Midnight Train.mp3': 'Some Artist / Midnight Train', '01 - Some Artist - Midnight Train.wav': 'Some Artist / Midnight Train', '01. Midnight Train.m4a': ' / Midnight Train',
    '07 Midnight Train.flac': ' / Midnight Train', '1-07 Midnight Train.m4a': ' / Midnight Train', 'some_artist-midnight_train.mp3': 'some artist / midnight train', 'Some_Artist_-_Midnight_Train_(Official_Audio).mp3': 'Some Artist / Midnight Train',
    '7 Rings.mp3': ' / 7 Rings', '1999.mp3': ' / 1999', 'Mid-Night Train.mp3': ' / Mid-Night Train', 'Some Artist - Midnight Train (Instrumental).wav': 'Some Artist / Midnight Train (Instrumental)', 'beat.final.v2.wav': ' / beat.final.v2' };
  for (const n in want) assert.deepEqual([n, F(n)], [n, want[n]]);
});

// ---------- his music folder ----------
const F = (...names) => names.map(n => ({ name: n.split('/').pop(), path: n }));
const top = (q, files, n) => P.matchSongs(q, files, n).map(m => m.file.path);
// The break: a different song offered first, or three guesses shown when nothing in the folder is the song.
test('the best three matches come first, and a folder without the song gives none', () => {
  const files = F('Some Artist - Midnight Train.mp3', 'Some Artist - Midnight Train (Live).mp3', 'Another Band - Midnight Train.wav', 'Some Artist - Morning Bus.mp3', 'Train Sounds/midnight.wav',
    'Some Artist/01 Midnight Trian.flac', 'notes about Midnight Train.txt', 'cover.jpg', 'Some Artist - Midnight Train.mp3.download');
  assert.deepEqual(top({ artist: 'Some Artist', title: 'Midnight Train' }, files), ['Some Artist - Midnight Train.mp3', 'Some Artist/01 Midnight Trian.flac', 'Some Artist - Midnight Train (Live).mp3']);
  assert.deepEqual(top({ artist: 'Some Artist', title: 'Midnight Train (Live)' }, files)[0], 'Some Artist - Midnight Train (Live).mp3');
  assert.deepEqual(top({ artist: '', title: 'some artist midnight train' }, files)[0], 'Some Artist - Midnight Train.mp3');
  assert.deepEqual(top({ artist: 'Some Artist', title: 'Winter Coat' }, files), []);
  assert.deepEqual(top({ artist: '', title: '' }, files), []);
  assert.deepEqual(top({ artist: 'Some Artist', title: 'Midnight Train' }, []), []);
});
