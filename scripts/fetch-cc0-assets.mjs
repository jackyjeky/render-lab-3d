import {createHash} from 'node:crypto';
import {access, mkdir, readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {PNG} from 'pngjs';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const repositoryRoot = path.resolve(scriptDirectory, '..');
const outputDirectory = path.join(repositoryRoot, 'public/assets');
const sourceRevision = '29f0a2877f0b2e9b400ce254e58bc938258d5bc0';
const sourceDirectory =
  `https://raw.githubusercontent.com/EVEngine/EVEngine/${sourceRevision}/` +
  'examples/character-motion-lab/assets/quaternius/';
const force = process.argv.includes('--force');

const checksums = {
  AnimationLibrary: '1b7bf67866360665426bb99e4c71bd619f19b408453c24e30f0c3071601eee5c',
  'LICENSE-ANIMATIONS.txt': 'dfd829af5caf503d6f6bf80096124e8a60117c3c123a6e6a20199547203e0a3e',
  'LICENSE-CHARACTERS.txt': 'c232257c8a2545520aa120cda96acb23d00a355d2e3339cba20b7ebf56f28a09',
  'Superhero_Female_FullBody.bin': '3a8220a485b33d05d879115a50697728b45a151781106033afb8b8c243fca208',
  'Superhero_Female_FullBody.gltf': '5ab0d4ae5ce17f4f4c4319655d82a4c882b559d6bb8c592b4dbb76d4f2ff1906',
  'Superhero_Male_FullBody.bin': '459003f9745853ae562a85506a2b94dd56515c1f37728f9fa3d2ce1a3e4cd92f',
  'Superhero_Male_FullBody.gltf': '49059ba5189df4c49630a95bdf8ba6d38ca8b8fa259d0105c219bcd6f786c314',
  'T_Eye_Brown.png': 'd08e3356a83211bc6ca21fe3a8e39f4b5c1a3b8f85457fc2c0fb57be09935025',
  'T_Eye_Normal.png': '9ed61f7726a54fe346a78b9e5a18905d8e2b88f86235d97f53cd207a26f3f8c7',
  'T_Hair_1_BaseColor.png': 'bc7aa863bd22ab0a995cd838cceb4d3a5186ee54ee2fb0108fad85d20c057e6e',
  'T_Hair_1_Normal.png': '57fd0ad8c96a4d01b38769637e066cecaa285b456f6e48ce00863754a457affb',
  'T_Hair_2_BaseColor.png': 'f9f4f2fb3eeeefb0b6f0fdef38b0770fd6607640c1c680b8139dd76697e9f9b3',
  'T_Hair_2_Normal.png': '172f230aae0d4366c3cfc0402b2e6d1811b11f8487344bff28605eeacac1558d',
  'T_Superhero_Female_Dark_BaseColor.png': 'd366843ee7d9e9f37ec87a0e1c98c7f2e45573c08eeb80a51a6d9344e68cf288',
  'T_Superhero_Female_Normal.png': 'cf922460b43ccd31e983e34db05514c9d451dd2f9cdd01a843978e797719f859',
  'T_Superhero_Female_Roughness.png': 'd2beabf2bd0313e32c68dcdbb80dca371a6e994fabf96efa97128bf9f14fa57b',
  'T_Superhero_Male_Dark.png': 'df680cbc1967a61e85998bfafb8f7bc0a36dd604bb3266486c4b06b1a184bb45',
  'T_Superhero_Male_Normal.png': '9b25cf9200216eb754b79cf4c63b5380c419780788322f3c57cdd2b3e02679a6',
  'T_Superhero_Male_Roughness.png': 'c70dabf48574cda55644d556beae1ee7cf1bdcf68a50d259d20f2f2358f27991',
};

const download = async (name) => {
  const response = await fetch(new URL(encodeURIComponent(name), sourceDirectory));
  if (!response.ok) throw new Error(`Download failed for ${name}: HTTP ${response.status}`);
  const data = Buffer.from(await response.arrayBuffer());
  const expected = checksums[name];
  if (expected && createHash('sha256').update(data).digest('hex') !== expected) {
    throw new Error(`SHA-256 mismatch for ${name}`);
  }
  return data;
};

const unpackGlb = (buffer, label) => {
  if (buffer.toString('ascii', 0, 4) !== 'glTF' || buffer.readUInt32LE(4) !== 2) {
    throw new Error(`${label} is not a glTF 2.0 binary`);
  }
  if (buffer.readUInt32LE(8) !== buffer.length) throw new Error(`${label} has an invalid GLB length`);
  const jsonLength = buffer.readUInt32LE(12);
  if (buffer.readUInt32LE(16) !== 0x4e4f534a) throw new Error(`${label} has no JSON chunk`);
  const json = JSON.parse(buffer.subarray(20, 20 + jsonLength).toString('utf8').trimEnd());
  let binary;
  for (let offset = 20 + jsonLength; offset + 8 <= buffer.length;) {
    const chunkLength = buffer.readUInt32LE(offset);
    const chunkType = buffer.readUInt32LE(offset + 4);
    if (offset + 8 + chunkLength > buffer.length) throw new Error(`${label} has a truncated chunk`);
    if (chunkType === 0x004e4942) binary = buffer.subarray(offset + 8, offset + 8 + chunkLength);
    offset += 8 + chunkLength;
  }
  if (!binary) throw new Error(`${label} has no BIN chunk`);
  return {json, binary};
};

const jointNameMap = new Map([
  ['root', 'root'],
  ['DEF-hips', 'pelvis'],
  ['DEF-spine.001', 'spine_01'],
  ['DEF-spine.002', 'spine_02'],
  ['DEF-spine.003', 'spine_03'],
  ['DEF-neck', 'neck_01'],
  ['DEF-head', 'Head'],
  ['DEF-shoulder.L', 'clavicle_l'],
  ['DEF-upper_arm.L', 'upperarm_l'],
  ['DEF-forearm.L', 'lowerarm_l'],
  ['DEF-hand.L', 'hand_l'],
  ['DEF-shoulder.R', 'clavicle_r'],
  ['DEF-upper_arm.R', 'upperarm_r'],
  ['DEF-forearm.R', 'lowerarm_r'],
  ['DEF-hand.R', 'hand_r'],
  ['DEF-thigh.L', 'thigh_l'],
  ['DEF-shin.L', 'calf_l'],
  ['DEF-foot.L', 'foot_l'],
  ['DEF-toe.L', 'ball_l'],
  ['DEF-thigh.R', 'thigh_r'],
  ['DEF-shin.R', 'calf_r'],
  ['DEF-foot.R', 'foot_r'],
  ['DEF-toe.R', 'ball_r'],
]);

for (const side of ['L', 'R']) {
  const suffix = side === 'L' ? 'l' : 'r';
  for (const finger of ['index', 'middle', 'ring', 'pinky', 'thumb']) {
    for (let joint = 1; joint <= 3; joint += 1) {
      jointNameMap.set(
        `DEF-f_${finger}.0${joint}.${side}`,
        `${finger === 'pinky' ? 'pinky' : finger}_${String(joint).padStart(2, '0')}_${suffix}`,
      );
    }
  }
}

const align4 = (length) => (length + 3) & ~3;

const optimizeTexture = (buffer, name) => {
  const source = PNG.sync.read(buffer);
  const scale = Math.min(1, 1024 / Math.max(source.width, source.height));
  if (scale === 1) return buffer;

  const width = Math.max(1, Math.round(source.width * scale));
  const height = Math.max(1, Math.round(source.height * scale));
  const resized = new PNG({width, height});
  const isNormalMap = /normal/i.test(name);
  for (let y = 0; y < height; y += 1) {
    const sourceY = (y + 0.5) * (source.height / height) - 0.5;
    const top = Math.max(0, Math.floor(sourceY));
    const bottom = Math.min(source.height - 1, top + 1);
    const fy = Math.max(0, sourceY - top);
    for (let x = 0; x < width; x += 1) {
      const sourceX = (x + 0.5) * (source.width / width) - 0.5;
      const left = Math.max(0, Math.floor(sourceX));
      const right = Math.min(source.width - 1, left + 1);
      const fx = Math.max(0, sourceX - left);
      const targetOffset = (y * width + x) * 4;
      for (let channel = 0; channel < 4; channel += 1) {
        const a = source.data[(top * source.width + left) * 4 + channel];
        const b = source.data[(top * source.width + right) * 4 + channel];
        const c = source.data[(bottom * source.width + left) * 4 + channel];
        const d = source.data[(bottom * source.width + right) * 4 + channel];
        resized.data[targetOffset + channel] = Math.round(
          (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy,
        );
      }
      if (isNormalMap) {
        const nx = resized.data[targetOffset] / 127.5 - 1;
        const ny = resized.data[targetOffset + 1] / 127.5 - 1;
        const nz = resized.data[targetOffset + 2] / 127.5 - 1;
        const length = Math.hypot(nx, ny, nz) || 1;
        resized.data[targetOffset] = Math.round(((nx / length + 1) * 0.5) * 255);
        resized.data[targetOffset + 1] = Math.round(((ny / length + 1) * 0.5) * 255);
        resized.data[targetOffset + 2] = Math.round(((nz / length + 1) * 0.5) * 255);
      }
    }
  }
  return PNG.sync.write(resized, {colorType: 6});
};

const packCharacter = async ({sourceStem, outputName, animationLibrary}) => {
  const sourceGltf = JSON.parse((await download(`${sourceStem}.gltf`)).toString('utf8'));
  if (sourceGltf.buffers?.length !== 1 || sourceGltf.skins?.length !== 1) {
    throw new Error(`${sourceStem} must contain one buffer and one humanoid skin`);
  }

  const binaryParts = [];
  let binaryLength = 0;
  const appendBinary = (data) => {
    const alignedOffset = align4(binaryLength);
    if (alignedOffset > binaryLength) {
      const padding = Buffer.alloc(alignedOffset - binaryLength);
      binaryParts.push(padding);
      binaryLength = alignedOffset;
    }
    const offset = binaryLength;
    binaryParts.push(data);
    binaryLength += data.length;
    return offset;
  };

  const baseBinary = await download(sourceGltf.buffers[0].uri);
  if (baseBinary.length !== sourceGltf.buffers[0].byteLength) {
    throw new Error(`${sourceStem} binary length does not match its glTF declaration`);
  }
  appendBinary(baseBinary);

  const output = structuredClone(sourceGltf);
  output.buffers = [{byteLength: 0}];
  output.animations = [];
  const nodeByName = new Map(
    output.nodes.flatMap((node, index) => (node.name ? [[node.name, index]] : [])),
  );

  const originalViews = output.bufferViews ?? [];
  const appendedViews = [];
  const animationViewIndices = new Map();
  const animationAccessorIndices = new Map();
  const copyAnimationView = (viewIndex) => {
    if (animationViewIndices.has(viewIndex)) return animationViewIndices.get(viewIndex);
    const view = animationLibrary.json.bufferViews[viewIndex];
    if (!view || view.buffer !== 0) throw new Error(`Unsupported animation bufferView ${viewIndex}`);
    const start = view.byteOffset ?? 0;
    const data = animationLibrary.binary.subarray(start, start + view.byteLength);
    if (data.length !== view.byteLength) throw new Error(`Truncated animation bufferView ${viewIndex}`);
    const offset = appendBinary(data);
    const newIndex = originalViews.length + appendedViews.length;
    appendedViews.push({...view, buffer: 0, byteOffset: offset});
    animationViewIndices.set(viewIndex, newIndex);
    return newIndex;
  };
  const copyAnimationAccessor = (accessorIndex) => {
    if (animationAccessorIndices.has(accessorIndex)) return animationAccessorIndices.get(accessorIndex);
    const accessor = animationLibrary.json.accessors[accessorIndex];
    if (!accessor) throw new Error(`Missing animation accessor ${accessorIndex}`);
    const copied = {...accessor};
    if (Number.isInteger(accessor.bufferView)) copied.bufferView = copyAnimationView(accessor.bufferView);
    if (accessor.sparse) {
      copied.sparse = {
        ...accessor.sparse,
        indices: {...accessor.sparse.indices, bufferView: copyAnimationView(accessor.sparse.indices.bufferView)},
        values: {...accessor.sparse.values, bufferView: copyAnimationView(accessor.sparse.values.bufferView)},
      };
    }
    const newIndex = output.accessors.length;
    output.accessors.push(copied);
    animationAccessorIndices.set(accessorIndex, newIndex);
    return newIndex;
  };

  const clipNames = new Map([
    ['Idle_Loop', 'Idle'],
    ['Walk_Loop', 'Walk'],
    ['Hit_Chest', 'React'],
  ]);
  const sourceAnimations = new Map(animationLibrary.json.animations.map((clip) => [clip.name, clip]));
  for (const [sourceName, targetName] of clipNames) {
    const clip = sourceAnimations.get(sourceName);
    if (!clip) throw new Error(`Animation library does not contain ${sourceName}`);
    const samplers = [];
    const channels = [];
    for (const channel of clip.channels) {
      const sourceNode = animationLibrary.json.nodes[channel.target.node];
      const targetNodeName = jointNameMap.get(sourceNode?.name);
      const targetNode = targetNodeName ? nodeByName.get(targetNodeName) : undefined;
      if (targetNode === undefined) continue;
      const sampler = clip.samplers[channel.sampler];
      const samplerIndex = samplers.length;
      samplers.push({
        ...sampler,
        input: copyAnimationAccessor(sampler.input),
        output: copyAnimationAccessor(sampler.output),
      });
      channels.push({...channel, sampler: samplerIndex, target: {...channel.target, node: targetNode}});
    }
    if (channels.length < 20) {
      throw new Error(`${sourceName} mapped only ${channels.length} animation tracks to ${sourceStem}`);
    }
    output.animations.push({name: targetName, samplers, channels});
  }
  output.bufferViews = [...originalViews, ...appendedViews];

  for (const image of output.images ?? []) {
    if (!image.uri || image.uri.startsWith('data:')) continue;
    const imageUri = image.uri;
    const sourceImage = await download(imageUri);
    const imageBuffer = optimizeTexture(sourceImage, imageUri);
    const byteOffset = appendBinary(imageBuffer);
    image.bufferView = output.bufferViews.length;
    image.mimeType = 'image/png';
    delete image.uri;
    output.bufferViews.push({
      buffer: 0,
      byteOffset,
      byteLength: imageBuffer.length,
      name: image.name ?? path.basename(imageUri),
    });
  }
  output.buffers[0].byteLength = binaryLength;

  const binChunk = Buffer.concat(binaryParts, binaryLength);
  const jsonChunkRaw = Buffer.from(JSON.stringify(output), 'utf8');
  const jsonChunkLength = align4(jsonChunkRaw.length);
  const jsonChunk = Buffer.concat([jsonChunkRaw, Buffer.alloc(jsonChunkLength - jsonChunkRaw.length, 0x20)]);
  const binChunkLength = align4(binChunk.length);
  const paddedBinary = Buffer.concat([binChunk, Buffer.alloc(binChunkLength - binChunk.length)]);
  const totalLength = 12 + 8 + jsonChunkLength + 8 + binChunkLength;
  const glb = Buffer.alloc(totalLength);
  glb.write('glTF', 0, 'ascii');
  glb.writeUInt32LE(2, 4);
  glb.writeUInt32LE(totalLength, 8);
  glb.writeUInt32LE(jsonChunkLength, 12);
  glb.writeUInt32LE(0x4e4f534a, 16);
  jsonChunk.copy(glb, 20);
  const binaryHeader = 20 + jsonChunkLength;
  glb.writeUInt32LE(binChunkLength, binaryHeader);
  glb.writeUInt32LE(0x004e4942, binaryHeader + 4);
  paddedBinary.copy(glb, binaryHeader + 8);

  const outputPath = path.join(outputDirectory, outputName);
  await writeFile(outputPath, glb);
  console.log(
    `Fetched ${outputName}: ${(glb.length / 1024 / 1024).toFixed(2)} MiB, ` +
      `${output.skins.length} skin, ${output.animations.map((animation) => animation.name).join(', ')} clips.`,
  );
};

const tryPack = async (config, animationLibrary) => {
  const outputPath = path.join(outputDirectory, config.outputName);
  try {
    await access(outputPath);
    if (!force) {
      console.warn(`Keeping existing ${config.outputName}; use --force to replace it.`);
      return false;
    }
  } catch {
    // The optional asset does not exist yet.
  }

  try {
    await packCharacter({...config, animationLibrary});
    return true;
  } catch (error) {
    console.warn(
      `WARNING: ${config.outputName} was not downloaded: ${error instanceof Error ? error.message : String(error)}. ` +
        'Its procedural fallback remains active.',
    );
    return false;
  }
};

const main = async () => {
  await mkdir(outputDirectory, {recursive: true});
  let animationLibrary;
  try {
    animationLibrary = unpackGlb(await download('AnimationLibrary.glb'), 'Quaternius AnimationLibrary.glb');
  } catch (error) {
    console.warn(
      `WARNING: CC0 animation library unavailable: ${error instanceof Error ? error.message : String(error)}. ` +
        'No static T-pose substitutes will be installed.',
    );
    return;
  }

  const results = await Promise.all([
    tryPack({sourceStem: 'Superhero_Female_FullBody', outputName: 'vexa.glb'}, animationLibrary),
    tryPack({sourceStem: 'Superhero_Male_FullBody', outputName: 'warden.glb'}, animationLibrary),
  ]);
  const licenseNames = ['LICENSE-CHARACTERS.txt', 'LICENSE-ANIMATIONS.txt'];
  if (results.some(Boolean)) {
    for (const licenseName of licenseNames) {
      const contents = await download(licenseName);
      const targetName = licenseName.replace('LICENSE-', 'LICENSE-QUATERNIUS-');
      await writeFile(path.join(outputDirectory, targetName), contents);
    }
  }
  if (!results.some(Boolean)) {
    console.warn('No new CC0 GLBs were installed; all unavailable slots continue using procedural fallbacks.');
  }
};

await main();
