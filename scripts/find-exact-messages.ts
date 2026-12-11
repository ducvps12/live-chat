import prisma from '../src/infra/prisma';

async function main() {
    console.log('=== Search by content ===');
    const msgs = await prisma.message.findMany({
        where: {
            OR: [
                { content: { contains: 'e mua trực tiếp a đượck' } },
                { content: { contains: 'tk gpt 1 năm a' } },
                { content: { contains: 'bác lấy cho e 1 tk với a' } },
                { content: { contains: 'chụp ck stk web ấy' } }
            ]
        },
        include: {
            conversation: true
        }
    });

    console.log(`Found ${msgs.length} messages:`);
    for (const m of msgs) {
        console.log(`Msg ID: ${m.id} in Conv: ${m.conversationId} (${m.conversation.channel})`);
        console.log(`Sender: [${m.senderType}] ${m.senderName} (${m.createdAt.toISOString()}): "${m.content}"`);
        console.log(`VisitorInfo:`, JSON.stringify(m.conversation.visitorInfo));
        console.log(`Metadata:`, JSON.stringify(m.conversation.metadata));
    }
}

main().catch(console.error).finally(() => prisma.$disconnect());
