require('dotenv/config');
const { MongoClient } = require('mongodb');

const VALID = ['FOREX', 'XAUUSD', 'BTCUSD', 'ELITE 1', 'Commodities'];
const map = Object.fromEntries(process.argv.slice(2).map(a => a.split('=')));

(async () => {
  const c = new MongoClient(process.env.MONGODB_URI);
  await c.connect();
  const db = c.db(process.env.MONGODB_DB || 'trade_lab');
  for (const [col, field] of [['investments', 'category'], ['plans', 'ticker']]) {
    const rows = await db.collection(col).aggregate([
      { $group: { _id: '$' + field, count: { $sum: 1 } } },
    ]).toArray();
    for (const r of rows) {
      if (VALID.includes(r._id)) continue;
      console.log(`${col}.${field} = ${JSON.stringify(r._id)} (${r.count} docs)`);
      if (map[r._id]) {
        const res = await db.collection(col).updateMany(
          { [field]: r._id }, { $set: { [field]: map[r._id] } });
        console.log(`  changed ${res.modifiedCount} to ${map[r._id]}`);
      }
    }
  }
  await c.close();
})();