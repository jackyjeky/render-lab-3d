import {mkdir, readFile, rename, rm, stat, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import ffmpegStatic from 'ffmpeg-static';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const AUDIO_DIR = path.join(ROOT, 'assets', 'audio');
const FFMPEG = process.env.FFMPEG_PATH || ffmpegStatic || 'ffmpeg';
const samples = [
  {name: 'bronze_bell', query: 'bronze bell', fallback: 'sine=frequency=523.25:duration=1.8,afade=t=out:st=0.2:d=1.5'},
  {name: 'whoosh', query: 'whoosh', fallback: 'anoisesrc=color=white:duration=1,highpass=f=450,lowpass=f=6500,volume=0.28,afade=t=out:st=0.45:d=0.5'},
  {name: 'footsteps', query: 'footsteps', fallback: 'sine=frequency=92:duration=2,volume=0.25,tremolo=f=2.6:d=0.8'},
  {name: 'dark_ambient', query: 'dark ambient', fallback: 'sine=frequency=55:duration=20,volume=0.08,lowpass=f=180'},
];

const runFfmpeg = (args) => {
  const result = spawnSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', ...args], {stdio: 'inherit'});
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`FFmpeg failed while preparing audio (${result.status})`);
};

const timedOut = (error) => error?.name === 'AbortError' || error?.name === 'TimeoutError';

const downloadCc0 = async ({query, name}, target) => {
  const search = new URL('https://api.openverse.org/v1/audio/');
  search.searchParams.set('q', query);
  search.searchParams.set('license', 'cc0');
  search.searchParams.set('page_size', '20');
  const response = await fetch(search, {signal: AbortSignal.timeout(12000)});
  if (!response.ok) throw new Error(`Openverse search failed with HTTP ${response.status} for ${query}`);
  const data = await response.json();
  const result = data.results?.find((item) => item.license === 'cc0' && item.url);
  if (!result) throw new Error(`Openverse returned no CC0 audio for "${query}"`);
  const audio = await fetch(result.url, {signal: AbortSignal.timeout(20000), redirect: 'follow'});
  if (!audio.ok || !audio.body) throw new Error(`Openverse audio download failed with HTTP ${audio.status}`);
  const buffer = Buffer.from(await audio.arrayBuffer());
  if (buffer.length < 1000) throw new Error(`Openverse audio result was unexpectedly small: ${name}`);
  const source = `${target}.source`;
  const temporary = `${target}.tmp.wav`;
  await writeFile(source, buffer);
  try {
    runFfmpeg(['-i', source, '-ar', '24000', '-ac', '1', '-c:a', 'pcm_s16le', temporary]);
    await rename(temporary, target);
  } finally {
    await rm(source, {force: true});
    await rm(temporary, {force: true});
  }
  console.log(`Saved CC0 ${name}: ${result.title} (${result.license})`);
};

const synthesizeFallback = async ({name, fallback}, target) => {
  runFfmpeg(['-f', 'lavfi', '-i', fallback, '-ar', '24000', '-ac', '1', '-c:a', 'pcm_s16le', target]);
  console.warn(`Openverse timed out; generated deterministic FFmpeg fallback for ${name}`);
};

await mkdir(AUDIO_DIR, {recursive: true});
for (const sample of samples) {
  const target = path.join(AUDIO_DIR, `${sample.name}.wav`);
  try {
    if ((await stat(target)).size > 1000) {
      console.log(`Keeping existing ${path.relative(ROOT, target)}`);
      continue;
    }
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  try {
    await downloadCc0(sample, target);
  } catch (error) {
    if (!timedOut(error)) throw error;
    await synthesizeFallback(sample, target);
  }
  if ((await readFile(target)).length < 1000) throw new Error(`Audio asset validation failed for ${sample.name}`);
}
