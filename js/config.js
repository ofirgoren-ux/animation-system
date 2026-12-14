// הגדרות חיבור ל-Supabase.
// מעתיקים מ-Supabase: Project Settings -> API (Project URL + anon public key).
// כל עוד השדות ריקים, האפליקציה רצה במצב הדגמה מקומי (בלי שרת).
export const SUPABASE_URL = 'https://qerhctcjfuzggiggwrhq.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_FFrfBT16-0qgXnSq_tyBWQ_lJ5VBypO';

export const STORAGE_BUCKET = 'animation-assets';

// כוונון התור בצד הלקוח
export const QUEUE = {
  batchSize: 6,     // כמה אנימציות לבקש בכל משיכה
  preload: 2,       // כמה מהן לטעון מראש לזיכרון
  lowWater: 2,      // כשנשארות פחות מזה בתור — מושכים קבוצה חדשה
};

export const isConfigured = () => Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
