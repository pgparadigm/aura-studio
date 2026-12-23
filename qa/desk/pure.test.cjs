// The desk's rules with no page around them: links, names, requests, loops, chops and ad-libs.
//   node --test qa/desk/pure.test.cjs
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const RC = path.join(__dirname, '..', '..', 'rc');
vm.runInThisContext(fs.readFileSync(path.join(RC, 'sampledesk.js'), 'utf8'), { filename: 'sampledesk.js' });
const P = globalThis.AuraSampleDesk.pure;
const song = require('./song.cjs');
let madeSong = null; const made = () => madeSong || (madeSong = song.make());        // one song, made once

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

// ---------- what he asks for ----------
const parts = t => P.parseRequest(t).parts.join('+');
const each = (want, fn) => { for (const t in want) assert.deepEqual([t, fn(t)], [t, want[t]]); };
// The break: a part he named left out, or one he did not name added.
test('the parts he names are the parts he gets', () => {
  each({ 'only the ad-libs': 'adlibs', 'Full Instrumental': 'instrumental', 'lead vocal': 'lead', 'ALL VOCALS': 'vocals', 'just the adlibs please': 'adlibs', 'ad libs': 'adlibs', 'the drums': 'drums', 'bassline': 'bass',
    'give me the acapella': 'vocals', 'a cappella': 'vocals', 'just the singing': 'vocals', 'the main vocal': 'lead', 'backing vocals': 'adlibs', 'the harmonies': 'adlibs', 'drums and bass': 'drums+bass', 'bass, drums & melody': 'instrumental',
    'the beat': 'instrumental', 'the drum beat': 'drums', 'karaoke version': 'instrumental', 'the 808s': 'bass', 'chords': 'melody', 'lead vocal and ad-libs': 'vocals', 'I want the voice and the drums': 'vocals+drums',
    'isolate the bass': 'bass', 'can you pull out the vocals': 'vocals', 'drums, bass': 'drums+bass' }, parts);
});

// The break: "no vocals" giving him the vocals.
test('no, without and everything but take parts away', () => {
  each({ 'drums and bass, no vocals': 'drums+bass', 'no vocals': 'instrumental', 'without the voice': 'instrumental', 'the song without the drums': 'vocals+bass+melody', 'everything but the drums': 'vocals+bass+melody',
    'everything except the ad-libs': 'instrumental+lead', 'vocals without ad-libs': 'lead', 'vocals, no adlibs': 'lead', 'instrumental without drums': 'bass+melody', 'no drums or bass': 'vocals+melody', 'no drums, bass or vocals': 'melody',
    'without drums, bass and ad-libs': 'lead+melody', 'no vocals, drums and bass': 'drums+bass', 'no vocals, just drums': 'drums', 'remove the vocals': 'instrumental', 'take the vocals out': 'instrumental', "I don't want the drums": 'vocals+bass+melody',
    'everything': 'instrumental+vocals', 'minus the bass': 'vocals+drums+melody', 'drums but no bass': 'drums', 'get rid of the vocals and the drums': 'bass+melody', 'keep the melody and lose the rest': 'melody',
    'leave out the bass': 'vocals+drums+melody', 'not the drums, only the bass': 'bass' }, parts);
  assert.match(P.parseRequest('drums without drums').problem, /leaves nothing/);
});

