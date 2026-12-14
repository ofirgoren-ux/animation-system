# מערכת אנימציות דינמית — גרסה 1

מימוש של האפיון "PRD: מערכת אנימציות דינמית ומשחוק מבוססת ענן".
גרסה זו כוללת את **אפליקציית המשתמש** ואת **ממשק הניהול (CMS)**. המשחוק (חדר הגביעים) והדאשבורד ייכנסו בגרסה הבאה. הנתונים שהם צריכים (`app_users`, `play_events`, `play_count`) כבר נאספים מהיום הראשון.

## מה יש בפנים

```
index.html            אפליקציית המשתמש: כפתור ההפתעה
admin/index.html      ממשק הניהול (CMS)
js/config.js          ← כאן מדביקים את פרטי ה-Supabase
js/renderer.js        מנוע הרינדור: confetti / lottie / emoji
js/queue.js           משיכה אגירתית, טעינה מראש וסנכרון Piggyback
js/app.js, admin.js   הלוגיקה של שני המסכים
supabase/schema.sql   טבלאות, הרשאות (RLS), Storage ופונקציית next_batch
supabase/seed.sql     6 אנימציות פתיחה שעובדות בלי קבצים
samples/              קובץ Lottie לדוגמה לבדיקת ההעלאה
```

## איך זה עובד (מול האפיון)

| סעיף באפיון | המימוש |
|---|---|
| הפרדת מטא-דאטה מקבצים | המטא-דאטה בטבלת `animations` (שדות JSONB ל-`assets` ו-`config`); הקבצים בדלי `animation-assets` ב-Supabase Storage, שמוגש דרך ה-CDN שלהם |
| בחירה לפי משקלים | הפונקציה `next_batch` בוחרת בשרת לפי `weight`, בלי חזרות בתוך אותה קבוצה. נבדק ב-20,000 הגרלות: ההתפלגות זהה למשקלים |
| Sliding Window & Batching | האפליקציה מושכת 6 אנימציות, טוענת מראש רק את 2 הראשונות, ומושכת קבוצה חדשה כשנשארות פחות מ-2. אחרי כל הפעלה השכבה נמחקת מהזיכרון |
| Piggyback Syncing | כל לחיצה נרשמת ב-LocalStorage עם מזהה ייחודי ונשלחת יחד עם הבקשה הבאה. שליחה חוזרת לא יוצרת כפילויות, ואם אין רשת הלוג מחכה לבקשה הבאה |
| מחזור חיים Draft → QA → Published → Archived | נאכף במסד הנתונים עצמו (טריגר). מעבר לא חוקי נחסם גם אם מנסים לעקוף את הממשק. אנימציית Lottie לא תעלה לאוויר בלי קובץ |
| Asset Builder | גרירת קובץ, סליידר משקל שמראה את הסיכוי באחוזים, עורך תצורה ונגן תצוגה מקדימה |
| אבטחה | משתמשי קצה רואים רק אנימציות שבאוויר ולא יכולים לכתוב לשום טבלה. רק מי שרשום בטבלת `admins` יכול לערוך ולהעלות קבצים |

## הקמה (כ-15 דקות)

### 1. Supabase
1. פותחים פרויקט חדש ב-supabase.com.
2. נכנסים ל-**SQL Editor** ← **New query**, מדביקים את כל `supabase/schema.sql` ולוחצים **Run**.
3. מריצים באותה צורה את `supabase/seed.sql`.
4. **Authentication ← Users ← Add user**: יוצרים את משתמש המנהל (אימייל + סיסמה, עם Auto Confirm).
5. חוזרים ל-SQL Editor ומגדירים אותו כמנהל:
   ```sql
   insert into public.admins (user_id)
   select id from auth.users where email = 'האימייל-שלך@gmail.com';
   ```
6. **Project Settings ← API**: מעתיקים את **Project URL** ואת המפתח **anon public**.

### 2. חיבור הקוד
מדביקים את שני הערכים ב-`js/config.js`:
```js
export const SUPABASE_URL = 'https://xxxx.supabase.co';
export const SUPABASE_ANON_KEY = 'eyJhbGciOi...';
```
מפתח ה-anon מיועד לדפדפן ומוגן על ידי ה-RLS, אז אפשר לשמור אותו בריפו. **אל תשימו שם לעולם את מפתח ה-service_role.**

### 3. GitHub Pages
```bash
git init
git add .
git commit -m "Animation system v1"
git branch -M main
git remote add origin https://github.com/ofirgoren-ux/animation-system.git
git push -u origin main
```
ב-GitHub: **Settings ← Pages ← Deploy from a branch ← main / root**.
אחרי דקה-שתיים:
- האפליקציה: `https://ofirgoren-ux.github.io/animation-system/`
- הניהול: `https://ofirgoren-ux.github.io/animation-system/admin/`

> בלי שלב 2 האפליקציה רצה ב**מצב הדגמה** עם 6 האנימציות המקומיות, כדי שאפשר יהיה לראות אותה לפני שמחברים שרת.

## הוספת אנימציה חדשה
1. בממשק הניהול: **+ חדשה**, בוחרים מנוע, נדירות ומשקל.
2. ל-Lottie: גוררים קובץ ‎.json (אפשר לנסות עם `samples/ring-pop.lottie.json`).
3. **הפעל** לתצוגה מקדימה ← **שמירה** ← **שליחה ל-QA** ← **פרסום**.

### תצורה לפי מנוע (שדה config)
- **confetti**: `{"bursts":[{"particleCount":120,"spread":70,"origin":{"y":0.6}}, {"delay":400, ...}]}`. כל אפשרות של canvas-confetti נתמכת, ו-`delay` במילישניות מאפשר רצף של כמה פיצוצים.
- **lottie**: `{"speed":1.2, "maxDuration":8000}`
- **emoji**: `{"emojis":["⭐","✨"],"count":40,"duration":2800}`

## לגרסה הבאה
- **חדר הגביעים**: הישגים מקומיים (למשל "10 הפעלות", "ראית אגדית") ומד נדירות, מתוך הלוג שכבר נשמר במכשיר.
- **דאשבורד אנליטיקה**: `play_count` לכל אנימציה כבר מתעדכן, ו-`play_events` מחזיק את כל ההפעלות עם זמן ומשתמש.
- **פילוח דמוגרפי**: השדות `demographics` ו-`interests` כבר קיימים ב-`app_users`. חסר עדיין מסך שאוסף אותם מהמשתמש.
