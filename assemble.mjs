import path from 'node:path';
import {mkdir, readFile, rename, rm, stat, writeFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import ffmpegStatic from 'ffmpeg-static';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(ROOT, 'out');
const FFMPEG = process.env.FFMPEG_PATH || ffmpegStatic || 'ffmpeg';

const argument = (name) => {
  const index = process.argv.indexOf(name);
  const value = index < 0 ? null : process.argv[index + 1];
  if (!value || value.startsWith('--')) throw new Error(`${name} requires a value`);
  return value;
};

const main = async () => {
  const episodePath = argument('--episode');
  const shardCount = Number(argument('--shards') ?? 8);
  if (!Number.isInteger(shardCount) || shardCount < 1) throw new Error('--shards must be a positive integer');
  const resolvedEpisode = path.resolve(ROOT, episodePath);
  if (!resolvedEpisode.startsWith(`${path.join(ROOT, 'episodes')}${path.sep}`)) {
    throw new Error('Episode must be inside episodes/');
  }
  const episode = JSON.parse(await readFile(resolvedEpisode, 'utf8'));
  if (typeof episode.audio !== 'string') throw new Error('Episode must reference its final audio mix');
  const audio = path.resolve(ROOT, episode.audio);
  if (!audio.startsWith(`${ROOT}${path.sep}`)) throw new Error('Audio path must stay inside the repository');
  await stat(audio);
  await mkdir(OUT, {recursive: true});
  const concatList = path.join(OUT, `${episode.id}-parts.txt`);
  const files = [];
  for (let index = 0; index < shardCount; index++) {
    const file = path.join(OUT, `part-${String(index).padStart(2, '0')}.mp4`);
    await stat(file);
    if (file.includes("'")) throw new Error('Shard paths cannot contain single quotes');
    files.push(`file '${file}'`);
  }
  await writeFile(concatList, `${files.join('\n')}\n`, 'utf8');
  const output = path.join(OUT, `${episode.id}.mp4`);
  const temporary = `${output}.tmp.mp4`;
  const result = spawnSync(FFMPEG, [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'concat', '-safe', '0', '-i', concatList, '-i', audio,
    '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', temporary,
  ], {stdio: 'inherit'});
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`FFmpeg assembly failed with code ${result.status}`);
  await rename(temporary, output);
  await rm(concatList, {force: true});
  console.log(`Assembled ${output} from ${shardCount} shards with AAC audio`);
};

main().catch((error) => {
  console.error(`Assembly failed: ${error instanceof Error ? error.stack ?? error.message : String(error)}`);
  process.exitCode = 1;
});
