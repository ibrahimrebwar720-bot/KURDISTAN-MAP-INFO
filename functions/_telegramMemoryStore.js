function normalizeLang(lang) {
  return lang === 'en' ? 'en' : 'ckb';
}

function normalizeDeviceType(device) {
  return device === 'mobile' ? 'mobile' : 'desktop';
}

function getKurdistanDateKey(offsetDays = 0, nowMs = Date.now()) {
  return new Date(nowMs + 3 * 60 * 60 * 1000 + offsetDays * 86_400_000)
    .toISOString()
    .slice(0, 10);
}

/**
 * In-memory store fallback when a PostgreSQL/Cloud SQL database is not configured.
 */
export function createMemoryTelegramStore() {
  const users = new Map();
  const chats = new Map();
  const broadcastedTopics = new Map();
  const bookmarks = new Map();
  const siteVisitorsMap = new Map();
  const siteDailyMap = new Map();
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

    async recordSiteVisit(input) {
      const cleanId = String(input?.visitorId || '').trim().slice(0, 64);
      if (!/^[a-zA-Z0-9_-]{8,64}$/.test(cleanId)) {
        throw new Error('Invalid visitor identifier.');
      }
      const safeLang = normalizeLang(input?.language);
      const safeDevice = normalizeDeviceType(input?.deviceType);
      const now = new Date().toISOString();
      const todayKey = getKurdistanDateKey(0);

      const existing = siteVisitorsMap.get(cleanId);
      const firstDate = existing?.firstDate || todayKey;
      siteVisitorsMap.set(cleanId, {
        visitorId: cleanId,
        firstSeenAt: existing?.firstSeenAt || now,
        lastSeenAt: now,
        firstDate,
        lastDate: todayKey,
        visitCount: (existing?.visitCount || 0) + 1,
        language: safeLang,
        deviceType: safeDevice,
      });

      const isNewVisitor = firstDate === todayKey ? 1 : 0;
      const dailyKey = `${todayKey}:${cleanId}`;
      const existingDaily = siteDailyMap.get(dailyKey);
      siteDailyMap.set(dailyKey, {
        visitDate: todayKey,
        visitorId: cleanId,
        isNewVisitor: existingDaily ? existingDaily.isNewVisitor : isNewVisitor,
        hits: (existingDaily?.hits || 0) + 1,
        language: safeLang,
        deviceType: safeDevice,
      });

      return { ok: true, isNewVisitor: isNewVisitor === 1, date: todayKey };
    },

    async getSiteAnalytics() {
      const nowMs = Date.now();
      const todayKey = getKurdistanDateKey(0, nowMs);
      const start7dKey = getKurdistanDateKey(-6, nowMs);
      const start30dKey = getKurdistanDateKey(-29, nowMs);

      let totalUniqueVisitors = 0;
      let returningUniqueVisitors = 0;
      let totalVisits = 0;
      let active7dVisitors = 0;
      let active30dVisitors = 0;
      let ckb = 0;
      let en = 0;
      let mobile = 0;
      let desktop = 0;

      for (const v of siteVisitorsMap.values()) {
        totalUniqueVisitors++;
        totalVisits += v.visitCount || 1;
        if (v.lastDate !== v.firstDate) returningUniqueVisitors++;
        if (v.lastDate >= start7dKey) active7dVisitors++;
        if (v.lastDate >= start30dKey) active30dVisitors++;
        if (v.language === 'en') en++;
        else ckb++;
        if (v.deviceType === 'mobile') mobile++;
        else desktop++;
      }

      const dayBuckets = new Map();
      for (const row of siteDailyMap.values()) {
        const cur = dayBuckets.get(row.visitDate) || {
          totalVisitors: 0,
          newVisitors: 0,
          returningVisitors: 0,
          visits: 0,
        };
        cur.totalVisitors += 1;
        if (row.isNewVisitor === 1) cur.newVisitors += 1;
        else cur.returningVisitors += 1;
        cur.visits += row.hits || 1;
        dayBuckets.set(row.visitDate, cur);
      }

      const dailySeries = [];
      for (let offset = -13; offset <= 0; offset += 1) {
        const dateKey = getKurdistanDateKey(offset, nowMs);
        const entry = dayBuckets.get(dateKey);
        dailySeries.push({
          date: dateKey,
          totalVisitors: entry?.totalVisitors || 0,
          newVisitors: entry?.newVisitors || 0,
          returningVisitors: entry?.returningVisitors || 0,
          visits: entry?.visits || 0,
        });
      }

      const todayStats = dayBuckets.get(todayKey);

      return {
        totalUniqueVisitors,
        returningUniqueVisitors,
        singleDayVisitors: Math.max(0, totalUniqueVisitors - returningUniqueVisitors),
        totalVisits,
        todayVisitors: todayStats?.totalVisitors || 0,
        todayNewVisitors: todayStats?.newVisitors || 0,
        todayReturningVisitors: todayStats?.returningVisitors || 0,
        todayVisits: todayStats?.visits || 0,
        active7dVisitors,
        active30dVisitors,
        languages: { ckb, en },
        devices: { mobile, desktop },
        dailySeries,
      };
    },
  };
}
