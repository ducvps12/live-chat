import prisma from '../src/infra/prisma';
import { chatbotService } from '../src/modules/chatbot/chatbot.service';
import { getWorkspaceAIRuntime } from '../src/modules/workspace/workspace.service';
import { aiService } from '../src/modules/ai/ai.service';
import { findRelevantKnowledge } from '../src/modules/knowledge/knowledge-ranking';

async function main() {
    const wsId = '69bfd57cfd909f6469310a48';
    const query1 = 'Gói 99k này là dùng chung hay dùng riêng b';
    const query2 = 'Gói có bao nhiêu token b nhỉ';

    console.log('=== 1. Knowledge Search for Query 1 ===');
    const matches1 = await findRelevantKnowledge({
        workspaceId: wsId,
        query: query1,
        limit: 5,
        minScore: 0.15
    });
    console.log('Matches for Query 1:', matches1.map(m => ({
        product: m.entry.product,
        question: m.entry.question,
        answer: m.entry.answer,
        score: m.score
    })));

    console.log('\n=== 2. Knowledge Search for Query 2 ===');
    const matches2 = await findRelevantKnowledge({
        workspaceId: wsId,
        query: query2,
        limit: 5,
        minScore: 0.15
    });
    console.log('Matches for Query 2:', matches2.map(m => ({
        product: m.entry.product,
        question: m.entry.question,
        answer: m.entry.answer,
        score: m.score
    })));

    console.log('\n=== 3. What products are sold on thientongtai.com? ===');
    // Let's check other workspaces or other knowledge entries in the whole DB
    const allGlobalEntries = await prisma.knowledgeEntry.findMany({
        where: {
            OR: [
                { question: { contains: '99k' } },
                { answer: { contains: '99k' } },
                { question: { contains: 'dùng riêng' } },
                { answer: { contains: 'dùng riêng' } },
                { question: { contains: 'quota' } },
                { answer: { contains: 'quota' } }
            ]
        }
    });
    console.log(`Global entries across all workspaces: ${allGlobalEntries.length}`);
    for (const ge of allGlobalEntries) {
        console.log(`[WS: ${ge.workspaceId}] [${ge.product}] Q: ${ge.question} -> A: ${ge.answer}`);
    }
}

main().catch(console.error).finally(() => prisma.$disconnect());
