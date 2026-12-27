import {SoftBox, SoftMesh, useSoftMaterial} from './toonMaterials';

const polishedMetal = {roughness: 0.42, metalness: 0.26};
const lanternGlass = {
  roughness: 0.3,
  metalness: 0.08,
  emissive: '#e69a3a',
  emissiveIntensity: 0.24,
};

export const SkyBridge = ({frame}: {frame: number}) => {
  const stone = useSoftMaterial('#c9ad85', {surface: 'cobblestone'});
  const gold = useSoftMaterial('#d5ae78', polishedMetal);
  const cobble = useSoftMaterial('#bca27f', {surface: 'cobblestone'});
  const paleCobble = useSoftMaterial('#d7bd96', {surface: 'cobblestone'});

  return (
    <group>
      <mesh position={[0, -2.68, -19]} receiveShadow castShadow>
        <boxGeometry args={[120, 0.28, 100]} />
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
            <meshStandardMaterial color="#80604a" roughness={0.58} metalness={0.14} />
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
          {[-0.82, 0.82].map((x) => (
            <group key={x} position={[x, -0.4, 0]}>
              <mesh position={[0, 0.13, 0]}>
                <cylinderGeometry args={[0.014, 0.014, 0.25, 6]} />
                <meshStandardMaterial color="#80604a" roughness={0.58} metalness={0.14} />
              </mesh>
              <SoftBox
                args={[0.19, 0.23, 0.18]}
                color="#ffd77f"
                finish={lanternGlass}
                position={[0, -0.04, 0]}
              />
              <SoftBox args={[0.23, 0.035, 0.22]} color="#80604a" position={[0, 0.09, 0]} />
              <SoftBox args={[0.23, 0.035, 0.22]} color="#80604a" position={[0, -0.17, 0]} />
            </group>
          ))}
        </group>
      ))}

      {[-1, 1].map((side) => (
        <group key={`bridge-lantern-${side}`} position={[side * 3.25, 1.25, 1.3]} scale={0.72}>
          <mesh castShadow>
            <cylinderGeometry args={[0.035, 0.035, 0.66, 8]} />
            <meshStandardMaterial color="#80604a" roughness={0.58} metalness={0.14} />
          </mesh>
          <mesh position={[0, -0.48, 0]} castShadow>
            <boxGeometry args={[0.34, 0.46, 0.34]} />
            <meshStandardMaterial
              color="#ffd77f"
              emissive="#dd8d42"
              emissiveIntensity={0.5}
              roughness={lanternGlass.roughness}
              metalness={lanternGlass.metalness}
            />
          </mesh>
          <mesh position={[0, -0.21, 0]}>
            <torusGeometry args={[0.21, 0.035, 8, 16]} />
            <primitive object={gold} attach="material" />
          </mesh>
        </group>
      ))}

      <mesh position={[0, -2.68, -7.15]} receiveShadow castShadow>
        <boxGeometry args={[13, 0.28, 5]} />
        <primitive object={stone} attach="material" />
      </mesh>
      {[-3.8, 0, 3.8].map((x, index) => (
        <group key={`far-isle-building-${x}`} position={[x, -1.95, -8.3]} scale={index === 1 ? 0.72 : 0.62}>
          <SoftBox
            args={[1.5, 1.9, 0.9]}
            color={index === 1 ? '#d9bc91' : '#b9c3a2'}
            position={[0, 0, 0]}
            surface="plaster"
          />
          <mesh position={[0, 1.15, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
            <coneGeometry args={[1.08, 0.95, 4]} />
            <meshStandardMaterial color={index === 1 ? '#8a5146' : '#586b63'} roughness={0.72} metalness={0.06} />
          </mesh>
          <SoftBox
            args={[0.15, 0.22, 0.04]}
            color="#ffd77f"
            finish={lanternGlass}
            position={[0, 0.2, 0.48]}
          />
        </group>
      ))}
      {[-1, 1].flatMap((side) =>
        Array.from({length: 5}, (_, row) => {
          const z = -12 - row * 4.8;
          const x = side * (4.2 + (row % 2) * 0.45);
          const height = 1.8 + ((row * 3 + (side + 1)) % 4) * 0.42;
          const wall = ['#d7b38f', '#b8c29b', '#d2a58e', '#c8b28b'][(row + (side > 0 ? 1 : 0)) % 4];
          const roof = ['#81514b', '#566c65', '#65566f', '#816a4f'][(row + 2) % 4];
          return (
            <group key={`horizon-house-${side}-${row}`} position={[x, -2.54, z]} scale={1 - row * 0.075}>
              <SoftBox
                args={[2.15, height, 1.45]}
                color={wall}
                position={[0, height / 2, 0]}
                surface="plaster"
              />
              <mesh position={[0, height + 0.2, 0]} rotation={[0, Math.PI / 4, 0]} castShadow receiveShadow>
                <coneGeometry args={[1.5, 0.9, 4]} />
                <meshStandardMaterial color={roof} roughness={0.76} metalness={0.04} />
              </mesh>
              {[-0.55, 0.55].map((windowX) => (
                <SoftBox
                  key={windowX}
                  args={[0.24, 0.34, 0.05]}
                  color="#ffd487"
                  finish={{
                    roughness: 0.35,
                    emissive: '#d88a3c',
                    emissiveIntensity: 0.25,
                  }}
                  position={[windowX, height * 0.65, 0.74]}
                />
              ))}
            </group>
          );
        }),
      )}
      {[-4.8, 4.8].map((x, index) => (
        <group key={`island-lantern-${x}`} position={[x, -1.54, -7.9]}>
          <mesh position={[0, -0.35, 0]} castShadow>
            <cylinderGeometry args={[0.045, 0.065, 1.3, 8]} />
            <meshStandardMaterial color="#715849" roughness={0.62} metalness={0.12} />
          </mesh>
          <mesh position={[0, 0.38, 0]}>
            <boxGeometry args={[0.27, 0.36, 0.27]} />
            <meshStandardMaterial
              color="#ffd77f"
              emissive="#e69a3a"
              emissiveIntensity={0.42 + Math.sin(frame * 0.04 + index) * 0.035}
              roughness={0.32}
            />
          </mesh>
        </group>
      ))}
      {Array.from({length: 18}, (_, index) => {
        const x = Math.sin(index * 12.9898) * 4.1;
        const y = 0.15 + ((index * 37) % 31) * 0.14 + Math.sin(frame * 0.035 + index) * 0.035;
        const z = -1.2 - ((index * 19) % 23) * 0.38;
        return (
          <mesh key={`dust-${index}`} position={[x, y, z]} scale={0.018 + (index % 3) * 0.009}>
            <sphereGeometry args={[1, 8, 6]} />
            <meshBasicMaterial color={index % 4 === 0 ? '#fff1ca' : '#ffd7a3'} transparent opacity={0.24} />
          </mesh>
        );
      })}
    </group>
  );
};
