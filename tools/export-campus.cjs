// node tools/export-campus.cjs > Campus-Delivery.html
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const read = name => readFileSync(join(__dirname, '../demo/campus', name), 'utf8');

const html = read('index.html')
  .replace('<link rel="stylesheet" href="flight.css">', () => '<style>' + read('flight.css') + '</style>')
  .replace(/<script src="([^"]+)"><\/script>/g, (_, path) =>
    '<script>\n' + read(path).replace(/<\/script/gi, '<\\/script') + '\n</script>')
  .replace('</head>', () => '<!--\n' + read('../island/vendor/three.LICENSE.txt') + '-->\n</head>');
if (/<script\b[^>]*\bsrc=|<link rel="stylesheet"/i.test(html)) throw Error('Incomplete export');
process.stdout.write(html);
