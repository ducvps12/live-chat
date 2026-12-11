import prisma from '../src/infra/prisma';

async function main() {
    const convId = 'cmt3skgut07af1ge4n2i04pcz';
    const msgs = await prisma.message.findMany({
        where: { conversationId: convId },
        orderBy: { createdAt: 'asc' }
    });

    console.log(`Total messages in conv: ${msgs.length}`);
    for (const m of msgs.slice(-25)) {
        console.log(`[${m.createdAt.toISOString()}] [${m.senderType}] ${m.senderName}: "${m.content}" | type=${m.type} | status=${m.status} | attCount=${m.attachments ? (Array.isArray(m.attachments) ? m.attachments.length : 1) : 0}`);
        if (m.attachments && Array.isArray(m.attachments) && m.attachments.length > 0) {
            console.log('   Attachment[0]:', JSON.stringify(m.attachments[0]).slice(0, 150));
        }
    }
}

main().catch(console.error).finally(() => prisma.$disconnect());
