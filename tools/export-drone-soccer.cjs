// node tools/export-drone-soccer.cjs [island|stars|desert|taipei|bitan|scenes] > Drone-Soccer.html
// Single-file edition for classes without internet access. No dependencies.
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const read = (file, format = 'utf8') => readFileSync(join(__dirname, '..', 'demo', file), format);

function renderOffline(start = 'island') {
  if (!['island','stars','desert','taipei','bitan','scenes'].includes(start)) throw new Error('Unknown destination');
  const html = read('Drone_Soccer.html')
    .replace('<body data-state="ready">', '<body data-state="ready" data-start="' + start + '">')
    .replace(/src="(island\/[\w./-]+\.webp)"/g,
      (_, file) => 'src="data:image/webp;base64,' + read(file, 'base64') + '"')
    .replace(/    <!-- Google tag \(gtag\.js\) -->[\s\S]*?<!-- End Google tag -->\n/, '')
    .replace(/<link rel="stylesheet" href="(island\/[\w.-]+\.css)(?:\?v=[\w-]+)?">/g,
      (_, file) => '<style>\n' + read(file) + '</style>')
    .replace(/<script src="(island\/[\w./-]+\.js)(?:\?v=[\w-]+)?"><\/script>/g, (_, file) => {
      const license = file.startsWith('island/vendor/three.')
        ? '/*\n' + read('island/vendor/three.LICENSE.txt') + '\n*/\n' : '';
      const source = read(file).replace(/<\/script/gi, '<\\/script');
      return '<script>\n' + license + source + '\n</script>';
    });

  if (/<script\b[^>]*\bsrc=|<link rel="stylesheet"|googletagmanager\.com|<img\b[^>]*\bsrc="(?!data:)/i.test(html)) {
    throw new Error('External script or stylesheet left in the offline export');
  }
  return html;
}

module.exports = renderOffline;
if (require.main === module) process.stdout.write(renderOffline(process.argv[2]));
