// Generates the cricket commentary clips (audio/commentary/<key>.mp3) from the LINES in js/commentary.js,
// with HeyGen TTS via the media-use skill's heygen-tts.mjs. Needs `npx hyperframes auth login` first.
// usage: node tools/make_commentary.mjs --voice <heygen voice id> [--speed 1.08] [--force]
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const tts = join(homedir(), '.claude/skills/media-use/audio/scripts/heygen-tts.mjs');
const arg = (name, d) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : d; };
const voice = arg('--voice'), speed = arg('--speed', '1.08'), force = process.argv.includes('--force');
if (!voice) throw new Error('pass --voice <id> (list them: node ' + tts + ' --list)');

// LINES entries look like:  key: 'text',  or  key: "text",
const src = readFileSync(join(root, 'js/commentary.js'), 'utf8');
const lines = [...src.matchAll(/^\s+(\w+): (['"])(.+)\2,$/gm)].map(m => [m[1], m[3].replace(/\\'/g, "'")]);
for (const [key, text] of lines) {
  const out = join(root, 'audio/commentary', key + '.mp3');
  if (existsSync(out) && !force) continue;
  execFileSync('node', [tts, '-o', out, '--voice', voice, '--speed', speed, '--', text], { stdio: 'inherit' });
  console.log('ok', key);
}
