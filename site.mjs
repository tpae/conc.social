// Copies the public files, and only those, into dist/ for static hosting.
import fs from 'node:fs'; const at = p => new URL(p, import.meta.url);
fs.rmSync(at('dist'), { recursive: true, force: true }); fs.mkdirSync(at('dist')); for (const p of ['index.html', 'src', 'vendor', 'art']) fs.cpSync(at(p), at('dist/' + p), { recursive: true });
