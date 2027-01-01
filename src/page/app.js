// The page: reads the fields, asks for a drawing, checks that it scans, shows it and saves it.

const { fits } = require('../engine/qr.js');
const { writable } = require('../engine/words.js');
const { QUIET, lettering, toSVG: doodleSVG } = require('../engine/doodle-svg.js');
const { versionFor, fitMessage } = require('../engine/icon-page.js');
const { FILLS, toSVG: iconSVG } = require('../engine/icon-svg.js');
const { pagesFor, hurry } = require('./crew.js');
const { hand, doodle, start: startSketch, stop: stopSketch } = require('./sketch.js');
const { SIDE, play, method, film } = require('./film.js');
const { canvas, raster, canonical, readable, reads } = require('./scan-check.js');

const $ = (id) => document.getElementById(id);
const toSVG = (art, ink) => (art.style === 'icons' ? iconSVG : doodleSVG)(art, ink);

const INKS = { Black: '#000000', Blue: '#1c3aa9', Red: '#a81c14', Green: '#0d5a36', Purple: '#5a2391' };
// The desk under each ink, light enough for that ink to be read on it (5:1 or better).
const DESKS = {
  '#000000': '#ffd22e',
  '#1c3aa9': '#a9d3ff',
  '#a81c14': '#ffc6cd',
  '#0d5a36': '#b4e39a',
  '#5a2391': '#dac6ff',
};
const PNG_SIZE = 2000; // pixels
const ROUNDS = 3; // searches before giving up on a page that scans
const DRAW_SECONDS = 6; // how long a page takes to draw itself on screen
// How long to look for a page someone is waiting for, and for the one after it. Icons need less searching.
const FIRST_MS = { doodle: 4500, icons: 2200 };
const NEXT_MS = { doodle: 9000, icons: 5000 };
const RUSH_MS = { doodle: 4000, icons: 1500 };
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const touch = matchMedia('(pointer: coarse)');

let how = null; // how this browser can make a video
const state = { look: 'doodle', ink: INKS.Black, shown: null, past: [], next: null, job: 0, scene: 0, video: null };

// ---- What the person typed -----------------------------------------------

// Preserve the scanned payload, including bare domains, whitespace and CRLF.
let scanned = null;

