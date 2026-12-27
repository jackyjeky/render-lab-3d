import {readdir, readFile, stat} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const repositoryRoot = path.resolve(scriptDirectory, '..');
const manifestPath = path.join(repositoryRoot, 'assets/wrong-nebula/pipeline.json');

const readGlb = (buffer) => {
  if (buffer.toString('ascii', 0, 4) !== 'glTF' || buffer.readUInt32LE(4) !== 2) {
    throw new Error('invalid GLB 2.0 header');
  }
  if (buffer.readUInt32LE(8) !== buffer.length) throw new Error('GLB header length does not match file size');

  let json;
  for (let offset = 12; offset < buffer.length;) {
    if (offset + 8 > buffer.length) throw new Error('truncated GLB chunk header');
    const length = buffer.readUInt32LE(offset);
    const type = buffer.readUInt32LE(offset + 4);
    const end = offset + 8 + length;
    if (end > buffer.length) throw new Error('truncated GLB chunk data');
    if (type === 0x4e4f534a) json = JSON.parse(buffer.subarray(offset + 8, end).toString('utf8').trimEnd());
    offset = end;
  }
  if (!json || !Array.isArray(json.meshes)) throw new Error('GLB has no mesh scene data');

  let vertices = 0;
  let triangles = 0;
  let skinnedPrimitives = 0;
  for (const mesh of json.meshes) {
    for (const primitive of mesh.primitives ?? []) {
      const positionAccessor = json.accessors?.[primitive.attributes?.POSITION];
      if (!positionAccessor || !Number.isInteger(positionAccessor.count)) continue;
      vertices += positionAccessor.count;
      if (Number.isInteger(primitive.attributes?.JOINTS_0) && Number.isInteger(primitive.attributes?.WEIGHTS_0)) {
        skinnedPrimitives += 1;
      }
      if (primitive.mode === undefined || primitive.mode === 4) {
        const indexAccessor = json.accessors?.[primitive.indices];
        triangles += Math.floor((indexAccessor?.count ?? positionAccessor.count) / 3);
      }
    }
  }

  const pbrTextureSlots = (json.materials ?? []).reduce((count, material) => {
    const pbr = material.pbrMetallicRoughness;
    return (
      count +
      Number(Boolean(pbr?.baseColorTexture)) +
      Number(Boolean(pbr?.metallicRoughnessTexture)) +
      Number(Boolean(material.normalTexture))
    );
  }, 0);
  let embeddedTextureBytes = 0;
  for (const image of json.images ?? []) {
    if (Number.isInteger(image.bufferView)) {
      embeddedTextureBytes += json.bufferViews?.[image.bufferView]?.byteLength ?? 0;
    } else if (typeof image.uri === 'string' && image.uri.startsWith('data:')) {
      const encoded = image.uri.slice(image.uri.indexOf(',') + 1);
      embeddedTextureBytes += Math.floor((encoded.length * 3) / 4);
    }
  }

  if (vertices === 0 || triangles === 0) throw new Error('GLB contains no triangle mesh geometry');
  return {
    bytes: buffer.length,
    vertices,
    triangles,
    meshes: json.meshes.length,
    skins: json.skins?.length ?? 0,
    skinnedPrimitives,
    pbrTextureSlots,
    embeddedTextureBytes,
    clips: (json.animations ?? []).map((clip) => clip.name || '(unnamed)'),
  };
};

export const inspectAssets = async ({
  root = repositoryRoot,
  expectedAssets = null,
  limits = null,
} = {}) => {
  const manifest = JSON.parse(await readFile(path.join(root, 'assets/wrong-nebula/pipeline.json'), 'utf8'));
  const names = expectedAssets ?? manifest.expected_assets;
  const bounds = limits ?? manifest.inspection_limits;
  const assetDirectory = path.join(root, manifest.output_directory);
  const discovered = await readdir(assetDirectory).catch((error) => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });
  const glbNames = new Set([
    ...names.filter((name) => name.endsWith('.glb')),
    ...discovered.filter((name) => name.endsWith('.glb')),
  ]);
  let failures = 0;

  for (const name of [...glbNames].sort()) {
    const filePath = path.join(assetDirectory, name);
    let info;
    try {
      info = await stat(filePath);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      console.warn(`WARNING: ${name} is absent; its procedural fallback remains active.`);
      continue;
    }

    try {
      if (!info.isFile()) throw new Error('path is not a regular file');
      const summary = readGlb(await readFile(filePath));
      const issues = [];
      if (/^(vexa|warden|kael|npc_town)\.glb$/i.test(name)) {
        if (summary.skins === 0 || summary.skinnedPrimitives === 0) issues.push('character is not skinned');
        if (summary.clips.length === 0) issues.push('character has no animation clips');
        if (summary.pbrTextureSlots === 0 || summary.embeddedTextureBytes === 0) {
          issues.push('character has no embedded PBR textures');
        }
      }
      if (summary.bytes > bounds.max_file_bytes) issues.push(`file exceeds ${bounds.max_file_bytes} bytes`);
      if (summary.vertices > bounds.max_vertices) issues.push(`vertex count exceeds ${bounds.max_vertices}`);
      if (summary.triangles > bounds.max_triangles) issues.push(`triangle count exceeds ${bounds.max_triangles}`);
      if (summary.embeddedTextureBytes > bounds.max_embedded_texture_bytes) {
        issues.push(`embedded textures exceed ${bounds.max_embedded_texture_bytes} bytes`);
      }
      const status = issues.length ? 'WARNING' : 'OK';
      console.log(
        `${status}: ${name}: ${(summary.bytes / 1024 / 1024).toFixed(2)} MiB, ` +
          `${summary.vertices} vertices, ${summary.triangles} triangles, ` +
          `${summary.skins} skins/${summary.skinnedPrimitives} skinned primitives, ` +
          `${summary.pbrTextureSlots} PBR texture slots, ` +
          `${(summary.embeddedTextureBytes / 1024 / 1024).toFixed(2)} MiB embedded textures, ` +
          `clips=[${summary.clips.join(', ')}]`,
      );
      if (issues.length) {
        failures += 1;
        for (const issue of issues) console.error(`  ${issue}`);
      }
    } catch (error) {
      failures += 1;
      console.error(`ERROR: ${name}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  return {failures};
};

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const {failures} = await inspectAssets();
  if (failures > 0) process.exitCode = 1;
}