// The break: the wrong seconds cut out, or a time mistaken for a part.
test('a stretch of the song, said in any of the usual ways', () => {
  const R = t => { const r = P.parseRequest(t); return [r.parts.join('+'), r.range]; }, sec = (a, b) => ({ from: { t: a }, to: { t: b } });
  each({ 'the vocal from 0:42 to 0:58': ['vocals', sec(42, 58)], 'drums 0:42-0:58': ['drums', sec(42, 58)], '0:42 \u2013 0:58, drums': ['drums', sec(42, 58)], 'drums between 0:42 and 0:58': ['drums', sec(42, 58)],
    'drums 42s to 58s': ['drums', sec(42, 58)], 'drums from 42 to 58 seconds': ['drums', sec(42, 58)], 'drums from 42 to 58': ['drums', sec(42, 58)], 'drums 1:02.5 to 1:10': ['drums', sec(62.5, 70)],
    'bass from 1:00 for 10 seconds': ['bass', { from: { t: 60 }, len: { t: 10 } }], 'bass at 1:00 for four bars': ['bass', { from: { t: 60 }, len: { bars: 4 } }], '4 bars of the drums from 1:00': ['drums', { from: { t: 60 }, len: { bars: 4 } }],
    'the first 30 seconds of the bass': ['bass', { from: { t: 0 }, len: { t: 30 } }], 'vocals, first minute': ['vocals', { from: { t: 0 }, len: { t: 60 } }], 'drums, the first eight bars': ['drums', { from: { bar: 1 }, len: { bars: 8 } }],
    'last ten seconds of the vocals': ['vocals', { end: true, len: { t: 10 } }], 'drums, last 4 bars': ['drums', { end: true, len: { bars: 4 } }], 'drums, bars 9 to 12': ['drums', { from: { bar: 9 }, to: { bar: 13 } }],
    'bars 9-12 of the bass': ['bass', { from: { bar: 9 }, to: { bar: 13 } }], 'bass in bar 9': ['bass', { from: { bar: 9 }, len: { bars: 1 } }], 'drums after 1:30': ['drums', { from: { t: 90 } }], 'drums from 1:30 on': ['drums', { from: { t: 90 } }],
    'drums until 0:30': ['drums', { to: { t: 30 } }], 'drums up to twenty five seconds': ['drums', { to: { t: 25 } }], 'drums from 1 minute 5 seconds to 1:20': ['drums', sec(65, 80)], 'no vocals from 0:42 to 0:58': ['instrumental', sec(42, 58)], 'drums': ['drums', null] }, R);
  assert.match(P.parseRequest('drums from 0:58 to 0:42').problem, /ends before it starts/);
});

// The break: "the best 4 bars after 1:00" read as the four bars that start at 1:00.
test('a loop: the best bars, or the bars he names', () => {
  const L = t => { const r = P.parseRequest(t); return [r.parts.join('+'), r.loop, r.range]; }, best = n => ({ bars: n, best: true }), these = { best: false };
  each({ 'loop the best 4 bars': ['', best(4), null], 'the best 4 bars of the drums': ['drums', best(4), null], 'a 4-bar loop of the bass': ['bass', best(4), null], 'loop the drums': ['drums', best(4), null], 'drum loop': ['drums', best(4), null],
    'loop 8 bars of the melody': ['melody', best(8), null], 'best two bars, no vocals': ['instrumental', best(2), null], 'loop the best part of the bass': ['bass', best(4), null], 'the best 4 bars after 1:00': ['', best(4), { from: { t: 60 } }],
    'loop the best 2 bars from 0:42 to 1:20': ['', best(2), { from: { t: 42 }, to: { t: 80 } }], 'loop bars 9 to 12': ['', these, { from: { bar: 9 }, to: { bar: 13 } }], 'drums from 0:42 to 0:58, looped': ['drums', these, { from: { t: 42 }, to: { t: 58 } }],
    '4 bar loop from 0:42': ['', these, { from: { t: 42 }, len: { bars: 4 } }], 'loop the first 4 bars': ['', these, { from: { bar: 1 }, len: { bars: 4 } }], 'the best 3 bars': ['', best(4), null], 'loop 16 bars': ['', best(8), null], 'drums': ['drums', null, null] }, L);
});

