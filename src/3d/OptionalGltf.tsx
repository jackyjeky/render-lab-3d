import {Component, Suspense} from 'react';
import type {ErrorInfo, ReactNode} from 'react';
import {useGLTF} from '@react-three/drei';

class ModelLoadBoundary extends Component<
  {fallback: ReactNode; src: string; children: ReactNode},
  {failed: boolean}
> {
  state = {failed: false};

  static getDerivedStateFromError() {
    return {failed: true};
  }

  componentDidCatch(error: Error, _info: ErrorInfo) {
    console.warn(`Optional 3D model "${this.props.src}" failed to load; using the procedural rig.`, error);
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

const LoadedGltf = ({src}: {src: string}) => {
  const {scene} = useGLTF(src);
  return <primitive object={scene.clone()} />;
};

export const OptionalGltf = ({src, fallback}: {src?: string; fallback: ReactNode}) => {
  if (!src) return fallback;

  return (
    <ModelLoadBoundary key={src} src={src} fallback={fallback}>
      <Suspense fallback={fallback}>
        <LoadedGltf src={src} />
      </Suspense>
    </ModelLoadBoundary>
  );
};
