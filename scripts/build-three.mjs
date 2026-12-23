// Builds vendor/three.lab.min.js: only the parts of three.js (r158) the game uses, as the same global THREE.
// The full three.min.js is about 650 KB; this is a fraction of that, so the website loads faster.
// usage: npm i --no-save three@0.158.0 esbuild && node scripts/build-three.mjs
// After adding a new THREE.X to the game, add X to USED below and rebuild (npm run check:three lists anything missing).
import { writeFileSync } from 'node:fs';
export const USED = ['ACESFilmicToneMapping', 'AdditiveBlending', 'BackSide', 'Box3', 'BoxGeometry', 'BufferAttribute', 'BufferGeometry', 'CanvasTexture', 'CapsuleGeometry', 'CatmullRomCurve3',
  'CircleGeometry', 'Clock', 'Color', 'ConeGeometry', 'CylinderGeometry', 'DirectionalLight', 'DodecahedronGeometry', 'DoubleSide', 'EquirectangularReflectionMapping', 'ExtrudeGeometry', 'Float32BufferAttribute', 'Fog',
  'Group', 'HemisphereLight', 'IcosahedronGeometry', 'InstancedMesh', 'LatheGeometry', 'Matrix3', 'Matrix4', 'Mesh', 'MeshBasicMaterial', 'MeshPhysicalMaterial', 'MeshStandardMaterial', 'NearestFilter', 'Object3D', 'OctahedronGeometry',
  'PCFSoftShadowMap', 'PMREMGenerator', 'Path', 'PerspectiveCamera', 'PlaneGeometry', 'PointLight', 'Points', 'PointsMaterial', 'Quaternion', 'RepeatWrapping',
  'RingGeometry', 'SRGBColorSpace', 'Scene', 'Shape', 'ShapeGeometry', 'SphereGeometry', 'Sprite', 'SpriteMaterial', 'TorusGeometry', 'TubeGeometry', 'Vector2',
  'Vector3', 'WebGLRenderTarget', 'WebGLRenderer', 'Vector4', 'ShaderChunk', 'ShaderLib', 'ShaderMaterial', 'OrthographicCamera', 'LinearFilter', 'LinearMipmapLinearFilter', 'NormalBlending',
  'MathUtils', 'REVISION'];
if (process.argv[1] && process.argv[1].endsWith('build-three.mjs')) {
  const { build } = await import('esbuild');
  const r = await build({
    stdin: { contents: 'export { ' + USED.join(', ') + " } from 'three';", resolveDir: process.cwd(), loader: 'js' },
    bundle: true, minify: true, format: 'iife', globalName: 'THREE', target: 'es2019', write: false, legalComments: 'none',
  });
  const out = '/* three.js r158 (MIT, see vendor/three.LICENSE), only the parts Deal Estate uses. Built by scripts/build-three.mjs */\n' + r.outputFiles[0].text;
  writeFileSync('vendor/three.lab.min.js', out);
  console.log('vendor/three.lab.min.js: ' + Math.round(out.length / 1024) + ' KB');
}
