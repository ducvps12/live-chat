import { chatbotRepo } from '../src/modules/chatbot/repos/chatbot.repo';
import { knowledgeService } from '../src/modules/knowledge/knowledge.service';
import prisma from '../src/infra/prisma';

async function checkPrompt() {
  const workspaceId = '69bfd57cfd909f6469310a48';
  const bots = await chatbotRepo.findActive(workspaceId);
  const bot = bots[0];
  const query = '1 thang gravity la nhieu anh';
  const snapshot = await knowledgeService.retrieveForAutoReply(workspaceId, query);
  console.log('TOP KNOWLEDGE MATCHES:');
  snapshot.results.forEach((r, i) => {
    console.log(`[${i+1}] (${r.confidence}) Q: ${r.entry.question}`);
    console.log(`    A: ${r.entry.answer}`);
  });
  await prisma.$disconnect();
}
checkPrompt();
