const initializedDbs = new WeakSet();
const initializingPromises = new WeakMap();

const CREATE_USERS_TABLE_SQL = `
CREATE TABLE IF NOT EXISTS telegram_users (
  id TEXT PRIMARY KEY,
  telegram_id INTEGER NOT NULL,
  username TEXT DEFAULT '',
  first_name TEXT DEFAULT '',
  last_name TEXT DEFAULT '',
  is_bot INTEGER DEFAULT 0,
  language TEXT DEFAULT 'ckb',
  created_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  updated_at TEXT
)`;

const CREATE_CHATS_TABLE_SQL = `
CREATE TABLE IF NOT EXISTS telegram_chats (
  id TEXT PRIMARY KEY,
  telegram_id INTEGER NOT NULL,
  type TEXT DEFAULT 'unknown',
  title TEXT DEFAULT '',
  username TEXT DEFAULT '',
  language TEXT DEFAULT 'ckb',
  created_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  updated_at TEXT
)`;

async function ensureD1Schema(db) {
  if (!db || typeof db.prepare !== 'function') return;
  if (initializedDbs.has(db)) return;

  let pending = initializingPromises.get(db);
  if (!pending) {
    pending = (async () => {
      if (typeof db.batch === 'function') {
        await db.batch([db.prepare(CREATE_USERS_TABLE_SQL), db.prepare(CREATE_CHATS_TABLE_SQL)]);
      } else {
        await db.prepare(CREATE_USERS_TABLE_SQL).run();
        await db.prepare(CREATE_CHATS_TABLE_SQL).run();
      }
      initializedDbs.add(db);
    })().finally(() => {
      initializingPromises.delete(db);
    });
    initializingPromises.set(db, pending);
  }
  await pending;
}

function normalizeLang(lang) {
  return lang === 'en' ? 'en' : 'ckb';
}

export function createTelegramD1Store(db) {
  if (!db || typeof db.prepare !== 'function') return null;

  return {
    async recordUpdate(update) {
      await ensureD1Schema(db);
      const message = update.message || update.edited_message || update.callback_query?.message;
      const telegramUser =
        update.message?.from ||
        update.edited_message?.from ||
        update.callback_query?.from ||
        update.inline_query?.from;
      const telegramChat = message?.chat;
      const now = new Date().toISOString();
      const statements = [];

      if (telegramUser?.id != null) {
        statements.push(
          db
            .prepare(
              `INSERT INTO telegram_users (
                id, telegram_id, username, first_name, last_name, is_bot, language, created_at, last_seen_at
              ) VALUES (?, ?, ?, ?, ?, ?, 'ckb', ?, ?)
              ON CONFLICT(id) DO UPDATE SET
                telegram_id = excluded.telegram_id,
                username = excluded.username,
                first_name = excluded.first_name,
                last_name = excluded.last_name,
                is_bot = excluded.is_bot,
                last_seen_at = excluded.last_seen_at`
            )
            .bind(
              String(telegramUser.id),
              Number(telegramUser.id),
              String(telegramUser.username || ''),
              String(telegramUser.first_name || ''),
              String(telegramUser.last_name || ''),
              telegramUser.is_bot ? 1 : 0,
              now,
              now
            )
        );
      }

      if (telegramChat?.id != null) {
        statements.push(
          db
            .prepare(
              `INSERT INTO telegram_chats (
                id, telegram_id, type, title, username, language, created_at, last_seen_at
              ) VALUES (?, ?, ?, ?, ?, 'ckb', ?, ?)
              ON CONFLICT(id) DO UPDATE SET
                telegram_id = excluded.telegram_id,
                type = excluded.type,
                title = excluded.title,
                username = excluded.username,
                last_seen_at = excluded.last_seen_at`
            )
            .bind(
              String(telegramChat.id),
              Number(telegramChat.id),
              String(telegramChat.type || 'unknown'),
              String(telegramChat.title || ''),
              String(telegramChat.username || ''),
              now,
              now
            )
        );
      }

      if (statements.length === 0) return;
      if (typeof db.batch === 'function' && statements.length > 1) {
        await db.batch(statements);
      } else {
        await Promise.all(statements.map((stmt) => stmt.run()));
      }
    },

    async setLanguage(userId, chatId, language) {
      await ensureD1Schema(db);
      const safeLang = normalizeLang(language);
      const now = new Date().toISOString();
      const statements = [];

      if (userId != null) {
        statements.push(
          db
            .prepare(
              `INSERT INTO telegram_users (
                id, telegram_id, language, created_at, last_seen_at, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?)
              ON CONFLICT(id) DO UPDATE SET
                language = excluded.language,
                updated_at = excluded.updated_at,
                last_seen_at = excluded.last_seen_at`
            )
            .bind(String(userId), Number(userId), safeLang, now, now, now)
        );
      }

      if (chatId != null) {
        statements.push(
          db
            .prepare(
              `INSERT INTO telegram_chats (
                id, telegram_id, language, created_at, last_seen_at, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?)
              ON CONFLICT(id) DO UPDATE SET
                language = excluded.language,
                updated_at = excluded.updated_at,
                last_seen_at = excluded.last_seen_at`
            )
            .bind(String(chatId), Number(chatId), safeLang, now, now, now)
        );
      }

      if (statements.length === 0) return;
      if (typeof db.batch === 'function' && statements.length > 1) {
        await db.batch(statements);
      } else {
        await Promise.all(statements.map((stmt) => stmt.run()));
      }
    },

    async getLanguage(userId, chatId) {
      await ensureD1Schema(db);
      const chat =
        chatId == null
          ? null
          : await db
              .prepare('SELECT type, language FROM telegram_chats WHERE id = ?')
              .bind(String(chatId))
              .first();

      if (chat?.type === 'private' && userId != null) {
        const user = await db
          .prepare('SELECT language FROM telegram_users WHERE id = ?')
          .bind(String(userId))
          .first();
        if (user?.language) return normalizeLang(user.language);
      }

      if (chat?.language) return normalizeLang(chat.language);

      if (userId != null) {
        const user = await db
          .prepare('SELECT language FROM telegram_users WHERE id = ?')
          .bind(String(userId))
          .first();
        if (user?.language) return normalizeLang(user.language);
      }

      return 'ckb';
    },

    async getStats() {
      await ensureD1Schema(db);
      const [usersRow, groupsRow] = await Promise.all([
        db.prepare('SELECT COUNT(*) AS count FROM telegram_users').first(),
        db
          .prepare(
            `SELECT COUNT(*) AS count FROM telegram_chats WHERE type IN ('group', 'supergroup') OR (type = 'unknown' AND telegram_id < 0)`
          )
          .first(),
      ]);
      const groupCount = Number(groupsRow?.count || 0);
      return {
        users: Number(usersRow?.count || 0),
        groups: groupCount,
        chats: groupCount,
      };
    },
  };
}

