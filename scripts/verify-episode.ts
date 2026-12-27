import {existsSync, readFileSync} from 'node:fs';
import path from 'node:path';
import {assertEpisode} from '../src/episode';
import type {Episode, SfxId} from '../src/episode';

const requiredSfx: SfxId[] = [
  'whoosh_fast',
  'impact_heavy',
  'bell_chime',
  'riser_tension',
  'bass_drop',
  'pop_ui',
];
const root = process.cwd();

const main = () => {
  const inputPath = process.argv[2] ?? 'episodes/episode_01.json';
  const episodePath = path.resolve(root, inputPath);
  const episodesRoot = `${path.resolve(root, 'episodes')}${path.sep}`;
  if (!episodePath.startsWith(episodesRoot) || !episodePath.endsWith('.json')) {
    throw new Error('Episode path must be a JSON file within the episodes/ directory');
  }
  const episodeData: unknown = JSON.parse(readFileSync(episodePath, 'utf8'));
  assertEpisode(episodeData);
  const episode: Episode = episodeData;

  const requiredAssets = [
    ...requiredSfx.map((name) => `public/audio/sfx/${name}.wav`),
    ...Object.values(episode.music).map((track) => `public/audio/bgm/${track.file}`),
    'public/fonts/Montserrat-ExtraBold.woff2',
  ];
  const missing = requiredAssets.filter((asset) => !existsSync(path.join(root, asset)));
  if (missing.length > 0) {
    throw new Error(`Missing required production assets:\n${missing.map((asset) => ` - ${asset}`).join('\n')}`);
  }
  console.log(`Episode ${episode.episode_id} is valid: ${episode.shots.length} shots, ${requiredAssets.length} required assets present.`);
};

try {
  main();
} catch (error) {
  console.error(`Episode verification failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
