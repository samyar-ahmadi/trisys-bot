<p align="center">
  <img src="docs/mark.svg" width="96" height="96" alt="Trisys Bot">
</p>

<h1 align="center">Trisys Bot</h1>

<p align="center">A multi-platform bot for Telegram, Bale, WhatsApp and Instagram: keyboard layout fixer, date converter, reminders, personal notes, crypto and currency rates, and an admin panel. A <a href="https://samyarahmadi.ir/#trisys">Trisys</a> product, by <a href="https://github.com/samyar-ahmadi">Samyar Ahmadi</a>.</p>
<p align="center" dir="rtl">بات چندمنظوره برای تلگرام، بله، واتس‌اپ و اینستاگرام: اصلاح کیبورد، تبدیل تاریخ، یادآور، یادداشت شخصی، قیمت ارز و رمزارز و پنل ادمین. «بات تری‌سیس (تلگرام)» محصولی از خانواده‌ی <a href="https://samyarahmadi.ir/#trisys">تری‌سیس</a>، ساخته‌ی <a href="https://github.com/samyar-ahmadi">سامیار احمدی</a>.</p>

<p align="center"><a href="#english">English</a> · <a href="#فارسی">فارسی</a> · <code>v0.2.0</code></p>

---

## English

### What it does

One shared core and four messengers: Telegram, Bale, WhatsApp and Instagram. Every feature and menu is written once; each platform only translates its own messages in and out. You can turn on several platforms at the same time.

- **Button menu** — `/start` or `/menu` opens the main menu.
- **Keyboard fixer** — turns text typed with the wrong keyboard layout back into the right language, for example `sghl` becomes «سلام». It uses the same module as Trisys Keyboard Fixer for Chrome and detects the direction automatically.
- **Date converter** — Jalali, Gregorian and Hijri dates, with the weekday name.
- **Reminders** — one-time or repeating (daily, weekly, monthly). A scheduler checks every 10 seconds and sends due reminders through the platform the user is on.
- **Personal notes** — save, list with pagination, search and delete. Each user only sees their own notes.
- **Crypto and currency rates** — live prices for Bitcoin, Ethereum, Tether and Toncoin from CoinGecko, and exchange rates for USD against EUR, GBP, TRY, AED, JPY and CNY from open.er-api.com. Results are cached for one to ten minutes.
- **Admin panel** — `/stats` shows user counts by platform and `/broadcast` sends a message to users on all platforms with a preview and confirmation.
- **Error handling and rate limiting** — every error is logged and the user gets a short message. Each user can send at most 5 requests per second; admins have no limit.

### Platforms

| Platform | Connection | Buttons | Requirement |
| --- | --- | --- | --- |
| Telegram | Long polling | Inline keyboard | Token from BotFather in Telegram |
| Bale | Long polling on `https://tapi.bale.ai` | Inline keyboard | Token from botfather in Bale |
| WhatsApp | `/whatsapp` webhook (WhatsApp Cloud API) | Reply buttons (up to 3), list (up to 10) | Meta account, WhatsApp Business number, public HTTPS URL |
| Instagram | `/instagram` webhook (Instagram Messaging API) | Quick replies (up to 13) | Instagram professional account, Meta app, public HTTPS URL |

If a menu has more options than a platform's buttons can hold (for example a list of 10 notes on WhatsApp or Instagram), it is sent as a numbered text list and a numeric reply such as «۲» runs the same choice.

Telegram and Bale need no server, domain or HTTPS. WhatsApp and Instagram are webhooks: Meta must be able to reach your HTTPS address. For testing on your computer you can use a tunnel such as cloudflared or ngrok; for permanent use, run the bot on a server with a domain and HTTPS.

### Why

People message from different apps, and each platform has its own API, message format and limits. Trisys Bot keeps the logic in one place so every platform gets the same commands, menus and data, while Telegram and Bale stay usable without any server setup. The Meta webhooks follow the platforms' rules, including the 24-hour messaging window.

### Run it

Requires Node.js 22.13 or newer (for the built-in SQLite module in Node); tested on Node 24.

