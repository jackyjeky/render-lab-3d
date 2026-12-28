import * as THREE from 'three';
import {BokehPass} from 'three/addons/postprocessing/BokehPass.js';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';

const grade = {
  uniforms: {tDiffuse: {value: null}, saturation: {value: 1.1}, contrast: {value: 1.04}, vignette: {value: 0.75}, impactFlash: {value: 0}},
  vertexShader: 'varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float saturation;
    uniform float contrast;
    uniform float vignette;
    uniform float impactFlash;
    varying vec2 vUv;
    void main() {
      vec4 source = texture2D(tDiffuse, vUv);
      float luma = dot(source.rgb, vec3(0.2126, 0.7152, 0.0722));
      vec3 color = mix(vec3(luma), source.rgb, saturation);
      color = (color - 0.5) * contrast + 0.5;
      vec2 q = (vUv - 0.5) * vec2(0.9, 1.0);
      color *= mix(1.0, vignette, smoothstep(0.30, 0.75, length(q)));
      float flashLuma = smoothstep(0.22, 0.78, luma);
      vec3 flashColor = mix(vec3(0.08, 0.06, 0.08), vec3(1.0, 0.72, 0.38), flashLuma);
      color = mix(color, flashColor, clamp(impactFlash, 0.0, 1.0));
      gl_FragColor = vec4(color, source.a);
    }`,
};

export function createPost(renderer, scene, camera) {
  const target = new THREE.WebGLRenderTarget(1080, 1920, {
    type: THREE.HalfFloatType,
    samples: 4,
    depthBuffer: true,
    stencilBuffer: false,
  });
  const composer = new EffectComposer(renderer, target);
  const renderPass = new RenderPass(scene, camera);
  const bokeh = new BokehPass(scene, camera, {
    focus: 18,
    aperture: 0.0008,
    maxblur: 0.004,
    width: 1080,
    height: 1920,
  });
  const bloom = new UnrealBloomPass(new THREE.Vector2(1080, 1920), 0.35, 0.45, 1.25);
  const output = new OutputPass();
  const gradePass = new ShaderPass(grade);
  composer.addPass(renderPass);
  composer.addPass(bokeh);
  composer.addPass(bloom);
  composer.addPass(output);
  composer.addPass(gradePass);

  return {
    composer,
    bokeh,
    bloom,
    grade: gradePass,
    setImpactFlash(active) {
      gradePass.uniforms.impactFlash.value = active ? 1 : 0;
    },
    setPreset(preset, focusDistance) {
      const values = {
        day: {strength: 0.18, radius: 0.35, threshold: 1.4, vignette: 0.9, aperture: 0.0008, maxblur: 0.004},
        sunset: {strength: 0.35, radius: 0.45, threshold: 1.25, vignette: 0.75, aperture: 0.002, maxblur: 0.007},
        night: {strength: 0.55, radius: 0.5, threshold: 1, vignette: 0.65, aperture: 0.004, maxblur: 0.01},
      }[preset];
      bloom.strength = values.strength;
      bloom.radius = values.radius;
      bloom.threshold = values.threshold;
      gradePass.uniforms.vignette.value = values.vignette;
      bokeh.uniforms.focus.value = Math.max(0.01, focusDistance);
      bokeh.uniforms.aperture.value = values.aperture;
      bokeh.uniforms.maxblur.value = values.maxblur;
    },
  };
}
