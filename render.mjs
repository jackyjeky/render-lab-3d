import http from 'node:http';
import path from 'node:path';
import {mkdir, readFile, rename, rm, writeFile} from 'node:fs/promises';
import {spawn, spawnSync} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import ffmpegStatic from 'ffmpeg-static';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(ROOT, 'out');
const FPS = 30;
const WIDTH = 1080;
const HEIGHT = 1920;
const ALLOWED_TYPES = new Set(['aerial', 'wide', 'medium', 'ots', 'close', 'punch', 'whip']);
const PRESETS = new Set(['day', 'sunset', 'night']);
const ACTORS = new Set(['vexa', 'warden', 'kael', 'baker', 'merchant', 'villager', 'npc']);
const ACTIONS = new Set([
  'idle', 'walk', 'run', 'react', 'attack', 'sweep', 'tiptoe', 'clap',
  'windup', 'strike', 'dash', 'guard', 'dodge', 'recoil', 'slam',
]);
const LOCATIONS = new Set(['town_street', 'market_plaza', 'bell_courtyard']);
const FACES = new Set(['neutral', 'smirk', 'angry', 'shock', 'closed', 'happy', 'determined', 'blink']);
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
};
const FFMPEG = process.env.FFMPEG_PATH || ffmpegStatic || 'ffmpeg';
const FRAME_CAPTURE_TIMEOUT_MS = 120_000;
const FFMPEG_TERM_TIMEOUT_MS = 5_000;

export const calculateShardRange = (totalFrames, index, count) => {
  if (!Number.isSafeInteger(totalFrames) || totalFrames < 1) throw new Error('Total frame count must be a positive safe integer');
  if (!Number.isSafeInteger(count) || count < 1 || !Number.isSafeInteger(index) || index < 0 || index >= count) {
    throw new Error('Shard index must be smaller than its positive shard count');
  }
  return {
    start: Math.floor((totalFrames * index) / count),
    end: Math.floor((totalFrames * (index + 1)) / count),
  };
};

export const calculateFrameRange = (totalFrames, startFrame, endFrame) => {
  if (!Number.isSafeInteger(totalFrames) || totalFrames < 1) throw new Error('Total frame count must be a positive safe integer');
  if (!Number.isSafeInteger(startFrame) || !Number.isSafeInteger(endFrame) ||
      startFrame < 0 || endFrame < startFrame || endFrame >= totalFrames) {
    throw new Error(`Inclusive frame range must be within 0-${totalFrames - 1}`);
  }
  return {start: startFrame, end: endFrame + 1};
};

const shouldReportProgress = (completed) => completed % 10 === 0;

const formatProgress = ({
  shardIndex,
  shardCount,
  progressPrefix,
  start,
  end,
  frame,
  completed,
  total,
  elapsedSeconds,
  averageSecondsPerFrame,
  etaSeconds,
  finished = false,
}) =>
  `Render progress ${progressPrefix ?? `shard=${shardIndex}/${shardCount}`} frame=${frame} range=${start}-${end - 1} ` +
  `completed=${completed}/${total} elapsed=${elapsedSeconds.toFixed(1)}s ` +
  `avg=${averageSecondsPerFrame.toFixed(2)}s/frame ETA=${etaSeconds.toFixed(1)}s ` +
  `status=${finished ? 'complete' : 'rendering'}`;

const writeStdout = (line) => new Promise((resolve, reject) => {
  process.stdout.write(`${line}\n`, (error) => error ? reject(error) : resolve());
});

const argument = (name, fallback = null) => {
  const index = process.argv.indexOf(name);
  if (index < 0) return fallback;
  const value = process.argv[index + 1];
  if (!value || value.startsWith('--')) throw new Error(`${name} requires a value`);
  return value;
};

