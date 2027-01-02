// Cuts short pieces out of free recordings and packs them into assets/sounds.js. Where they come from: assets/sounds.CREDITS.txt
// node tools/sounds.js <folder with the recordings as .mp3>   (needs ffmpeg)
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process'), from = process.argv[2];
const even = 'loudnorm=I=-18:TP=-2', deep = f => `highpass=f=${f}`;
// name: [recording, start, seconds, filters, kilobits]. No start: all of it.
const CUTS = {
  roar1: ['crowd-1', 2.2, 3.2, `${deep(140)},${even}`, 64], roar2: ['crowd-1', 7.2, 3.2, `${deep(140)},${even}`, 64], claps: ['applause-1', 4, 4, `${deep(200)},${even}`, 64],
  chain1: ['chain-2'], chain2: ['chain-3'], chain3: ['chain-4'], slap: ['slap-1'], clap1: ['clap-1'], clap2: ['clap-2'],
  foot0: ['footstep_concrete_000'], foot1: ['footstep_concrete_001'], foot2: ['footstep_concrete_002'], foot3: ['footstep_concrete_003'], foot4: ['footstep_concrete_004'],
};
const out = {};
for (const [name, [file, start, secs, filter, rate]] of Object.entries(CUTS)) {
  const cut = ['-v', 'error', ...(secs ? ['-ss', start, '-t', secs] : []), '-i', path.join(from, file + '.mp3'), '-ac', 1, ...(filter ? ['-af', filter] : []), '-ar', 44100, '-map_metadata', -1, '-b:a', `${rate || 80}k`, '-f', 'mp3', '-'];
  out[name] = execFileSync('ffmpeg', cut.map(String), { maxBuffer: 1e8 }).toString('base64');
}
fs.writeFileSync(path.join(__dirname, '../assets/sounds.js'), `// Written by tools/sounds.js. Do not edit by hand.\nwindow.SH = window.SH || {}; SH.SOUNDS = ${JSON.stringify(out, null, 0).replace(/","/g, '",\n"')};\n`);
console.log(Object.keys(out).length, 'sounds', Math.round(fs.statSync(path.join(__dirname, '../assets/sounds.js')).size / 1000), 'KB');
