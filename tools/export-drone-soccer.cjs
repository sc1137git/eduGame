// node tools/export-drone-soccer.cjs > Drone-Soccer-Island.html
// Single-file edition for classes without internet access. No dependencies.
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const read = file => readFileSync(join(__dirname, '..', 'demo', file), 'utf8');
const html = read('Drone_Soccer.html')
  .replace(/    <!-- Google tag \(gtag\.js\) -->[\s\S]*?<!-- End Google tag -->\n/, '')
  .replace(/<link rel="stylesheet" href="(island\/[\w.-]+\.css)">/g,
    (_, file) => '<style>\n' + read(file) + '</style>')
  .replace(/<script src="(island\/[\w./-]+\.js)"><\/script>/g, (_, file) => {
    const license = file.startsWith('island/vendor/three.')
      ? '/*\n' + read('island/vendor/three.LICENSE.txt') + '\n*/\n' : '';
    const source = read(file).replace(/<\/script/gi, '<\\/script');
    return '<script>\n' + license + source + '\n</script>';
  });

if (/<script\b[^>]*\bsrc=|<link rel="stylesheet"|googletagmanager\.com/i.test(html)) {
  throw new Error('External script or stylesheet left in the offline export');
}
process.stdout.write(html);
