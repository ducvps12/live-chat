import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supportTaskAPI } from './support-task.api';
import type { TaskFilterOptions, CreateTaskInput, UpdateTaskInput } from '../../modules/support-task/support-task.types';

export function useSupportTasks(workspaceId: string, filters: TaskFilterOptions = {}) {
    return useQuery({
        queryKey: ['support-tasks', workspaceId, filters],
        queryFn: () => supportTaskAPI.list(workspaceId, filters),
        enabled: Boolean(workspaceId),
        staleTime: 10_000,
        refetchInterval: 20_000,
    });
}

export function useSupportTaskStats(workspaceId: string) {
    return useQuery({
        queryKey: ['support-task-stats', workspaceId],
        queryFn: () => supportTaskAPI.getStats(workspaceId),
        enabled: Boolean(workspaceId),
        staleTime: 10_000,
        refetchInterval: 20_000,
    });
}

export function useShiftSummary(workspaceId: string, enabled = false) {
    return useQuery({
        queryKey: ['support-task-shift-summary', workspaceId],
        queryFn: () => supportTaskAPI.getShiftSummary(workspaceId),
        enabled: Boolean(workspaceId) && enabled,
        staleTime: 30_000,
    });
}

export function useCreateSupportTask(workspaceId: string) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (data: Omit<CreateTaskInput, 'workspaceId'>) => supportTaskAPI.create(workspaceId, data),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['support-tasks', workspaceId] });
            queryClient.invalidateQueries({ queryKey: ['support-task-stats', workspaceId] });
        },
    });
}

export function useUpdateSupportTask(workspaceId: string) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({ id, data }: { id: string; data: UpdateTaskInput }) => supportTaskAPI.update(workspaceId, id, data),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['support-tasks', workspaceId] });
            queryClient.invalidateQueries({ queryKey: ['support-task-stats', workspaceId] });
        },
    });
}

export function useDeleteSupportTask(workspaceId: string) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (id: string) => supportTaskAPI.delete(workspaceId, id),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['support-tasks', workspaceId] });
            queryClient.invalidateQueries({ queryKey: ['support-task-stats', workspaceId] });
        },
    });
}
