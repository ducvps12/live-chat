import { httpClient } from '../../lib/http/client';
import type { ISupportTask, TaskFilterOptions, TaskStats, ShiftSummaryResult, CreateTaskInput, UpdateTaskInput } from '../../modules/support-task/support-task.types';

export const supportTaskAPI = {
    async list(workspaceId: string, filters: TaskFilterOptions = {}) {
        const params = new URLSearchParams();
        if (filters.status && filters.status !== 'all') params.append('status', filters.status);
        if (filters.priority && filters.priority !== 'all') params.append('priority', filters.priority);
        if (filters.category && filters.category !== 'all') params.append('category', filters.category);
        if (filters.channel && filters.channel !== 'all') params.append('channel', filters.channel);
        if (filters.assignedToId && filters.assignedToId !== 'all') params.append('assignedToId', filters.assignedToId);
        if (filters.search) params.append('search', filters.search);
        if (filters.page) params.append('page', String(filters.page));
        if (filters.limit) params.append('limit', String(filters.limit));

        const res = await httpClient.get(`/workspaces/${workspaceId}/tasks?${params.toString()}`);
        return res.data?.data as { items: ISupportTask[]; total: number; page: number; limit: number };
    },

    async getStats(workspaceId: string) {
        const res = await httpClient.get(`/workspaces/${workspaceId}/tasks/stats`);
        return res.data?.data as TaskStats;
    },

    async getShiftSummary(workspaceId: string) {
        const res = await httpClient.get(`/workspaces/${workspaceId}/tasks/shift-summary`);
        return res.data?.data as ShiftSummaryResult;
    },

    async create(workspaceId: string, data: Omit<CreateTaskInput, 'workspaceId'>) {
        const res = await httpClient.post(`/workspaces/${workspaceId}/tasks`, data);
        return res.data?.data as ISupportTask;
    },

    async update(workspaceId: string, id: string, data: UpdateTaskInput) {
        const res = await httpClient.patch(`/workspaces/${workspaceId}/tasks/${id}`, data);
        return res.data?.data as ISupportTask;
    },

    async delete(workspaceId: string, id: string) {
        const res = await httpClient.delete(`/workspaces/${workspaceId}/tasks/${id}`);
        return res.data;
    },

    async extractFromConversation(workspaceId: string, conversationId: string) {
        const res = await httpClient.post(`/workspaces/${workspaceId}/tasks/extract/${conversationId}`);
        return res.data?.data as ISupportTask | null;
    },
};
