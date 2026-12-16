// Audio for Japanese text. For now uses the phone's built-in Japanese voice
// (free, works offline on most phones). To use recorded audio later, give an
// item an "audio" file path: speak() plays it instead.

export function canSpeak() {
  return 'speechSynthesis' in window;
}

export function speak(text, audioPath) {
  if (audioPath) { new Audio(audioPath).play().catch(() => {}); return; }
  if (!canSpeak()) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'ja-JP';
  u.rate = 0.85; // a little slower for learners
  const v = speechSynthesis.getVoices().find((x) => x.lang && x.lang.startsWith('ja'));
  if (v) u.voice = v;
  speechSynthesis.speak(u);
}
