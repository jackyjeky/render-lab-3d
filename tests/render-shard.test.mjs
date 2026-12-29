import assert from 'node:assert/strict';
import {after, test} from 'node:test';
import {access, chmod, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const testDir = await mkdtemp(path.join(os.tmpdir(), 'render-shard-test-'));
const fakeFfmpegPath = path.join(testDir, 'fake-ffmpeg');
const previousFfmpegPath = process.env.FFMPEG_PATH;

await writeFile(fakeFfmpegPath, `#!/usr/bin/env node
import {writeFile} from 'node:fs/promises';
process.on('SIGTERM', async () => {
  await writeFile(process.env.FFMPEG_SIGNAL_FILE, 'SIGTERM');
  if (process.env.FFMPEG_IGNORE_SIGTERM !== '1') process.exit(0);
});
process.stdin.on('end', async () => {
  await writeFile(process.env.FFMPEG_STDIN_END_FILE, 'ended');
  if (process.env.FFMPEG_MODE === 'success') {
    await writeFile(process.argv.at(-1), 'mock mp4');
    process.exit(0);
  }
});
await writeFile(process.env.FFMPEG_STARTED_FILE, 'started');
process.stdin.resume();
`);
await chmod(fakeFfmpegPath, 0o755);
process.env.FFMPEG_PATH = fakeFfmpegPath;

const {calculateFrameRange, calculateShardRange, captureFrame, encodeFrames} = await import('../render.mjs');
const {calculateResumeSubshards, RESUME_FRAME_RANGES} = await import('../scripts/resume-ranges.mjs');

after(async () => {
  if (previousFfmpegPath === undefined) delete process.env.FFMPEG_PATH;
  else process.env.FFMPEG_PATH = previousFfmpegPath;
  await rm(testDir, {recursive: true, force: true});
});

const waitForFile = async (filePath) => {
  for (let attempt = 0; attempt < 200; attempt++) {
    try {
      await access(filePath);
      return;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
  }
  throw new Error(`Timed out waiting for ${filePath}`);
};

test('15-way, 8-way, and uneven shard ranges cover every frame exactly once', () => {
  for (const shardCount of [15, 8, 7]) {
    const coverage = new Uint8Array(3000);
    for (let index = 0; index < shardCount; index++) {
      const {start, end} = calculateShardRange(3000, index, shardCount);
      assert.ok(end - start === Math.floor(3000 / shardCount) || end - start === Math.ceil(3000 / shardCount));
      for (let frame = start; frame < end; frame++) coverage[frame]++;
    }
    assert.deepEqual([...coverage], new Array(3000).fill(1));
  }
});

test('40-frame resume sub-shards cover only the four missing ranges exactly once', () => {
  const subshards = calculateResumeSubshards();
  assert.equal(subshards.length, 20);
  for (const [rangeStart, rangeEnd] of RESUME_FRAME_RANGES) {
    const coverage = new Uint8Array(rangeEnd - rangeStart + 1);
    for (const {start, end} of subshards.filter(({start: subStart}) => subStart >= rangeStart && subStart <= rangeEnd)) {
      for (let frame = start; frame <= end; frame++) coverage[frame - rangeStart]++;
    }
    assert.deepEqual([...coverage], new Array(coverage.length).fill(1));
  }
  assert.deepEqual(calculateFrameRange(3000, 1600, 1639), {start: 1600, end: 1640});
});

test('capture rejects when a frame exceeds its timeout', async () => {
  await assert.rejects(
    captureFrame({evaluate: () => new Promise(() => {})}, 42, 10),
    /Timed out rendering frame 42 after 0\.01s/,
  );
});

test('shard encoding writes flushed progress every ten frames and a final log', async () => {
  process.env.FFMPEG_MODE = 'success';
  process.env.FFMPEG_STARTED_FILE = path.join(testDir, 'progress-started');
  process.env.FFMPEG_SIGNAL_FILE = path.join(testDir, 'progress-signal');
  process.env.FFMPEG_STDIN_END_FILE = path.join(testDir, 'progress-stdin-end');
  const progressLines = [];
  const originalWrite = process.stdout.write;
  process.stdout.write = (chunk, callback) => {
    const line = String(chunk);
    if (line.startsWith('Render progress ')) {
      progressLines.push(line);
      queueMicrotask(() => callback?.());
      return true;
    }
    return originalWrite.call(process.stdout, chunk, callback);
  };
  const outputPath = path.join(testDir, 'progress.mp4');
  try {
    await encodeFrames(
      {evaluate: async () => 'data:image/jpeg;base64,AA=='},
      Array.from({length: 21}, (_, index) => index),
      outputPath,
      undefined,
      null,
      {shardIndex: 0, shardCount: 1, start: 0, end: 21},
    );
  } finally {
    process.stdout.write = originalWrite;
  }
  assert.deepEqual(progressLines.map((line) => Number(line.match(/completed=(\d+)/)?.[1])), [10, 20, 21]);
  assert.match(progressLines[0], /frame=9 range=0-20 .*elapsed=.*s avg=.*s\/frame ETA=.*s/);
  assert.match(progressLines.at(-1), /status=complete/);
  assert.equal((await readFile(outputPath, 'utf8')), 'mock mp4');
});

test('capture failure terminates FFmpeg before stdin is ended', async () => {
  process.env.FFMPEG_MODE = 'wait';
  const startedFile = path.join(testDir, 'failure-started');
  const signalFile = path.join(testDir, 'failure-signal');
  const stdinEndFile = path.join(testDir, 'failure-stdin-end');
  process.env.FFMPEG_STARTED_FILE = startedFile;
  process.env.FFMPEG_SIGNAL_FILE = signalFile;
  process.env.FFMPEG_STDIN_END_FILE = stdinEndFile;
  const page = {
    evaluate: async () => {
      await waitForFile(startedFile);
      throw new Error('simulated capture failure');
    },
  };
  await assert.rejects(
    encodeFrames(page, [0], path.join(testDir, 'failure.mp4')),
    /simulated capture failure/,
  );
  assert.equal(await readFile(signalFile, 'utf8'), 'SIGTERM');
  await assert.rejects(access(stdinEndFile), {code: 'ENOENT'});
});

test('FFmpeg receives SIGKILL when it ignores SIGTERM', {timeout: 10_000}, async () => {
  process.env.FFMPEG_MODE = 'wait';
  process.env.FFMPEG_IGNORE_SIGTERM = '1';
  const startedFile = path.join(testDir, 'kill-started');
  const signalFile = path.join(testDir, 'kill-signal');
  process.env.FFMPEG_STARTED_FILE = startedFile;
  process.env.FFMPEG_SIGNAL_FILE = signalFile;
  process.env.FFMPEG_STDIN_END_FILE = path.join(testDir, 'kill-stdin-end');
  const page = {
    evaluate: async () => {
      await waitForFile(startedFile);
      throw new Error('simulated capture failure');
    },
  };
  await assert.rejects(
    encodeFrames(page, [0], path.join(testDir, 'kill.mp4')),
    /simulated capture failure/,
  );
  assert.equal(await readFile(signalFile, 'utf8'), 'SIGTERM');
});
