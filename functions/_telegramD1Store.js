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

const CREATE_BROADCASTED_TOPICS_TABLE_SQL = `
CREATE TABLE IF NOT EXISTS telegram_broadcasted_topics (
  fact_id INTEGER PRIMARY KEY,
  lang TEXT NOT NULL,
  broadcasted_at TEXT NOT NULL,
  sent_users INTEGER DEFAULT 0,
  sent_groups INTEGER DEFAULT 0,
  failed_count INTEGER DEFAULT 0
)`;

const CREATE_ADMIN_AUTH_TABLE_SQL = `
CREATE TABLE IF NOT EXISTS telegram_admin_auth (
  id TEXT PRIMARY KEY,
  passcode_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  claimed_at TEXT NOT NULL
)`;

const CREATE_BOOKMARKS_TABLE_SQL = `
CREATE TABLE IF NOT EXISTS telegram_bookmarks (
  user_id TEXT NOT NULL,
  fact_id INTEGER NOT NULL,
  fact_name TEXT DEFAULT '',
  lang TEXT DEFAULT 'ckb',
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, fact_id)
)`;

async function ensureD1Schema(db) {
  if (!db || typeof db.prepare !== 'function') return;
  if (initializedDbs.has(db)) return;

  let pending = initializingPromises.get(db);
  if (!pending) {
    pending = (async () => {
      if (typeof db.batch === 'function') {
        await db.batch([
          db.prepare(CREATE_USERS_TABLE_SQL),
          db.prepare(CREATE_CHATS_TABLE_SQL),
          db.prepare(CREATE_BROADCASTED_TOPICS_TABLE_SQL),
          db.prepare(CREATE_ADMIN_AUTH_TABLE_SQL),
          db.prepare(CREATE_BOOKMARKS_TABLE_SQL),
        ]);
      } else {
        await db.prepare(CREATE_USERS_TABLE_SQL).run();
        await db.prepare(CREATE_CHATS_TABLE_SQL).run();
        await db.prepare(CREATE_BROADCASTED_TOPICS_TABLE_SQL).run();
        await db.prepare(CREATE_ADMIN_AUTH_TABLE_SQL).run();
        await db.prepare(CREATE_BOOKMARKS_TABLE_SQL).run();
      }
      // Safe idempotent column migrations for pre-existing tables
      for (const alterSql of [
        'ALTER TABLE telegram_users ADD COLUMN is_blocked INTEGER DEFAULT 0',
        'ALTER TABLE telegram_chats ADD COLUMN is_blocked INTEGER DEFAULT 0',
      ]) {
        try {
          await db.prepare(alterSql).run();
        } catch {
          // column already exists
        }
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
                id, telegram_id, username, first_name, last_name, is_bot, language, is_blocked, created_at, last_seen_at
              ) VALUES (?, ?, ?, ?, ?, ?, 'ckb', 0, ?, ?)
              ON CONFLICT(id) DO UPDATE SET
                telegram_id = excluded.telegram_id,
                username = excluded.username,
                first_name = excluded.first_name,
                last_name = excluded.last_name,
                is_bot = excluded.is_bot,
                is_blocked = 0,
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
                id, telegram_id, type, title, username, language, is_blocked, created_at, last_seen_at
              ) VALUES (?, ?, ?, ?, ?, 'ckb', 0, ?, ?)
              ON CONFLICT(id) DO UPDATE SET
                telegram_id = excluded.telegram_id,
                type = excluded.type,
                title = excluded.title,
                username = excluded.username,
                is_blocked = 0,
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
      const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
      const [
        usersRow,
        active7dRow,
        blockedUsersRow,
        langSplitRows,
        groupsRow,
        blockedGroupsRow,
        bookmarksRow,
        broadcastStatsRow,
        lastBroadcastRow,
      ] = await Promise.all([
        db.prepare('SELECT COUNT(*) AS count FROM telegram_users WHERE COALESCE(is_bot, 0) = 0').first(),
        db
          .prepare('SELECT COUNT(*) AS count FROM telegram_users WHERE COALESCE(is_bot, 0) = 0 AND last_seen_at >= ?')
          .bind(sevenDaysAgo)
          .first(),
        db
          .prepare('SELECT COUNT(*) AS count FROM telegram_users WHERE COALESCE(is_bot, 0) = 0 AND COALESCE(is_blocked, 0) = 1')
          .first(),
        db
          .prepare(
            'SELECT language, COUNT(*) AS count FROM telegram_users WHERE COALESCE(is_bot, 0) = 0 GROUP BY language'
          )
          .all(),
        db
          .prepare(
            `SELECT COUNT(*) AS count FROM telegram_chats WHERE (type IN ('group', 'supergroup') OR (type = 'unknown' AND telegram_id < 0)) AND COALESCE(is_blocked, 0) = 0`
          )
          .first(),
        db
          .prepare(
            `SELECT COUNT(*) AS count FROM telegram_chats WHERE (type IN ('group', 'supergroup') OR (type = 'unknown' AND telegram_id < 0)) AND COALESCE(is_blocked, 0) = 1`
          )
          .first(),
        db.prepare('SELECT COUNT(*) AS count FROM telegram_bookmarks').first(),
        db.prepare('SELECT COUNT(*) AS count FROM telegram_broadcasted_topics').first(),
        db
          .prepare(
            'SELECT fact_id, lang, broadcasted_at, sent_users, sent_groups, failed_count FROM telegram_broadcasted_topics ORDER BY broadcasted_at DESC LIMIT 1'
          )
          .first(),
      ]);

      let ckbUsers = 0;
      let enUsers = 0;
      for (const row of langSplitRows?.results || []) {
        if (row?.language === 'en') enUsers += Number(row.count || 0);
        else ckbUsers += Number(row.count || 0);
      }

      const groupCount = Number(groupsRow?.count || 0);
      return {
        users: Number(usersRow?.count || 0),
        activeUsers7d: Number(active7dRow?.count || 0),
        blockedUsers: Number(blockedUsersRow?.count || 0),
        ckbUsers,
        enUsers,
        groups: groupCount,
        chats: groupCount,
        blockedGroups: Number(blockedGroupsRow?.count || 0),
        totalBookmarks: Number(bookmarksRow?.count || 0),
        totalBroadcasts: Number(broadcastStatsRow?.count || 0),
        lastBroadcast: lastBroadcastRow || null,
      };
    },

    async markChatBlocked(chatId) {
      await ensureD1Schema(db);
      if (chatId == null) return false;
      const idStr = String(chatId);
      const now = new Date().toISOString();
      const stmts = [
        db.prepare('UPDATE telegram_users SET is_blocked = 1, updated_at = ? WHERE id = ?').bind(now, idStr),
        db.prepare('UPDATE telegram_chats SET is_blocked = 1, updated_at = ? WHERE id = ?').bind(now, idStr),
      ];
      if (typeof db.batch === 'function') {
        await db.batch(stmts);
      } else {
        await Promise.all(stmts.map((s) => s.run()));
      }
      return true;
    },

    async getBroadcastRecipients() {
      await ensureD1Schema(db);
      const [usersRes, chatsRes] = await Promise.all([
        db
          .prepare(
            'SELECT telegram_id, language FROM telegram_users WHERE COALESCE(is_bot, 0) = 0 AND COALESCE(is_blocked, 0) = 0'
          )
          .all(),
        db
          .prepare(
            `SELECT telegram_id, type, language FROM telegram_chats
             WHERE (type IN ('private', 'group', 'supergroup') OR (type = 'unknown' AND telegram_id < 0))
               AND COALESCE(is_blocked, 0) = 0
               AND telegram_id NOT IN (SELECT telegram_id FROM telegram_users WHERE is_bot = 1 OR COALESCE(is_blocked, 0) = 1)`
          )
          .all(),
      ]);

      const recipientsMap = new Map();

      for (const row of usersRes?.results || []) {
        const chatId = Number(row?.telegram_id);
        if (!Number.isFinite(chatId) || chatId === 0) continue;
        recipientsMap.set(String(chatId), {
          chatId,
          language: normalizeLang(row?.language),
          isGroup: chatId < 0,
        });
      }

      for (const row of chatsRes?.results || []) {
        const chatId = Number(row?.telegram_id);
        if (!Number.isFinite(chatId) || chatId === 0) continue;
        const isGroup =
          row?.type === 'group' || row?.type === 'supergroup' || chatId < 0;
        const key = String(chatId);
        const existing = recipientsMap.get(key);
        if (!existing || isGroup) {
          recipientsMap.set(key, {
            chatId,
            language: existing && !isGroup ? existing.language : normalizeLang(row?.language),
            isGroup,
          });
        }
      }

      return Array.from(recipientsMap.values());
    },

    async hasBroadcastedTopic(factId) {
      await ensureD1Schema(db);
      const row = await db
        .prepare('SELECT fact_id, broadcasted_at, sent_users, sent_groups FROM telegram_broadcasted_topics WHERE fact_id = ?')
        .bind(Number(factId))
        .first();
      return row || null;
    },

    async markTopicBroadcasted(factId, lang, counts = {}) {
      await ensureD1Schema(db);
      const now = new Date().toISOString();
      await db
        .prepare(
          `INSERT INTO telegram_broadcasted_topics (
            fact_id, lang, broadcasted_at, sent_users, sent_groups, failed_count
          ) VALUES (?, ?, ?, ?, ?, ?)
          ON CONFLICT(fact_id) DO UPDATE SET
            lang = excluded.lang,
            broadcasted_at = excluded.broadcasted_at,
            sent_users = excluded.sent_users,
            sent_groups = excluded.sent_groups,
            failed_count = excluded.failed_count`
        )
        .bind(
          Number(factId),
          normalizeLang(lang),
          now,
          Number(counts.sentUsers || 0),
          Number(counts.sentGroups || 0),
          Number(counts.failed || 0)
        )
        .run();
    },

    async getAdminPasscodeRecord() {
      await ensureD1Schema(db);
      const row = await db
        .prepare('SELECT id, passcode_hash, salt, claimed_at FROM telegram_admin_auth WHERE id = ?')
        .bind('primary')
        .first();
      if (!row) return null;
      return {
        passcodeHash: String(row.passcode_hash || ''),
        salt: String(row.salt || ''),
        claimedAt: String(row.claimed_at || ''),
      };
    },

    async claimAdminPasscode(salt, passcodeHash) {
      await ensureD1Schema(db);
      const now = new Date().toISOString();
      await db
        .prepare(
          `INSERT OR IGNORE INTO telegram_admin_auth (id, passcode_hash, salt, claimed_at)
           VALUES ('primary', ?, ?, ?)`
        )
        .bind(String(passcodeHash), String(salt), now)
        .run();
      const stored = await db
        .prepare('SELECT passcode_hash, salt FROM telegram_admin_auth WHERE id = ?')
        .bind('primary')
        .first();
      return Boolean(
        stored &&
          stored.passcode_hash === String(passcodeHash) &&
          stored.salt === String(salt)
      );
    },

    async setAdminPasscode(salt, passcodeHash) {
      await ensureD1Schema(db);
      const now = new Date().toISOString();
      await db
        .prepare(
          `INSERT INTO telegram_admin_auth (id, passcode_hash, salt, claimed_at)
           VALUES ('primary', ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             passcode_hash = excluded.passcode_hash,
             salt = excluded.salt,
             claimed_at = excluded.claimed_at`
        )
        .bind(String(passcodeHash), String(salt), now)
        .run();
      return true;
    },

    async clearAdminPasscode() {
      await ensureD1Schema(db);
      await db.prepare('DELETE FROM telegram_admin_auth WHERE id = ?').bind('primary').run();
      return true;
    },

    async isBookmarked(userId, factId) {
      await ensureD1Schema(db);
      if (userId == null || !Number.isFinite(Number(factId))) return false;
      const row = await db
        .prepare('SELECT 1 AS ok FROM telegram_bookmarks WHERE user_id = ? AND fact_id = ?')
        .bind(String(userId), Number(factId))
        .first();
      return Boolean(row);
    },

    async toggleBookmark(userId, factId, factName = '', lang = 'ckb') {
      await ensureD1Schema(db);
      if (userId == null || !Number.isFinite(Number(factId))) {
        return { saved: false, count: 0 };
      }
      const uid = String(userId);
      const fid = Number(factId);
      const existing = await db
        .prepare('SELECT 1 AS ok FROM telegram_bookmarks WHERE user_id = ? AND fact_id = ?')
        .bind(uid, fid)
        .first();

      let saved = false;
      if (existing) {
        await db
          .prepare('DELETE FROM telegram_bookmarks WHERE user_id = ? AND fact_id = ?')
          .bind(uid, fid)
          .run();
        saved = false;
      } else {
        await db
          .prepare(
            `INSERT INTO telegram_bookmarks (user_id, fact_id, fact_name, lang, created_at)
             VALUES (?, ?, ?, ?, ?)
             ON CONFLICT(user_id, fact_id) DO UPDATE SET
               fact_name = excluded.fact_name,
               lang = excluded.lang,
               created_at = excluded.created_at`
          )
          .bind(uid, fid, String(factName || '').slice(0, 120), normalizeLang(lang), new Date().toISOString())
          .run();
        saved = true;
      }

      const countRow = await db
        .prepare('SELECT COUNT(*) AS count FROM telegram_bookmarks WHERE user_id = ?')
        .bind(uid)
        .first();
      return { saved, count: Number(countRow?.count || 0) };
    },

    async listBookmarks(userId, limit = 30) {
      await ensureD1Schema(db);
      if (userId == null) return [];
      const rows = await db
        .prepare(
          'SELECT fact_id, fact_name, lang, created_at FROM telegram_bookmarks WHERE user_id = ? ORDER BY created_at DESC LIMIT ?'
        )
        .bind(String(userId), Math.max(1, Math.min(50, Number(limit) || 30)))
        .all();
      return (rows?.results || []).map((r) => ({
        factId: Number(r.fact_id),
        factName: String(r.fact_name || ''),
        lang: normalizeLang(r.lang),
        createdAt: String(r.created_at || ''),
      }));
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
  const broadcastedTopics = new Map();
  const bookmarks = new Map();
  let adminAuthRecord = null;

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
          isBlocked: false,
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
          isBlocked: false,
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
      const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
      let groupCount = 0;
      let blockedGroups = 0;
      for (const chat of chats.values()) {
        if (
          chat.type === 'group' ||
          chat.type === 'supergroup' ||
          (chat.type === 'unknown' && Number(chat.telegramId) < 0)
        ) {
          if (chat.isBlocked) blockedGroups++;
          else groupCount++;
        }
      }

      let userCount = 0;
      let activeUsers7d = 0;
      let blockedUsers = 0;
      let ckbUsers = 0;
      let enUsers = 0;
      for (const u of users.values()) {
        if (u.isBot) continue;
        userCount++;
        if (u.isBlocked) blockedUsers++;
        if (u.language === 'en') enUsers++;
        else ckbUsers++;
        if (u.lastSeenAt && Date.parse(u.lastSeenAt) >= sevenDaysAgo) activeUsers7d++;
      }

      let totalBookmarks = 0;
      for (const list of bookmarks.values()) totalBookmarks += list.size;

      let lastBroadcast = null;
      for (const b of broadcastedTopics.values()) {
        if (!lastBroadcast || b.broadcasted_at > lastBroadcast.broadcasted_at) {
          lastBroadcast = b;
        }
      }

      return {
        users: userCount,
        activeUsers7d,
        blockedUsers,
        ckbUsers,
        enUsers,
        groups: groupCount,
        chats: groupCount,
        blockedGroups,
        totalBookmarks,
        totalBroadcasts: broadcastedTopics.size,
        lastBroadcast,
      };
    },

    async markChatBlocked(chatId) {
      if (chatId == null) return false;
      const key = String(chatId);
      const u = users.get(key);
      if (u) users.set(key, { ...u, isBlocked: true });
      const c = chats.get(key);
      if (c) chats.set(key, { ...c, isBlocked: true });
      return true;
    },

    async getBroadcastRecipients() {
      const recipientsMap = new Map();

      for (const user of users.values()) {
        if (user.isBot || user.isBlocked) continue;
        const chatId = Number(user.telegramId);
        if (!Number.isFinite(chatId) || chatId === 0) continue;
        recipientsMap.set(String(chatId), {
          chatId,
          language: normalizeLang(user.language),
          isGroup: chatId < 0,
        });
      }

      for (const chat of chats.values()) {
        if (chat.isBlocked) continue;
        const chatId = Number(chat.telegramId);
        if (!Number.isFinite(chatId) || chatId === 0) continue;
        const u = users.get(String(chatId));
        if (u?.isBot || u?.isBlocked) continue;
        const isGroup =
          chat.type === 'group' || chat.type === 'supergroup' || (chat.type === 'unknown' && chatId < 0);
        if (!isGroup && chat.type !== 'private') continue;
        const key = String(chatId);
        const existing = recipientsMap.get(key);
        if (!existing || isGroup) {
          recipientsMap.set(key, {
            chatId,
            language: existing && !isGroup ? existing.language : normalizeLang(chat.language),
            isGroup,
          });
        }
      }

      return Array.from(recipientsMap.values());
    },

    async hasBroadcastedTopic(factId) {
      return broadcastedTopics.get(Number(factId)) || null;
    },

    async markTopicBroadcasted(factId, lang, counts = {}) {
      const record = {
        fact_id: Number(factId),
        lang: normalizeLang(lang),
        broadcasted_at: new Date().toISOString(),
        sent_users: Number(counts.sentUsers || 0),
        sent_groups: Number(counts.sentGroups || 0),
        failed_count: Number(counts.failed || 0),
      };
      broadcastedTopics.set(Number(factId), record);
    },

    async getAdminPasscodeRecord() {
      return adminAuthRecord;
    },

    async claimAdminPasscode(salt, passcodeHash) {
      if (adminAuthRecord) return false;
      adminAuthRecord = {
        salt: String(salt),
        passcodeHash: String(passcodeHash),
        claimedAt: new Date().toISOString(),
      };
      return true;
    },

    async setAdminPasscode(salt, passcodeHash) {
      adminAuthRecord = {
        salt: String(salt),
        passcodeHash: String(passcodeHash),
        claimedAt: new Date().toISOString(),
      };
      return true;
    },

    async clearAdminPasscode() {
      adminAuthRecord = null;
      return true;
    },

    async isBookmarked(userId, factId) {
      if (userId == null) return false;
      const set = bookmarks.get(String(userId));
      return Boolean(set && set.has(Number(factId)));
    },

    async toggleBookmark(userId, factId, factName = '', lang = 'ckb') {
      if (userId == null || !Number.isFinite(Number(factId))) {
        return { saved: false, count: 0 };
      }
      const uid = String(userId);
      const fid = Number(factId);
      let map = bookmarks.get(uid);
      if (!map) {
        map = new Map();
        bookmarks.set(uid, map);
      }
      let saved = false;
      if (map.has(fid)) {
        map.delete(fid);
        saved = false;
      } else {
        map.set(fid, {
          factId: fid,
          factName: String(factName || '').slice(0, 120),
          lang: normalizeLang(lang),
          createdAt: new Date().toISOString(),
        });
        saved = true;
      }
      return { saved, count: map.size };
    },

    async listBookmarks(userId, limit = 30) {
      if (userId == null) return [];
      const map = bookmarks.get(String(userId));
      if (!map) return [];
      return Array.from(map.values())
        .sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1))
        .slice(0, Math.max(1, Math.min(50, Number(limit) || 30)));
    },
  };
}
