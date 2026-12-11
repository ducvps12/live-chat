import { chatbotService } from '../src/modules/chatbot/chatbot.service';
import prisma from '../src/infra/prisma';

async function main() {
  const tests = [
    'cho toi gap nguoi',
    'nao xong',
    'dau',
    'goi 59k do la bn cung cap tk dung ko',
    'bot cui v',
    'ket noi nguoi',
    'hay noi may den nguoi',
    'tra loi nhu nguoi ao',
    'cho toi sdt goi admin'
  ];

  for (const q of tests) {
    console.log('--------------------------------------------------');
    console.log('Query:', q);
    const res = await chatbotService.processIncomingMessage(
      '69bfd57cfd909f6469310a48',
      q,
      'zalo',
      [],
      undefined,
      { botId: 'cmse2fktx0003g4e4662vbnce', preview: true }
    );
    console.log('Source:', res?.source);
    console.log('HandoffRequested:', res?.handoffRequested);
    console.log('Reply:', res?.response);
  }
  await prisma.$disconnect();
}
main();
