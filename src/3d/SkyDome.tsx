import {useMemo} from 'react';
import * as THREE from 'three';

const vertexShader = `
  void main() {
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = `
  uniform vec2 resolution;
  void main() {
    vec3 horizon = vec3(0.78, 0.55, 0.67);
    vec3 paleSky = vec3(0.98, 0.73, 0.64);
    vec3 zenith = vec3(0.35, 0.59, 0.75);
    float screenHeight = gl_FragCoord.y / resolution.y;
    float horizonBlend = smoothstep(0.2, 0.58, screenHeight);
    float zenithBlend = smoothstep(0.55, 0.98, screenHeight);
    vec3 color = mix(horizon, paleSky, horizonBlend);
    color = mix(color, zenith, zenithBlend * 0.82);
    gl_FragColor = vec4(color, 1.0);
  }
`;

export const SkyDome = () => {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader,
        fragmentShader,
        uniforms: {resolution: {value: new THREE.Vector2(1080, 1920)}},
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      }),
    [],
  );

  return (
    <mesh position={[0, 0, 0]} scale={100} renderOrder={-10} frustumCulled={false}>
      <sphereGeometry args={[1, 24, 16]} />
      <primitive object={material} attach="material" />
    </mesh>
  );
};
