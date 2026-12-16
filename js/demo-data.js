// מצב הדגמה: אותן אנימציות כמו ב-seed.sql, עם בחירה משוקללת מקומית.
// פעיל רק כשאין חיבור ל-Supabase ב-config.js.
export const DEMO_LIST = [
  { id: 'd1', tags: ['חגיגה'], name: 'פרץ קונפטי קלאסי', rarity_tier: 'common', weight: 80, engine_type: 'confetti',
    config: { bursts: [{ particleCount: 120, spread: 70, origin: { y: 0.65 } }] } },
  { id: 'd2', tags: ['חגיגה'], name: 'תותחי צד', rarity_tier: 'common', weight: 60, engine_type: 'confetti',
    config: { bursts: [
      { particleCount: 70, angle: 60, spread: 55, origin: { x: 0, y: 0.7 } },
      { particleCount: 70, angle: 120, spread: 55, origin: { x: 1, y: 0.7 } }] } },
  { id: 'd3', tags: ['אהבה'], name: 'גשם לבבות', rarity_tier: 'rare', weight: 30, engine_type: 'emoji',
    config: { emojis: ['❤️', '💜', '💙'], count: 36, duration: 2600 } },
  { id: 'd4', tags: ['חגיגה', 'לילה'], name: 'זיקוקים', rarity_tier: 'rare', weight: 25, engine_type: 'confetti',
    config: { bursts: [
      { particleCount: 90, spread: 360, startVelocity: 32, ticks: 70, origin: { x: 0.25, y: 0.35 } },
      { delay: 350, particleCount: 90, spread: 360, startVelocity: 32, ticks: 70, origin: { x: 0.75, y: 0.3 } },
      { delay: 700, particleCount: 120, spread: 360, startVelocity: 38, ticks: 80, origin: { x: 0.5, y: 0.25 } }] } },
  { id: 'd5', tags: ['קסם'], name: 'גשם כוכבים', rarity_tier: 'epic', weight: 12, engine_type: 'emoji',
    config: { emojis: ['⭐', '✨', '🌟'], count: 48, duration: 3000 } },
  { id: 'd6', tags: ['זהב', 'נדיר'], name: 'מטר זהב', rarity_tier: 'legendary', weight: 4, engine_type: 'confetti',
    config: { bursts: [
      { particleCount: 200, spread: 120, startVelocity: 45, colors: ['#FFD166', '#FFB703', '#FFF3B0'], scalar: 1.2, origin: { y: 0.6 } },
      { delay: 500, particleCount: 150, spread: 160, colors: ['#FFD166', '#FFFFFF'], shapes: ['star'], scalar: 1.4, origin: { y: 0.5 } }] } },
];

import { OBA_LIST } from './oba-data.js';

// אותו אלגוריתם כמו בשרת: מפתח = -ln(1-U)/weight, הקטנים ביותר נבחרים
export function demoBatch(size, exclude = []) {
  return [...DEMO_LIST, ...OBA_LIST]
    .filter((a) => !exclude.includes(a.id))
    .map((a) => ({ a, key: -Math.log(1 - Math.random()) / a.weight }))
    .sort((x, y) => x.key - y.key)
    .slice(0, size)
    .map(({ a }) => ({ ...a, assets: a.assets || {} }));
}
