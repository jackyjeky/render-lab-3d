import {mkdir, readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {assertEpisode, episodeDurationInFrames} from '../src/episode';
import type {Episode, WordEvent} from '../src/episode';

const main = async () => {
  const episodePath = path.resolve(process.argv[2] ?? 'episodes/episode_01.json');
  const root = process.cwd();
  const episodesRoot = `${path.resolve(root, 'episodes')}${path.sep}`;
  if (!episodePath.startsWith(episodesRoot) || !episodePath.endsWith('.json')) {
    throw new Error('Episode path must be a JSON file within the episodes/ directory');
  }
  const episodeData: unknown = JSON.parse(await readFile(episodePath, 'utf8'));
  assertEpisode(episodeData);
  const episode: Episode = episodeData;
  const outputDir = path.join(root, 'build', episode.episode_id);
  await mkdir(outputDir, {recursive: true});
  const wordsPath = path.join(outputDir, 'words.json');
  const wordsData: unknown = JSON.parse(await readFile(wordsPath, 'utf8'));
  if (!Array.isArray(wordsData) || wordsData.some((word) =>
    typeof word !== 'object' || word === null || typeof word.word !== 'string' ||
    typeof word.start !== 'number' || typeof word.end !== 'number' ||
    word.start < 0 || word.end < word.start,
  )) {
    throw new Error('words.json must be an array of word events with valid start/end seconds');
  }
  const props = {episode, words: wordsData as WordEvent[]};
  await writeFile(path.join(outputDir, 'render-props.json'), JSON.stringify(props));
  await writeFile(
    path.join(outputDir, 'render-meta.json'),
    JSON.stringify({episode_id: episode.episode_id, total_frames: episodeDurationInFrames(episode)}),
  );
  console.log(`Prepared ${episode.episode_id}: ${episodeDurationInFrames(episode)} frames`);
};

main().catch((error: unknown) => {
  console.error(`Render preparation failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