const validateEpisode = (episode) => {
  if (!episode || typeof episode !== 'object' || Array.isArray(episode)) throw new Error('Episode must be a JSON object');
  if (typeof episode.id !== 'string' || !/^[a-z0-9][a-z0-9_-]*$/i.test(episode.id)) throw new Error('Episode id is invalid');
  if (typeof episode.seed !== 'string' || episode.seed.length === 0) throw new Error('Episode seed is required');
  if (episode.fps !== FPS) throw new Error(`Episode fps must be ${FPS}`);
  if (!['upper', 'asis'].includes(episode.captionCase)) throw new Error('captionCase must be upper or asis');
  if (episode.audio !== null && typeof episode.audio !== 'string') throw new Error('audio must be null or a relative file path');
  if (!Array.isArray(episode.shots) || episode.shots.length < 55 || episode.shots.length > 65) {
    throw new Error('Episode must contain 55 to 65 shots');
  }
  let nextFrame = 0;
  const ids = new Set();
  let previousType = null;
  for (const shot of episode.shots) {
    if (typeof shot.id !== 'string' || ids.has(shot.id)) throw new Error(`Shot id is missing or duplicated: ${shot.id}`);
    ids.add(shot.id);
    if (shot.from !== nextFrame || !Number.isInteger(shot.to) || shot.to - shot.from < 26 || shot.to - shot.from > 65) {
      throw new Error(`Shots must be contiguous, non-overlapping frame ranges; invalid shot ${shot.id}`);
    }
    if (!LOCATIONS.has(shot.set)) throw new Error(`Unsupported set on shot ${shot.id}: ${shot.set}`);
    if (!PRESETS.has(shot.preset)) throw new Error(`Unsupported lighting preset on shot ${shot.id}: ${shot.preset}`);
    if (!ALLOWED_TYPES.has(shot.type)) throw new Error(`Unsupported camera type on shot ${shot.id}: ${shot.type}`);
    if (shot.type === previousType) throw new Error(`Shot ${shot.id} repeats the previous camera type`);
    previousType = shot.type;
    if (shot.impactFlash !== undefined && typeof shot.impactFlash !== 'boolean') {
      throw new Error(`Shot ${shot.id} impactFlash must be a boolean`);
    }
    if (!Array.isArray(shot.actors)) throw new Error(`Shot ${shot.id} actors must be an array`);
    const narrationWords = shot.vo?.match(/\S+/g) ?? [];
    if (narrationWords.length === 0 || Math.floor((shot.to - shot.from) / narrationWords.length) < 5) {
      throw new Error(`Shot ${shot.id} does not leave five frames per narration word`);
    }
    for (const actor of shot.actors) {
      if (!ACTORS.has(actor.who)) throw new Error(`Unsupported actor ${actor.who} in shot ${shot.id}`);
      if (!Array.isArray(actor.pos) || actor.pos.length !== 3 || !actor.pos.every(Number.isFinite)) {
        throw new Error(`Actor position is invalid in shot ${shot.id}`);
      }
      if (!Number.isFinite(actor.yaw) || !ACTIONS.has(actor.action) || !FACES.has(actor.face)) {
        throw new Error(`Actor pose is invalid in shot ${shot.id}`);
      }
      if (actor.scale !== undefined) {
        const [min, max] = actor.who === 'warden' ? [1.15, 1.3] : [0.9, 1.05];
        if (!Number.isFinite(actor.scale) || actor.scale < min || actor.scale > max) {
          throw new Error(`Actor ${actor.who} scale in shot ${shot.id} must be between ${min} and ${max}`);
        }
      }
    }
    if (shot.focus && !ACTORS.has(shot.focus)) throw new Error(`Unknown focus actor on shot ${shot.id}`);
    if (typeof shot.vo !== 'string') throw new Error(`Shot ${shot.id} must include narration`);
    nextFrame = shot.to;
  }
  if (nextFrame < 2850 || nextFrame > 3150) throw new Error('Episode duration must be 2850 to 3150 frames');
  if (episode.words !== undefined) {
    if (!Array.isArray(episode.words)) throw new Error('words must be an array when supplied');
    let previousEnd = 0;
    for (const [index, word] of episode.words.entries()) {
      if (
        !word || typeof word.text !== 'string' || word.text !== word.text.toUpperCase() ||
        !Number.isFinite(word.start) || !Number.isFinite(word.end) ||
        word.start < previousEnd || word.end - word.start < 5 || word.end > nextFrame
      ) {
        throw new Error(`Word event ${index} must be uppercase, ordered, and last at least five frames`);
      }
      previousEnd = word.end;
    }
  }
  if (episode.audio) {
    const audio = path.resolve(ROOT, episode.audio);
    if (!audio.startsWith(`${ROOT}${path.sep}`)) throw new Error('Audio path must stay inside the repository');
  }
  return Promise.resolve(nextFrame);
};

