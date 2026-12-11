export type TaskPriority = 'urgent' | 'high' | 'medium' | 'low';
export type TaskStatus = 'todo' | 'in_progress' | 'resolved' | 'cancelled';
export type TaskCategory = 'technical' | 'sales' | 'billing' | 'inquiry' | 'complaint' | 'general';

export interface ISupportTask {
    id: string;
    workspaceId: string;
    conversationId?: string | null;
    leadId?: string | null;
    title: string;
    description?: string | null;
    customerName: string;
    channel: string;
    category: TaskCategory | string;
    priority: TaskPriority | string;
    status: TaskStatus | string;
    suggestedAction?: string | null;
    assignedToId?: string | null;
    assignedTo?: {
        id: string;
        name: string;
        email: string;
        avatarUrl?: string | null;
    } | null;
    createdByType: 'ai' | 'manual' | 'system';
    createdById?: string | null;
    resolvedAt?: Date | null;
    dueAt?: Date | null;
    metadata?: any;
    createdAt: Date;
    updatedAt: Date;
}

export interface CreateTaskInput {
    workspaceId: string;
    conversationId?: string;
    leadId?: string;
    title: string;
    description?: string;
    customerName?: string;
    channel?: string;
    category?: TaskCategory;
    priority?: TaskPriority;
    status?: TaskStatus;
    suggestedAction?: string;
    assignedToId?: string;
    createdByType?: 'ai' | 'manual' | 'system';
    createdById?: string;
    dueAt?: Date;
    metadata?: any;
}

export interface UpdateTaskInput {
    title?: string;
    description?: string;
    category?: TaskCategory;
    priority?: TaskPriority;
    status?: TaskStatus;
    suggestedAction?: string;
    assignedToId?: string | null;
    dueAt?: Date | null;
    resolvedAt?: Date | null;
    metadata?: any;
}

export interface TaskFilterOptions {
    status?: TaskStatus | 'all';
    priority?: TaskPriority | 'all';
    category?: TaskCategory | 'all';
    channel?: string | 'all';
    assignedToId?: string | 'all';
    search?: string;
    page?: number;
    limit?: number;
}

export interface TaskStats {
    total: number;
    todo: number;
    inProgress: number;
    resolved: number;
    urgent: number;
}

export interface ShiftSummaryResult {
    summaryMarkdown: string;
    totalOpenTasks: number;
    urgentCount: number;
    byCategory: Record<string, number>;
    generatedAt: string;
}
