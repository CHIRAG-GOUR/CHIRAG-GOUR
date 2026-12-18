// Generates the cricket commentary clips (audio/commentary/<key>.mp3) from the LINES in js/commentary.js,
// with a HeyGen voice through `hyperframes media-use generate --type voice` (works on the free plan, about
// 1 credit per second of speech). Needs `npx hyperframes auth login` first.
// usage: node tools/make_commentary.mjs --voice <heygen voice id> [--force]
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, d) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : d; };
const voice = arg('--voice'), force = process.argv.includes('--force');
if (!voice) throw new Error('pass --voice <heygen voice id>');

// LINES entries look like:  key: 'text',  or  key: "text",
const src = readFileSync(join(root, 'js/commentary.js'), 'utf8');
const lines = [...src.matchAll(/^\s+(\w+): (['"])(.+)\2,$/gm)].map(m => [m[1], m[3].replace(/\\'/g, "'")]);
for (const [key, text] of lines) {
  const out = `audio/commentary/${key}.mp3`;
  if (existsSync(join(root, out)) && !force) continue;
  const args = ['-y', 'hyperframes', 'media-use', 'generate', '--type', 'voice', '--voice', voice,
    '--script', text, '--out', out, '--max-credits', '10'];
  // npx is a .cmd on Windows, so it runs through the shell: quote every argument (the lines contain no ")
  const win = process.platform === 'win32';
  execFileSync('npx', win ? args.map(a => `"${a}"`) : args, { cwd: root, stdio: 'inherit', shell: win });
  console.log('ok', key);
}
