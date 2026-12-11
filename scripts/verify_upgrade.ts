import { chatbotService } from '../src/modules/chatbot/chatbot.service';
import prisma from '../src/infra/prisma';

async function testAll() {
  const workspaceId = '69bfd57cfd909f6469310a48';
  console.log('\n================== RUNNING AI AGENT UPGRADE VERIFICATION ==================\n');

  // Test 1: Customer Human Handoff Intent Detection
  const handoffQueries = [
    'cho toi gap nguoi',
    'ket noi nguoi',
    'hay noi may den nguoi',
    'cho toi sdt goi admin',
    'bot cui v',
    'tra loi nhu nguoi ao'
  ];

  console.log('--- TEST GROUP 1: CUSTOMER HUMAN HANDOFF DETECTION ---');
  for (const q of handoffQueries) {
    const res = await chatbotService.processIncomingMessage(
      workspaceId,
      q,
      'zalo',
      [],
      undefined,
      { botId: 'cmse2fktx0003g4e4662vbnce', preview: true }
    );
    console.log(`[Q]: "${q}"`);
    console.log(`  -> HandoffRequested: ${res?.handoffRequested}`);
    console.log(`  -> Source: ${res?.source}`);
    console.log(`  -> Response: "${res?.response}"`);
    if (!res?.handoffRequested) {
      console.error(`❌ FAIL: "${q}" was NOT detected as handoff!`);
    } else {
      console.log(`  ✅ PASS`);
    }
  }

  // Test 2: Product Knowledge - Gói 59k and 297k
  console.log('\n--- TEST GROUP 2: PRODUCT KNOWLEDGE (GÓI 59k, 297k, ANTIGRAVITY) ---');
  const productQueries = [
    'goi 59k do la bn cung cap tk dung ko',
    'goi 59k khac gi 297k shop',
    '1 thang gravity la nhieu anh'
  ];

  for (const q of productQueries) {
    const res = await chatbotService.processIncomingMessage(
      workspaceId,
      q,
      'zalo',
      [],
      undefined,
      { botId: 'cmse2fktx0003g4e4662vbnce', preview: true }
    );
    console.log(`[Q]: "${q}"`);
    console.log(`  -> Source: ${res?.source}`);
    console.log(`  -> Response: "${res?.response}"`);
    const lower = (res?.response || '').toLowerCase();
    if (lower.includes('em chưa rõ') || lower.includes('không có bản') || lower.includes('trợ lý tự động')) {
      console.error(`❌ FAIL: Robotic response detected!`);
    } else {
      console.log(`  ✅ PASS`);
    }
  }

  await prisma.$disconnect();
  console.log('\n================== VERIFICATION COMPLETE ==================\n');
}

testAll().catch(console.error);
