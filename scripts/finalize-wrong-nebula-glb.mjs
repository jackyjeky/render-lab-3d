import {readFile, writeFile} from 'node:fs/promises';

const [sourcePath, riggedPath, outputPath] = process.argv.slice(2);
if (!sourcePath || !riggedPath || !outputPath) {
  throw new Error('Usage: node finalize-wrong-nebula-glb.mjs <sculta.glb> <rigged.glb> <output.glb>');
}

const JSON_CHUNK = 0x4e4f534a;

const readGlb = async (filePath) => {
  const buffer = await readFile(filePath);
  if (buffer.toString('ascii', 0, 4) !== 'glTF' || buffer.readUInt32LE(4) !== 2) {
    throw new Error(`${filePath} is not a GLB 2.0 file`);
  }

  const chunks = [];
  let json = null;
  for (let offset = 12; offset < buffer.length;) {
    const length = buffer.readUInt32LE(offset);
    const type = buffer.readUInt32LE(offset + 4);
    const data = buffer.subarray(offset + 8, offset + 8 + length);
    if (type === JSON_CHUNK) json = JSON.parse(data.toString('utf8').trimEnd());
    chunks.push({type, data});
    offset += 8 + length;
  }
  if (!json) throw new Error(`${filePath} has no JSON chunk`);
  return {json, chunks};
};

const source = await readGlb(sourcePath);
const rigged = await readGlb(riggedPath);
const sourceMaterials = source.json.materials ?? [];
const sourceMaterialByMesh = new Map();

for (const mesh of source.json.meshes ?? []) {
  const materialIndex = mesh.primitives?.[0]?.material;
  if (materialIndex !== undefined && sourceMaterials[materialIndex]) {
    sourceMaterialByMesh.set(mesh.name, sourceMaterials[materialIndex]);
  }
}

const appendedMaterials = new Map();
let restoredMaterials = 0;
for (const mesh of rigged.json.meshes ?? []) {
  const sourceMaterial = sourceMaterialByMesh.get(mesh.name);
  if (!sourceMaterial) continue;

  let materialIndex = appendedMaterials.get(sourceMaterial);
  if (materialIndex === undefined) {
    const material = structuredClone(sourceMaterial);
    const pbr = material.pbrMetallicRoughness;
    if (pbr) {
      delete pbr.baseColorTexture;
      delete pbr.metallicRoughnessTexture;
    }
    delete material.normalTexture;
    delete material.occlusionTexture;
    delete material.emissiveTexture;
    materialIndex = rigged.json.materials.push(material) - 1;
    appendedMaterials.set(sourceMaterial, materialIndex);
  }

  for (const primitive of mesh.primitives ?? []) primitive.material = materialIndex;
  restoredMaterials += 1;
}

let hiddenCollisionMeshes = 0;
for (const node of rigged.json.nodes ?? []) {
  if (node.name?.startsWith('UCX_') && node.mesh !== undefined) {
    delete node.mesh;
    hiddenCollisionMeshes += 1;
  }
}

if (restoredMaterials === 0) throw new Error('No rigged meshes matched their Sculta source materials');
if (!rigged.json.animations?.length) throw new Error('BoneDry output contains no animation clips');

const outputChunks = rigged.chunks.map(({type, data}) => {
  if (type !== JSON_CHUNK) return {type, data};
  const serialized = Buffer.from(JSON.stringify(rigged.json), 'utf8');
  const padding = (4 - (serialized.length % 4)) % 4;
  return {type, data: Buffer.concat([serialized, Buffer.alloc(padding, 0x20)])};
});

const chunkBuffers = outputChunks.map(({type, data}) => {
  const header = Buffer.alloc(8);
  header.writeUInt32LE(data.length, 0);
  header.writeUInt32LE(type, 4);
  return Buffer.concat([header, data]);
});
const totalLength = 12 + chunkBuffers.reduce((sum, chunk) => sum + chunk.length, 0);
const header = Buffer.alloc(12);
header.write('glTF', 0, 'ascii');
header.writeUInt32LE(2, 4);
header.writeUInt32LE(totalLength, 8);
await writeFile(outputPath, Buffer.concat([header, ...chunkBuffers]));

console.log(
  `Finalized ${outputPath}: restored ${restoredMaterials} mesh materials, hid ${hiddenCollisionMeshes} collision meshes, kept ${rigged.json.animations.length} clips.`,
);