const validateEnginePatterns = async () => {
  const modules = ['textures.js', 'kit.js', 'characters.js', 'world.js', 'camera.js', 'post.js', 'captions.js', 'main.js'];
  const forbidden = [
    [/\bMath\.random\s*\(/, 'Math.random'],
    [/\bDate\.now\s*\(/, 'Date.now'],
    [/\bperformance\.now\s*\(/, 'performance.now'],
    [/\bTHREE\.Clock\b/, 'THREE.Clock'],
    [/\b(?:THREE\.)?BoxGeometry\b/, 'sharp BoxGeometry'],
  ];
  for (const module of modules) {
    const source = await readFile(path.join(ROOT, 'src', module), 'utf8');
    for (const [pattern, name] of forbidden) {
      if (pattern.test(source)) throw new Error(`V4 anti-pattern ${name} found in src/${module}`);
    }
  }
};

const safePath = (requestUrl) => {
  const pathname = decodeURIComponent(new URL(requestUrl, 'http://localhost').pathname);
  const file = path.resolve(ROOT, `.${pathname}`);
  if (file !== ROOT && !file.startsWith(`${ROOT}${path.sep}`)) return null;
  return file;
};

const serve = () => {
  const server = http.createServer(async (request, response) => {
    const file = safePath(request.url ?? '/');
    if (!file) {
      response.writeHead(403).end();
      return;
    }
    try {
      const content = await readFile(file);
      response.writeHead(200, {
        'content-type': TYPES[path.extname(file)] || 'application/octet-stream',
        'cache-control': 'no-store',
      });
      response.end(content);
    } catch (error) {
      if (error.code !== 'ENOENT') console.error(`Static server read failed: ${error.message}`);
      response.writeHead(error.code === 'ENOENT' ? 404 : 500).end();
    }
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
};

export const captureFrame = async (page, frame, timeoutMs = FRAME_CAPTURE_TIMEOUT_MS) => {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw new Error('Frame capture timeout must be positive');
  let timeout;
  let dataUrl;
  try {
    dataUrl = await Promise.race([
      page.evaluate((number) => window.renderFrame(number), frame),
      new Promise((_, reject) => {
        timeout = setTimeout(() => reject(new Error(`Timed out rendering frame ${frame} after ${timeoutMs / 1000}s`)), timeoutMs);
      }),
    ]);
  } finally {
    clearTimeout(timeout);
  }
  const comma = dataUrl.indexOf(',');
  if (comma < 0) throw new Error(`Frame ${frame} returned invalid image data`);
  return Buffer.from(dataUrl.slice(comma + 1), 'base64');
};

const writeContactSheet = (files, outputPath) => {
  if (files.length !== 6) throw new Error('A contact sheet requires exactly six frame images');
  const scaled = files.map((_, index) =>
    `[${index}:v]scale=540:960,pad=556:976:8:8:color=0x140a16[v${index}]`,
  ).join(';');
  const layout = '0_0|556_0|1112_0|0_976|556_976|1112_976';
  const result = spawnSync(FFMPEG, [
    '-hide_banner', '-loglevel', 'error', '-y',
    ...files.flatMap((file) => ['-i', file]),
    '-filter_complex', `${scaled};${files.map((_, index) => `[v${index}]`).join('')}xstack=inputs=6:layout=${layout}`,
    '-frames:v', '1', '-q:v', '2', outputPath,
  ], {stdio: 'inherit'});
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`FFmpeg failed to create the contact sheet (${result.status})`);
};

export const encodeFrames = async (page, frames, outputPath, onFrame = () => {}, audioPath = null, shardInfo = null) => {
  const tempPath = `${outputPath}.tmp.mp4`;
  const child = spawn(FFMPEG, [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', 'pipe:0',
    '-vf', 'scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '17',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
    '-movflags', '+faststart', tempPath,
  ], {stdio: ['pipe', 'inherit', 'inherit']});
  child.stdin.on('error', (error) => {
    if (error.code !== 'EPIPE') console.error(`FFmpeg input error: ${error.message}`);
  });
  let childError;
  child.once('error', (error) => { childError = error; });
  const childClosed = new Promise((resolve) => child.once('close', (code, signal) => resolve({code, signal})));
  let stdinEnded = false;
  let completed = 0;
  const startedAt = performance.now();
  const reportProgress = async (frame, finished = false) => {
    const elapsedSeconds = (performance.now() - startedAt) / 1000;
    const averageSecondsPerFrame = elapsedSeconds / completed;
    await writeStdout(formatProgress({
      ...shardInfo,
      frame,
      completed,
      total: frames.length,
      elapsedSeconds,
      averageSecondsPerFrame,
      etaSeconds: Math.max(0, (frames.length - completed) * averageSecondsPerFrame),
      finished,
    }));
  };
  try {
    for (const frame of frames) {
      const jpg = await captureFrame(page, frame);
      await onFrame(frame, jpg);
      if (!child.stdin.write(jpg)) await once(child.stdin, 'drain');
      completed++;
      if (shardInfo && shouldReportProgress(completed)) await reportProgress(frame);
    }
    child.stdin.end();
    stdinEnded = true;
    const {code} = await childClosed;
    if (childError) throw childError;
    if (code !== 0) {
      await rm(tempPath, {force: true});
      throw new Error(`FFmpeg video encode failed with code ${code}`);
    }
    if (shardInfo) await reportProgress(frames.at(-1), true);
  } catch (error) {
    if (!stdinEnded) {
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGTERM');
      let timeout;
      const outcome = await Promise.race([
        childClosed.then(() => 'closed'),
        new Promise((resolve) => { timeout = setTimeout(() => resolve('timeout'), FFMPEG_TERM_TIMEOUT_MS); }),
      ]);
      clearTimeout(timeout);
      if (outcome === 'timeout') {
        if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
        await childClosed;
      }
    }
    await rm(tempPath, {force: true});
    throw error;
  }
  if (audioPath) {
    const resolvedAudio = path.resolve(ROOT, audioPath);
    if (!resolvedAudio.startsWith(`${ROOT}${path.sep}`)) throw new Error('Audio path must stay inside the repository');
    await readFile(resolvedAudio);
    const muxedPath = `${outputPath}.mux.tmp.mp4`;
    const mux = spawnSync(FFMPEG, [
      '-hide_banner', '-loglevel', 'error', '-y',
      '-i', tempPath, '-i', resolvedAudio,
      '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', muxedPath,
    ], {stdio: 'inherit'});
    if (mux.error) throw mux.error;
    if (mux.status !== 0) throw new Error(`FFmpeg audio mux failed with code ${mux.status}`);
    await rm(tempPath, {force: true});
    await rename(muxedPath, outputPath);
  } else {
    await rename(tempPath, outputPath);
  }
};

const main = async () => {
  const episodePath = argument('--episode');
  if (!episodePath) throw new Error('Usage: node render.mjs --episode episodes/ep001.json [--frames 0,15,... | --sheet | --shard 0/8 | --start-frame 0 --end-frame 39]');
  const resolvedEpisode = path.resolve(ROOT, episodePath);
  if (!resolvedEpisode.startsWith(`${path.join(ROOT, 'episodes')}${path.sep}`)) throw new Error('Episode must be inside episodes/');
  const episode = JSON.parse(await readFile(resolvedEpisode, 'utf8'));
  await validateEnginePatterns();
  const totalFrames = await validateEpisode(episode);
  const requestedFrames = argument('--frames');
  const shardArg = argument('--shard');
  const startFrameArg = argument('--start-frame');
  const endFrameArg = argument('--end-frame');
  const frameRangeRequested = startFrameArg !== null || endFrameArg !== null;
  if ((startFrameArg === null) !== (endFrameArg === null)) {
    throw new Error('--start-frame and --end-frame must be provided together');
  }
  const sheetOnly = process.argv.includes('--sheet');
  const verifyDeterminism = process.argv.includes('--verify-determinism');
  if ([Boolean(requestedFrames), Boolean(shardArg), frameRangeRequested, sheetOnly, verifyDeterminism].filter(Boolean).length > 1) {
    throw new Error('--frames, --sheet, --shard, --start-frame/--end-frame, and --verify-determinism cannot be combined');
  }
  if (episode.audio && !requestedFrames && !sheetOnly && !shardArg && !frameRangeRequested && !verifyDeterminism) {
    await readFile(path.resolve(ROOT, episode.audio));
  }
  await mkdir(path.join(OUT, 'frames'), {recursive: true});
  const server = await serve();
  let browser;
  try {
    browser = await chromium.launch({
      executablePath: process.env.CHROME_PATH || undefined,
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
    });
    const page = await browser.newPage({viewport: {width: 360, height: 640}});
    const pageErrors = [];
    const consoleErrors = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error' && !message.text().includes('GPU stall')) consoleErrors.push(message.text());
    });
    await page.goto(`http://127.0.0.1:${server.address().port}/src/index.html`);
    await page.evaluate((data) => window.loadEpisode(data), episode);
    await page.waitForFunction(() => window.ready === true, null, {timeout: 300000});

    if (verifyDeterminism) {
      const frame = 75;
      for (let warmup = 0; warmup < 3; warmup++) await captureFrame(page, frame);
      const comparison = await page.evaluate((number) => {
        const canvas = document.getElementById('out');
        const context = canvas.getContext('2d', {alpha: false});
        window.renderFrame(number);
        const first = new Uint8ClampedArray(context.getImageData(0, 0, canvas.width, canvas.height).data);
        window.renderFrame(number);
        const second = context.getImageData(0, 0, canvas.width, canvas.height).data;
        let differingChannels = 0;
        let maxDifference = 0;
        const examples = [];
        for (let index = 0; index < first.length; index++) {
          const difference = Math.abs(first[index] - second[index]);
          if (difference > 0) {
            differingChannels++;
            if (examples.length < 24) examples.push({pixel: Math.floor(index / 4), channel: index % 4, first: first[index], second: second[index]});
          }
          maxDifference = Math.max(maxDifference, difference);
        }
        return {totalChannels: first.length, differingChannels, maxDifference, examples};
      }, frame);
      if (comparison.differingChannels > 64 || comparison.maxDifference > 16) {
        throw new Error(`Determinism check failed at frame ${frame}: ${JSON.stringify(comparison)}`);
      }
      console.log(`Deterministic frame ${frame}: ${comparison.differingChannels}/${comparison.totalChannels} channel values differ, max ${comparison.maxDifference} LSB`);
    } else if (requestedFrames || sheetOnly) {
      const frames = requestedFrames
        ? requestedFrames.split(',').map((value) => Number(value))
        : Array.from({length: 6}, (_, index) => Math.round(((totalFrames - 1) * index) / 5));
      if (frames.length !== 6 || frames.some((frame) => !Number.isInteger(frame) || frame < 0 || frame >= totalFrames)) {
        throw new Error('--frames must provide exactly six valid frame numbers for a six-panel sheet');
      }
      const files = [];
      for (const frame of frames) {
        const outputPath = path.join(OUT, 'frames', `${episode.id}-f${String(frame).padStart(4, '0')}.jpg`);
        await writeFile(outputPath, await captureFrame(page, frame));
        files.push(outputPath);
        console.log(`Rendered frame ${frame}/${totalFrames - 1}`);
      }
      writeContactSheet(files, path.join(OUT, 'contact_sheet.jpg'));
      console.log('Created out/contact_sheet.jpg');
    } else {
      let start = 0;
      let end = totalFrames;
      let shardInfo = null;
      let outputName = `${episode.id}.mp4`;
      if (shardArg) {
        const match = /^(\d+)\/(\d+)$/.exec(shardArg);
        if (!match) throw new Error('--shard must use index/count format, for example 0/8');
        const index = Number(match[1]);
        const count = Number(match[2]);
        ({start, end} = calculateShardRange(totalFrames, index, count));
        shardInfo = {shardIndex: index, shardCount: count, start, end};
        outputName = `part-${String(shardArg.split('/')[0]).padStart(2, '0')}.mp4`;
      } else if (frameRangeRequested) {
        const parsedStart = Number(startFrameArg);
        const parsedEnd = Number(endFrameArg);
        ({start, end} = calculateFrameRange(totalFrames, parsedStart, parsedEnd));
        shardInfo = {progressPrefix: `range=${start}-${end - 1}`, start, end};
        outputName = `part-${String(start).padStart(4, '0')}-${String(end - 1).padStart(4, '0')}.mp4`;
      }
      const frames = Array.from({length: end - start}, (_, index) => start + index);
      if (frames.length === 0) throw new Error('Selected shard contains no frames');
      const outputPath = path.join(OUT, outputName);

      const sheetFrames = Array.from({length: 6}, (_, index) => Math.round(((totalFrames - 1) * index) / 5));
      const sheetPaths = new Map(sheetFrames.map((frame, index) => [
        frame,
        path.join(OUT, 'frames', `${episode.id}-sheet-${index}.jpg`),
      ]));
      const partialRender = Boolean(shardArg || frameRangeRequested);
      if (partialRender && sheetFrames.some((frame) => frame < start || frame >= end)) {
        console.warn(shardArg
          ? 'This shard does not contain every contact-sheet sample; skip sheet assembly for this shard.'
          : 'This frame range does not contain every contact-sheet sample; skip sheet assembly.');
      }
      const saveSamples = !partialRender || sheetFrames.every((frame) => frame >= start && frame < end);
      await encodeFrames(page, frames, outputPath, async (frame, jpg) => {
        if (saveSamples && sheetPaths.has(frame)) await writeFile(sheetPaths.get(frame), jpg);
      }, partialRender ? null : episode.audio, shardInfo);
      if (saveSamples) {
        const sampleFiles = sheetFrames.map((frame) => sheetPaths.get(frame));
        writeContactSheet(sampleFiles, path.join(OUT, 'contact_sheet.jpg'));
      }
      console.log(`Rendered ${frames.length} frames to ${outputPath}`);
    }
    if (pageErrors.length || consoleErrors.length) {
      throw new Error([...pageErrors, ...consoleErrors].join('\n'));
    }
  } finally {
    await browser?.close();
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
};

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(`Render failed: ${error instanceof Error ? error.stack ?? error.message : String(error)}`);
    process.exitCode = 1;
  });
}
