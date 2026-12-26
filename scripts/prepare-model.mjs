// Builds public/model: the background removal model and its WASM runtime, so the
// app serves everything itself and works offline after the first use.
// Model: @imgly/background-removal-data (AGPL-3.0). Run once: npm run model
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
add('/onnxruntime-web/ort-wasm-simd-threaded.wasm', readFileSync(`${ort}.wasm`), 'application/wasm');
add('/onnxruntime-web/ort-wasm-simd-threaded.mjs', readFileSync(`${ort}.mjs`), 'text/javascript');
writeFileSync(join(OUT, 'resources.json'), JSON.stringify(resources));
console.log(`${OUT}: ${(Object.values(resources).reduce((n, r) => n + r.size, 0) / 1e6).toFixed(1)} MB`);
