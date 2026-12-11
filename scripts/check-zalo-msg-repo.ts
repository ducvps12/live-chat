import prisma from '../src/infra/prisma';

async function main() {
    console.log('=== Check ZaloMessage table for sent images ===');
    const zaloMsgs = await prisma.zaloMessage.findMany({
        where: {
            threadId: '6716758726849031122'
        },
        orderBy: { timestamp: 'desc' },
        take: 10
    });
    console.log(`Found ${zaloMsgs.length} Zalo messages:`);
    for (const zm of zaloMsgs) {
        console.log(`[${zm.timestamp.toISOString()}] isSelf=${zm.isSelf}, type=${zm.msgType}, content="${zm.content}", attUrl=${zm.attachmentUrl ? zm.attachmentUrl.slice(0, 50) : 'none'}`);
    }
}

main().catch(console.error).finally(() => prisma.$disconnect());
