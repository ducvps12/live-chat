const mysql = require('mysql2/promise');

async function run() {
  const conn = await mysql.createConnection('mysql://livechatnemark:livechatnemark@127.0.0.1:3306/livechatnemark');
  const [tables] = await conn.execute('SHOW TABLES');
  for (const t of tables) {
    const tableName = Object.values(t)[0];
    try {
      const [cols] = await conn.execute('DESCRIBE ' + tableName);
      const textCols = cols.filter(c => c.Type.includes('char') || c.Type.includes('text') || c.Type.includes('json')).map(c => c.Field);
      if (textCols.length === 0) continue;
      const where = textCols.map(c => '`' + c + '` LIKE "%giải thích%" OR `' + c + '` LIKE "%cụm từ%"').join(' OR ');
      const [rows] = await conn.execute('SELECT * FROM `' + tableName + '` WHERE ' + where);
      if (rows.length > 0) {
        console.log('Match in table:', tableName, JSON.stringify(rows, null, 2));
      }
    } catch (e) {}
  }
  await conn.end();
}

run();
