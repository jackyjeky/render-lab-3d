import {SoftBox, SoftMesh, useSoftMaterial} from './toonMaterials';

export const SkyBridge = ({frame}: {frame: number}) => {
  const stone = useSoftMaterial('#c9ad85');
  const cloud = useSoftMaterial('#fff5da');
  const gold = useSoftMaterial('#d5ae78');
  const cobble = useSoftMaterial('#bca27f');
  const paleCobble = useSoftMaterial('#d7bd96');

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
          <boxGeometry args={[0.48, 0.07, 0.52]} />
          <primitive object={index % 4 === 0 ? paleCobble : cobble} attach="material" />
        </mesh>
      ))}

      {[-1.3, 1.3].map((x) => (
        <group key={x}>
          {Array.from({length: 7}, (_, index) => (
            <SoftBox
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

      {[-0.9, -2.8].map((z, row) => (
        <group key={z} position={[0, 1.05 - row * 0.15, z]}>
          <mesh rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.018, 0.018, 3.5, 6]} />
            <meshStandardMaterial color="#80604a" roughness={0.78} metalness={0.05} />
          </mesh>
          {Array.from({length: 8}, (_, index) => (
            <mesh
              key={index}
              position={[-1.36 + index * 0.39, -0.15 - Math.sin((index / 7) * Math.PI) * 0.1, 0]}
              rotation={[Math.PI, 0, 0]}
              castShadow
            >
              <coneGeometry args={[0.14, 0.24, 3]} />
              <meshStandardMaterial
                color={['#e87767', '#e8c46c', '#72a99a', '#907aa9'][(index + row) % 4]}
                roughness={0.78}
                metalness={0.05}
              />
            </mesh>
          ))}
          <mesh position={[0, -0.4, 0]} castShadow>
            <sphereGeometry args={[0.16, 12, 10]} />
            <meshStandardMaterial
              color="#ffd77f"
              emissive="#dd8d42"
              emissiveIntensity={0.65}
              roughness={0.78}
            />
          </mesh>
        </group>
      ))}

      <SoftBox args={[1.3, 0.52, 1.1]} color="#ac8b70" position={[0, -2.95, -4.8]} />
      {[-3, -1.3, 1.6, 3.2].map((x, index) => (
        <mesh key={x} position={[x, 1.3 + Math.sin(frame * 0.015 + index) * 0.05, -2.8]} scale={[1.7, 0.75, 0.55]}>
          <sphereGeometry args={[0.5, 8, 6]} />
          <primitive object={cloud} attach="material" />
        </mesh>
      ))}
      <SoftMesh geometry="sphere" color="#f6d98d" position={[-3.7, 3.4, -3]} scale={[0.5, 0.5, 0.3]} />
    </group>
  );
};
