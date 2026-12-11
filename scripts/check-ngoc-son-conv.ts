import prisma from '../src/infra/prisma';

async function main() {
    console.log('=== 1. Find Conversation with Ngọc Sơn ===');
    const conv = await prisma.conversation.findFirst({
        where: {
            messages: {
                some: {
                    OR: [
                        { senderName: { contains: 'Ngọc Sơn' } },
                        { content: { contains: 'tk gpt 1 năm' } }
                    ]
                }
            }
        },
        include: {
            messages: {
                orderBy: { createdAt: 'desc' },
                take: 20
            }
        }
    });

    if (!conv) {
        console.log('No conv found with Ngọc Sơn');
        return;
    }

    console.log(`Found Conv: ${conv.id}, channel: ${conv.channel}, visitor:`, JSON.stringify(conv.visitorInfo));
    console.log('Metadata:', JSON.stringify(conv.metadata, null, 2));
    console.log('\nLatest messages in conv:');
    for (const m of conv.messages.reverse()) {
        const attStr = m.attachments ? JSON.stringify(m.attachments).slice(0, 100) : 'none';
        console.log(`[${m.createdAt.toLocaleTimeString()}] [${m.senderType}] ${m.senderName}: "${m.content}" | type=${m.type} | status=${m.status} | att=${attStr}`);
    }
}

main().catch(console.error).finally(() => prisma.$disconnect());
