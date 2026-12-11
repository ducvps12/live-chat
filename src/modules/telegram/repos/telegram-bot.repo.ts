import prisma from '../../../infra/prisma';

export const telegramBotRepo = {
    async findByWorkspaceId(workspaceId: string) {
        return (prisma as any).telegramBot.findMany({
            where: { workspaceId },
            orderBy: { createdAt: 'desc' },
        });
    },

    async findByIdForWorkspace(workspaceId: string, id: string) {
        return (prisma as any).telegramBot.findFirst({
            where: { id, workspaceId },
        });
    },

    async findById(id: string) {
        return (prisma as any).telegramBot.findUnique({
            where: { id },
        });
    },

    async findByBotId(botId: string) {
        return (prisma as any).telegramBot.findMany({
            where: { botId, status: 'active' },
        });
    },

    async findByBotUsername(botUsername: string) {
        return (prisma as any).telegramBot.findMany({
            where: { botUsername, status: 'active' },
        });
    },

    async create(data: {
        workspaceId: string;
        botToken: string;
        botUsername: string;
        botName: string;
        botId: string;
        status?: string;
        webhookSecret?: string;
    }) {
        return (prisma as any).telegramBot.create({
            data: {
                workspaceId: data.workspaceId,
                botToken: data.botToken,
                botUsername: data.botUsername,
                botName: data.botName,
                botId: data.botId,
                status: data.status || 'active',
                webhookSecret: data.webhookSecret || null,
            },
        });
    },

    async update(id: string, data: Partial<{
        botToken: string;
        botUsername: string;
        botName: string;
        status: string;
        webhookSecret: string | null;
        lastActiveAt: Date;
    }>) {
        return (prisma as any).telegramBot.update({
            where: { id },
            data,
        });
    },

    async deleteForWorkspace(workspaceId: string, id: string) {
        const bot = await (prisma as any).telegramBot.findFirst({
            where: { id, workspaceId },
        });
        if (!bot) return false;
        await (prisma as any).telegramBot.delete({
            where: { id },
        });
        return true;
    },
};
