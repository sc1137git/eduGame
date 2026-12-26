import { build } from 'esbuild'; import fs from 'fs';
fs.mkdirSync('dist', { recursive: true });
const r = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', target: 'es2022', write: false, charset: 'utf8', legalComments: 'none' });
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const h = fs.readFileSync('src/index.html', 'utf8').split('/*BUNDLE*/'); const out = h[0] + js + h[1];
fs.writeFileSync('dist/game.html', out); fs.writeFileSync('dist/solo.html', out.replace('<script>', '<script>window.__SOLO__=1;'));
await build({ entryPoints: ['src/server.mjs'], bundle: true, platform: 'node', format: 'esm', target: 'node20', outfile: 'dist/server.mjs', charset: 'utf8', banner: { js: "import{createRequire as __cr}from'module';const require=__cr(import.meta.url);" }, external: ['bufferutil', 'utf-8-validate'] });
console.log('game.html', (out.length / 1024) | 0, 'KB');
