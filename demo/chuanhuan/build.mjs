import { build } from 'esbuild';
import fs from 'node:fs';

fs.mkdirSync('dist', { recursive: true });

async function webPage(out, template, entry, style) {
  let source = fs.readFileSync('src/' + template, 'utf8');
  let css = fs.readFileSync('src/' + style, 'utf8');
  if (template === 'teacher.html') {
    for (const style of ['flight-science', 'round-robin', 'first-lesson']) {
      css += '\n' + fs.readFileSync('src/' + style + '.css', 'utf8');
    }
  }
  if (template === 'index.html') {
    source = source.replace('<!--STUDENT_ENTRY-->', () => fs.readFileSync('src/entry.html', 'utf8'));
    css += '\n' + fs.readFileSync('src/entry.css', 'utf8');
  }
  if (source.split('/*BUNDLE*/').length !== 2 || !source.includes('/*STYLE*/')) {
    throw Error(template + ' 缺少唯一的程式或樣式插入點');
  }
  const bundle = await build({
    plugins: [{
      name: 'handout-screens',
      setup(b) {
        b.onLoad({ filter: /controls[\\/]frames\.json$/ }, async ({ path }) => {
          const rows = JSON.parse(fs.readFileSync(path, 'utf8'));
          for (const row of rows) row.image = fs.readFileSync('src/controls/' + row.level + '-' + row.frame + '.webp', 'base64');
          return { contents: JSON.stringify(rows), loader: 'json' };
        });
      },
    }],
    entryPoints: ['src/' + entry], bundle: true, minify: true, format: 'iife',
    target: 'es2022', write: false, charset: 'utf8', legalComments: 'none',
  });
  const js = bundle.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
  const html = source.replace('/*STYLE*/', () => css).replace('/*BUNDLE*/', () => js);
  fs.writeFileSync('dist/' + out, html);
  console.log(out, Math.round(Buffer.byteLength(html) / 1024), 'KiB');
  return html;
}

const game = await webPage('game.html', 'index.html', 'main.js', 'game.css');
fs.writeFileSync('dist/solo.html', game.replace('<script>', '<script>window.__SOLO__=1;'));
fs.writeFileSync('dist/campus-student.html', game.replace('<script>', '<script>window.__CAMPUS__=1;'));
for (const page of ['scoreboard', 'teacher', 'campus', 'controls']) {
  await webPage(page + '.html', page + '.html', page + '.js', page + '.css');
}
await build({
  entryPoints: ['src/server.mjs', 'src/campus-hub.mjs'], bundle: true, platform: 'node', format: 'esm', target: 'node20',
  outdir: 'dist', outExtension: { '.js': '.mjs' }, charset: 'utf8',
  banner: { js: "import{createRequire as __cr}from'module';const require=__cr(import.meta.url);" },
  external: ['bufferutil', 'utf-8-validate'],
});
if (process.argv.includes('--release')) {
  fs.mkdirSync('app', { recursive: true });
  fs.copyFileSync('dist/solo.html', 'index.html');
  fs.copyFileSync('dist/teacher.html', 'teacher.html');
  fs.copyFileSync('dist/controls.html', 'controls.html');
  for (const file of ['game.html', 'teacher.html', 'scoreboard.html', 'controls.html', 'server.mjs', 'campus.html', 'campus-student.html', 'campus-hub.mjs']) {
    fs.copyFileSync('dist/' + file, 'app/' + file);
  }
}
