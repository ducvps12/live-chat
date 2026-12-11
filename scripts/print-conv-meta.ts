import prisma from '../src/infra/prisma';

async function main() {
    const conv = await prisma.conversation.findFirst({
        where: {
            messages: { some: { content: { contains: 'Gói 99k này là dùng chung hay dùng riêng b' } } }
        }
    });
    console.log('Conversation ID:', conv?.id);
    console.log('Metadata:\n', JSON.stringify(conv?.metadata, null, 2));
}

main().catch(console.error).finally(() => prisma.$disconnect());
