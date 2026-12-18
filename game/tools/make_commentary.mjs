// Generates the cricket commentary clips (audio/commentary/<key>.mp3) from the LINES in js/commentary.js
// with ElevenLabs TTS. Costs 1 credit per character (all lines ≈ 1.1k); existing clips are skipped.
// usage: ELEVENLABS_API_KEY=... node tools/make_commentary.mjs [--only key1,key2] [--force]
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const VOICE = 'onwK4e9ZLuTAKqWW03F9'; // Daniel - Steady Broadcaster (British), ElevenLabs premade voice
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const key = process.env.ELEVENLABS_API_KEY;
if (!key) throw new Error('set ELEVENLABS_API_KEY (never commit it)');
const arg = name => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : null; };
const only = arg('--only')?.split(','), force = process.argv.includes('--force');

// LINES entries look like:  key: 'text',  or  key: "text",
const src = readFileSync(join(root, 'js/commentary.js'), 'utf8');
const lines = [...src.matchAll(/^\s+(\w+): (['"])(.+)\2,$/gm)].map(m => [m[1], m[3].replace(/\\'/g, "'")]);
for (const [id, text] of lines) {
  const out = join(root, 'audio/commentary', id + '.mp3');
  if ((only && !only.includes(id)) || (existsSync(out) && !force)) continue;
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOICE}?output_format=mp3_44100_64`, {
    method: 'POST',
    headers: { 'xi-api-key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text,
      model_id: 'eleven_multilingual_v2',
      voice_settings: { stability: 0.35, similarity_boost: 0.8, style: 0.5, use_speaker_boost: true }, // lively
    }),
  });
  if (!res.ok) throw new Error(`${id}: HTTP ${res.status} ${await res.text()}`);
  writeFileSync(out, Buffer.from(await res.arrayBuffer()));
  console.log('ok', id, text.length, 'chars');
}
