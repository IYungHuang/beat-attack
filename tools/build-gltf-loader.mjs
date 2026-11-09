// 打包 three 的 GLTFLoader（＋RoomEnvironment：金屬材質要有東西可反射）成一支 vendor 腳本（vendor/three-gltf.min.js），掛到全域 THREE。
// 和 vendor/three-postprocessing.min.js 同做法：'three' 一律指向頁面上已載入的 window.THREE（不重複打包 three 本體）。
// 用法：node tools/build-gltf-loader.mjs（升級 three 版本後重跑）
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const globalThree = {
  name: 'global-three',
  setup(b) {
    b.onResolve({ filter: /^three$/ }, () => ({ path: 'three', namespace: 'global-three' }));
    b.onLoad({ filter: /.*/, namespace: 'global-three' }, () => ({ contents: 'module.exports = window.THREE;', loader: 'js' }));
  },
};
await build({
  stdin: {
    contents: "import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'; import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'; window.THREE.GLTFLoader = GLTFLoader; window.THREE.RoomEnvironment = RoomEnvironment;",
    resolveDir: root, loader: 'js',
  },
  bundle: true, minify: true, format: 'iife', target: 'es2020', legalComments: 'none',
  outfile: path.join(root, 'vendor/three-gltf.min.js'), plugins: [globalThree],
});
console.log('wrote vendor/three-gltf.min.js');
