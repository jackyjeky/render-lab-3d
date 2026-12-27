import {useMemo} from 'react';
import {RoundedBox} from '@react-three/drei';
import * as THREE from 'three';

export type SurfacePattern = 'cobblestone' | 'plaster' | 'wood' | 'fabric' | 'skin' | 'metal';

export type SoftMaterialFinish = {
  roughness?: number;
  metalness?: number;
  emissive?: THREE.ColorRepresentation;
  emissiveIntensity?: number;
  surface?: SurfacePattern;
};

const surfaceTextures = new Map<SurfacePattern, {color: THREE.CanvasTexture; roughness: THREE.CanvasTexture}>();

const createSurfaceTextures = (surface: SurfacePattern) => {
  const cached = surfaceTextures.get(surface);
  if (cached) return cached;

  const createCanvas = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    return canvas;
  };
  const colorCanvas = createCanvas();
  const roughnessCanvas = createCanvas();
  const colorContext = colorCanvas.getContext('2d');
  const roughnessContext = roughnessCanvas.getContext('2d');
  if (!colorContext || !roughnessContext) throw new Error(`Could not create ${surface} surface texture`);

  colorContext.fillStyle = '#dedede';
  colorContext.fillRect(0, 0, 256, 256);
  roughnessContext.fillStyle = surface === 'metal' ? '#777777' : '#d0d0d0';
  roughnessContext.fillRect(0, 0, 256, 256);

  const drawStroke = (
    context: CanvasRenderingContext2D,
    color: string,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    width: number,
  ) => {
    context.strokeStyle = color;
    context.lineWidth = width;
    context.beginPath();
    context.moveTo(x1, y1);
    context.lineTo(x2, y2);
    context.stroke();
  };

  if (surface === 'cobblestone') {
    for (let row = 0; row < 8; row += 1) {
      const offset = row % 2 ? -16 : 0;
      for (let column = -1; column < 4; column += 1) {
        const x = column * 82 + offset;
        const y = row * 34;
        const shade = 188 + ((row * 13 + column * 29) % 36);
        colorContext.fillStyle = `rgb(${shade},${shade},${shade})`;
        colorContext.beginPath();
        colorContext.roundRect(x + 2, y + 2, 76, 29, 7);
        colorContext.fill();
        drawStroke(colorContext, 'rgba(42,35,31,0.28)', x + 3, y + 3, x + 77, y + 3, 2);
        roughnessContext.fillStyle = `rgb(${194 + ((row * 7 + column * 17) % 48)},${194 + ((row * 7 + column * 17) % 48)},${194 + ((row * 7 + column * 17) % 48)})`;
        roughnessContext.beginPath();
        roughnessContext.roundRect(x + 2, y + 2, 76, 29, 7);
        roughnessContext.fill();
      }
    }
  } else if (surface === 'wood') {
    for (let row = 0; row < 22; row += 1) {
      const y = row * 13;
      const shade = 180 + ((row * 17) % 48);
      drawStroke(colorContext, `rgba(${shade},${shade},${shade},0.44)`, 0, y, 256, y + (row % 2 ? 2 : -1), 2);
      drawStroke(roughnessContext, `rgba(${135 + ((row * 19) % 70)},${135 + ((row * 19) % 70)},${135 + ((row * 19) % 70)},0.5)`, 0, y + 5, 256, y + 6, 3);
    }
    for (let knot = 0; knot < 5; knot += 1) {
      const x = 18 + ((knot * 59) % 224);
      const y = 20 + ((knot * 43) % 216);
      colorContext.beginPath();
      colorContext.ellipse(x, y, 7, 3, 0, 0, Math.PI * 2);
      colorContext.strokeStyle = 'rgba(55,45,35,0.16)';
      colorContext.stroke();
    }
  } else if (surface === 'fabric') {
    for (let row = 0; row < 32; row += 1) {
      const shade = row % 2 ? 'rgba(245,245,245,0.14)' : 'rgba(35,35,35,0.08)';
      drawStroke(colorContext, shade, 0, row * 8, 256, row * 8, 1);
      drawStroke(colorContext, shade, row * 8, 0, row * 8, 256, 1);
      drawStroke(roughnessContext, 'rgba(160,160,160,0.12)', 0, row * 8 + 3, 256, row * 8 + 3, 2);
    }
  } else if (surface === 'plaster' || surface === 'skin') {
    const count = surface === 'skin' ? 58 : 110;
    for (let index = 0; index < count; index += 1) {
      const x = (index * 73 + index * index * 11) % 256;
      const y = (index * 137 + index * index * 7) % 256;
      const radius = surface === 'skin' ? 1 + (index % 3) : 2 + (index % 5);
      const alpha = surface === 'skin' ? 0.035 : 0.055;
      colorContext.fillStyle = `rgba(${index % 2 ? '255,255,255' : '70,56,43'},${alpha})`;
      colorContext.beginPath();
      colorContext.arc(x, y, radius, 0, Math.PI * 2);
      colorContext.fill();
      roughnessContext.fillStyle = `rgba(${index % 2 ? '255,255,255' : '80,80,80'},0.12)`;
      roughnessContext.beginPath();
      roughnessContext.arc(x, y, radius + 1, 0, Math.PI * 2);
      roughnessContext.fill();
    }
  } else {
    for (let index = 0; index < 20; index += 1) {
      const y = index * 13;
      drawStroke(colorContext, 'rgba(255,245,220,0.13)', 0, y, 256, y, 1);
      drawStroke(roughnessContext, 'rgba(105,105,105,0.12)', 0, y + 4, 256, y + 4, 2);
    }
  }

  const colorTexture = new THREE.CanvasTexture(colorCanvas);
  colorTexture.colorSpace = THREE.SRGBColorSpace;
  colorTexture.wrapS = THREE.RepeatWrapping;
  colorTexture.wrapT = THREE.RepeatWrapping;
  colorTexture.anisotropy = 4;
  const roughnessTexture = new THREE.CanvasTexture(roughnessCanvas);
  roughnessTexture.wrapS = THREE.RepeatWrapping;
  roughnessTexture.wrapT = THREE.RepeatWrapping;
  roughnessTexture.anisotropy = 4;
  const result = {color: colorTexture, roughness: roughnessTexture};
  surfaceTextures.set(surface, result);
  return result;
};

