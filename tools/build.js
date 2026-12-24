// Đóng gói thành 1 file HTML duy nhất (dist/ghep-manh.html): gửi cho bạn bè, mở bằng trình duyệt là chơi.
//   node tools/build.js
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
let html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
html = html.replace(/<link rel="stylesheet" href="([^"]+)">/g, (_, f) => `<style>\n${fs.readFileSync(path.join(ROOT, f), 'utf8')}\n</style>`);
html = html.replace(/<script src="([^"]+)"><\/script>/g, (_, f) => `<script>\n${fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/<\/script/gi, '<\\/script')}\n</script>`);
fs.mkdirSync(path.join(ROOT, 'dist'), { recursive: true });
const out = path.join(ROOT, 'dist', 'ghep-manh.html');
fs.writeFileSync(out, html);
console.log('OK ->', out, (html.length / 1024).toFixed(0) + ' KB');
