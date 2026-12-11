import 'dotenv/config';
import assert from 'node:assert/strict';
import prisma from '../src/infra/prisma';
import { telegramChatService } from '../src/modules/telegram/telegram.service';
import { telegramBotRepo } from '../src/modules/telegram/repos/telegram-bot.repo';
import { isExternalAutoReplyChannel, getAutoReplyConnectorContract } from '../src/modules/conversation/auto-reply-delivery';
import type { TelegramUpdate } from '../src/modules/telegram/telegram.types';

async function main(): Promise<void> {
    console.log('--- Starting Telegram Chat Integration Smoke Tests ---');

    // 1. Test auto-reply delivery contract
    console.log('[Test 1] Testing auto-reply delivery contract for Telegram...');
    assert.equal(isExternalAutoReplyChannel('telegram'), true);
    assert.equal(isExternalAutoReplyChannel('TELEGRAM'), true);
    const contract = getAutoReplyConnectorContract('telegram');
    assert.equal(contract.channel, 'telegram');
    assert.equal(contract.requiresExternalDelivery, true);
    console.log('✅ Auto-reply connector contract verified.');

    // 2. Setup mock workspace for test
    console.log('[Test 2] Setting up mock workspace...');
    let user = await prisma.user.findFirst({ where: { email: 'smoke-test-tele@example.com' } });
    if (!user) {
        user = await prisma.user.create({
            data: {
                email: 'smoke-test-tele@example.com',
                name: 'Smoke Test User',
                role: 'admin',
            },
        });
    }

    const testSlug = `smoke-ws-tele-${Date.now()}`;
    const workspace = await prisma.workspace.create({
        data: {
            name: 'Smoke Test Telegram Workspace',
            slug: testSlug,
            ownerId: user.id,
            plan: 'pro',
        },
    });

    try {
        // 3. Create mock Telegram bot in repo
        console.log('[Test 3] Creating mock TelegramBot record...');
        const mockBot = await telegramBotRepo.create({
            workspaceId: workspace.id,
            botToken: '123456789:AAFakeTokenForTestingOnly_abcdefghijk',
            botUsername: 'SmokeTest_Bot',
            botName: 'Smoke Test Bot',
            botId: '123456789',
            status: 'active',
            webhookSecret: 'secret_token_123',
        });

        assert.ok(mockBot.id);
        assert.equal(mockBot.botUsername, 'SmokeTest_Bot');
        assert.equal(mockBot.status, 'active');

        // Test querying
        const bots = await telegramBotRepo.findByWorkspaceId(workspace.id);
        assert.equal(bots.length, 1);
        assert.equal(bots[0].botId, '123456789');
        console.log('✅ TelegramBot repository CRUD verified.');

        // 4. Test Inbound Webhook handling
        console.log('[Test 4] Testing handleWebhook with mock update...');
        const mockTelegramChatId = `88997766_${Date.now()}`;
        const mockUpdate: TelegramUpdate = {
            update_id: 1001,
            message: {
                message_id: 9991,
                date: Math.floor(Date.now() / 1000),
                from: {
                    id: 88997766,
                    is_bot: false,
                    first_name: 'Nguyen',
                    last_name: 'Van A',
                    username: 'nguyenvana_tele',
                    language_code: 'vi',
                },
                chat: {
                    id: 88997766,
                    type: 'private',
                    first_name: 'Nguyen',
                    last_name: 'Van A',
                    username: 'nguyenvana_tele',
                },
                text: 'Xin chào shop! Tôi cần tư vấn sản phẩm NemarkChat',
            },
        };

        await telegramChatService.handleWebhook(mockBot.id, mockUpdate, 'secret_token_123');

        // 5. Verify Conversation was created in Database
        console.log('[Test 5] Verifying Conversation and Message in Database...');
        const conv = await prisma.conversation.findFirst({
            where: {
                workspaceId: workspace.id,
                channel: 'telegram',
            },
            include: {
                messages: true,
            },
        });

        assert.ok(conv, 'Conversation should exist in DB');
        assert.equal(conv.channel, 'telegram');
        assert.equal(conv.visitorId, 'tg_88997766');
        assert.equal(conv.status, 'open');

        const visitorInfo = conv.visitorInfo as any;
        assert.equal(visitorInfo.name, 'Nguyen Van A');
        assert.equal(visitorInfo.username, 'nguyenvana_tele');

        const metadata = conv.metadata as any;
        assert.equal(metadata.telegramChatId, '88997766');
        assert.equal(metadata.telegramUsername, 'nguyenvana_tele');

        assert.ok(conv.messages.length >= 1, 'Message should be stored');
        assert.equal(conv.messages[0].content, 'Xin chào shop! Tôi cần tư vấn sản phẩm NemarkChat');
        assert.equal(conv.messages[0].senderType, 'visitor');
        console.log('✅ Inbound Telegram webhook created conversation and message successfully.');

        // 6. Verify Lead auto-sync
        console.log('[Test 6] Verifying Lead auto-capture...');
        // Give asynchronous fire-and-forget sync a short moment
        await new Promise(r => setTimeout(r, 600));
        const lead = await prisma.lead.findFirst({
            where: {
                workspaceId: workspace.id,
                telegramUserId: '88997766',
            },
        });

        assert.ok(lead, 'Lead should be automatically created');
        assert.equal(lead.name, 'Nguyen Van A');
        assert.equal(lead.source, 'telegram');
        console.log('✅ Lead auto-capture from Telegram message verified.');

        console.log('\n🎉 ALL TELEGRAM CHAT SMOKE TESTS PASSED SUCCESSFULLY! 🎉\n');
    } finally {
        // Cleanup test data
        console.log('Cleaning up smoke test workspace...');
        await prisma.workspace.delete({ where: { id: workspace.id } }).catch(() => {});
        await prisma.user.delete({ where: { id: user.id } }).catch(() => {});
    }
}

main().catch(err => {
    console.error('❌ Telegram Smoke Test Failed:', err);
    process.exit(1);
});
