// Backyard cricket commentary: every line names the players. Text always shows as a caption; the voice clip
// (audio/commentary/<key>.mp3, made with HeyGen TTS by tools/make_commentary.mjs) plays when it exists.
import { audio, toast } from './core.js';

export const LINES = {
  start_bat: 'Welcome to the backyard! Chirag is on strike, and Adi has the ball.',
  start_bowl: 'Welcome to the backyard! Chirag has the ball, with twenty to defend.',
  six_chirag: "Chirag goes big! That's out of the backyard. Six!",
  six_adi: 'Adi launches it over the fence! Six!',
  six_siddhu: "Siddhu, what a hit! That's a massive six!",
  four_chirag: 'Cracking shot from Chirag, and that races away for four!',
  four_adi: 'Adi finds the gap, and that is four runs!',
  four_siddhu: 'Lovely timing from Siddhu, four more!',
  runs_chirag: 'Chirag nudges it into the gap and they scamper through.',
  runs_adi: 'Adi works it away for a quick run.',
  runs_siddhu: 'Siddhu pushes it into the gap, they take the run.',
  dot_chirag: 'Good ball. Chirag can do nothing with that one.',
  dot_adi: 'Dot ball. Adi is kept quiet.',
  dot_siddhu: 'Beaten! Siddhu could not lay a bat on it.',
  bowled_adi_chirag: "Bowled him! Adi knocks over Chirag's stumps!",
  bowled_siddhu_chirag: 'Timber! Siddhu cleans up Chirag!',
  bowled_chirag_adi: 'Chirag cleans up Adi! What a delivery!',
  bowled_chirag_siddhu: "Bowled! Chirag rattles Siddhu's stumps!",
  caught_adi_chirag: 'Up in the air, and Adi takes it! Chirag has to go!',
  caught_siddhu_chirag: 'Siddhu holds on! Chirag is caught!',
  caught_siddhu_adi: 'Caught by Siddhu! Adi walks back.',
  caught_adi_siddhu: 'Adi takes the catch! Siddhu is out!',
  end_bat: "That's the innings! Well batted, Chirag.",
  win_bowl: 'Chirag defends it! What a spell of bowling!',
  lose_bowl: 'Adi and Siddhu chase it down! Great batting.',
};

const VOICE = false; // turn on once audio/commentary/*.mp3 exist (tools/make_commentary.mjs needs HyperFrames Pro)
const clips = {};
/** Caption + voice for one line. `extra` is appended to the caption only (e.g. the runs still needed). */
export function say(key, extra = '') {
  const text = LINES[key];
  if (!text) return;
  toast(`🎙️ ${text}${extra}`, 2800);
  if (!VOICE || audio.muted) return;
  const a = (clips[key] ||= new Audio(`audio/commentary/${key}.mp3`));
  a.currentTime = 0;
  a.volume = 1;
  a.play().catch(() => {}); // clip not generated yet, or autoplay blocked: the caption still shows
}

const sfxClips = {};
/** Real (CC0) sound effects from audio/sfx/<name>.mp3. */
export function sound(name, volume = 0.8) {
  if (audio.muted) return;
  const base = (sfxClips[name] ||= new Audio(`audio/sfx/${name}.mp3`));
  const a = base.cloneNode();
  a.volume = volume;
  a.play().catch(() => {});
}
