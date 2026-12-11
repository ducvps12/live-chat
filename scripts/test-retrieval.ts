import prisma from '../src/infra/prisma';
import { knowledgeService } from '../src/modules/knowledge/knowledge.service';

async function main() {
    const wsId = '69bfd57cfd909f6469310a48';
    const q1 = 'Gói 99k này là dùng chung hay dùng riêng b';
    const q2 = 'Gói có bao nhiêu token b nhỉ';

    console.log('=== Retrieval for Q1 ===');
    const r1 = await knowledgeService.retrieveForAutoReply(wsId, q1);
    console.log('TopConfidence:', r1.topConfidence, 'Mode:', r1.mode);
    console.log('Results count:', r1.results.length);
    for (const r of r1.results) {
        console.log(`- [${r.entry.product}] Q: ${r.entry.question}`);
        console.log(`  A: ${r.entry.answer}`);
        console.log(`  Score: ${r.score} | Confidence: ${r.confidence}`);
    }

    console.log('\n=== Retrieval for Q2 ===');
    const r2 = await knowledgeService.retrieveForAutoReply(wsId, q2);
    console.log('TopConfidence:', r2.topConfidence, 'Mode:', r2.mode);
    console.log('Results count:', r2.results.length);
    for (const r of r2.results) {
        console.log(`- [${r.entry.product}] Q: ${r.entry.question}`);
        console.log(`  A: ${r.entry.answer}`);
        console.log(`  Score: ${r.score} | Confidence: ${r.confidence}`);
    }
}

main().catch(console.error).finally(() => prisma.$disconnect());
