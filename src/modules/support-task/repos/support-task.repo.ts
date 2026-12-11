import prisma from '../../../infra/prisma';
import type { Prisma } from '@prisma/client';
import type { CreateTaskInput, UpdateTaskInput, TaskFilterOptions } from '../support-task.types';

export const supportTaskRepo = {
    async findById(id: string) {
        return prisma.supportTask.findUnique({
            where: { id },
            include: {
                assignedTo: {
                    select: { id: true, name: true, email: true, avatarUrl: true },
                },
                conversation: {
                    select: { id: true, channel: true, status: true, visitorInfo: true, lastMessageSnippet: true },
                },
            },
        });
    },

    async findOpenByConversation(workspaceId: string, conversationId: string) {
        return prisma.supportTask.findFirst({
            where: {
                workspaceId,
                conversationId,
                status: { in: ['todo', 'in_progress'] },
            },
            orderBy: { createdAt: 'desc' },
        });
    },

    async findByWorkspace(workspaceId: string, filters: TaskFilterOptions = {}) {
        const {
            status = 'all',
            priority = 'all',
            category = 'all',
            channel = 'all',
            assignedToId = 'all',
            search,
            page = 1,
            limit = 50,
        } = filters;

        const where: Prisma.SupportTaskWhereInput = {
            workspaceId,
        };

        if (status !== 'all') {
            where.status = status;
        }
        if (priority !== 'all') {
            where.priority = priority;
        }
        if (category !== 'all') {
            where.category = category;
        }
        if (channel !== 'all') {
            where.channel = channel;
        }
        if (assignedToId !== 'all') {
            where.assignedToId = assignedToId;
        }
        if (search && search.trim()) {
            const query = search.trim();
            where.OR = [
                { title: { contains: query } },
                { description: { contains: query } },
                { customerName: { contains: query } },
                { suggestedAction: { contains: query } },
            ];
        }

        const skip = (page - 1) * limit;

        const [items, total] = await Promise.all([
            prisma.supportTask.findMany({
                where,
                skip,
                take: limit,
                orderBy: [
                    // Priority ordering: urgent first
                    { createdAt: 'desc' },
                ],
                include: {
                    assignedTo: {
                        select: { id: true, name: true, email: true, avatarUrl: true },
                    },
                },
            }),
            prisma.supportTask.count({ where }),
        ]);

        return { items, total, page, limit };
    },

    async getStats(workspaceId: string) {
        const [total, todo, inProgress, resolved, urgent] = await Promise.all([
            prisma.supportTask.count({ where: { workspaceId } }),
            prisma.supportTask.count({ where: { workspaceId, status: 'todo' } }),
            prisma.supportTask.count({ where: { workspaceId, status: 'in_progress' } }),
            prisma.supportTask.count({ where: { workspaceId, status: 'resolved' } }),
            prisma.supportTask.count({ where: { workspaceId, priority: 'urgent', status: { in: ['todo', 'in_progress'] } } }),
        ]);

        return { total, todo, inProgress, resolved, urgent };
    },

    async create(data: CreateTaskInput) {
        return prisma.supportTask.create({
            data: {
                workspaceId: data.workspaceId,
                conversationId: data.conversationId,
                leadId: data.leadId,
                title: data.title,
                description: data.description,
                customerName: data.customerName || '',
                channel: data.channel || 'website',
                category: data.category || 'general',
                priority: data.priority || 'medium',
                status: data.status || 'todo',
                suggestedAction: data.suggestedAction,
                assignedToId: data.assignedToId,
                createdByType: data.createdByType || 'manual',
                createdById: data.createdById,
                dueAt: data.dueAt,
                metadata: data.metadata || {},
            },
            include: {
                assignedTo: {
                    select: { id: true, name: true, email: true, avatarUrl: true },
                },
            },
        });
    },

    async update(id: string, data: UpdateTaskInput) {
        const updateData: Prisma.SupportTaskUpdateInput = { ...data };
        if (data.status === 'resolved' && !data.resolvedAt) {
            updateData.resolvedAt = new Date();
        } else if (data.status && data.status !== 'resolved') {
            updateData.resolvedAt = null;
        }

        return prisma.supportTask.update({
            where: { id },
            data: updateData,
            include: {
                assignedTo: {
                    select: { id: true, name: true, email: true, avatarUrl: true },
                },
            },
        });
    },

    async remove(id: string) {
        return prisma.supportTask.delete({ where: { id } });
    },
};
