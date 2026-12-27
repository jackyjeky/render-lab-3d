import {OutlinedBox, ToonMesh, useToonMaterial} from './toonMaterials';

export const SkyBridge = ({frame}: {frame: number}) => {
  const stone = useToonMaterial('#c9ad85');
  const cloud = useToonMaterial('#fff5da');
  const gold = useToonMaterial('#d5ae78');
  const cobble = useToonMaterial('#bca27f');
  const paleCobble = useToonMaterial('#d7bd96');

  return (
    <group>
      <mesh position={[0, -2.68, -1.5]} receiveShadow castShadow>
        <boxGeometry args={[15, 0.28, 7]} />
        <primitive object={stone} attach="material" />
      </mesh>
      {Array.from({length: 17}, (_, index) => (
        <mesh
          key={index}
          position={[(index - 8) * 0.55, -2.525 + (index % 3) * 0.008, 0.8 - Math.floor(index / 6) * 0.58]}
          receiveShadow
        >
          <boxGeometry args={[0.48, 0.045, 0.5]} />
          <primitive object={index % 4 === 0 ? paleCobble : cobble} attach="material" />
        </mesh>
      ))}

      {[-1.3, 1.3].map((x) => (
        <group key={x}>
          {Array.from({length: 7}, (_, index) => (
            <OutlinedBox
              key={index}
              args={[0.11, 0.58, 0.13]}
              color="#ac8b70"
              position={[x, -2.14, 0.1 - index * 0.65]}
            />
          ))}
          <mesh position={[x, -1.88, -1.85]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.045, 0.045, 4.2, 6]} />
            <primitive object={gold} attach="material" />
          </mesh>
        </group>
      ))}

      <OutlinedBox args={[1.3, 0.52, 1.1]} color="#ac8b70" position={[0, -2.95, -4.8]} />
      {[-3, -1.3, 1.6, 3.2].map((x, index) => (
        <mesh key={x} position={[x, 1.3 + Math.sin(frame * 0.015 + index) * 0.05, -2.8]} scale={[1.7, 0.75, 0.55]}>
          <sphereGeometry args={[0.5, 8, 6]} />
          <primitive object={cloud} attach="material" />
        </mesh>
      ))}
      <ToonMesh geometry="sphere" color="#f6d98d" position={[-3.7, 3.4, -3]} scale={[0.5, 0.5, 0.3]} />
    </group>
  );
};