<pre><code>npm install
cp .env.example .env
npm run typecheck
npm test
npm run build
npm start</code></pre>

Use `npm run dev` for development. Fill in `.env`; at least one platform token is required.

Environment variables:

| Variable | Default | Description |
| --- | --- | --- |
| `BOT_TOKEN` | empty | Telegram bot token |
| `BALE_TOKEN` | empty | Bale bot token |
| `WHATSAPP_TOKEN` | empty | WhatsApp access token |
| `WHATSAPP_PHONE_NUMBER_ID` | empty | WhatsApp phone number ID |
| `WHATSAPP_VERIFY_TOKEN` | empty | WhatsApp webhook verify string |
| `WHATSAPP_APP_SECRET` | empty | App Secret for verifying request signatures |
| `INSTAGRAM_TOKEN` | empty | Instagram access token |
| `INSTAGRAM_ACCOUNT_ID` | empty | Instagram professional account ID |
| `INSTAGRAM_VERIFY_TOKEN` | empty | Instagram webhook verify string |
| `INSTAGRAM_APP_SECRET` | empty | App Secret for verifying request signatures |
| `WEBHOOK_HOST` | `127.0.0.1` | Webhook listen address; use `0.0.0.0` on a server or in Docker |
| `WEBHOOK_PORT` | `8080` | Webhook port |
| `META_GRAPH_VERSION` | `v23.0` | Graph API version |
| `WHATSAPP_API_BASE` | `https://graph.facebook.com/v23.0` | WhatsApp API base URL |
| `INSTAGRAM_API_BASE` | `https://graph.instagram.com/v23.0` | Instagram API base URL |
| `ADMIN_IDS` | empty | Admin IDs, comma-separated |
| `DB_PATH` | `./data/bot.db` | SQLite database path |
| `TZ_OFFSET_MINUTES` | `210` | Time zone offset from UTC for displayed times |
| `RATE_LIMIT_WINDOW_MS` | `1000` | Rate-limit window length |
| `RATE_LIMIT_MAX` | `5` | Maximum requests per window per user |

If the WhatsApp or Instagram variables are incomplete (for example a token without a phone number ID), the app stops at startup with a clear message.

### Set up a bot

**Telegram**

