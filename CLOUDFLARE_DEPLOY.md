# ڕێبەری دیپلۆیکردن لەسەر Cloudflare Pages 🚀

ئەم پڕۆژەیە بە تەواوی ئامادەکراوە و گونجێنراوە بۆ **Cloudflare Pages** و **Cloudflare Workers**.

---

## ⚡ خشتەی ڕێکخستنەکانی Cloudflare Pages (Build Settings)

لە کاتی دروستکردنی پڕۆژە نوێیەکە لە داشبۆردی Cloudflare، ئەم زانیارییانە دابنێ:

| خشتە (Field) | بەهاکەی (Value) |
| :--- | :--- |
| **Framework preset** | `Vite` |
| **Build command** | `npm run build` |
| **Build output directory** | `dist` |
| **Root directory** | `/` (یان بە بەتاڵی جێیبهێڵە) |
| **Node.js Version** | `22` (لە فایلی `.nvmrc` دانراوە) |

---

## 📁 فایلە ئامادەکراوەکانی ناو پڕۆژە بۆ Cloudflare:

1. **`public/_redirects`**:
   - دەستەبەری کارکردنی ڕێڕەوی SPA (Single Page Application) دەکات، تا لەسەر هەر پەڕەیەک یان بەستەرێک ڕیفرێش بکرێت تووشی هەڵەی 404 نەبێت (`/* /index.html 200`).
2. **`public/_headers`**:
   - ڕێکخستنی سیستەمی کەشکۆکردن (Caching)ی خێرای CDN و ئاستی پارێزگاری (Security Headers).
3. **`wrangler.toml`**:
   - ڕێکخستنی فەرمیی Cloudflare Wrangler CLI.
4. **`.nvmrc`**:
   - دیاریکردنی وەشانی Node.js 20 بۆ ژینگەی دروستکردنی Cloudflare.

---

## 🛠️ شێوازەکانی دیپلۆیکردن (هەڵبژاردنی یەکێک لەم ڕێگایانە):

