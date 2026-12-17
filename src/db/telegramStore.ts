import { and, count, desc, eq, gte, lt, ne, or, sql } from 'drizzle-orm';
import { getDb } from './index.ts';
import {
  siteDailyVisits,
  siteVisitors,
  telegramAdminAuth,
  telegramBookmarks,
  telegramBroadcastedTopics,
  telegramChats,
  telegramUsers,
} from './schema.ts';

function normalizeLang(lang: unknown): 'ckb' | 'en' {
  return lang === 'en' ? 'en' : 'ckb';
}

function normalizeDeviceType(device: unknown): 'mobile' | 'desktop' {
  return device === 'mobile' ? 'mobile' : 'desktop';
}

const KURDISTAN_UTC_OFFSET_MS = 3 * 60 * 60 * 1000;

function getKurdistanDateKey(offsetDays = 0, nowMs = Date.now()): string {
  return new Date(nowMs + KURDISTAN_UTC_OFFSET_MS + offsetDays * 86_400_000)
    .toISOString()
    .slice(0, 10);
}

export interface TelegramUpdatePayload {
  message?: {
    from?: { id?: number; username?: string; first_name?: string; last_name?: string; is_bot?: boolean };
    chat?: { id?: number; type?: string; title?: string; username?: string };
  };
  edited_message?: {
    from?: { id?: number; username?: string; first_name?: string; last_name?: string; is_bot?: boolean };
    chat?: { id?: number; type?: string; title?: string; username?: string };
  };
  callback_query?: {
    from?: { id?: number; username?: string; first_name?: string; last_name?: string; is_bot?: boolean };
    message?: {
      chat?: { id?: number; type?: string; title?: string; username?: string };
    };
  };
  inline_query?: {
    from?: { id?: number; username?: string; first_name?: string; last_name?: string; is_bot?: boolean };
  };
}