export const useSoftMaterial = (color: THREE.ColorRepresentation, finish: SoftMaterialFinish = {}) => {
  const textures = useMemo(
    () => (finish.surface ? createSurfaceTextures(finish.surface) : undefined),
    [finish.surface],
  );
  return useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color,
        roughness: finish.roughness ?? 0.78,
        metalness: finish.metalness ?? 0.05,
        emissive: finish.emissive,
        emissiveIntensity: finish.emissiveIntensity,
        map: textures?.color,
        roughnessMap: textures?.roughness,
      }),
    [color, finish.roughness, finish.metalness, finish.emissive, finish.emissiveIntensity, textures],
  );
};

export const SoftBox = ({
  args,
  color,
  finish,
  surface,
  position,
  rotation,
}: {
  args: [number, number, number];
  color: THREE.ColorRepresentation;
  finish?: SoftMaterialFinish;
  surface?: SurfacePattern;
  position?: [number, number, number];
  rotation?: [number, number, number];
}) => {
  const material = useSoftMaterial(color, {...finish, surface: surface ?? finish?.surface});
  const radius = Math.min(0.075, Math.min(...args) * 0.18);
  return (
    <group position={position} rotation={rotation}>
      <RoundedBox args={args} radius={radius} smoothness={3} bevelSegments={2} castShadow receiveShadow>
        <primitive object={material} attach="material" />
      </RoundedBox>
    </group>
  );
};

export const SoftMesh = ({
  geometry,
  color,
  finish,
  surface,
  position,
  scale,
  rotation,
}: {
  geometry: 'sphere' | 'cylinder' | 'torus';
  color: THREE.ColorRepresentation;
  finish?: SoftMaterialFinish;
  surface?: SurfacePattern;
  position?: [number, number, number];
  scale?: [number, number, number];
  rotation?: [number, number, number];
}) => {
  const material = useSoftMaterial(color, {...finish, surface: surface ?? finish?.surface});
  return (
    <mesh position={position} scale={scale} rotation={rotation} castShadow receiveShadow>
      {geometry === 'sphere' && <sphereGeometry args={[0.5, 24, 18]} />}
      {geometry === 'cylinder' && <cylinderGeometry args={[0.5, 0.5, 1, 16]} />}
      {geometry === 'torus' && <torusGeometry args={[0.5, 0.12, 12, 24]} />}
      <primitive object={material} attach="material" />
    </mesh>
  );
};
