import { bigint, integer, pgTable, primaryKey, text } from 'drizzle-orm/pg-core';

export const telegramUsers = pgTable('telegram_users', {
  id: text('id').primaryKey(),
  telegramId: bigint('telegram_id', { mode: 'number' }).notNull(),
  username: text('username').notNull().default(''),
  firstName: text('first_name').notNull().default(''),
  lastName: text('last_name').notNull().default(''),
  isBot: integer('is_bot').notNull().default(0),
  language: text('language').notNull().default('ckb'),
  isBlocked: integer('is_blocked').notNull().default(0),
  createdAt: text('created_at').notNull(),
  lastSeenAt: text('last_seen_at').notNull(),
  updatedAt: text('updated_at'),
});

export const telegramChats = pgTable('telegram_chats', {
  id: text('id').primaryKey(),
  telegramId: bigint('telegram_id', { mode: 'number' }).notNull(),
  type: text('type').notNull().default('unknown'),
  title: text('title').notNull().default(''),
  username: text('username').notNull().default(''),
  language: text('language').notNull().default('ckb'),
  isBlocked: integer('is_blocked').notNull().default(0),
  createdAt: text('created_at').notNull(),
  lastSeenAt: text('last_seen_at').notNull(),
  updatedAt: text('updated_at'),
});

export const telegramBroadcastedTopics = pgTable('telegram_broadcasted_topics', {
  factId: bigint('fact_id', { mode: 'number' }).primaryKey(),
  lang: text('lang').notNull(),
  broadcastedAt: text('broadcasted_at').notNull(),
  sentUsers: integer('sent_users').notNull().default(0),
  sentGroups: integer('sent_groups').notNull().default(0),
  failedCount: integer('failed_count').notNull().default(0),
});

export const telegramAdminAuth = pgTable('telegram_admin_auth', {
  id: text('id').primaryKey(),
  passcodeHash: text('passcode_hash').notNull(),
  salt: text('salt').notNull(),
  claimedAt: text('claimed_at').notNull(),
});

export const telegramBookmarks = pgTable(
  'telegram_bookmarks',
  {
    userId: text('user_id').notNull(),
    factId: bigint('fact_id', { mode: 'number' }).notNull(),
    factName: text('fact_name').notNull().default(''),
    lang: text('lang').notNull().default('ckb'),
    createdAt: text('created_at').notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.factId] })]
);

export const siteVisitors = pgTable('site_visitors', {
  visitorId: text('visitor_id').primaryKey(),
  firstSeenAt: text('first_seen_at').notNull(),
  lastSeenAt: text('last_seen_at').notNull(),
  firstDate: text('first_date').notNull(),
  lastDate: text('last_date').notNull(),
  visitCount: integer('visit_count').notNull().default(1),
  language: text('language').notNull().default('ckb'),
  deviceType: text('device_type').notNull().default('desktop'),
});

export const siteDailyVisits = pgTable(
  'site_daily_visits',
  {
    visitDate: text('visit_date').notNull(),
    visitorId: text('visitor_id').notNull(),
    isNewVisitor: integer('is_new_visitor').notNull().default(0),
    hits: integer('hits').notNull().default(1),
    language: text('language').notNull().default('ckb'),
    deviceType: text('device_type').notNull().default('desktop'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [primaryKey({ columns: [table.visitDate, table.visitorId] })]
);