### ڕێگای یەکەم: لە ڕێگەی GitHub / GitLab (باشترین و خودکارترین ڕێگا)
1. پڕۆژەکەت پاڵپێوە بنێ (Push) بۆ سەر ئەکاونتی GitHub یان GitLab.
2. بچۆ ناو کۆنتڕۆڵ پانێڵی **[Cloudflare Dashboard](https://dash.cloudflare.com/)**.
3. لە بەشی چەپ بڕۆ بۆ **Workers & Pages** -> کرتە لە **Create application** بکە.
4. بەشی **Pages** هەڵبژێرە و پەیوەندی بە **Connect to Git** بکە.
5. ریپۆزیتۆری پڕۆژەکەت هەڵبژێرە.
6. لە بەشی Build Settings:
   - Framework preset: `Vite`
   - Build command: `npm run build`
   - Build output directory: `dist`
7. کرتە لە **Save and Deploy** بکە. پیرۆزە، ماڵپەڕەکەت بە کەمتر لە یەک خولەک لەسەر دۆمەینی بێبەرامبەری `*.pages.dev` چالاک دەبێت!

---

### ڕێگای دووەم: لە ڕێگەی ڕاکێشان و دابەزاندن (Direct Upload)
ئەگەر ناتەوێت گیت بەکاربهێنیت:
1. لە کۆمپیوتەرەکەت فەرمانی `npm run build` لێبدە.
2. فۆڵدەری `dist` بە تەواوی ئامادە دەبێت.
3. لە داشبۆردی Cloudflare بڕۆ بۆ **Workers & Pages** -> **Create application** -> **Pages** -> **Upload assets**.
4. ناوی پڕۆژەکە بنووسە و تەواوی فۆڵدەری `dist` ڕابکێشە بۆ ناوی (Drag & Drop).
5. کرتە لە **Deploy site** بکە!

---

### ڕێگای سێیەم: لە ڕێگەی Cloudflare Workers (یان Wrangler CLI)
ئەگەر لە کاتی بەستنەوەی گیت، وەک **Workers** دروستت کردووە، ئێستا فایلی `wrangler.toml` بە فەرمی ڕێکخراوە بە:
```toml
name = "kurdistan-map-info"
compatibility_date = "2024-09-23"

[assets]
directory = "./dist"
not_found_handling = "single-page-application"
```
بەهۆی ئەم ڕێکخستنەوە، فەرمانی `wrangler deploy` ڕاستەوخۆ فۆڵدەری `dist` دەخوێنێتەوە و بێ هیچ کێشەیەک دیپلۆی دەبێت!

```bash
npm run build
npx wrangler deploy
```
یان بۆ Cloudflare Pages:
```bash
npx wrangler pages deploy dist --project-name=kurdistan-map-info
```

---

## 🔑 گۆڕاوە ژینگەییەکان (Environment Variables):
١. **بۆ کارکردنی وەرگێڕانی AI لەسەر هۆستی Cloudflare (Workers یان Pages):**
لە داشبۆردی Cloudflare -> بڕۆ بۆ **Settings** -> **Variables and Secrets** و کلیک لە **Add** بکە (جۆرەکەی بکە بە **Secret**):
- ناوی گۆڕاو: `GEMINI_API_KEY`
- بەهاکەی: کلیلی Gemini API ی خۆت
*(تێبینی: هەردوو فایلی `worker.js` و فۆڵدەری `functions/api/*` ئامادەکراون تا ڕاستەوخۆ وەرگێڕان لەسەر Cloudflare کاربکات).*

٢. **بۆ نەخشەی Google Maps (ئیختیاری):**
- ناوی گۆڕاو: `VITE_GOOGLE_MAPS_API_KEY`
- بەهاکەی: کلیلەکەت
*(ئەگەر کلیلیش دانەنێیت، نەخشەی Leaflet بە بێ کێشە کار دەکات).*

٣. **بۆ کارکردنی بۆتی تێلیگرام لەسەر هەمان هۆستی Cloudflare (ئیختیاری):**
- `TELEGRAM_BOT_TOKEN`: ئەو تۆکنەی لە `@BotFather` لە تێلیگرام وەرتگرتووە (وەک **Secret** زیادی بکە).
- `TELEGRAM_WEBHOOK_SECRET`: وشەیەکی نهێنی هەڕەمەکی خۆت داینێ بۆ پاراستنی وێبهووکەکە (وەک **Secret** زیادی بکە).
- `PUBLIC_SITE_URL`: ناونیشانی سەرەکی وێبسایتەکەت (بۆ نموونە `https://kurdistan-map-info.pages.dev`) تا دوگمەی «خوێندنەوەی تەواو» ڕاستەوخۆ وێبسایتەکەت بکاتەوە.
- `OWNER_ID` (یان `Owner_id`): ژمارەی Telegram IDـی خاوەنی بۆت (دەتوانیت لە `@userinfobot` وەریبگریت) تا تەنیا خاوەنی بۆت بتوانێت بەشی ئامار و فەرمانی `/stats` ببینێت و بەکاری بهێنێت.
- `ADMIN_PASSCODE` (ئیختیاری): کۆدێکی نهێنی بۆ ناردنی خۆکاری بابەتە نوێیەکان بۆ بەکارهێنەرانی بۆتی تێلیگرام لە کاتی زیادکردنی بابەتێکی نوێدا (ئەگەر داینەنێیت، لە یەکەم جاردا لە ناو وێبسایتەکە کۆدێک دیاری دەکەیت و بە شێوەی هاشکراو لە D1 پاشەکەوت دەکرێت).

**Web App و بنکەی زانیاریی Cloudflare D1 بۆ بۆت:**
- دوگمەی Web App تەنها لە گفتوگۆی تایبەتی و بە ناونیشانی HTTPS دەردەکەوێت. دۆمەینی `PUBLIC_SITE_URL` لە `@BotFather` بە فەرمانی `/setdomain` تۆمار بکە.
- بۆ پاشەکەوتکردنی بەکارهێنەر، گفتوگۆ و هەڵبژاردنی زمان و ئاماری `/stats`، لە داشبۆردی Cloudflare بڕۆ بۆ **Storage & Databases -> D1 SQL Database** و بنکەیەکی نوێ دروست بکە، پاشان لە Worker -> **Settings -> Bindings -> Add binding -> D1 database** بیبەستەرەوە بە ناوی **`DB`**.
- خشتەکانی `telegram_users` و `telegram_chats` خۆکارانە لە یەکەم کارلێکی بۆتدا دروست دەبن (یان دەتوانیت ناوەڕۆکی `d1-schema.sql` لە D1 Console جێبەجێ بکەیت).

دوای دیپلۆیکردن و دانانی گۆڕاوەکان، تەنها یەک جار ئەم داواکارییە بنێرە بۆ بەستنەوەی بۆتەکە بە ماڵپەڕەکەتەوە:
```bash
curl -X POST "https://YOUR_DOMAIN/api/telegram/setup" \
  -H "Authorization: Bearer YOUR_TELEGRAM_WEBHOOK_SECRET"
```

هەروەها APIـی گەڕانی گشتی لەسەر هەمان ماڵپەڕ ئامادەیە:
- گەڕان: `GET https://YOUR_DOMAIN/api/bot/search?q=بابان`
- هێنانی بابەت بە ID: `GET https://YOUR_DOMAIN/api/bot/topic?id=120`