/** "example.com/x" is meant as a link, so give it a scheme phones will open. */
function linkText() {
  if (scanned !== null) return scanned;
  const raw = $('link').value.trim();
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?([/?#].*)?$/i.test(raw) ? `https://${raw}` : raw;
}
const hostOf = (text) => {
  try {
    return new URL(text).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
};
function defaultMessage(text) {
  if (state.look === 'icons') return 'Hi!';
  const host = hostOf(text);
  return host && writable(host) === host && host.length <= 30 ? `hi! visit ${host}` : 'hi! scan me';
}

// ---- Does it scan --------------------------------------------------------

const modulesOf = (art) => art.size + (art.quiet ?? QUIET) * 2;
const scans = async (art, ink, text) =>
  readable(await raster(toSVG(art, ink), modulesOf(art) * 10), modulesOf(art), text);

/** A page is only offered once it scans in every ink, so changing ink never spoils it. */
async function scansInAnyInk(art, text) {
  for (const ink of Object.values(INKS)) if (!(await scans(art, ink, text))) return false;
  return true;
}

// ---- Making one ----------------------------------------------------------

/** The best-looking page that scans, or null. */
async function draw(text, message, look, ms, current) {
  for (let round = 0; round < ROUNDS && current(); round++) {
    for (const art of await pagesFor({ text, message, look, ms, rush: RUSH_MS[look] })) {
      if (!current()) return null;
      if (await scansInAnyInk(art, text)) return art;
    }
  }
  return null;
}

const NAMES = {
  jelly: 'jellyfish',
  melon: 'watermelon',
  boba: 'bubble tea',
  bolt: 'lightning bolt',
  gem: 'diamond',
  plane: 'paper plane',
  airballoon: 'hot-air balloon',
  ufo: 'UFO',
  letter: 'envelope',
  bulb: 'light bulb',
  note: 'music note',
  smile: 'smiley',
  paw: 'paw print',
  plus: 'plus sign',
  smallmoon: 'moon',
  little_heart: 'heart',
  bigsun: 'sun',
  raincloud: 'rain cloud',
  icecream: 'ice cream',
  bubble: 'speech bubble',
  alarm: 'alarm clock',
  washer: 'washing machine',
  picture: 'picture frame',
};
const SAVES = ['png', 'svg', 'video'];
const allowSaving = (ok) => {
  for (const id of SAVES) $(id).disabled = !ok || (id === 'video' && !how);
  if (ok) pack();
  else $('share').disabled = true;
};

function show(entry) {
  state.shown = entry;
  stopScene();
  dropVideo();
  $('art').innerHTML = entry ? toSVG(entry.art, state.ink) : '';
  $('art').setAttribute(
    'aria-label',
    entry
      ? `${entry.art.style === 'icons' ? 'Icon' : 'Doodle'} QR code with ${[...new Set(entry.art.doodles.map((d) => NAMES[d.name] ?? d.name))].join(', ')}`
      : 'No code yet',
  );
  allowSaving(!!entry);
  $('replay').disabled = !entry;
  pile();
}
/** Pages already drawn lie under this one. */
function pile() {
  $('back').disabled = !state.past.length;
  $('sheet').dataset.past = Math.min(2, state.past.length);
}
/** The page on top slides away and shows what is under it. */
function slideOff(side) {
  if (calm.matches || !$('art').firstChild) return;
  const page = $('art').cloneNode(true);
  page.removeAttribute('id');
  page.removeAttribute('role');
  page.setAttribute('aria-hidden', 'true');
  page.querySelector('canvas')?.remove();
  page.querySelector('svg').style.opacity = 1;
  $('sheet').append(page);
  page.animate(
    [
      { transform: 'none', opacity: 1 },
      { transform: `translate(${side * 22}%, 5%) rotate(${side * 7}deg)`, opacity: 0 },
    ],
    { duration: 320, easing: 'cubic-bezier(.4, 0, .8, .6)' },
  ).onfinish = () => page.remove();
}

// ---- What the paper shows besides a code ---------------------------------

const message = () => writable($('message').value.trim()) || defaultMessage(linkText());
let working = false; // true from the first key or tap until a page is ready
let roughed = ''; // the style and words of the pencil rough on show
function setWorking(on) {
  if (on && (!working || roughed !== state.look + message())) {
    roughed = state.look + message();
    startSketch($('sketch'), message(), calm.matches, state.look);
  }
  if (on !== working) {
    if (on) $('oops').hidden = true;
    else stopSketch($('sketch'));
    write($('shuffleName'), on ? 'doodling' : 'shuffle', 4.4);
    $('shuffle').setAttribute('aria-disabled', String(on));
  }
  working = on;
  $('sheet').setAttribute('aria-busy', String(on));
}
/** A note on the empty paper, with a doodle above it. */
function apologise(text, name) {
  $('oops').hidden = !text;
  $('oops').querySelector('svg')?.remove();
  $('sketch').replaceChildren();
  if (text) $('oops').insertAdjacentHTML('afterbegin', doodle(name));
  $('oopsText').textContent = text;
}

// ---- The drawing draws itself --------------------------------------------

/** Letters `word` with the page's pen, for the eye; the text itself is there for everything else. */
function write(box, word, unit) {
  const text = Object.assign(document.createElement('span'), {
    className: 'sr',
    textContent: word[0].toUpperCase() + word.slice(1),
  });
  box.replaceChildren(text, hand(word, unit));
}
const REPLAY =
  'M19.500 8.500C16.500 3 8.500 2.700 5 8c-3.300 5.200-.5 12 6 12.700 4.800.5 8.500-2.200 9.300-6.200M20.500 3.500q-.4 3-.7 5.500-2.700-.3-5.500-.2';
const SKIP = 'M4 5q3.700 3.300 7.300 7Q8 15.300 4.200 19M12.500 5q3.500 3.200 7 7-3.200 3.500-6.800 7';
function nameReplay(playing) {
  write($('replayName'), playing ? 'skip' : 'replay', 2.7);
  $('replayIcon').setAttribute('d', playing ? SKIP : REPLAY);
}
function stopScene() {
  state.scene++;
  $('art').querySelector('canvas')?.remove();
  nameReplay(false);
}
/** Lays a canvas over the finished code and draws it again there, stroke by stroke. */
async function playScene() {
  stopScene();
  const scene = state.scene;
  const side = Math.round($('sheet').clientWidth * Math.min(3, devicePixelRatio || 1));
  const screen = canvas(side);
  const current = () => scene === state.scene;
  screen.setAttribute('aria-hidden', 'true');
  $('art').append(screen);
  nameReplay(true);
  const finished = await raster(toSVG(state.shown.art, state.ink), side);
  if (current()) await play(state.shown.art, finished, screen, DRAW_SECONDS, current);
  if (current()) stopScene();
}

function status(kind, headline, detail = '') {
  $('mark').setAttribute(
    'd',
    { pass: 'M6 18l8 8L29 8', fail: 'M8 8l18 18M26 8L8 26', wait: 'M7 20q5-9 10 0t10-3' }[kind],
  );
  $('headline').textContent = headline;
  $('detail').textContent = detail;
}
const passed = (text) => status('pass', 'It scans', `Opens ${canonical(text)}`);

/** Says when the page does not carry every word that was typed. */
function note() {
  const text = linkText();
  const typed = $('message').value.trim();
  $('message').placeholder = defaultMessage(text);
  const lost =
    typed &&
    writable(typed).replace(/ /g, '').length <
      [...typed.normalize('NFKD').replace(/[\s\u0300-\u036f\ufe0f]/g, '')].length;
  const { kept } = state.look === 'icons' ? fitMessage(message(), versionFor(text) ?? 10) : { kept: message() };
  $('messageNote').textContent =
    kept !== message() ? `Only fits up to “${kept.split(' ').pop()}”` : lost ? 'Skipped what I can’t write' : '';
}

async function generate({ keep = false } = {}) {
  const job = ++state.job;
  const current = () => job === state.job;
  const text = linkText();
  const words = message();
  const { look } = state;
  const fitting = look === 'icons' ? versionFor(text) !== null : fits(text, 5);
  note();
  const problem = !text
    ? 'Paste a link and I’ll draw it.'
    : fitting
      ? ''
      : look === 'doodle' && versionFor(text)
        ? 'That link is too long to doodle. Try the icons style, or a shorter link.'
        : 'That link is too long to doodle. Try a shorter one.';
  $('link').setAttribute('aria-invalid', String(!!problem && !!text));
  $('shuffle').disabled = !!problem;
  // A code for the old link must not be downloadable once the link has changed.
  if (keep && state.shown) state.past.push(state.shown);
  else state.past = [];
  if (problem) {
    setWorking(false);
    show(null);
    status('wait', 'No code yet');
    apologise(problem, text ? 'snail' : 'letter');
    return;
  }
  if (keep) slideOff(-1);
  stopScene();
  setWorking(true);
  pile();
  allowSaving(false);
  $('back').disabled = $('replay').disabled = true;
  status('wait', 'Trying ideas');
  const key = JSON.stringify([text, words, look]);
  const next = state.next;
  state.next = null;
  if (next && next.key !== key) next.live = false;
  if (next?.live) hurry();
  const art = (next?.live && (await next.art)) || (await draw(text, words, look, FIRST_MS[look], current));
  if (!current()) {
    if (keep) state.past = state.past.filter((e) => e !== state.shown);
    return;
  }
  setWorking(false);
  show(art && { art, text });
  // Start on the next one while this one is being looked at.
  if (art) {
    passed(text);
    if (!calm.matches) playScene();
    const ahead = (state.next = { key, live: true });
    ahead.art = draw(text, words, look, NEXT_MS[look], () => ahead.live);
  } else {
    status('fail', 'No luck');
    apologise('I couldn’t get that one to scan. Shuffle to try again, or use a shorter message.', 'ghost');
  }
}

// ---- Controls ------------------------------------------------------------

let timer = 0;
const typing = () => {
  state.job++; // drop whatever is being drawn for the old text
  if (state.next) state.next.live = false;
  clearTimeout(timer);
  allowSaving(false);
  $('back').disabled = $('replay').disabled = true;
  stopScene();
  if (linkText()) {
    setWorking(true);
    status('wait', 'Trying ideas');
    timer = setTimeout(generate, 350);
  } else generate();
};
let revision = 0;
function edited() {
  revision++;
  scanned = null;
  $('importNote').textContent = '';
}
$('link').addEventListener('input', edited);
$('upload').addEventListener('click', () => $('image').click());
$('image').addEventListener('change', async () => {
  const file = $('image').files[0];
  if (!file) return;
  $('image').value = '';
  const request = ++revision;
  const note = $('importNote');
  note.textContent = 'Reading image…';
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    // Dense pen strokes can look like separate modules at export resolution.
    // Try camera-sized views first, then look for smaller codes inside photos.
    let code;
    const longest = Math.max(image.naturalWidth, image.naturalHeight);
    for (const side of [430, 215, 720, 1600]) {
      if (request !== revision) return;
      const scale = side / longest;
      const w = (canvas.width = Math.max(1, Math.round(image.naturalWidth * scale)));
      const h = (canvas.height = Math.max(1, Math.round(image.naturalHeight * scale)));
      ctx.imageSmoothingQuality = 'high';
      ctx.fillStyle = 'white';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(image, 0, 0, w, h);
      code = jsQR(ctx.getImageData(0, 0, w, h).data, w, h);
      if (code?.data) break;
      await new Promise((resolve) => setTimeout(resolve));
    }
    if (request !== revision) return;
    if (!code?.data) {
      note.textContent = 'No readable QR. Try a closer crop.';
      return;
    }
    scanned = code.data;
    $('link').value = scanned;
    note.textContent = 'QR value imported';
    typing();
  } catch {
    if (request === revision) note.textContent = 'Cannot read image. Try PNG or JPEG.';
  } finally {
    URL.revokeObjectURL(url);
  }
});

for (const id of ['link', 'message']) {
  $(id).addEventListener('input', typing);
  // Done on a phone keyboard: put it away.
  $(id).addEventListener('keydown', (e) => {
    if (id === 'message' && e.key === 'Enter' && !e.isComposing) $(id).blur();
  });
}
for (const button of document.querySelectorAll('[data-clears]'))
  button.addEventListener('click', () => {
    const field = $(button.dataset.clears);
    if (field.id === 'link') edited();
    field.value = '';
    field.focus();
    typing();
  });
$('shuffle').addEventListener('click', () => {
  if (!working) generate({ keep: state.shown?.text === linkText() });
});
$('back').addEventListener('click', () => {
  slideOff(1);
  show(state.past.pop());
  useLook(state.shown.art.style ?? 'doodle');
  recolour();
});

// ---- Doodle or Icons -----------------------------------------------------

function useLook(look) {
  state.look = document.documentElement.dataset.look = look;
  document.querySelector(`#looks input[value=${look}]`).checked = true;
  note();
}
const LOOP = 'M84 5C52-1 8 4 4 21 1 38 40 42 70 39 98 36 107 24 101 14 95 5 78 3 62 5';
for (const look of ['doodle', 'icons']) {
  const label = document.createElement('label');
  const input = Object.assign(document.createElement('input'), {
    type: 'radio',
    name: 'look',
    value: look,
    checked: look === state.look,
  });
  const word = document.createElement('span');
  write(word, look, 3.6);
  label.append(input, word);
  label.insertAdjacentHTML(
    'beforeend',
    `<svg class="ring" viewBox="0 0 106 44" aria-hidden="true"><path pathLength="1" d="${LOOP}"/></svg>`,
  );
  $('looks').append(label);
}
// The page in the other style stays underneath, one tap on Back away.
$('looks').addEventListener('change', (e) => {
  useLook(e.target.value);
  generate({ keep: !working && state.shown?.text === linkText() });
});

/** Same drawing, other ink: checked again before it can be downloaded. */
async function recolour() {
  const entry = state.shown;
  if (!entry || working) return;
  const job = ++state.job;
  show(entry);
  allowSaving(false);
  const ok = await scans(entry.art, state.ink, entry.text);
  if (job !== state.job) return;
  allowSaving(ok);
  if (ok) passed(entry.text);
  else status('fail', 'Won’t scan in this ink', 'Pick another ink or shuffle.');
}
const SCRIBBLES = [
  'M13 27Q20 14 24 15T21 32Q30 14 33 16T31 33Q39 18 43 19',
  'M13 18Q23 14 44 17 28 21 14 25 30 23 44 26 30 29 16 33',
  'M14 31Q19 13 23 16T25 32Q30 14 34 16T36 32Q39 24 43 17',
  'M43 17Q30 14 15 19 30 19 42 24 28 24 15 29 30 29 41 32',
  'M13 21Q21 13 23 20T18 32Q32 12 34 20T30 32Q38 24 43 22',
];
const RING = 'M44 8C28-1 5 4 3 22 1 42 26 47 42 41 60 34 57 10 34 5';
Object.entries(INKS).forEach(([name, value], i) => {
  const label = document.createElement('label');
  const input = document.createElement('input');
  Object.assign(input, { type: 'radio', name: 'ink', value, checked: value === state.ink, ariaLabel: name });
  label.title = name;
  label.style.setProperty('--c', value);
  label.append(input);
  label.insertAdjacentHTML(
    'beforeend',
    `<svg viewBox="0 0 58 48" aria-hidden="true"><path class="tint" fill="${FILLS[value]}" d="M9 14Q28 5 49 12 53 24 47 36 28 42 10 35 5 24 9 14Z"/><path class="swatch" d="${SCRIBBLES[i]}"/><path class="ring" pathLength="1" d="${RING}"/></svg>`,
  );
  $('inks').append(label);
});
$('inks').addEventListener('change', (e) => {
  state.ink = e.target.value;
  document.documentElement.style.setProperty('--ink', state.ink);
  document.documentElement.style.setProperty('--desk', DESKS[state.ink]);
  document.querySelector('meta[name=theme-color]').content = DESKS[state.ink];
  recolour();
});

/** Hands a file over: the share sheet on a phone, where it can go to Photos or straight into a post, a download elsewhere. */
async function save(blob, ext) {
  const name = `doodle-qr-${(hostOf(state.shown.text) || 'link').replace(/[^a-z0-9.-]/gi, '')}.${ext}`;
  const file = new File([blob], name, { type: blob.type });
  if (touch.matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (e) {
      if (e.name === 'AbortError') return;
    }
  }
  download(file);
}
function download(file) {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: file.name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
$('svg').addEventListener('click', () =>
  save(new Blob([toSVG(state.shown.art, state.ink)], { type: 'image/svg+xml' }), 'svg'),
);
const picture = async () => {
  const c = await raster(toSVG(state.shown.art, state.ink), PNG_SIZE);
  return new Promise((done) => {
    c.toBlob(done);
  });
};
$('png').addEventListener('click', async () => save(await picture(), 'png'));
$('replay').addEventListener('click', () => {
  if ($('art').querySelector('canvas')) stopScene();
  else playScene();
});

// ---- Share ---------------------------------------------------------------

// Fixed words and a plain file name: what the code opens or says is never passed along as text.
const SITE = { text: 'made with doodle qr', url: 'https://qr.arman.wtf' };
const POST = `https://x.com/intent/post?${new URLSearchParams(SITE)}`;
let parcel = null; // the picture of the code on show, made ahead because a share sheet only opens straight from a tap
async function pack() {
  const { shown, ink } = state;
  if (parcel?.shown !== shown || parcel.ink !== ink) {
    const mine = (parcel = { shown, ink });
    $('share').disabled = true;
    const blob = await picture().catch(() => null);
    if (parcel !== mine) return;
    if (!blob) {
      parcel = null;
      return;
    }
    mine.file = new File([blob], 'doodle-qr.png', { type: 'image/png' });
  }
  $('share').disabled = !parcel.file || $('png').disabled;
}
$('share').addEventListener('click', async () => {
  const { file } = parcel;
  const { shown } = state;
  const parts = { ...SITE, files: [file] };
  if (navigator.canShare?.(parts)) {
    try {
      await navigator.share(parts);
      return;
    } catch (e) {
      if (e.name === 'AbortError') return;
    }
  }
  download(file);
  window.open(POST, '_blank', 'noopener');
  // The link is there for browsers that block the new tab.
  if (state.shown === shown)
    $('saveNote').innerHTML =
      `Picture saved. Attach it to <a href="${POST.replace(/&/g, '&amp;')}" target="_blank" rel="noopener">your post on X</a>.`;
});

// ---- Video ---------------------------------------------------------------

const videoLabel = (name = how?.ext === 'webm' ? 'WebM' : 'MP4', sub = 'video') => {
  $('videoName').textContent = name;
  $('videoSub').textContent = sub;
};
function dropVideo() {
  if (state.video) state.video.live = false;
  state.video = null;
  $('video').style.setProperty('--done', 0);
  $('saveNote').textContent = '';
  delete $('video').dataset.ready;
  videoLabel();
}
const megabytes = (blob) => `${(blob.size / 1e6).toFixed(1)} MB`;

$('video').addEventListener('click', async () => {
  if (state.video?.blob) {
    save(state.video.blob, how.ext);
    return;
  }
  if (state.video) return;
  const job = (state.video = { live: true });
  const { art, text } = state.shown;
  const wanted = () => job.live;
  stopScene();
  videoLabel(undefined, 'filming 0%');
  await new Promise((painted) => {
    setTimeout(painted, 30);
  });
  try {
    const finished = await raster(toSVG(art, state.ink), SIDE);
    if (!reads(finished, modulesOf(art), text)) throw new Error('the last frame does not scan');
    const blob = await film(
      how,
      art,
      finished,
      (done) => {
        if (job.live) {
          $('video').style.setProperty('--done', done);
          $('videoSub').textContent = `filming ${Math.floor(done * 100)}%`;
        }
      },
      wanted,
    );
    if (!job.live || !blob) return;
    job.blob = blob;
    $('video').style.setProperty('--done', 0);
    // A share sheet only opens from a tap, and by now the first one is too long ago.
    const asks =
      touch.matches && navigator.canShare?.({ files: [new File([blob], `video.${how.ext}`, { type: blob.type })] });
    videoLabel(undefined, asks ? 'tap to save' : 'video');
    $('video').toggleAttribute('data-ready', !!asks);
    $('saveNote').textContent =
      `${asks ? 'Ready' : 'Saved'}: ${SIDE} × ${SIDE}, ${megabytes(blob)}.${how.ext === 'mp4' ? '' : ' X and iPhones may not accept WebM.'}`;
    if (!asks) save(blob, how.ext);
  } catch (e) {
    if (!job.live) return;
    console.error(e);
    dropVideo();
    $('saveNote').textContent = 'This browser could not make the video. The picture downloads still work.';
  }
});
method().then((found) => {
  how = found;
  videoLabel();
  $('video').hidden = !how;
  if (state.shown && !working) allowSaving(true);
});

$('title').innerHTML = lettering('doodle qr');
for (const box of document.querySelectorAll('[data-hand]')) box.append(hand(box.dataset.hand, +box.dataset.unit));
useLook('doodle');
generate();