export function createPostgresTelegramStore() {
  const db = getDb();

  return {
    async recordUpdate(update: TelegramUpdatePayload) {
      try {
        const message = update.message || update.edited_message || update.callback_query?.message;
        const telegramUser =
          update.message?.from ||
          update.edited_message?.from ||
          update.callback_query?.from ||
          update.inline_query?.from;
        const telegramChat = message?.chat;
        const now = new Date().toISOString();

        const ops: Promise<unknown>[] = [];

        if (telegramUser?.id != null) {
          ops.push(
            db
              .insert(telegramUsers)
              .values({
                id: String(telegramUser.id),
                telegramId: Number(telegramUser.id),
                username: String(telegramUser.username || ''),
                firstName: String(telegramUser.first_name || ''),
                lastName: String(telegramUser.last_name || ''),
                isBot: telegramUser.is_bot ? 1 : 0,
                language: 'ckb',
                isBlocked: 0,
                createdAt: now,
                lastSeenAt: now,
              })
              .onConflictDoUpdate({
                target: telegramUsers.id,
                set: {
                  telegramId: Number(telegramUser.id),
                  username: String(telegramUser.username || ''),
                  firstName: String(telegramUser.first_name || ''),
                  lastName: String(telegramUser.last_name || ''),
                  isBot: telegramUser.is_bot ? 1 : 0,
                  isBlocked: 0,
                  lastSeenAt: now,
                },
              })
          );
        }

        if (telegramChat?.id != null) {
          ops.push(
            db
              .insert(telegramChats)
              .values({
                id: String(telegramChat.id),
                telegramId: Number(telegramChat.id),
                type: String(telegramChat.type || 'unknown'),
                title: String(telegramChat.title || ''),
                username: String(telegramChat.username || ''),
                language: 'ckb',
                isBlocked: 0,
                createdAt: now,
                lastSeenAt: now,
              })
              .onConflictDoUpdate({
                target: telegramChats.id,
                set: {
                  telegramId: Number(telegramChat.id),
                  type: String(telegramChat.type || 'unknown'),
                  title: String(telegramChat.title || ''),
                  username: String(telegramChat.username || ''),
                  isBlocked: 0,
                  lastSeenAt: now,
                },
              })
          );
        }

        if (ops.length > 0) {
          await Promise.all(ops);
        }
      } catch (error) {
        console.error('PostgreSQL recordUpdate failed:', error);
        throw new Error('Failed to persist Telegram update.', { cause: error });
      }
    },

    async setLanguage(userId: number | null | undefined, chatId: number | null | undefined, language: string) {
      try {
        const safeLang = normalizeLang(language);
        const now = new Date().toISOString();
        const ops: Promise<unknown>[] = [];

        if (userId != null) {
          ops.push(
            db
              .insert(telegramUsers)
              .values({
                id: String(userId),
                telegramId: Number(userId),
                language: safeLang,
                createdAt: now,
                lastSeenAt: now,
                updatedAt: now,
              })
              .onConflictDoUpdate({
                target: telegramUsers.id,
                set: {
                  language: safeLang,
                  updatedAt: now,
                  lastSeenAt: now,
                },
              })
          );
        }

        if (chatId != null) {
          ops.push(
            db
              .insert(telegramChats)
              .values({
                id: String(chatId),
                telegramId: Number(chatId),
                language: safeLang,
                createdAt: now,
                lastSeenAt: now,
                updatedAt: now,
              })
              .onConflictDoUpdate({
                target: telegramChats.id,
                set: {
                  language: safeLang,
                  updatedAt: now,
                  lastSeenAt: now,
                },
              })
          );
        }

        if (ops.length > 0) {
          await Promise.all(ops);
        }
      } catch (error) {
        console.error('PostgreSQL setLanguage failed:', error);
        throw new Error('Failed to save user language.', { cause: error });
      }
    },

    async getLanguage(userId: number | null | undefined, chatId: number | null | undefined) {
      try {
        const chatRows =
          chatId == null
            ? []
            : await db
                .select({ type: telegramChats.type, language: telegramChats.language })
                .from(telegramChats)
                .where(eq(telegramChats.id, String(chatId)))
                .limit(1);
        const chat = chatRows[0];

        if (chat?.type === 'private' && userId != null) {
          const userRows = await db
            .select({ language: telegramUsers.language })
            .from(telegramUsers)
            .where(eq(telegramUsers.id, String(userId)))
            .limit(1);
          if (userRows[0]?.language) return normalizeLang(userRows[0].language);
        }

        if (chat?.language) return normalizeLang(chat.language);

        if (userId != null) {
          const userRows = await db
            .select({ language: telegramUsers.language })
            .from(telegramUsers)
            .where(eq(telegramUsers.id, String(userId)))
            .limit(1);
          if (userRows[0]?.language) return normalizeLang(userRows[0].language);
        }

        return 'ckb';
      } catch (error) {
        console.error('PostgreSQL getLanguage failed:', error);
        return 'ckb';
      }
    },

    async getStats() {
      try {
        const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

        const isGroupCondition = or(
          eq(telegramChats.type, 'group'),
          eq(telegramChats.type, 'supergroup'),
          and(eq(telegramChats.type, 'unknown'), lt(telegramChats.telegramId, 0))
        );

        const [
          usersRows,
          active7dRows,
          blockedUsersRows,
          langSplitRows,
          groupsRows,
          blockedGroupsRows,
          bookmarksRows,
          broadcastStatsRows,
          lastBroadcastRows,
        ] = await Promise.all([
          db.select({ count: count() }).from(telegramUsers).where(eq(telegramUsers.isBot, 0)),
          db
            .select({ count: count() })
            .from(telegramUsers)
            .where(and(eq(telegramUsers.isBot, 0), gte(telegramUsers.lastSeenAt, sevenDaysAgo))),
          db
            .select({ count: count() })
            .from(telegramUsers)
            .where(and(eq(telegramUsers.isBot, 0), eq(telegramUsers.isBlocked, 1))),
          db
            .select({ language: telegramUsers.language, count: count() })
            .from(telegramUsers)
            .where(eq(telegramUsers.isBot, 0))
            .groupBy(telegramUsers.language),
          db
            .select({ count: count() })
            .from(telegramChats)
            .where(and(isGroupCondition, eq(telegramChats.isBlocked, 0))),
          db
            .select({ count: count() })
            .from(telegramChats)
            .where(and(isGroupCondition, eq(telegramChats.isBlocked, 1))),
          db.select({ count: count() }).from(telegramBookmarks),
          db.select({ count: count() }).from(telegramBroadcastedTopics),
          db
            .select({
              fact_id: telegramBroadcastedTopics.factId,
              lang: telegramBroadcastedTopics.lang,
              broadcasted_at: telegramBroadcastedTopics.broadcastedAt,
              sent_users: telegramBroadcastedTopics.sentUsers,
              sent_groups: telegramBroadcastedTopics.sentGroups,
              failed_count: telegramBroadcastedTopics.failedCount,
            })
            .from(telegramBroadcastedTopics)
            .orderBy(desc(telegramBroadcastedTopics.broadcastedAt))
            .limit(1),
        ]);

        let ckbUsers = 0;
        let enUsers = 0;
        for (const row of langSplitRows) {
          if (row.language === 'en') enUsers += Number(row.count || 0);
          else ckbUsers += Number(row.count || 0);
        }

        const groupCount = Number(groupsRows[0]?.count || 0);
        return {
          users: Number(usersRows[0]?.count || 0),
          activeUsers7d: Number(active7dRows[0]?.count || 0),
          blockedUsers: Number(blockedUsersRows[0]?.count || 0),
          ckbUsers,
          enUsers,
          groups: groupCount,
          chats: groupCount,
          blockedGroups: Number(blockedGroupsRows[0]?.count || 0),
          totalBookmarks: Number(bookmarksRows[0]?.count || 0),
          totalBroadcasts: Number(broadcastStatsRows[0]?.count || 0),
          lastBroadcast: lastBroadcastRows[0] || null,
        };
      } catch (error) {
        console.error('PostgreSQL getStats failed:', error);
        throw new Error('Failed to load bot statistics.', { cause: error });
      }
    },

    async markChatBlocked(chatId: number | null | undefined) {
      if (chatId == null) return false;
      try {
        const idStr = String(chatId);
        const now = new Date().toISOString();
        await Promise.all([
          db
            .update(telegramUsers)
            .set({ isBlocked: 1, updatedAt: now })
            .where(eq(telegramUsers.id, idStr)),
          db
            .update(telegramChats)
            .set({ isBlocked: 1, updatedAt: now })
            .where(eq(telegramChats.id, idStr)),
        ]);
        return true;
      } catch (error) {
        console.error('PostgreSQL markChatBlocked failed:', error);
        return false;
      }
    },

    async getBroadcastRecipients() {
      try {
        const [usersRows, chatsRows, excludedUsersRows] = await Promise.all([
          db
            .select({
              telegramId: telegramUsers.telegramId,
              language: telegramUsers.language,
            })
            .from(telegramUsers)
            .where(and(eq(telegramUsers.isBot, 0), eq(telegramUsers.isBlocked, 0))),
          db
            .select({
              telegramId: telegramChats.telegramId,
              type: telegramChats.type,
              language: telegramChats.language,
            })
            .from(telegramChats)
            .where(
              and(
                or(
                  eq(telegramChats.type, 'private'),
                  eq(telegramChats.type, 'group'),
                  eq(telegramChats.type, 'supergroup'),
                  and(eq(telegramChats.type, 'unknown'), lt(telegramChats.telegramId, 0))
                ),
                eq(telegramChats.isBlocked, 0)
              )
            ),
          db
            .select({ telegramId: telegramUsers.telegramId })
            .from(telegramUsers)
            .where(or(eq(telegramUsers.isBot, 1), eq(telegramUsers.isBlocked, 1))),
        ]);

        const excludedIds = new Set(excludedUsersRows.map((u) => String(u.telegramId)));
        const recipientsMap = new Map<
          string,
          { chatId: number; language: 'ckb' | 'en'; isGroup: boolean }
        >();

        for (const row of usersRows) {
          const chatId = Number(row.telegramId);
          if (!Number.isFinite(chatId) || chatId === 0) continue;
          recipientsMap.set(String(chatId), {
            chatId,
            language: normalizeLang(row.language),
            isGroup: chatId < 0,
          });
        }

        for (const row of chatsRows) {
          const chatId = Number(row.telegramId);
          if (!Number.isFinite(chatId) || chatId === 0) continue;
          if (excludedIds.has(String(chatId))) continue;
          const isGroup =
            row.type === 'group' || row.type === 'supergroup' || chatId < 0;
          const key = String(chatId);
          const existing = recipientsMap.get(key);
          if (!existing || isGroup) {
            recipientsMap.set(key, {
              chatId,
              language: existing && !isGroup ? existing.language : normalizeLang(row.language),
              isGroup,
            });
          }
        }

        return Array.from(recipientsMap.values());
      } catch (error) {
        console.error('PostgreSQL getBroadcastRecipients failed:', error);
        throw new Error('Failed to load broadcast recipients.', { cause: error });
      }
    },

    async hasBroadcastedTopic(factId: number) {
      try {
        const rows = await db
          .select({
            fact_id: telegramBroadcastedTopics.factId,
            broadcasted_at: telegramBroadcastedTopics.broadcastedAt,
            sent_users: telegramBroadcastedTopics.sentUsers,
            sent_groups: telegramBroadcastedTopics.sentGroups,
          })
          .from(telegramBroadcastedTopics)
          .where(eq(telegramBroadcastedTopics.factId, Number(factId)))
          .limit(1);
        return rows[0] || null;
      } catch (error) {
        console.error('PostgreSQL hasBroadcastedTopic failed:', error);
        return null;
      }
    },

    async markTopicBroadcasted(
      factId: number,
      lang: string,
      counts: { sentUsers?: number; sentGroups?: number; failed?: number } = {}
    ) {
      try {
        const now = new Date().toISOString();
        const fid = Number(factId);
        const safeLang = normalizeLang(lang);
        const sentUsers = Number(counts.sentUsers || 0);
        const sentGroups = Number(counts.sentGroups || 0);
        const failedCount = Number(counts.failed || 0);

        await db
          .insert(telegramBroadcastedTopics)
          .values({
            factId: fid,
            lang: safeLang,
            broadcastedAt: now,
            sentUsers,
            sentGroups,
            failedCount,
          })
          .onConflictDoUpdate({
            target: telegramBroadcastedTopics.factId,
            set: {
              lang: safeLang,
              broadcastedAt: now,
              sentUsers,
              sentGroups,
              failedCount,
            },
          });
      } catch (error) {
        console.error('PostgreSQL markTopicBroadcasted failed:', error);
      }
    },

    async getAdminPasscodeRecord() {
      try {
        const rows = await db
          .select({
            passcodeHash: telegramAdminAuth.passcodeHash,
            salt: telegramAdminAuth.salt,
            claimedAt: telegramAdminAuth.claimedAt,
          })
          .from(telegramAdminAuth)
          .where(eq(telegramAdminAuth.id, 'primary'))
          .limit(1);
        return rows[0] || null;
      } catch (error) {
        console.error('PostgreSQL getAdminPasscodeRecord failed:', error);
        throw new Error('Failed to load admin passcode record.', { cause: error });
      }
    },

    async claimAdminPasscode(salt: string, passcodeHash: string) {
      try {
        const now = new Date().toISOString();
        const inserted = await db
          .insert(telegramAdminAuth)
          .values({
            id: 'primary',
            passcodeHash: String(passcodeHash),
            salt: String(salt),
            claimedAt: now,
          })
          .onConflictDoNothing({ target: telegramAdminAuth.id })
          .returning({ id: telegramAdminAuth.id });
        return inserted.length > 0;
      } catch (error) {
        console.error('PostgreSQL claimAdminPasscode failed:', error);
        throw new Error('Failed to claim admin passcode.', { cause: error });
      }
    },

    async setAdminPasscode(salt: string, passcodeHash: string) {
      try {
        const now = new Date().toISOString();
        await db
          .insert(telegramAdminAuth)
          .values({
            id: 'primary',
            passcodeHash: String(passcodeHash),
            salt: String(salt),
            claimedAt: now,
          })
          .onConflictDoUpdate({
            target: telegramAdminAuth.id,
            set: {
              passcodeHash: String(passcodeHash),
              salt: String(salt),
              claimedAt: now,
            },
          });
        return true;
      } catch (error) {
        console.error('PostgreSQL setAdminPasscode failed:', error);
        throw new Error('Failed to update admin passcode.', { cause: error });
      }
    },

    async clearAdminPasscode() {
      try {
        await db.delete(telegramAdminAuth).where(eq(telegramAdminAuth.id, 'primary'));
        return true;
      } catch (error) {
        console.error('PostgreSQL clearAdminPasscode failed:', error);
        throw new Error('Failed to clear admin passcode.', { cause: error });
      }
    },

    async isBookmarked(userId: number | string | null | undefined, factId: number) {
      if (userId == null || !Number.isFinite(Number(factId))) return false;
      try {
        const rows = await db
          .select({ factId: telegramBookmarks.factId })
          .from(telegramBookmarks)
          .where(
            and(
              eq(telegramBookmarks.userId, String(userId)),
              eq(telegramBookmarks.factId, Number(factId))
            )
          )
          .limit(1);
        return rows.length > 0;
      } catch (error) {
        console.error('PostgreSQL isBookmarked failed:', error);
        return false;
      }
    },

    async toggleBookmark(
      userId: number | string | null | undefined,
      factId: number,
      factName = '',
      lang = 'ckb'
    ) {
      if (userId == null || !Number.isFinite(Number(factId))) {
        return { saved: false, count: 0 };
      }
      try {
        const uid = String(userId);
        const fid = Number(factId);
        const existing = await db
          .select({ factId: telegramBookmarks.factId })
          .from(telegramBookmarks)
          .where(and(eq(telegramBookmarks.userId, uid), eq(telegramBookmarks.factId, fid)))
          .limit(1);

        let saved = false;
        if (existing.length > 0) {
          await db
            .delete(telegramBookmarks)
            .where(and(eq(telegramBookmarks.userId, uid), eq(telegramBookmarks.factId, fid)));
          saved = false;
        } else {
          await db
            .insert(telegramBookmarks)
            .values({
              userId: uid,
              factId: fid,
              factName: String(factName || '').slice(0, 120),
              lang: normalizeLang(lang),
              createdAt: new Date().toISOString(),
            })
            .onConflictDoUpdate({
              target: [telegramBookmarks.userId, telegramBookmarks.factId],
              set: {
                factName: String(factName || '').slice(0, 120),
                lang: normalizeLang(lang),
                createdAt: new Date().toISOString(),
              },
            });
          saved = true;
        }

        const countRows = await db
          .select({ count: sql<number>`count(*)::int` })
          .from(telegramBookmarks)
          .where(eq(telegramBookmarks.userId, uid));
        return { saved, count: Number(countRows[0]?.count || 0) };
      } catch (error) {
        console.error('PostgreSQL toggleBookmark failed:', error);
        throw new Error('Failed to toggle bookmark.', { cause: error });
      }
    },

    async listBookmarks(userId: number | string | null | undefined, limitCount = 30) {
      if (userId == null) return [];
      try {
        const safeLimit = Math.max(1, Math.min(50, Number(limitCount) || 30));
        const rows = await db
          .select({
            factId: telegramBookmarks.factId,
            factName: telegramBookmarks.factName,
            lang: telegramBookmarks.lang,
            createdAt: telegramBookmarks.createdAt,
          })
          .from(telegramBookmarks)
          .where(eq(telegramBookmarks.userId, String(userId)))
          .orderBy(desc(telegramBookmarks.createdAt))
          .limit(safeLimit);

        return rows.map((r) => ({
          factId: Number(r.factId),
          factName: String(r.factName || ''),
          lang: normalizeLang(r.lang),
          createdAt: String(r.createdAt || ''),
        }));
      } catch (error) {
        console.error('PostgreSQL listBookmarks failed:', error);
        return [];
      }
    },

    async recordSiteVisit(input: {
      visitorId: string;
      language?: unknown;
      deviceType?: unknown;
    }) {
      const cleanId = String(input.visitorId || '').trim().slice(0, 64);
      if (!/^[a-zA-Z0-9_-]{8,64}$/.test(cleanId)) {
        throw new Error('Invalid visitor identifier.');
      }

      const safeLang = normalizeLang(input.language);
      const safeDevice = normalizeDeviceType(input.deviceType);
      const now = new Date().toISOString();
      const todayKey = getKurdistanDateKey(0);

      try {
        const visitorRows = await db
          .insert(siteVisitors)
          .values({
            visitorId: cleanId,
            firstSeenAt: now,
            lastSeenAt: now,
            firstDate: todayKey,
            lastDate: todayKey,
            visitCount: 1,
            language: safeLang,
            deviceType: safeDevice,
          })
          .onConflictDoUpdate({
            target: siteVisitors.visitorId,
            set: {
              lastSeenAt: now,
              lastDate: todayKey,
              visitCount: sql`${siteVisitors.visitCount} + 1`,
              language: safeLang,
              deviceType: safeDevice,
            },
          })
          .returning({ firstDate: siteVisitors.firstDate });

        const isNewVisitor = visitorRows[0]?.firstDate === todayKey ? 1 : 0;

        await db
          .insert(siteDailyVisits)
          .values({
            visitDate: todayKey,
            visitorId: cleanId,
            isNewVisitor,
            hits: 1,
            language: safeLang,
            deviceType: safeDevice,
            createdAt: now,
            updatedAt: now,
          })
          .onConflictDoUpdate({
            target: [siteDailyVisits.visitDate, siteDailyVisits.visitorId],
            set: {
              hits: sql`${siteDailyVisits.hits} + 1`,
              language: safeLang,
              deviceType: safeDevice,
              updatedAt: now,
            },
          });

        return { ok: true, isNewVisitor: isNewVisitor === 1, date: todayKey };
      } catch (error) {
        console.error('PostgreSQL recordSiteVisit failed:', error);
        throw new Error('Failed to persist site visit.', { cause: error });
      }
    },

    async getSiteAnalytics() {
      try {
        const nowMs = Date.now();
        const todayKey = getKurdistanDateKey(0, nowMs);
        const start7dKey = getKurdistanDateKey(-6, nowMs);
        const start14dKey = getKurdistanDateKey(-13, nowMs);
        const start30dKey = getKurdistanDateKey(-29, nowMs);

        const [
          totalsRows,
          returningUsersRows,
          active7dRows,
          active30dRows,
          langSplitRows,
          deviceSplitRows,
          dailyRows,
        ] = await Promise.all([
          db
            .select({
              totalUniqueVisitors: count(),
              totalVisits: sql<number>`coalesce(sum(${siteVisitors.visitCount}), 0)::int`,
            })
            .from(siteVisitors),
          db
            .select({ count: count() })
            .from(siteVisitors)
            .where(ne(siteVisitors.lastDate, siteVisitors.firstDate)),
          db
            .select({ count: count() })
            .from(siteVisitors)
            .where(gte(siteVisitors.lastDate, start7dKey)),
          db
            .select({ count: count() })
            .from(siteVisitors)
            .where(gte(siteVisitors.lastDate, start30dKey)),
          db
            .select({ language: siteVisitors.language, count: count() })
            .from(siteVisitors)
            .groupBy(siteVisitors.language),
          db
            .select({ deviceType: siteVisitors.deviceType, count: count() })
            .from(siteVisitors)
            .groupBy(siteVisitors.deviceType),
          db
            .select({
              visitDate: siteDailyVisits.visitDate,
              totalVisitors: count(),
              newVisitors: sql<number>`coalesce(sum(${siteDailyVisits.isNewVisitor}), 0)::int`,
              visits: sql<number>`coalesce(sum(${siteDailyVisits.hits}), 0)::int`,
            })
            .from(siteDailyVisits)
            .where(gte(siteDailyVisits.visitDate, start14dKey))
            .groupBy(siteDailyVisits.visitDate)
            .orderBy(siteDailyVisits.visitDate),
        ]);

        const totalUniqueVisitors = Number(totalsRows[0]?.totalUniqueVisitors || 0);
        const returningUniqueVisitors = Number(returningUsersRows[0]?.count || 0);
        const singleDayVisitors = Math.max(0, totalUniqueVisitors - returningUniqueVisitors);
        const totalVisits = Number(totalsRows[0]?.totalVisits || 0);

        let ckb = 0;
        let en = 0;
        for (const row of langSplitRows) {
          if (row.language === 'en') en += Number(row.count || 0);
          else ckb += Number(row.count || 0);
        }

        let mobile = 0;
        let desktop = 0;
        for (const row of deviceSplitRows) {
          if (row.deviceType === 'mobile') mobile += Number(row.count || 0);
          else desktop += Number(row.count || 0);
        }

        const dailyMap = new Map<
          string,
          { totalVisitors: number; newVisitors: number; returningVisitors: number; visits: number }
        >();
        for (const row of dailyRows) {
          const total = Number(row.totalVisitors || 0);
          const newCount = Number(row.newVisitors || 0);
          dailyMap.set(String(row.visitDate), {
            totalVisitors: total,
            newVisitors: newCount,
            returningVisitors: Math.max(0, total - newCount),
            visits: Number(row.visits || 0),
          });
        }

        const dailySeries: Array<{
          date: string;
          totalVisitors: number;
          newVisitors: number;
          returningVisitors: number;
          visits: number;
        }> = [];
        for (let offset = -13; offset <= 0; offset += 1) {
          const dateKey = getKurdistanDateKey(offset, nowMs);
          const entry = dailyMap.get(dateKey);
          dailySeries.push({
            date: dateKey,
            totalVisitors: entry?.totalVisitors || 0,
            newVisitors: entry?.newVisitors || 0,
            returningVisitors: entry?.returningVisitors || 0,
            visits: entry?.visits || 0,
          });
        }

        const todayStats = dailyMap.get(todayKey);

        return {
          totalUniqueVisitors,
          returningUniqueVisitors,
          singleDayVisitors,
          totalVisits,
          todayVisitors: todayStats?.totalVisitors || 0,
          todayNewVisitors: todayStats?.newVisitors || 0,
          todayReturningVisitors: todayStats?.returningVisitors || 0,
          todayVisits: todayStats?.visits || 0,
          active7dVisitors: Number(active7dRows[0]?.count || 0),
          active30dVisitors: Number(active30dRows[0]?.count || 0),
          languages: { ckb, en },
          devices: { mobile, desktop },
          dailySeries,
        };
      } catch (error) {
        console.error('PostgreSQL getSiteAnalytics failed:', error);
        throw new Error('Failed to load site visitor analytics.', { cause: error });
      }
    },
  };
}
