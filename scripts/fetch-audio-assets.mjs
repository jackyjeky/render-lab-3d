import {execFile} from 'node:child_process';
import {createWriteStream} from 'node:fs';
import {copyFile, mkdir, mkdtemp, readFile, rm, stat, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {pipeline} from 'node:stream/promises';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';

const execFileAsync = promisify(execFile);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sfxRelease = 'https://github.com/wyzowl/sfx-kit/releases/download/v1.0.0/sfx-kit-1.0.0.zip';
const hfRoot = 'https://huggingface.co/datasets/AI-Purple-maple/purplemaple-anime-game-bgm';
const audioMap = {
  whoosh_fast: 'sounds/whooshes/whoosh-fast-hard.wav',
  impact_heavy: 'sounds/impacts/impact-heavy-hard.wav',
  bell_chime: 'sounds/everyday-props/props-shop-bell.wav',
  riser_tension: 'sounds/risers-and-fallers/riser-2s-strong.wav',
  bass_drop: 'sounds/booms-and-bass/bass-sub-drop-medium.wav',
  pop_ui: 'sounds/pops/pop-medium-in.wav',
};
const musicMap = {
  upbeat_intro: 'audio/fantasy-town/pm-16-windmill-harbor-loop.ogg',
  battle_loop: 'audio/jrpg-battle/pm-01-crimson-blade-loop.ogg',
  eerie_outro: 'audio/mystery-system/pm-28-clockwork-alibi-loop.ogg',
};

const download = async (url, destination) => {
  const response = await fetch(url, {redirect: 'follow'});
  if (!response.ok || !response.body) throw new Error(`Download failed (${response.status}): ${url}`);
  await pipeline(response.body, createWriteStream(destination));
};

const fetchText = async (url) => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Request failed (${response.status}): ${url}`);
  return response.text();
};

const zipMember = async (archive, member, destination) => {
  const {stdout} = await execFileAsync('unzip', ['-p', archive, member], {
    encoding: 'buffer',
    maxBuffer: 4 * 1024 * 1024,
  });
  if (stdout.length < 44 || stdout.toString('ascii', 0, 4) !== 'RIFF' || stdout.toString('ascii', 8, 12) !== 'WAVE') {
    throw new Error(`SFX archive member is not a valid WAV: ${member}`);
  }
  await writeFile(destination, stdout);
};

const hfUrl = (file) =>
  `${hfRoot}/resolve/main/${file.split('/').map(encodeURIComponent).join('/')}`;

const tempDirectory = await mkdtemp(path.join(tmpdir(), 'in-this-town-audio-'));

try {
  const archive = path.join(tempDirectory, 'sfx-kit.zip');
  console.log('Downloading CC0 SFX Kit v1.0.0...');
  await download(sfxRelease, archive);
  const {stdout: licenseBuffer} = await execFileAsync(
    'unzip',
    ['-p', archive, 'sfx-kit-1.0.0/LICENSE'],
    {encoding: 'buffer', maxBuffer: 1024 * 1024},
  );
  const license = licenseBuffer.toString('utf8');
  if (!license.includes('CC0 1.0 Universal')) throw new Error('SFX release does not contain its expected CC0 license');

  const sfxDirectory = path.join(root, 'public/audio/sfx');
  const bgmDirectory = path.join(root, 'public/audio/bgm');
  const fontDirectory = path.join(root, 'public/fonts');
  await Promise.all([mkdir(sfxDirectory, {recursive: true}), mkdir(bgmDirectory, {recursive: true}), mkdir(fontDirectory, {recursive: true})]);

  for (const [name, member] of Object.entries(audioMap)) {
    const output = path.join(sfxDirectory, `${name}.wav`);
    const archiveMember = `sfx-kit-1.0.0/${member}`;
    await zipMember(archive, archiveMember, output);
    console.log(`Saved ${path.relative(root, output)} (${(await stat(output)).size} bytes)`);
  }

  const metadata = (await fetchText(`${hfRoot}/raw/main/metadata.jsonl`))
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line));
  for (const [outputName, datasetPath] of Object.entries(musicMap)) {
    const record = metadata.find((track) => track.loop_only_file === datasetPath);
    if (!record) throw new Error(`Missing BGM metadata for ${datasetPath}`);
    if (record.license !== 'CC0-1.0') throw new Error(`Refusing non-CC0 BGM ${datasetPath}: ${record.license}`);
    const output = path.join(bgmDirectory, `${outputName}.ogg`);
    await download(hfUrl(datasetPath), output);
    if ((await stat(output)).size < 1000) throw new Error(`Downloaded BGM is unexpectedly small: ${datasetPath}`);
    const header = await readFile(output, {encoding: null, flag: 'r'});
    if (header.toString('ascii', 0, 4) !== 'OggS') throw new Error(`Downloaded BGM is not an OGG file: ${datasetPath}`);
    console.log(`Saved ${path.relative(root, output)} (${(await stat(output)).size} bytes, ${record.license})`);
  }

  const fontSource = path.join(root, 'node_modules/@fontsource/montserrat/files/montserrat-latin-800-normal.woff2');
  const fontLicenseSource = path.join(root, 'node_modules/@fontsource/montserrat/LICENSE');
  const fontTarget = path.join(fontDirectory, 'Montserrat-ExtraBold.woff2');
  try {
    await Promise.all([readFile(fontSource), readFile(fontLicenseSource)]);
  } catch (error) {
    throw new Error('Montserrat font or license is missing; run npm install before fetching assets', {cause: error});
  }
  await copyFile(fontSource, fontTarget);
  await copyFile(fontLicenseSource, path.join(fontDirectory, 'OFL.txt'));
  console.log(`Saved ${path.relative(root, fontTarget)}`);
} finally {
  await rm(tempDirectory, {recursive: true, force: true});
}