// The break: a word it did not understand dropped in silence, or a hook "found" by guessing.
test('what it cannot do, it says', () => {
  const r = P.parseRequest;
  for (const w of ['hook', 'chorus', 'verse', 'bridge', 'intro', 'drop']) assert.match(r('the ' + w).problem, new RegExp('can\u2019t tell where the ' + w + ' is. Say a time'), w);
  assert.equal(r('the vocal in the hook, from 0:42 to 0:58').problem, '');
  assert.deepEqual([r('the snare').parts, r('the snare').notes], [['drums'], ['Aura can\u2019t split the drum kit, so this is all the drums.']]);
  assert.deepEqual(r('the bass drum').parts, ['drums']);
  assert.deepEqual([r('just the piano').parts, r('just the piano').notes], [['melody'], ['Aura can\u2019t pick out one instrument, so the piano comes with the rest of the melody.']]);
  assert.deepEqual([r('drums, slowed down').parts, r('drums, slowed down').notes], [['drums'], ['Chops, pitch and speed come after this, under Flip it.']]);
  assert.deepEqual([r('the drums and the wibble').parts, r('the drums and the wibble').notes], [['drums'], ['I didn\u2019t catch \u201cwibble\u201d.']]);
  assert.match(r('make it hotter').problem, /didn\u2019t catch a part of the song.*only the ad-libs.*0:42 to 0:58.*best 4 bars/);
  assert.match(r('').problem, /didn\u2019t catch/); assert.match(r('4').problem, /didn\u2019t catch/);
  for (const t of ['only the ad-libs', 'drums and bass, no vocals', 'the vocal from 0:42 to 0:58', 'loop the best 4 bars', 'can you please give me just the drums of this song', "I'd like the bass line on its own"]) assert.deepEqual([t, r(t).notes, r(t).problem], [t, [], '']);
});

// The break: the line saying one thing and the split doing another.
test('it repeats back what it understood, in one line', () => {
  each({ 'only the ad-libs': 'Only the ad-libs, the whole song.', 'drums and bass, no vocals': 'Drums and bass, without the vocals, the whole song.', 'the vocal from 0:42 to 0:58': 'Only the vocals, from 0:42 to 0:58.',
    'loop the best 4 bars': 'The best 4 bars of everything, as a loop.', 'drums and bass, no vocals, from 0:42 to 0:58': 'Drums and bass, without the vocals, from 0:42 to 0:58.', 'no vocals': 'Only the full instrumental, the whole song.',
    'everything but the drums': 'Vocals, bass and melody, without the drums, the whole song.', 'the best 2 bars of the drums from 1:00': 'The best 2 bars of the drums, from 1:00 to the end, as a loop.', 'loop bars 9 to 12 of the drums and the bass': 'Drums and bass, bars 9 to 12, as a loop.',
    'the first 30 seconds of the bass': 'Only the bass, the first 30 seconds.', 'the last 4 bars of the melody': 'Only the melody, the last 4 bars.', 'bass at 1:02.5 for 4 bars': 'Only the bass, from 1:02.5 for 4 bars.', 'drums until 0:30': 'Only the drums, from the start to 0:30.',
    'bass in bar 9': 'Only the bass, bar 9.', 'lead vocal': 'Only the lead vocal, the whole song.', 'everything': 'Full instrumental and vocals, the whole song.', 'from 0:42 to 0:58': 'Everything, from 0:42 to 0:58.', 'the last 1 second of the bass': 'Only the bass, the last 1 second.' },
  t => P.sayRequest(P.parseRequest(t)));
});

