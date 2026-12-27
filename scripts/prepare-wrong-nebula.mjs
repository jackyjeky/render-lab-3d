import {access, readFile, stat} from 'node:fs/promises';
import {constants} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const repositoryRoot = path.resolve(scriptDirectory, '..');
const manifestPath = path.join(repositoryRoot, 'assets/wrong-nebula/pipeline.json');
const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));

const executableExists = async (name) => {
  const pathEntries = (process.env.PATH ?? '').split(path.delimiter);
  const extensions = process.platform === 'win32'
    ? ['', '.exe', '.cmd', '.bat']
    : [''];

  for (const entry of pathEntries) {
    for (const extension of extensions) {
      try {
        await access(path.join(entry, `${name}${extension}`), constants.X_OK);
        return true;
      } catch {
        // Continue searching PATH entries.
      }
    }
  }

  return false;
};

console.log(`Checking ${manifest.pipeline} asset pipeline prerequisites.`);

let unavailableStages = 0;
for (const stage of manifest.stages) {
  const candidates = [stage.tool, ...(stage.alternates ?? [])];
  const available = [];
  for (const candidate of candidates) {
    if (await executableExists(candidate)) available.push(candidate);
  }

  if (available.length === 0) {
    unavailableStages += 1;
    console.warn(
      `WARNING: ${stage.tool} is unavailable; stage ${stage.order} will be skipped. ${stage.purpose}`,
    );
  } else {
    console.log(`Available: ${available.join(', ')} (stage ${stage.order}).`);
  }
}

let missingAssets = 0;
for (const asset of manifest.expected_assets) {
  const assetPath = path.join(repositoryRoot, manifest.output_directory, asset);
  let info;
  try {
    info = await stat(assetPath);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    missingAssets += 1;
    console.warn(`WARNING: ${asset} is absent; its procedural V2.4 fallback will be used.`);
    continue;
  }

  if (!info.isFile() || info.size === 0) {
    missingAssets += 1;
    console.warn(`WARNING: ${asset} is not a non-empty file; its procedural V2.4 fallback will be used.`);
    continue;
  }

  console.log(`Found optional model: ${asset}`);
}

if (unavailableStages > 0) {
  console.warn(
    `Asset generation skipped: ${unavailableStages} wrong-nebula stage(s) are unavailable. ` +
    'Run npm run setup:wrong-nebula to install pinned tools. ' +
    'No placeholder models were created; OptionalGltf keeps procedural fallbacks active.',
  );
} else {
  console.log('All required stage tools are available. This preflight does not generate or replace assets.');
}

console.log(
  `Preflight complete: ${unavailableStages} unavailable stage(s), ${missingAssets} missing optional asset(s).`,
);
