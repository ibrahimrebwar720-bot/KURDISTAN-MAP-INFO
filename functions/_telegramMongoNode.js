import { MongoClient } from 'mongodb';

export function createTelegramMongoStore(uri, databaseName = 'kurdistan_telegram') {
  if (!uri) return null;

  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
  let databasePromise;

  async function getDatabase() {
    if (!databasePromise) {
      databasePromise = client.connect().then(() => client.db(databaseName));
    }
    return databasePromise;
  }

  return {
    async recordUpdate(update) {
      const database = await getDatabase();
      const message = update.message || update.edited_message || update.callback_query?.message;
      const telegramUser = update.message?.from || update.edited_message?.from || update.callback_query?.from || update.inline_query?.from;
      const telegramChat = message?.chat;
      const now = new Date();
      const writes = [];

      if (telegramUser?.id != null) {
        writes.push(
          database.collection('users').updateOne(
            { _id: String(telegramUser.id) },
            {
              $set: {
                telegramId: telegramUser.id,
                username: telegramUser.username || '',
                firstName: telegramUser.first_name || '',
                lastName: telegramUser.last_name || '',
                isBot: Boolean(telegramUser.is_bot),
                lastSeenAt: now,
              },
              $setOnInsert: { language: 'ckb', createdAt: now },
            },
            { upsert: true }
          )
        );
      }

      if (telegramChat?.id != null) {
        writes.push(
          database.collection('chats').updateOne(
            { _id: String(telegramChat.id) },
            {
              $set: {
                telegramId: telegramChat.id,
                type: telegramChat.type || 'unknown',
                title: telegramChat.title || '',
                username: telegramChat.username || '',
                lastSeenAt: now,
              },
              $setOnInsert: { language: 'ckb', createdAt: now },
            },
            { upsert: true }
          )
        );
      }

      await Promise.all(writes);
    },

    async setLanguage(userId, chatId, language) {
      const database = await getDatabase();
      const now = new Date();
      const writes = [];
      if (userId != null) {
        writes.push(
          database.collection('users').updateOne(
            { _id: String(userId) },
            { $set: { language, updatedAt: now }, $setOnInsert: { telegramId: userId, createdAt: now } },
            { upsert: true }
          )
        );
      }
      if (chatId != null) {
        writes.push(
          database.collection('chats').updateOne(
            { _id: String(chatId) },
            { $set: { language, updatedAt: now }, $setOnInsert: { telegramId: chatId, createdAt: now } },
            { upsert: true }
          )
        );
      }
      await Promise.all(writes);
    },

    async getLanguage(userId, chatId) {
      const database = await getDatabase();
      const chat = chatId == null ? null : await database.collection('chats').findOne({ _id: String(chatId) });
      if (chat?.type === 'private' && userId != null) {
        const user = await database.collection('users').findOne({ _id: String(userId) });
        return user?.language === 'en' ? 'en' : 'ckb';
      }
      return chat?.language === 'en' ? 'en' : 'ckb';
    },

    async getStats() {
      const database = await getDatabase();
      const [users, chats] = await Promise.all([
        database.collection('users').countDocuments(),
        database.collection('chats').countDocuments(),
      ]);
      return { users, chats };
    },
  };
}
