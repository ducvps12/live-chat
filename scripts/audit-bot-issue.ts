import prisma from '../src/infra/prisma';
import { chatbotService } from '../src/modules/chatbot/chatbot.service';
import { getWorkspaceAIRuntime } from '../src/modules/workspace/workspace.service';

async function main() {
    const wsId = '69bfd57cfd909f6469310a48';
    console.log('=== 1. Check Products in workspace ===');
    const products = await prisma.product.findMany({ where: { workspaceId: wsId } });
    console.log(`Products: ${products.length}`);
    for (const p of products) {
        console.log(`- ${p.name} | Price: ${p.price} | Desc: ${p.description}`);
    }

    console.log('\n=== 2. Check All Knowledge Entries in workspace ===');
    const allKnowledge = await prisma.knowledgeEntry.findMany({ where: { workspaceId: wsId } });
    console.log(`Total Knowledge entries: ${allKnowledge.length}`);
    for (const k of allKnowledge) {
        console.log(`[${k.product}] Q: ${k.question} -> A: ${k.answer}`);
    }

    console.log('\n=== 3. AI Runtime Config ===');
    const runtime = await getWorkspaceAIRuntime(wsId);
    console.log('Runtime:', JSON.stringify(runtime, null, 2));

    console.log('\n=== 4. Test exact query: "Gói 99k này là dùng chung hay dùng riêng b" ===');
    const conv = await prisma.conversation.findFirst({
        where: {
            messages: { some: { content: { contains: 'Gói 99k này là dùng chung hay dùng riêng b' } } }
        },
        include: { messages: { orderBy: { createdAt: 'asc' } } }
    });

    const history = (conv?.messages || []).map(m => ({
        role: m.senderType === 'visitor' ? 'user' : 'assistant',
        content: m.content
    }));

    // Find index of the 99k message
    const msgIndex = (conv?.messages || []).findIndex(m => m.content.includes('Gói 99k này là dùng chung hay dùng riêng b'));
    const historyBefore99k = history.slice(0, msgIndex);
    console.log('History before 99k query length:', historyBefore99k.length);

    const testReply1 = await chatbotService.processIncomingMessage(
        wsId,
        'Gói 99k này là dùng chung hay dùng riêng b',
        'zalo',
        historyBefore99k,
        { metadata: conv?.metadata }
    );
    console.log('\nTest Reply 1 (99k):');
    console.log('Source:', testReply1?.source);
    console.log('Response:', testReply1?.response);

    console.log('\n=== 5. Test exact query: "Gói có bao nhiêu token b nhỉ" ===');
    const testReply2 = await chatbotService.processIncomingMessage(
        wsId,
        'Gói có bao nhiêu token b nhỉ',
        'zalo',
        [...historyBefore99k, { role: 'user', content: 'Gói 99k này là dùng chung hay dùng riêng b' }, { role: 'assistant', content: testReply1?.response || '' }],
        { metadata: conv?.metadata }
    );
    console.log('\nTest Reply 2 (token):');
    console.log('Source:', testReply2?.source);
    console.log('Response:', testReply2?.response);
}

main().catch(console.error).finally(() => prisma.$disconnect());