/**
 * Lightweight in-memory store fallback for local Node/Express development
 * when running outside Cloudflare Workers without a D1 binding.
 */
export function createMemoryTelegramStore() {
  const users = new Map();
  const chats = new Map();

  return {
    async recordUpdate(update) {
      const message = update.message || update.edited_message || update.callback_query?.message;
      const telegramUser =
        update.message?.from ||
        update.edited_message?.from ||
        update.callback_query?.from ||
        update.inline_query?.from;
      const telegramChat = message?.chat;
      const now = new Date().toISOString();

      if (telegramUser?.id != null) {
        const key = String(telegramUser.id);
        const existing = users.get(key) || { language: 'ckb', createdAt: now };
        users.set(key, {
          ...existing,
          telegramId: telegramUser.id,
          username: telegramUser.username || '',
          firstName: telegramUser.first_name || '',
          lastName: telegramUser.last_name || '',
          isBot: Boolean(telegramUser.is_bot),
          lastSeenAt: now,
        });
      }

      if (telegramChat?.id != null) {
        const key = String(telegramChat.id);
        const existing = chats.get(key) || { language: 'ckb', createdAt: now };
        chats.set(key, {
          ...existing,
          telegramId: telegramChat.id,
          type: telegramChat.type || 'unknown',
          title: telegramChat.title || '',
          username: telegramChat.username || '',
          lastSeenAt: now,
        });
      }
    },

    async setLanguage(userId, chatId, language) {
      const safeLang = normalizeLang(language);
      const now = new Date().toISOString();

      if (userId != null) {
        const key = String(userId);
        const existing = users.get(key) || { telegramId: userId, createdAt: now };
        users.set(key, { ...existing, language: safeLang, updatedAt: now, lastSeenAt: now });
      }
      if (chatId != null) {
        const key = String(chatId);
        const existing = chats.get(key) || { telegramId: chatId, createdAt: now };
        chats.set(key, { ...existing, language: safeLang, updatedAt: now, lastSeenAt: now });
      }
    },

    async getLanguage(userId, chatId) {
      const chat = chatId == null ? null : chats.get(String(chatId));
      if (chat?.type === 'private' && userId != null) {
        return normalizeLang(users.get(String(userId))?.language);
      }
      if (chat?.language) return normalizeLang(chat.language);
      if (userId != null) return normalizeLang(users.get(String(userId))?.language);
      return 'ckb';
    },

    async getStats() {
      let groupCount = 0;
      for (const chat of chats.values()) {
        if (
          chat.type === 'group' ||
          chat.type === 'supergroup' ||
          (chat.type === 'unknown' && Number(chat.telegramId) < 0)
        ) {
          groupCount++;
        }
      }
      return { users: users.size, groups: groupCount, chats: groupCount };
    },
  };
}
