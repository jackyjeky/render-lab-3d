import {mkdir, readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {PNG} from 'pngjs';
import {assertEpisode, episodeDurationInFrames} from '../src/episode';
import type {Episode, WordEvent} from '../src/episode';

const run = (command: string, args: string[]) =>
  new Promise<void>((resolve, reject) => {
    const child = spawn(command, args, {stdio: 'inherit'});
    child.once('error', reject);
    child.once('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${command} exited with code ${code}`))));
  });

const main = async () => {
  const inputPath = path.resolve(process.argv[2] ?? 'episodes/episode_01.json');
  const root = process.cwd();
  const episodesRoot = `${path.resolve(root, 'episodes')}${path.sep}`;
  if (!inputPath.startsWith(episodesRoot) || !inputPath.endsWith('.json')) throw new Error('Episode must be within episodes/');
  const data: unknown = JSON.parse(await readFile(inputPath, 'utf8'));
  assertEpisode(data);
  const episode: Episode = data;
  const frameCount = episodeDurationInFrames(episode);
  const propsPath = path.resolve(root, 'build', episode.episode_id, 'preview-props.json');
  const outputDir = path.resolve(root, 'build', episode.episode_id, 'preview');
  await mkdir(outputDir, {recursive: true});

  const frames = Array.from({length: 6}, (_, index) => Math.floor((frameCount - 1) * index / 5));
  const words = previewWordsAtFrames(episode, frames);
  await writeFile(propsPath, JSON.stringify({episode, words}));
  for (const [index, frame] of frames.entries()) {
    await run('npx', [
      'remotion',
      'still',
      'src/index.ts',
      'Episode',
      '--frame',
      String(frame),
      '--output',
      path.join(outputDir, `keyframe-${index + 1}.png`),
      '--props',
      propsPath,
      '--gl=swangle',
    ]);
    warnIfDarkCharacterRegion(await readFile(path.join(outputDir, `keyframe-${index + 1}.png`)), index + 1);
  }
  await run('ffmpeg', [
    '-y',
    '-i',
    path.join(outputDir, 'keyframe-1.png'),
    '-i',
    path.join(outputDir, 'keyframe-2.png'),
    '-i',
    path.join(outputDir, 'keyframe-3.png'),
    '-i',
    path.join(outputDir, 'keyframe-4.png'),
    '-i',
    path.join(outputDir, 'keyframe-5.png'),
    '-i',
    path.join(outputDir, 'keyframe-6.png'),
    '-filter_complex',
    '[0:v]scale=300:-1[a];[1:v]scale=300:-1[b];[2:v]scale=300:-1[c];[3:v]scale=300:-1[d];[4:v]scale=300:-1[e];[5:v]scale=300:-1[f];[a][b][c]hstack=inputs=3[top];[d][e][f]hstack=inputs=3[bottom];[top][bottom]vstack=inputs=2[out]',
    '-map',
    '[out]',
    path.join(outputDir, 'contact_sheet.png'),
  ]);
};

const warnIfDarkCharacterRegion = (buffer: Buffer, keyframe: number) => {
  const image = PNG.sync.read(buffer);
  const left = Math.floor(image.width * 0.25);
  const right = Math.ceil(image.width * 0.75);
  const top = Math.floor(image.height * 0.25);
  const bottom = Math.ceil(image.height * 0.75);
  let luminanceTotal = 0;
  let samples = 0;

  for (let y = top; y < bottom; y += 1) {
    for (let x = left; x < right; x += 1) {
      const offset = (y * image.width + x) * 4;
      const alpha = image.data[offset + 3] / 255;
      luminanceTotal +=
        (0.2126 * image.data[offset] +
          0.7152 * image.data[offset + 1] +
          0.0722 * image.data[offset + 2]) *
        alpha;
      samples += 1;
    }
  }

  const averageLuminance = luminanceTotal / samples;
  if (averageLuminance < 72) {
    console.warn(
      `WARNING: keyframe ${keyframe} central character-region luminance is dark (average ${averageLuminance.toFixed(1)}/255); preview artifact upload will continue.`,
    );
  }
};

const previewWordsAtFrames = (episode: Episode, frames: number[]): WordEvent[] =>
  frames.map((frame) => {
    let shotStart = 0;
    const shot = episode.shots.find((candidate) => {
      const containsFrame = frame < shotStart + candidate.duration_frames;
      if (!containsFrame) shotStart += candidate.duration_frames;
      return containsFrame;
    });
    if (!shot) throw new Error(`Preview frame ${frame} is outside the episode`);
    const tokens = shot.vo.match(/\S+/g) ?? [];
    if (tokens.length === 0) throw new Error(`Shot ${shot.id} has no narration for a preview subtitle`);
    const shotFrame = frame - shotStart;
    const tokenIndex = Math.min(
      tokens.length - 1,
      Math.floor((shotFrame / shot.duration_frames) * tokens.length),
    );
    const start = frame / episode.format.fps;
    return {
      word: tokens[tokenIndex].replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}'’-]+$/gu, ''),
      start,
      end: start + 0.5,
    };
  });

main().catch((error: unknown) => {
  console.error(`Preview rendering failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
