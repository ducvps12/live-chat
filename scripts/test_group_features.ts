import { zaloGroupModerationService } from '../src/modules/zalo/zalo-group-moderation.service';
import { zaloGroupEngagementService } from '../src/modules/zalo/zalo-group-engagement.service';

async function testGroupFeatures() {
  const workspaceId = '69bfd57cfd909f6469310a48';
  console.log('\n================== TEST 1: GROUP ANTI-SPAM SHIELD ==================\n');

  const testSpamCases = [
    { name: 'Cờ bạc / Tài xỉu', text: 'Chơi ngay nhận 50k tài xỉu sunwin link tai: sunwin.club' },
    { name: 'Kéo nhóm Telegram', text: 'Ae vào nhóm tele nhận tài liệu kiếm tiền mmo: t.me/mmo_vietnam' },
    { name: 'Tuyển CTV lừa đảo', text: 'Tuyển ctv xem video hoa hồng ngày 500k-1tr ib ngay' },
    { name: 'Nhạy cảm 18+', text: 'Vào xem clip nong em sinh vien link sex moi nhat' },
    { name: 'Tin nhắn bình thường', text: 'Chào mọi người, em mới tham gia nhóm ạ' },
  ];

  for (const c of testSpamCases) {
    const res = await zaloGroupModerationService.auditAndModerateMessage({
      workspaceId,
      sessionId: '', // no live session in unit test
      groupId: 'test_group_1',
      groupName: 'Nhóm Cộng Đồng Tienducit2',
      senderId: 'spammer_123',
      senderName: 'Nguyen Van A',
      msgId: 'msg_' + Date.now(),
      content: c.text,
    });
    console.log(`[${c.name}]: "${c.text}"`);
    console.log(`  -> isSpam: ${res.isSpam}, category: ${res.category || 'none'}, action: ${res.actionTaken}`);
  }

  console.log('\n================== TEST 2: GROUP ENGAGEMENT PERSONA ==================\n');

  const testEngagementCases = [
    { sender: 'Nguyễn Duy Mạnh', text: 'Có ô nào buff fl tt k' },
    { sender: 'Huy Lê', text: '@Phạm Trọng Dương a lm ko' },
    { sender: 'Ann', text: '@Huy Lê này làm dễ mà bác' },
    { sender: 'Quốc Tuấn', text: '1 thang gravity la nhieu anh' },
    { sender: 'Thành viên B', text: 'Gói 59k chatgpt bên mình dùng sao shop' },
  ];

  for (const c of testEngagementCases) {
    const trigger = zaloGroupEngagementService.evaluateTrigger({
      workspaceId,
      groupId: 'test_group_1',
      senderName: c.sender,
      content: c.text,
    });

    const reply = await zaloGroupEngagementService.generateReply({
      workspaceId,
      senderName: c.sender,
      content: c.text,
      triggerType: trigger.triggerType || 'service',
    });

    console.log(`[Chat từ @${c.sender}]: "${c.text}"`);
    console.log(`  -> Triggered: ${trigger.shouldEngage} (${trigger.triggerType} - ${trigger.reason})`);
    console.log(`  -> Bot Reply (Phạm Trọng Dương style): "${reply}"\n`);
  }
}

testGroupFeatures().catch(console.error);
