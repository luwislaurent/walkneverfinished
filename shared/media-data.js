/* ==========================================================================
   SHARED/MEDIA-DATA.JS — Centrale bibliotheek voor jouw 6 liedjes, covers & 51 foto's
   ========================================================================== */
const SITE_ROOT = typeof window.SITE_ROOT === 'string'
  ? window.SITE_ROOT
  : (/\/editie-\d+\//.test(window.location.pathname) ? '../' : '');

function encodeMediaPath(rawPath) {
  const encoded = rawPath
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
  return SITE_ROOT + encoded;
}

function buildPhotoList(folderName, filePrefix, count) {
  const list = [];
  for (let i = 1; i <= count; i++) {
    list.push(encodeMediaPath(`fotos/${folderName}/${filePrefix}${i} groot.jpeg`));
  }
  return list;
}

const EDITION3_PLAYLIST = [
  {
    number: 1,
    title: 'Drive Slow',
    artist: 'Kanye West, Paul Wall, GLC',
    album: 'Late Registration',
    durationSec: 272,
    durationLabel: '4:32',
    tempo: 80,
    baseFreq: 110,
    audioSrc: encodeMediaPath('audio/Drive Slow.mp3'),
    cover: encodeMediaPath('covers/Drive Slow.jpg'),
    photos: buildPhotoList('drive slow', 'foto-Drive Slow', 7)
  },
  {
    number: 2,
    title: '20201203',
    artist: 'Mac DeMarco',
    album: 'One Wayne G',
    durationSec: 134,
    durationLabel: '2:14',
    tempo: 76,
    baseFreq: 123.47,
    audioSrc: encodeMediaPath('audio/20201203.mp3'),
    cover: encodeMediaPath('covers/20201203.jpg'),
    photos: buildPhotoList('20201203', 'foto-20201203', 5)
  },
  {
    number: 3,
    title: "Everybody's Got to Learn Sometime",
    artist: 'The Korgis',
    album: 'Dumb Waiters',
    durationSec: 255,
    durationLabel: '4:15',
    tempo: 72,
    baseFreq: 98,
    audioSrc: encodeMediaPath("audio/Everybody's Got to Learn Sometime.mp3"),
    cover: encodeMediaPath("covers/Everybody's Got to Learn Sometime.jpg"),
    photos: buildPhotoList("Everybody's Got to Learn Sometime", "foto-Everybody's Got to Learn Sometime", 9)
  },
  {
    number: 4,
    title: 'Outside',
    artist: 'Freddie Gibbs',
    album: 'Outside',
    durationSec: 102,
    durationLabel: '1:42',
    tempo: 94,
    baseFreq: 138.59,
    audioSrc: encodeMediaPath('audio/Freddie Gibbs - Outside.mp3'),
    cover: encodeMediaPath('covers/Freddie Gibbs - Outside.jpeg'),
    photos: buildPhotoList('Freddie Gibbs - Outside', 'foto-Freddie Gibbs - Outside', 10)
  },
  {
    number: 5,
    title: "It Ain't No Use",
    artist: 'Thundercat',
    album: 'It Is What It Is',
    durationSec: 254,
    durationLabel: '4:14',
    tempo: 86,
    baseFreq: 130.81,
    audioSrc: encodeMediaPath("audio/It Ain't No Use.mp3"),
    cover: encodeMediaPath("covers/It Ain't No Use.jpeg"),
    photos: buildPhotoList("It Ain't No Use", "foto-It Ain't No Use", 11)
  },
  {
    number: 6,
    title: 'All Falls Down',
    artist: 'Kanye West, Syleena Johnson',
    album: 'The College Dropout',
    durationSec: 223,
    durationLabel: '3:43',
    tempo: 92,
    baseFreq: 146.83,
    audioSrc: encodeMediaPath('audio/All Falls Down.mp3'),
    cover: encodeMediaPath('covers/All Falls Down.jpg'),
    photos: buildPhotoList('All Falls Down', 'foto-All Falls Down', 9)
  }
];

const WALK_NOTES_POOL = [
  'Een gevel vol strakke lijnen die pas bij het langslopen zijn ritme prijsgeeft.',
  'Een lege doorgang die even stil leek te staan tussen twee stappen in.',
  'Een smalle straat waar het licht net langs de kademuur naar beneden gleed.',
  'Schaduw en beton op de hoek van het kruispunt om vier uur ’s middags.',
  'Dezelfde oversteekplaats, elke dag net vanuit een iets andere hoek bekeken.',
  'Avondlicht op het asfalt vlak voordat de straat weer leegloopt.',
  'Ramen op rij die allemaal net een andere weerspiegeling van de lucht vangen.',
  'De brug op de terugweg — altijd hetzelfde punt waarop de wandeling weer opnieuw begint.'
];

const WALK_FRAMES = (() => {
  const frames = [];
  let counter = 1;
  EDITION3_PLAYLIST.forEach((track) => {
    track.photos.forEach((photoSrc, idx) => {
      const idStr = String(counter).padStart(2, '0');
      const noteText = WALK_NOTES_POOL[(counter - 1) % WALK_NOTES_POOL.length];
      frames.push({
        id: idStr,
        src: photoSrc,
        trackTitle: track.title,
        note: `${noteText} (${track.title} · #${idx + 1})`
      });
      counter++;
    });
  });
  return frames;
})();