1. Message [@BotFather](https://t.me/BotFather) in Telegram.
2. Send `/newbot`.
3. Choose a display name and a username ending in `bot`.
4. Put the token in `BOT_TOKEN`.

**Bale**

1. Message `botfather` in Bale (search for botfather in Bale).
2. Use the create-bot command and choose a name and username.
3. Put the token in `BALE_TOKEN`. The Bale API base is fixed in the code: `https://tapi.bale.ai`.

The command list is not registered on Bale at startup (if Bale does not support it, the error only goes to the log); the menu and all commands work.

**WhatsApp (WhatsApp Cloud API)**

1. Create an app at [developers.facebook.com](https://developers.facebook.com) and add the **WhatsApp** product.
2. Connect a WhatsApp Business number (a test number works) and put its **Phone number ID** in `WHATSAPP_PHONE_NUMBER_ID`.
3. Put a long-lived access token (System User or test token) in `WHATSAPP_TOKEN`.
4. In App Settings, put the **App Secret** in `WHATSAPP_APP_SECRET`.
5. Choose any string for `WHATSAPP_VERIFY_TOKEN` and enter the same value in the app's Webhook settings.
6. Run the app and set `https://your-domain/whatsapp` as the Callback URL in the Webhook settings, using an HTTPS tunnel or your own domain.
7. Subscribe to the `messages` field in the webhook.
8. For a test number to message other numbers, add the destination numbers in the test number's "To" section (only a few numbers are allowed in test mode).

**Instagram (Instagram Messaging API)**

1. Your Instagram account must be **professional** (Business or Creator).
2. Create a Meta app at [developers.facebook.com](https://developers.facebook.com) and add **Instagram** (either with Instagram Login, or with Facebook Login connected to a Facebook page).
3. Get the messaging permissions (`instagram_business_basic` and `instagram_business_manage_messages` with Instagram Login) and put the token in `INSTAGRAM_TOKEN`.
4. Put the professional Instagram account ID in `INSTAGRAM_ACCOUNT_ID` (with Instagram Login you can also use `me`, but the numeric ID is clearer).
5. Fill in `INSTAGRAM_VERIFY_TOKEN` and `INSTAGRAM_APP_SECRET`.
6. Set `https://your-domain/instagram` as the Callback URL in the webhook and subscribe to the `messages` and `messaging_postbacks` fields.
7. For public use the app must pass App Review. For your own account, the app roles (Admin/Developer/Tester) are enough.

If your Instagram API base differs from the default, set `INSTAGRAM_API_BASE` (default: `https://graph.instagram.com/v23.0`). WhatsApp also has `WHATSAPP_API_BASE` (default: `https://graph.facebook.com/v23.0`). Change the version with `META_GRAPH_VERSION`.

**Admin IDs**

Get the numeric Telegram ID from [@userinfobot](https://t.me/userinfobot) and put it in `ADMIN_IDS`. For Bale use the numeric ID of the same account; for WhatsApp the number without `+` (for example `989120000000`); for Instagram the user ID (IGSID). Separate multiple admins with commas. Admin status is checked against this one list on every platform.

### Use

| Command | What it does |
| --- | --- |
| `/start` | Start and show the menu |
| `/menu` | Main menu |
| `/help` | Help |
| `/keyboard` | Fix text typed with the wrong keyboard layout |
| `/date` | Convert a date; example: `/date 1405/10/03` |
| `/remind` | Create a reminder; example: `/remind فردا 18:00 تماس با علی` |
| `/reminders` | Upcoming reminders and cancelling them |
| `/note` | Save a note; example: `/note ایده‌ی پروژه` |
| `/notes` | List notes |
| `/find` | Search; example: `/find پروژه` |
| `/rates` | Crypto prices and currency rates |
| `/stats` | Bot statistics (admin only) |
| `/broadcast` | Broadcast message (admin only); example: `/broadcast سلام!` |

Reminder examples:

<pre><code>/remind 1405/10/05 09:30 جلسه با تیم
/remind فردا 18:00 تماس با علی
/remind روزانه 08:00 ورزش
/remind ماهانه 1405/11/01 10:00 پرداخت اجاره</code></pre>

Jalali years 1300 to 1600 and Gregorian years 1900 to 2200 are accepted.

Limits on WhatsApp and Instagram:

- **24-hour window** — Meta only allows messages within 24 hours of the user's last message. Reminders on WhatsApp and Instagram arrive only inside that window; messaging outside it needs an approved template, which is not implemented in this version.
- **Buttons are limited** — up to 3 reply buttons or 10 list rows on WhatsApp, and up to 13 quick replies on Instagram. Longer menus fall back to the numbered text list.
- **Long labels are truncated** — button titles on WhatsApp and Instagram are at most 20 characters and longer ones end with «…»; full message text is stored and sent.
- **Commands** — on Telegram and Bale commands appear in the bot command list. On WhatsApp and Instagram you can send `/menu` or `/help` like any other text, or use the buttons.

### Deploy with Docker

The bot works with long polling and webhooks. If WhatsApp or Instagram is enabled, expose port 8080 through an HTTPS reverse proxy such as Caddy or nginx. In `docker-compose.yml`, `WEBHOOK_HOST` is `0.0.0.0` and port 8080 is published.

<pre><code>docker compose up -d --build
docker compose logs -f bot</code></pre>

The SQLite database is kept in the named volume `bot-data` and survives container rebuilds. A v0.1 database is migrated automatically on first start, and Telegram users keep their keys as `telegram:<id>`.

On a server inside Iran, access to `api.telegram.org` or the rates APIs may be limited; in that case use a server outside Iran (Bale is reachable from inside Iran).

### Structure

- `src/core` — shared core: `app.ts` (routing commands, buttons and states), `types.ts` (message contract), `menu.ts` (buttons), `numbered.ts` (numbered lists), `sessions.ts`
- `src/platforms` — one adapter per platform: `telegram.ts` (Telegram and Bale), `whatsapp.ts`, `instagram.ts`, `graph.ts`
- `src/server` — HTTP webhook server with signature verification
- `src/handlers` — logic for each area: commands, keyboard, date, reminders, notes, rates, admin
- `src/db` — database opening, migrations and data layer
- `src/services` — reminder scheduler, rates service and logging
- `src/lib` — date conversion, digits, time, rate limiting and the keyboard module
- `src/index.ts` — starts the enabled platforms, the scheduler and clean shutdown
- `tests` — Vitest tests

### Stack

TypeScript, Node.js, grammY, built-in Node SQLite (`node:sqlite`, no external library), built-in Node HTTP server, Docker, Vitest. Crypto prices come from CoinGecko and fiat rates from open.er-api.com; both are public APIs without a key and results are cached in memory.

### Version

`v0.2.0` · see [CHANGELOG.md](CHANGELOG.md).

---

<div dir="rtl">

## فارسی

### چه کاری می‌کند

یک هسته‌ی مشترک و چهار پیام‌رسان: تلگرام، بله، واتس‌اپ و اینستاگرام. همه‌ی قابلیت‌ها و منوها یک بار نوشته شده‌اند و هر پلتفرم فقط پیام‌های خودش را به آن وصل می‌کند. می‌توانید هم‌زمان چند پلتفرم را روشن کنید.

- **منوی دکمه‌ای** — با `/start` یا `/menu` منو باز می‌شود.
- **اصلاح کیبورد** — متن تایپ‌شده با زبان اشتباه کیبورد را درست می‌کند؛ مثلاً `sghl` به «سلام». از همان ماژول «Trisys Keyboard Fixer for Chrome» استفاده می‌کند و جهت تبدیل خودکار تشخیص داده می‌شود.
- **تبدیل تاریخ** — شمسی، میلادی و قمری، همراه با نام روز هفته.
- **یادآور** — یک‌بار یا تکرارشونده (روزانه، هفتگی، ماهانه). زمان‌بند هر ۱۰ ثانیه یادآورهای سررسیدشده را از طریق پلتفرمی که کاربر در آن است می‌فرستد.
- **یادداشت شخصی** — ذخیره، فهرست با صفحه‌بندی، جست‌وجو و حذف. هر کاربر فقط یادداشت‌های خودش را می‌بیند.
- **قیمت ارز و کریپتو** — قیمت لحظه‌ای بیت‌کوین، اتریوم، تتر و تون‌کوین از CoinGecko و نرخ دلار در برابر یورو، پوند، لیر ترکیه، درهم، ین و یوان از open.er-api.com. نتیجه یک دقیقه تا ده دقیقه کش می‌شود.
- **پنل ادمین** — `/stats` آمار کاربران (به تفکیک پلتفرم) و `/broadcast` پیام همگانی به کاربران همه‌ی پلتفرم‌ها با پیش‌نمایش و تأیید.
- **مدیریت خطا و محدودیت نرخ** — هر خطا ثبت می‌شود و به کاربر پیام کوتاه داده می‌شود. هر کاربر در هر ثانیه حداکثر ۵ درخواست می‌تواند بفرستد؛ ادمین‌ها محدودیتی ندارند.

### پلتفرم‌ها

| پلتفرم | اتصال | دکمه‌ها | پیش‌نیاز |
| --- | --- | --- | --- |
| تلگرام | Long Polling | دکمه‌ی شیشه‌ای (Inline Keyboard) | توکن از BotFather در تلگرام |
| بله | Long Polling روی `https://tapi.bale.ai` | دکمه‌ی شیشه‌ای | توکن از botfather در بله |
| واتس‌اپ | وب‌هوک `/whatsapp` (WhatsApp Cloud API) | دکمه‌ی پاسخ (تا ۳ گزینه)، فهرست (تا ۱۰ گزینه) | حساب Meta، شماره‌ی واتس‌اپ تجاری، آدرس HTTPS عمومی |
| اینستاگرام | وب‌هوک `/instagram` (Instagram Messaging API) | پاسخ سریع (تا ۱۳ گزینه) | حساب حرفه‌ای اینستاگرام، برنامه‌ی Meta، آدرس HTTPS عمومی |

اگر منویی بیش از ظرفیت دکمه‌های پلتفرم گزینه داشته باشد (مثلاً فهرست ۱۰ یادداشت در واتس‌اپ یا اینستاگرام)، به شکل فهرست شماره‌دار متنی فرستاده می‌شود و پاسخ شماره‌ای مثل «۲» همان دکمه را اجرا می‌کند.

تلگرام و بله به سرور، دامنه یا HTTPS نیاز ندارند. واتس‌اپ و اینستاگرام وب‌هوک هستند؛ Meta باید بتواند به آدرس HTTPS شما درخواست بفرستد. برای آزمایش روی کامپیوتر خودتان می‌توانید از یک تونل مثل cloudflared یا ngrok استفاده کنید و برای همیشه، بات را روی یک سرور با دامنه و HTTPS اجرا کنید.

### چرا

کاربران از پیام‌رسان‌های مختلف پیام می‌فرستند و هر پلتفرم API، قالب پیام و محدودیت‌های خودش را دارد. Trisys Bot منطق را یک جا نگه می‌دارد تا همه‌ی پلتفرم‌ها همان دستورها، منوها و داده‌ها را داشته باشند، در حالی که تلگرام و بله بدون هیچ راه‌اندازی سرور کار می‌کنند. وب‌هوک‌های Meta هم قوانین همین پلتفرم‌ها را رعایت می‌کنند، از جمله پنجره‌ی ۲۴ ساعته‌ی پیام‌رسانی.

### اجرا

پیش‌نیاز: Node.js 22.13 یا جدیدتر (برای SQLite داخلی Node). پروژه روی Node 24 تست شده است.

<pre dir="ltr"><code>npm install
cp .env.example .env
npm run typecheck
npm test
npm run build
npm start</code></pre>

برای توسعه <code dir="ltr">npm run dev</code> را اجرا کنید. فایل `.env` را پر کنید؛ حداقل توکن یکی از پلتفرم‌ها لازم است.

متغیرهای محیطی:

| متغیر | پیش‌فرض | توضیح |
| --- | --- | --- |
| `BOT_TOKEN` | خالی | توکن بات تلگرام |
| `BALE_TOKEN` | خالی | توکن بات بله |
| `WHATSAPP_TOKEN` | خالی | توکن دسترسی واتس‌اپ |
| `WHATSAPP_PHONE_NUMBER_ID` | خالی | شناسه‌ی شماره‌ی واتس‌اپ |
| `WHATSAPP_VERIFY_TOKEN` | خالی | رشته‌ی تأیید وب‌هوک واتس‌اپ |
| `WHATSAPP_APP_SECRET` | خالی | App Secret برای بررسی امضای درخواست‌ها |
| `INSTAGRAM_TOKEN` | خالی | توکن دسترسی اینستاگرام |
| `INSTAGRAM_ACCOUNT_ID` | خالی | شناسه‌ی حساب حرفه‌ای اینستاگرام |
| `INSTAGRAM_VERIFY_TOKEN` | خالی | رشته‌ی تأیید وب‌هوک اینستاگرام |
| `INSTAGRAM_APP_SECRET` | خالی | App Secret برای بررسی امضای درخواست‌ها |
| `WEBHOOK_HOST` | `127.0.0.1` | آدرس گوش‌دادن وب‌هوک؛ روی سرور یا داکر `0.0.0.0` |
| `WEBHOOK_PORT` | `8080` | پورت وب‌هوک |
| `META_GRAPH_VERSION` | `v23.0` | نسخه‌ی Graph API |
| `WHATSAPP_API_BASE` | `https://graph.facebook.com/v23.0` | آدرس پایه‌ی API واتس‌اپ |
| `INSTAGRAM_API_BASE` | `https://graph.instagram.com/v23.0` | آدرس پایه‌ی API اینستاگرام |
| `ADMIN_IDS` | خالی | شناسه‌ی ادمین‌ها، با ویرگول |
| `DB_PATH` | `./data/bot.db` | مسیر فایل دیتابیس |
| `TZ_OFFSET_MINUTES` | `210` | اختلاف ساعت با UTC برای نمایش زمان‌ها |
| `RATE_LIMIT_WINDOW_MS` | `1000` | طول بازه‌ی محدودیت نرخ |
| `RATE_LIMIT_MAX` | `5` | بیشینه‌ی درخواست در هر بازه برای هر کاربر |

اگر متغیرهای واتس‌اپ یا اینستاگرام نصفه باشند (مثلاً توکن باشد ولی شماره نباشد)، برنامه هنگام اجرا با پیام روشن خطا می‌دهد.

### ساخت بات

**تلگرام**

1. در تلگرام به [@BotFather](https://t.me/BotFather) پیام بدهید.
2. دستور `/newbot` را بفرستید.
3. نام نمایشی و یک نام کاربری که به `bot` تمام شود انتخاب کنید.
4. توکن را در `BOT_TOKEN` بگذارید.

**بله**

1. در بله به `botfather` پیام بدهید (در بله، منوی جست‌وجو و عبارت botfather).
2. دستور ساخت بات را بزنید و نام و نام کاربری انتخاب کنید.
3. توکن را در `BALE_TOKEN` بگذارید. آدرس API بله در کد ثابت است: `https://tapi.bale.ai`.

فهرست دستورها در بله هنگام اجرا ثبت نمی‌شود (اگر بله پشتیبانی نکند، خطا فقط در لاگ می‌آید)؛ منو و همه‌ی دستورها کار می‌کنند.

**واتس‌اپ (WhatsApp Cloud API)**

1. در [developers.facebook.com](https://developers.facebook.com) یک برنامه بسازید و محصول **WhatsApp** را به آن اضافه کنید.
2. یک شماره‌ی واتس‌اپ تجاری (شماره‌ی آزمایشی هم می‌شود) وصل کنید و **Phone number ID** را در `WHATSAPP_PHONE_NUMBER_ID` بگذارید.
3. یک توکن دسترسی پایدار (System User یا توکن آزمایشی) در `WHATSAPP_TOKEN` بگذارید.
4. در بخش App Settings، **App Secret** را در `WHATSAPP_APP_SECRET` بگذارید.
5. یک رشته‌ی دلخواه در `WHATSAPP_VERIFY_TOKEN` بگذارید و همان را در تنظیم Webhook برنامه وارد کنید.
6. برنامه را اجرا کنید و با یک تونل HTTPS یا دامنه‌ی خودتان آدرس `https://your-domain/whatsapp` را به عنوان Callback URL در Webhook بگذارید.
7. در Webhook، فیلد `messages` را Subscribe کنید.
8. برای اینکه شماره‌ی آزمایشی بتواند به هر شماره‌ای پیام بدهد، شماره‌ی مقصد را در بخش «To» شماره‌ی آزمایشی اضافه کنید (در حالت آزمایشی فقط چند شماره‌ی مجاز).

**اینستاگرام (Instagram Messaging API)**

1. حساب اینستاگرام شما باید **حرفه‌ای** (Business یا Creator) باشد.
2. در [developers.facebook.com](https://developers.facebook.com) برنامه‌ی Meta بسازید و **Instagram** را اضافه کنید (یا با Instagram Login، یا با Facebook Login و اتصال به صفحه‌ی فیسبوک).
3. دسترسی‌های پیام‌رسانی (`instagram_business_basic` و `instagram_business_manage_messages` در Instagram Login) را بگیرید و توکن را در `INSTAGRAM_TOKEN` بگذارید.
4. شناسه‌ی حساب حرفه‌ای اینستاگرام را در `INSTAGRAM_ACCOUNT_ID` بگذارید (با Instagram Login می‌توانید از `me` هم استفاده کنید، ولی شناسه‌ی عددی روشن‌تر است).
5. `INSTAGRAM_VERIFY_TOKEN` و `INSTAGRAM_APP_SECRET` را پر کنید.
6. آدرس `https://your-domain/instagram` را به عنوان Callback URL در Webhook بگذارید و فیلدهای `messages` و `messaging_postbacks` را Subscribe کنید.
7. برای استفاده‌ی عمومی، برنامه باید App Review را رد کند. برای حساب خودتان، نقش‌های برنامه (Admin/Developer/Tester) کافی است.

اگر آدرس API اینستاگرام‌تان با نسخه‌ی پیش‌فرض فرق دارد، `INSTAGRAM_API_BASE` را بگذارید (پیش‌فرض: `https://graph.instagram.com/v23.0`). برای واتس‌اپ هم `WHATSAPP_API_BASE` هست (پیش‌فرض: `https://graph.facebook.com/v23.0`). نسخه با `META_GRAPH_VERSION` عوض می‌شود.

**شناسه‌ی ادمین**

شناسه‌ی عددی تلگرام را از [@userinfobot](https://t.me/userinfobot) بگیرید و در `ADMIN_IDS` بگذارید. برای بله شناسه‌ی عددی همان حساب، برای واتس‌اپ شماره بدون `+` (مثل `989120000000`) و برای اینستاگرام شناسه‌ی کاربری (IGSID). چند ادمین را با ویرگول جدا کنید. ادمین بودن روی همه‌ی پلتفرم‌ها با همین فهرست بررسی می‌شود.

### استفاده

| دستور | کار |
| --- | --- |
| `/start` | شروع و نمایش منو |
| `/menu` | منوی اصلی |
| `/help` | راهنما |
| `/keyboard` | اصلاح متن با کیبورد اشتباه |
| `/date` | تبدیل تاریخ؛ مثال: `/date 1405/10/03` |
| `/remind` | ساخت یادآور؛ مثال: `/remind فردا 18:00 تماس با علی` |
| `/reminders` | یادآورهای پیش‌رو و لغو آن‌ها |
| `/note` | ثبت یادداشت؛ مثال: `/note ایده‌ی پروژه` |
| `/notes` | فهرست یادداشت‌ها |
| `/find` | جست‌وجو؛ مثال: `/find پروژه` |
| `/rates` | قیمت کریپتو و نرخ ارز |
| `/stats` | آمار بات (فقط ادمین) |
| `/broadcast` | پیام همگانی (فقط ادمین)؛ مثال: `/broadcast سلام!` |

نمونه‌های یادآور:

<pre dir="ltr"><code>/remind 1405/10/05 09:30 جلسه با تیم
/remind فردا 18:00 تماس با علی
/remind روزانه 08:00 ورزش
/remind ماهانه 1405/11/01 10:00 پرداخت اجاره</code></pre>

سالِ ۱۳۰۰ تا ۱۶۰۰ شمسی و سالِ ۱۹۰۰ تا ۲۲۰۰ میلادی پذیرفته می‌شود.

محدودیت‌های واتس‌اپ و اینستاگرام:

- **پنجره‌ی ۲۴ ساعته** — Meta فقط تا ۲۴ ساعت بعد از آخرین پیام کاربر اجازه‌ی ارسال پیام می‌دهد. پس یادآور در واتس‌اپ و اینستاگرام فقط وقتی به دست کاربر می‌رسد که در این پنجره باشد. برای پیام بیرون از پنجره به قالب (Template) تأییدشده نیاز است که در این نسخه پیاده نشده.
- **دکمه‌ها محدودند** — حداکثر ۳ دکمه‌ی پاسخ یا ۱۰ ردیف فهرست در واتس‌اپ و ۱۳ پاسخ سریع در اینستاگرام. منوهای بزرگ‌تر به فهرست شماره‌دار متنی برمی‌گردند.
- **متن کوتاه‌تر بریده می‌شود** — عنوان دکمه در واتس‌اپ و اینستاگرام حداکثر ۲۰ کاراکتر است و متن بلندتر با «…» کوتاه می‌شود؛ متن کامل پیام‌ها ذخیره و ارسال می‌شود.
- **دستورها** — در تلگرام و بله دستورها در فهرست بات دیده می‌شوند. در واتس‌اپ و اینستاگرام می‌توانید مثل بقیه‌ی متن‌ها `/menu` یا `/help` را بفرستید، یا از دکمه‌ها استفاده کنید.

### دیپلوی با Docker

بات با Long Polling و وب‌هوک کار می‌کند. اگر واتس‌اپ یا اینستاگرام را روشن کرده‌اید، پورت ۸۰۸۰ را با یک Reverse Proxy دارای HTTPS (مثل Caddy یا nginx) در معرض اینترنت بگذارید. در `docker-compose.yml` مقدار `WEBHOOK_HOST` روی `0.0.0.0` است و پورت ۸۰۸۰ باز شده است.

<pre dir="ltr"><code>docker compose up -d --build
docker compose logs -f bot</code></pre>

دیتابیس در حجم نام‌دار `bot-data` می‌ماند و با ساخت دوباره‌ی کانتینر پاک نمی‌شود. دیتابیس نسخه‌ی ۰.۱ در اولین اجرا خودکار مهاجرت می‌کند و کاربران تلگرام با کلید `telegram:<id>` می‌مانند.

اگر سرور ایران است، ممکن است دسترسی به `api.telegram.org` یا APIهای قیمت محدود باشد؛ در آن صورت از یک سرور خارجی استفاده کنید (بله از داخل ایران در دسترس است).

### ساختار

- <code dir="ltr">src/core</code> — هسته‌ی مشترک: <code dir="ltr">app.ts</code> (مسیریابی دستورها، دکمه‌ها و حالت‌ها)، <code dir="ltr">types.ts</code> (قرارداد پیام‌ها)، <code dir="ltr">menu.ts</code> (دکمه‌ها)، <code dir="ltr">numbered.ts</code> (فهرست شماره‌دار)، <code dir="ltr">sessions.ts</code>
- <code dir="ltr">src/platforms</code> — اتصال هر پلتفرم: <code dir="ltr">telegram.ts</code> (تلگرام و بله)، <code dir="ltr">whatsapp.ts</code>، <code dir="ltr">instagram.ts</code>، <code dir="ltr">graph.ts</code>
- <code dir="ltr">src/server</code> — سرور HTTP وب‌هوک با بررسی امضا
- <code dir="ltr">src/handlers</code> — منطق هر بخش: دستورها، کیبورد، تاریخ، یادآور، یادداشت، قیمت‌ها، ادمین
- <code dir="ltr">src/db</code> — باز کردن دیتابیس، مهاجرت و لایه‌ی داده
- <code dir="ltr">src/services</code> — زمان‌بند یادآورها، سرویس قیمت‌ها و ثبت لاگ
- <code dir="ltr">src/lib</code> — تبدیل تاریخ، ارقام، زمان، محدودیت نرخ و ماژول کیبورد
- <code dir="ltr">src/index.ts</code> — راه‌اندازی پلتفرم‌های فعال، زمان‌بند و خاموشی تمیز
- <code dir="ltr">tests</code> — تست‌های Vitest

### پشته‌ی فنی

TypeScript، Node.js، grammY، SQLite داخلی Node (<code dir="ltr">node:sqlite</code>، بدون کتابخانه‌ی بیرونی)، سرور HTTP داخلی Node، Docker، Vitest. قیمت کریپتو از CoinGecko و نرخ ارز از open.er-api.com گرفته می‌شود؛ هر دو API عمومی بدون کلید هستند و نتیجه در حافظه کش می‌شود.

### نسخه

<code>v0.2.0</code> · تاریخچه در [CHANGELOG.md](CHANGELOG.md).

</div>

---

<p align="center"><a href="https://github.com/samyar-ahmadi"><b>Samyar Ahmadi</b></a> · <a href="https://www.linkedin.com/in/samyar-ahmadi">LinkedIn</a> · <a href="https://samyarahmadi.ir">samyarahmadi.ir</a></p>
