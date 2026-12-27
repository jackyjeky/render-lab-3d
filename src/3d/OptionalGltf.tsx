import {useDelayRender, useVideoConfig, useCurrentFrame} from 'remotion';
import {useEffect, useLayoutEffect, useMemo, useState} from 'react';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import type {GLTF} from 'three/addons/loaders/GLTFLoader.js';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import * as THREE from 'three';
import type {ReactNode} from 'react';

type PreparedModel = {
  root: THREE.Group;
  mixer: THREE.AnimationMixer;
  action: THREE.AnimationAction | null;
};

const gltfCache = new Map<string, Promise<GLTF>>();

const loadGltf = (src: string) => {
  let request = gltfCache.get(src);
  if (!request) {
    request = new GLTFLoader().loadAsync(src);
    gltfCache.set(src, request);
    void request.catch(() => {
      if (gltfCache.get(src) === request) gltfCache.delete(src);
    });
  }
  return request;
};

const prepareModel = (
  scene: THREE.Group,
  animations: THREE.AnimationClip[],
  src: string,
  targetHeight: number,
  upAxis: 'y' | 'z',
  rotationY: number,
): PreparedModel => {
  const model = clone(scene);
  model.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      object.castShadow = true;
      object.receiveShadow = true;
      if (object.name.startsWith('UCX_')) {
        object.visible = false;
        return;
      }
    }
  });

  const oriented = new THREE.Group();
  oriented.rotation.set(upAxis === 'z' ? -Math.PI / 2 : 0, rotationY, 0);
  oriented.add(model);
  oriented.updateMatrixWorld(true);

  const bounds = new THREE.Box3();
  oriented.traverse((object) => {
    if (
      object instanceof THREE.Mesh &&
      object.visible &&
      !object.name.startsWith('UCX_') &&
      !object.name.startsWith('cloth_')
    ) {
      bounds.union(new THREE.Box3().setFromObject(object));
    }
  });
  if (bounds.isEmpty()) bounds.setFromObject(oriented);
  const size = bounds.getSize(new THREE.Vector3());
  if (bounds.isEmpty() || size.y <= 0 || !Number.isFinite(size.y)) {
    throw new Error(`Optional 3D model "${src}" has no measurable height`);
  }

  const scale = targetHeight / size.y;
  const center = bounds.getCenter(new THREE.Vector3());
  const root = new THREE.Group();
  root.scale.setScalar(scale);
  root.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);
  root.add(oriented);

  const mixer = new THREE.AnimationMixer(model);
  return {root, mixer, action: animations.length > 0 ? mixer.clipAction(animations[0]) : null};
};

const LoadedGltf = ({model, position}: {model: PreparedModel; position: [number, number, number]}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();

  useLayoutEffect(() => {
    if (model.action) {
      model.action.reset();
      model.action.play();
    }
  }, [model]);

  useLayoutEffect(() => {
    model.mixer.setTime(frame / fps);
  }, [fps, frame, model]);

  useLayoutEffect(
    () => () => {
      model.mixer.stopAllAction();
      model.mixer.uncacheRoot(model.mixer.getRoot());
    },
    [model],
  );

  return (
    <group position={position}>
      <primitive object={model.root} dispose={null} />
    </group>
  );
};

export const OptionalGltf = ({
  src,
  fallback,
  targetHeight = 3.5,
  upAxis = 'y',
  rotationY = 0,
  position = [0, -2.62, 0],
  animationName,
}: {
  src?: string;
  fallback: ReactNode;
  targetHeight?: number;
  upAxis?: 'y' | 'z';
  rotationY?: number;
  position?: [number, number, number];
  animationName?: 'Idle' | 'Walk' | 'Run' | 'React';
}) => {
  const {delayRender, continueRender} = useDelayRender();
  const [model, setModel] = useState<PreparedModel | null>(null);
  const handle = useMemo(() => (src ? delayRender(`Loading optional model ${src}`) : null), [delayRender, src]);

  useEffect(() => {
    if (!src || handle === null) return;

    let active = true;
    let continued = false;
    const releaseRenderDelay = () => {
      if (continued) return;
      continued = true;
      continueRender(handle);
    };

    void loadGltf(src)
      .then((gltf) => {
        if (!active) return;
        const preferred = (animationName ?? 'Idle').toLowerCase();
        const normalizeName = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, '');
        const clip =
          gltf.animations.find((candidate) => normalizeName(candidate.name) === normalizeName(preferred)) ??
          gltf.animations.find((candidate) => normalizeName(candidate.name).includes(normalizeName(preferred))) ??
          gltf.animations[0];
        const prepared = prepareModel(
          gltf.scene,
          clip ? [clip] : [],
          src,
          targetHeight,
          upAxis,
          rotationY,
        );
        setModel(prepared);
      })
      .catch((error: unknown) => {
        if (!active) return;
        const message = error instanceof Error ? error.message : String(error);
        if (!/\b404\b|Not Found/i.test(message)) {
          console.warn(`Optional 3D model "${src}" failed to load; using the procedural rig.`, error);
        }
      })
      .finally(releaseRenderDelay);

    return () => {
      active = false;
      releaseRenderDelay();
    };
  }, [animationName, continueRender, handle, rotationY, src, targetHeight, upAxis]);

  if (!src || !model) return fallback;
  return <LoadedGltf model={model} position={position} />;
};
