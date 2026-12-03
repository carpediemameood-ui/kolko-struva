// Прави версия на страницата за публикуване като Artifact в claude.ai: ../artifact/index.html
// (без <html>/<head>/<body> обвивката, без service worker и manifest – хостингът ги добавя или не ги поддържа).
// Данните (data.js, prices-*, stores-*, history-*, promos.js) се публикуват до нея като отделни файлове.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.join(here, '..', 'web', 'index.html');
const outDir = path.join(here, '..', 'artifact');
let h = fs.readFileSync(src, 'utf8');
h = h.replace(/<!doctype html>\s*/i, '')
  .replace(/<html[^>]*>\s*/i, '').replace(/<\/html>\s*/i, '')
  .replace(/<head>\s*/i, '').replace(/<\/head>\s*/i, '')
  .replace(/<body>\s*/i, '').replace(/<\/body>\s*/i, '')
  .replace(/<meta charset="utf-8">\s*/i, '').replace(/<meta name="viewport"[^>]*>\s*/i, '')
  .replace(/<link rel="manifest"[^>]*>\s*/i, '').replace(/<link rel="icon"[^>]*>\s*/i, '');
// <title> най-отгоре
const t = h.match(/<title>[\s\S]*?<\/title>\s*/i);
if (t) h = t[0] + h.replace(t[0], '');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'index.html'), h);
console.log('Записан artifact/index.html', Math.round(h.length / 1024), 'KB');
