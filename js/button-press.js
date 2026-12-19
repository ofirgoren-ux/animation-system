// הכפתור הראשי: לחיצה שמרגישה אמיתית.
// ברגע שהאצבע נוגעת הכפתור שוקע ומשמיע "טיק" קצר. כל עוד האצבע על המסך הוא נשאר שקוע,
// וכשהיא עוזבת הוא קופץ חזרה עם קפיץ קטן ו"טיק" רך יותר, כמו כפתור מכני.
// הציור מגיע מ-assets/lottie/button.json: פריים 0 מנוחה, 0-5 לחיצה פנימה, 5-18 שחרור.
import { playClick, unlockAudio } from './renderer.js';
import { vibrate } from './stages.js';

const HOLD = 5, END = 18; // סופי הקטעים (הנגן עוצר פריים לפני הסוף, והפריים האחרון בכל קטע זהה למצב)

export function createButtonPress(button, player) {
  let pressed = false;
  let lastPointer = 0;
  let settle = null; // מתמלא כשהשחרור נגמר והכפתור חזר למנוחה
  let settleDone = null;

  const frame = () => player.firstFrame + player.currentFrame;
  const audible = () => !button.classList.contains('scene-hidden');

  player.addEventListener('complete', () => {
    if (!pressed && settleDone) { settleDone(); settle = settleDone = null; }
  });

  function down(fromPointer = true) {
    if (pressed || button.disabled) return;
    pressed = true;
    if (fromPointer) lastPointer = performance.now();
    unlockAudio();
    if (!settle) settle = new Promise((r) => { settleDone = r; });
    const f = frame();
    player.playSegments([f > HOLD && f < END ? f : 0, HOLD], true);
    if (audible()) { playClick('down'); vibrate(10); }
  }

  function up(fromPointer = true) {
    if (!pressed) return;
    pressed = false;
    if (fromPointer) lastPointer = performance.now();
    unlockAudio();
    player.playSegments([Math.min(frame(), HOLD), END], true);
    if (audible()) playClick('up');
  }

  // לחיצה שלא הגיעה מאצבע או מעכבר (למשל קורא מסך): מציגים לחיצה ושחרור מלאים
  function tapIfIdle() {
    if (pressed || performance.now() - lastPointer < 600) return;
    down(false);
    setTimeout(() => up(false), 90);
  }

  // מחכים שהכפתור יחזור למנוחה, כדי שאנימציה שמתחילה מציור הכפתור תתחיל בדיוק ממנו
  function settled() {
    if (!settle) return Promise.resolve();
    return Promise.race([settle, new Promise((r) => setTimeout(r, 500))]);
  }

  button.addEventListener('pointerdown', (e) => { if (e.button === 0 || e.pointerType !== 'mouse') down(); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => button.addEventListener(ev, () => up()));
  button.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) down(); });
  button.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') up(); });
  button.addEventListener('blur', () => up());

  return { down, up, tapIfIdle, settled };
}