// ---------- the name of an export ----------
// The break: a name that is not his pattern, a gap papered over, or a slash that a Mac cannot store.
test('an export is named his way, and what is missing is asked for', () => {
  const n = { artist: 'Some Artist', title: 'Midnight Train', part: 'Drums', vibe: 'Dark Moody', bpm: 92, ext: 'wav' };
  assert.equal(P.fileName(n), 'Some Artist - Midnight Train (Drums) | Dark Moody | 92 BPM.wav');
  assert.equal(P.fileName({ ...n, bpm: 92.4, ext: 'mp3' }), 'Some Artist - Midnight Train (Drums) | Dark Moody | 92 BPM.mp3');
  assert.equal(P.fileName({ ...n, artist: '  AC/DC: live? ', title: 'A|B "C" <D>\n', vibe: 'dark   moody' }), 'AC DC live - A B C D (Drums) | Dark Moody | 92 BPM.wav');
  assert.equal(P.fileName({ ...n, artist: '.hidden' }).startsWith('hidden'), true);
  assert.ok(new TextEncoder().encode(P.fileName({ ...n, title: '\u00e9'.repeat(400) })).length <= 240); assert.match(P.fileName({ ...n, title: 'x'.repeat(400) }), /x \(Drums\) \| Dark Moody \| 92 BPM\.wav$/);
  assert.deepEqual(P.nameNeeds(n), []);
  assert.deepEqual(P.nameNeeds({ artist: ' ', title: '', vibe: '', bpm: 0 }), ['artist', 'title', 'vibe', 'bpm']);
  assert.equal(P.fileName({ ...n, artist: '' }), ''); assert.equal(P.fileName({ ...n, vibe: '??' }), '');
});

// ---------- beats and bars ----------
const off = (got, want) => Math.max(...want.map(t => Math.min(...got.map(b => Math.abs(b - t))))) * 1000;      // the worst miss, in ms
// The break: a small error in the tempo that adds up, so that by the end of a song every bar line is somewhere else.
test('every beat of a long song is where it is, though the first guess of its tempo is off', () => {
  const beats = Array.from({ length: 288 }, (x, i) => 1.234 + i * 60 / 92.37), g = P.findBeats(song.kit(beats, beats[287] + 2), 44100, 93.2);
  assert.ok(Math.abs(g.bpm - 92.37) < 0.02, 'tempo ' + g.bpm); assert.equal(g.steady, true);
  assert.ok(off(g.beats, beats) < 12, 'worst beat is ' + off(g.beats, beats).toFixed(1) + ' ms out');
});

// The break: a ruler laid over a song that was played by hand.
test('a song that speeds up and slows down keeps its beats', () => {
  const beats = [0.8]; for (let i = 1; i < 240; i++) beats.push(beats[i - 1] + 60 / (92 + 3 * Math.sin(i / 38)) + 0.004 * Math.sin(i * 7.7));
  const g = P.findBeats(song.kit(beats, beats[239] + 2), 44100, 92);
  assert.equal(g.steady, false); assert.ok(Math.abs(g.bpm - 92) < 1.5, 'tempo ' + g.bpm); assert.ok(off(g.beats, beats) < 25, 'worst beat is ' + off(g.beats, beats).toFixed(1) + ' ms out');
  assert.ok(Math.abs(g.beats.length - 240) <= 4, g.beats.length + ' beats');
});

// The break: bars counted from the wrong beat, so that every "bar" is two halves of two bars.
test('bar one is found, and he can move it', () => {
  const s = made(), g = P.listen(s.mix, s.sr, 92.4);
  assert.ok(Math.abs(g.bpm - 92) < 0.03, 'tempo ' + g.bpm); assert.ok(off(g.beats, s.beats) < 12);
  assert.ok(Math.abs(P.barTime(g, 1) - s.start) < 0.012, 'bar 1 at ' + P.barTime(g, 1)); assert.ok(Math.abs(P.barTime(g, 9) - s.beats[32]) < 0.012); assert.equal(P.barCount(g), 20);
  assert.ok(Math.abs(P.barTime({ ...g, one: g.one + 1 }, 1) - s.beats[1]) < 0.012);
  const swapped = P.listen(s.mix.map(c => c.slice(Math.round((s.start + 3 * s.spb) * s.sr))), s.sr, 92.4);      // the same song, cut so that it starts on the last beat of a bar
  assert.ok(Math.abs(P.barTime(swapped, 1) - s.spb) < 0.012, 'bar 1 at ' + P.barTime(swapped, 1));
});
