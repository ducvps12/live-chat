require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const { PrismaMariaDb } = require('@prisma/adapter-mariadb');

const adapter = new PrismaMariaDb({
    host: process.env.MYSQL_HOST || '127.0.0.1',
    port: Number(process.env.MYSQL_PORT) || 3306,
    user: process.env.MYSQL_USER || 'livechatnemark',
    password: process.env.MYSQL_PASSWORD || 'livechatnemark',
    database: process.env.MYSQL_DATABASE || 'livechatnemark',
});
const prisma = new PrismaClient({ adapter });

async function run() {
  const contacts = await prisma.zaloContact.findMany({
    where: { displayName: { contains: 'Trần Huy Tuấn' } }
  });
  console.log('Tran Huy Tuan contacts:', contacts);
  
  if (contacts.length > 0) {
    const msgs = await prisma.zaloMessage.findMany({
      where: { threadId: contacts[0].zaloUserId },
      orderBy: { createdAt: 'desc' },
      take: 10
    });
    console.log('Recent messages:');
    for (const m of msgs.reverse()) {
      console.log(`[${m.createdAt.toISOString()}] ${m.senderName}: ${m.content}`);
    }
  }
}

run().finally(() => prisma.$disconnect());
