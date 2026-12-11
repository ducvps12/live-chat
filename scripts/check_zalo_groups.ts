import prisma from '../src/infra/prisma';
import { zaloService } from '../src/modules/zalo/zalo.service';

async function checkZalo() {
  const workspaceId = '69bfd57cfd909f6469310a48';
  const res = await zaloService.getGroups(workspaceId);
  console.log('Result:', JSON.stringify(res, null, 2));
  await prisma.$disconnect();
}
checkZalo().catch(console.error);
