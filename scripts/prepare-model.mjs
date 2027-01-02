// Builds public/model: the background removal model, the clothes model and their WASM runtime, so the
// app serves everything itself and works offline after the first use.
// Models: @imgly/background-removal-data (AGPL-3.0), and U2-Net clothes segmentation by Levin Dabhi (MIT)
// as released by rembg. The second needs Python with `onnx` and `onnxruntime`. Run once: npm run model
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const OUT = 'public/model';
const CHUNK = 4 * 1024 * 1024;
const DATA = process.env.MODEL_DATA_DIR ?? download();

function download() {
  const dir = join(tmpdir(), 'wardrobe-model');
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  execSync('npm pack @imgly/background-removal-data@1.4.5 --silent', { cwd: dir });
  execSync('tar xzf imgly-background-removal-data-1.4.5.tgz', { cwd: dir });
  return join(dir, 'package/dist');
}

const CLOTH = process.env.CLOTH_MODEL ?? downloadCloth();

function downloadCloth() {
  const dir = join(tmpdir(), 'wardrobe-cloth');
  mkdirSync(dir, { recursive: true });
  const [whole, packed] = [join(dir, 'u2net_cloth_seg.onnx'), join(dir, 'cloth.onnx')];
  if (!existsSync(whole)) execSync(`curl -fsSL -o "${whole}" https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2net_cloth_seg.onnx`);
  const sum = createHash('sha256').update(readFileSync(whole)).digest('hex');
  if (sum !== '6d2cbc27bfbdc989e1fd325656d65902ecc6a3ccbe94b2d3655ec114efcb128e') throw new Error(`The clothes model is not the expected file: ${sum}`);
  execSync(`python3 scripts/pack-cloth.py "${whole}" "${packed}"`, { stdio: 'inherit' });
  return packed;
}

const source = JSON.parse(readFileSync(join(DATA, 'resources.json'), 'utf8'));
const model = Buffer.concat(source['/models/small'].chunks.map((c) => readFileSync(join(DATA, c.hash))));
const ort = 'node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded';

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const resources = {};
const add = (key, data, mime) => {
  const chunks = [];
  for (let i = 0; i < data.length; i += CHUNK) {
    const part = data.subarray(i, i + CHUNK);
    const name = createHash('sha256').update(part).digest('hex').slice(0, 20) + '.bin';
    writeFileSync(join(OUT, name), part);
    chunks.push({ name, offsets: [i, i + part.length] });
  }
  resources[key] = { chunks, size: data.length, mime };
};
add('/models/isnet_quint8', model, 'application/octet-stream');
add('/models/cloth', readFileSync(CLOTH), 'application/octet-stream');
add('/onnxruntime-web/ort-wasm-simd-threaded.wasm', readFileSync(`${ort}.wasm`), 'application/wasm');
add('/onnxruntime-web/ort-wasm-simd-threaded.mjs', readFileSync(`${ort}.mjs`), 'text/javascript');
writeFileSync(join(OUT, 'resources.json'), JSON.stringify(resources));
console.log(`${OUT}: ${(Object.values(resources).reduce((n, r) => n + r.size, 0) / 1e6).toFixed(1)} MB`);
