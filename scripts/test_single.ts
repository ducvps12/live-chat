import { chatbotService } from '../src/modules/chatbot/chatbot.service';
import prisma from '../src/infra/prisma';

async function test() {
  const res = await chatbotService.processIncomingMessage(
    '69bfd57cfd909f6469310a48',
    '1 thang gravity la nhieu anh',
    'zalo',
    [],
    undefined,
    { botId: 'cmse2fktx0003g4e4662vbnce', preview: true }
  );
  console.log('Result:', res?.response);
  await prisma.$disconnect();
}
test();
