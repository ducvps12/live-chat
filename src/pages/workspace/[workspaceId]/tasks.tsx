import React, { useState, useMemo } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import {
    Card,
    Button,
    Tag,
    Select,
    Input,
    Modal,
    Form,
    Radio,
    Empty,
    Spin,
    message,
    Tooltip,
    Badge,
    Dropdown,
    MenuProps,
} from 'antd';
import {
    CheckCircle2,
    Clock,
    AlertCircle,
    Flame,
    Sparkles,
    Plus,
    Filter,
    Search,
    MessageSquare,
    ArrowRight,
    Check,
    RotateCcw,
    Trash2,
    Copy,
    Kanban,
    ListFilter,
    ExternalLink,
    UserCheck,
    ShieldAlert,
} from 'lucide-react';
import AppLayout from '../../../components/layout/AppLayout';
import {
    useSupportTasks,
    useSupportTaskStats,
    useShiftSummary,
    useCreateSupportTask,
    useUpdateSupportTask,
    useDeleteSupportTask,
} from '../../../features/support-task/support-task.hooks';
import type { ISupportTask, TaskCategory, TaskPriority, TaskStatus } from '../../../modules/support-task/support-task.types';

const PRIORITY_CONFIG: Record<string, { label: string; color: string; bg: string; border: string; icon: any }> = {
    urgent: { label: 'Khẩn cấp', color: '#ef4444', bg: '#fef2f2', border: '#fecaca', icon: Flame },
    high: { label: 'Ưu tiên cao', color: '#f59e0b', bg: '#fffbeb', border: '#fde68a', icon: AlertCircle },
    medium: { label: 'Bình thường', color: '#3b82f6', bg: '#eff6ff', border: '#bfdbfe', icon: Clock },
    low: { label: 'Thấp', color: '#64748b', bg: '#f8fafc', border: '#e2e8f0', icon: CheckCircle2 },
};

const CATEGORY_CONFIG: Record<string, { label: string; color: string }> = {
    technical: { label: 'Kỹ thuật / Lỗi', color: 'volcano' },
    sales: { label: 'Tư vấn bán hàng', color: 'green' },
    billing: { label: 'Thanh toán', color: 'gold' },
    inquiry: { label: 'Hỏi đáp chung', color: 'blue' },
    complaint: { label: 'Khiếu nại', color: 'red' },
    general: { label: 'Chung', color: 'default' },
};

const CHANNEL_CONFIG: Record<string, { label: string; bg: string; color: string }> = {
    zalo: { label: 'Zalo', bg: '#0068FF', color: '#fff' },
    facebook: { label: 'Facebook', bg: '#1877F2', color: '#fff' },
    messenger: { label: 'Messenger', bg: '#0084FF', color: '#fff' },
    telegram: { label: 'Telegram', bg: '#229ED9', color: '#fff' },
    website: { label: 'Website', bg: '#6366f1', color: '#fff' },
    widget: { label: 'Website', bg: '#6366f1', color: '#fff' },
};

export default function SupportTasksPage() {
    const router = useRouter();
    const workspaceId = typeof router.query.workspaceId === 'string' ? router.query.workspaceId : '';

    const [viewMode, setViewMode] = useState<'kanban' | 'list'>('kanban');
    const [statusFilter, setStatusFilter] = useState<string>('all');
    const [priorityFilter, setPriorityFilter] = useState<string>('all');
    const [categoryFilter, setCategoryFilter] = useState<string>('all');
    const [channelFilter, setChannelFilter] = useState<string>('all');
    const [searchQuery, setSearchQuery] = useState<string>('');

    // Modals
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [isSummaryModalOpen, setIsSummaryModalOpen] = useState(false);
    const [createForm] = Form.useForm();

    // Hooks
    const { data: taskData, isLoading, refetch } = useSupportTasks(workspaceId, {
        status: statusFilter as any,
        priority: priorityFilter as any,
        category: categoryFilter as any,
        channel: channelFilter as any,
        search: searchQuery,
        limit: 150,
    });

    const { data: stats } = useSupportTaskStats(workspaceId);
    const { data: shiftSummary, isLoading: isSummaryLoading, refetch: refetchSummary } = useShiftSummary(workspaceId, isSummaryModalOpen);

    const createTaskMutation = useCreateSupportTask(workspaceId);
    const updateTaskMutation = useUpdateSupportTask(workspaceId);
    const deleteTaskMutation = useDeleteSupportTask(workspaceId);

    const tasks = taskData?.items || [];

    // Kanban groups
    const todoTasks = useMemo(() => tasks.filter(t => t.status === 'todo'), [tasks]);
    const inProgressTasks = useMemo(() => tasks.filter(t => t.status === 'in_progress'), [tasks]);
    const resolvedTasks = useMemo(() => tasks.filter(t => t.status === 'resolved'), [tasks]);

    const handleStatusChange = async (taskId: string, newStatus: TaskStatus) => {
        try {
            await updateTaskMutation.mutateAsync({
                id: taskId,
                data: { status: newStatus },
            });
            message.success(newStatus === 'resolved' ? 'Đã đánh dấu hoàn tất' : 'Đã cập nhật trạng thái');
        } catch {
            message.error('Không thể cập nhật trạng thái');
        }
    };

    const handleDeleteTask = async (taskId: string) => {
        try {
            await deleteTaskMutation.mutateAsync(taskId);
            message.success('Đã xóa công việc');
        } catch {
            message.error('Không thể xóa công việc');
        }
    };

    const handleNavigateToInbox = (conversationId?: string | null) => {
        if (!conversationId) {
            router.push(`/workspace/${workspaceId}/inbox`);
            return;
        }
        router.push(`/workspace/${workspaceId}/inbox?convId=${conversationId}`);
    };

    const handleCreateTask = async (values: any) => {
        try {
            await createTaskMutation.mutateAsync(values);
            message.success('Đã tạo công việc thành công');
            setIsCreateModalOpen(false);
            createForm.resetFields();
        } catch {
            message.error('Lỗi khi tạo công việc');
        }
    };

    const copySummary = () => {
        if (!shiftSummary?.summaryMarkdown) return;
        navigator.clipboard.writeText(shiftSummary.summaryMarkdown);
        message.success('Đã sao chép báo cáo vào clipboard!');
    };

    // Render individual task card
    const renderTaskCard = (task: ISupportTask) => {
        const pCfg = PRIORITY_CONFIG[task.priority] || PRIORITY_CONFIG.medium;
        const cCfg = CATEGORY_CONFIG[task.category] || CATEGORY_CONFIG.general;
        const chCfg = CHANNEL_CONFIG[task.channel] || CHANNEL_CONFIG.website;
        const PriorityIcon = pCfg.icon;

        return (
            <div
                key={task.id}
                style={{
                    background: '#fff',
                    borderRadius: 12,
                    padding: '14px 16px',
                    marginBottom: 12,
                    boxShadow: '0 2px 8px rgba(0,0,0,0.04), 0 1px 2px rgba(0,0,0,0.02)',
                    border: `1px solid ${task.priority === 'urgent' ? '#fecaca' : '#e2e8f0'}`,
                    transition: 'all 0.15s ease',
                    position: 'relative',
                }}
            >
                {/* Top badges */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, gap: 6 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span
                            style={{
                                background: chCfg.bg,
                                color: chCfg.color,
                                padding: '2px 8px',
                                borderRadius: 6,
                                fontSize: 10,
                                fontWeight: 700,
                                textTransform: 'uppercase',
                            }}
                        >
                            {chCfg.label}
                        </span>
                        <Tag color={cCfg.color} style={{ margin: 0, fontSize: 11, borderRadius: 6, padding: '0 6px' }}>
                            {cCfg.label}
                        </Tag>
                        {task.createdByType === 'ai' && (
                            <Tag color="purple" style={{ margin: 0, fontSize: 10, borderRadius: 6, display: 'flex', alignItems: 'center', gap: 3 }}>
                                <Sparkles size={11} /> AI trích xuất
                            </Tag>
                        )}
                    </div>

                    <div
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 4,
                            padding: '2px 8px',
                            borderRadius: 999,
                            background: pCfg.bg,
                            color: pCfg.color,
                            fontSize: 11,
                            fontWeight: 700,
                            border: `1px solid ${pCfg.border}`,
                        }}
                    >
                        <PriorityIcon size={12} />
                        <span>{pCfg.label}</span>
                    </div>
                </div>

                {/* Title */}
                <div style={{ fontSize: 14, fontWeight: 700, color: '#0f172a', marginBottom: 6, lineHeight: 1.35 }}>
                    {task.title}
                </div>

                {/* Customer info */}
                <div style={{ fontSize: 12, color: '#64748b', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span>Khách: <strong style={{ color: '#334155' }}>{task.customerName || 'Ẩn danh'}</strong></span>
                    <span>•</span>
                    <span>{new Date(task.createdAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })} ({new Date(task.createdAt).toLocaleDateString('vi-VN')})</span>
                </div>

                {/* Description */}
                {task.description && (
                    <div
                        style={{
                            fontSize: 12,
                            color: '#475569',
                            background: '#f8fafc',
                            padding: '8px 10px',
                            borderRadius: 8,
                            marginBottom: 8,
                            lineHeight: 1.4,
                            border: '1px solid #f1f5f9',
                        }}
                    >
                        {task.description}
                    </div>
                )}

                {/* Suggested AI Action */}
                {task.suggestedAction && (
                    <div
                        style={{
                            fontSize: 11,
                            color: '#4338ca',
                            background: '#eef2ff',
                            padding: '6px 10px',
                            borderRadius: 8,
                            marginBottom: 10,
                            display: 'flex',
                            alignItems: 'flex-start',
                            gap: 6,
                            border: '1px solid #e0e7ff',
                        }}
                    >
                        <Sparkles size={13} style={{ flexShrink: 0, marginTop: 2, color: '#6366f1' }} />
                        <div><strong>Gợi ý xử lý:</strong> {task.suggestedAction}</div>
                    </div>
                )}

                {/* Bottom action buttons */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: 8, borderTop: '1px solid #f1f5f9', gap: 6 }}>
                    {/* Navigate to Inbox */}
                    {task.conversationId ? (
                        <Button
                            type="primary"
                            size="small"
                            icon={<MessageSquare size={13} />}
                            onClick={() => handleNavigateToInbox(task.conversationId)}
                            style={{
                                background: '#4f46e5',
                                borderRadius: 6,
                                fontSize: 11,
                                fontWeight: 600,
                                display: 'flex',
                                alignItems: 'center',
                                gap: 4,
                            }}
                        >
                            Vào chat ngay
                        </Button>
                    ) : (
                        <span style={{ fontSize: 11, color: '#94a3b8' }}>Task tạo thủ công</span>
                    )}

                    {/* Status quick switcher */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        {task.status === 'todo' && (
                            <Tooltip title="Chuyển sang Đang xử lý">
                                <Button
                                    size="small"
                                    onClick={() => handleStatusChange(task.id, 'in_progress')}
                                    style={{ borderRadius: 6, fontSize: 11, color: '#f59e0b', borderColor: '#fde68a', background: '#fffbeb' }}
                                >
                                    Bắt đầu
                                </Button>
                            </Tooltip>
                        )}
                        {task.status !== 'resolved' ? (
                            <Tooltip title="Đánh dấu đã giải quyết xong">
                                <Button
                                    size="small"
                                    type="dashed"
                                    icon={<Check size={13} />}
                                    onClick={() => handleStatusChange(task.id, 'resolved')}
                                    style={{ borderRadius: 6, fontSize: 11, color: '#16a34a', borderColor: '#bbf7d0', background: '#f0fdf4' }}
                                >
                                    Xong
                                </Button>
                            </Tooltip>
                        ) : (
                            <Tooltip title="Mở lại công việc">
                                <Button
                                    size="small"
                                    icon={<RotateCcw size={13} />}
                                    onClick={() => handleStatusChange(task.id, 'todo')}
                                    style={{ borderRadius: 6, fontSize: 11 }}
                                >
                                    Mở lại
                                </Button>
                            </Tooltip>
                        )}

                        <Tooltip title="Xóa">
                            <Button
                                size="small"
                                type="text"
                                danger
                                icon={<Trash2 size={13} />}
                                onClick={() => handleDeleteTask(task.id)}
                            />
                        </Tooltip>
                    </div>
                </div>
            </div>
        );
    };

    return (
        <AppLayout headerTitle="Việc cần xử lý (Jira Tasks)">
            <Head>
                <title>Việc cần xử lý (Jira Task Hub) | NemarkChat</title>
            </Head>

            <div style={{ padding: '20px 24px', minHeight: '100%', background: '#f8fafc' }}>
                {/* ── Top Header & Stats Cards ── */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20, flexWrap: 'wrap', gap: 12 }}>
                    <div>
                        <h1 style={{ fontSize: 22, fontWeight: 800, color: '#0f172a', margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span>📋 Việc cần xử lý</span>
                            <span style={{ fontSize: 13, background: '#e0e7ff', color: '#4338ca', padding: '2px 8px', borderRadius: 999, fontWeight: 700 }}>
                                Jira Action Center
                            </span>
                        </h1>
                        <p style={{ fontSize: 13, color: '#64748b', margin: '4px 0 0 0' }}>
                            Hàng đợi tổng hợp các vấn đề khách hàng cần can thiệp — giải quyết triệt để bài toán trôi tin nhắn khi CSKH vắng mặt.
                        </p>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <Button
                            icon={<Sparkles size={15} style={{ color: '#6366f1' }} />}
                            onClick={() => setIsSummaryModalOpen(true)}
                            style={{
                                borderRadius: 8,
                                fontWeight: 600,
                                background: '#fff',
                                borderColor: '#c7d2fe',
                                color: '#4338ca',
                            }}
                        >
                            ⚡ AI Báo cáo Ca trực
                        </Button>
                        <Button
                            type="primary"
                            icon={<Plus size={15} />}
                            onClick={() => setIsCreateModalOpen(true)}
                            style={{
                                borderRadius: 8,
                                fontWeight: 600,
                                background: '#4f46e5',
                            }}
                        >
                            + Tạo việc mới
                        </Button>
                    </div>
                </div>

                {/* ── Metric Stat Cards ── */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14, marginBottom: 20 }}>
                    <div style={{ background: '#fff', borderRadius: 12, padding: '14px 18px', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.02)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                            <span style={{ fontSize: 12, fontWeight: 600, color: '#64748b' }}>CẦN XỬ LÝ (TODO)</span>
                            <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#ef4444' }} />
                        </div>
                        <div style={{ fontSize: 24, fontWeight: 800, color: '#ef4444' }}>
                            {stats?.todo ?? 0}
                        </div>
                        <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>Đang chờ nhân viên tiếp nhận</div>
                    </div>

                    <div style={{ background: '#fff', borderRadius: 12, padding: '14px 18px', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.02)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                            <span style={{ fontSize: 12, fontWeight: 600, color: '#64748b' }}>ĐANG XỬ LÝ</span>
                            <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#f59e0b' }} />
                        </div>
                        <div style={{ fontSize: 24, fontWeight: 800, color: '#f59e0b' }}>
                            {stats?.inProgress ?? 0}
                        </div>
                        <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>Đang trong tiến trình giải quyết</div>
                    </div>

                    <div style={{ background: '#fff', borderRadius: 12, padding: '14px 18px', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.02)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                            <span style={{ fontSize: 12, fontWeight: 600, color: '#64748b' }}>KHẨN CẤP / SỰ CỐ</span>
                            <Flame size={15} style={{ color: '#dc2626' }} />
                        </div>
                        <div style={{ fontSize: 24, fontWeight: 800, color: '#dc2626' }}>
                            {stats?.urgent ?? 0}
                        </div>
                        <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>Ưu tiên cao cần làm ngay</div>
                    </div>

                    <div style={{ background: '#fff', borderRadius: 12, padding: '14px 18px', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.02)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                            <span style={{ fontSize: 12, fontWeight: 600, color: '#64748b' }}>ĐÃ HOÀN TẤT</span>
                            <CheckCircle2 size={15} style={{ color: '#16a34a' }} />
                        </div>
                        <div style={{ fontSize: 24, fontWeight: 800, color: '#16a34a' }}>
                            {stats?.resolved ?? 0}
                        </div>
                        <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>Khách đã được giải quyết xong</div>
                    </div>
                </div>

                {/* ── Filters & View Switcher Bar ── */}
                <div
                    style={{
                        background: '#fff',
                        borderRadius: 12,
                        padding: '12px 16px',
                        border: '1px solid #e2e8f0',
                        marginBottom: 20,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: 10,
                    }}
                >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        {/* Search */}
                        <Input
                            placeholder="Tìm kiếm công việc, khách hàng, IP..."
                            prefix={<Search size={14} style={{ color: '#94a3b8' }} />}
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            style={{ width: 240, borderRadius: 8 }}
                            allowClear
                        />

                        {/* Channel Filter */}
                        <Select
                            value={channelFilter}
                            onChange={setChannelFilter}
                            style={{ width: 130 }}
                            options={[
                                { label: 'Tất cả kênh', value: 'all' },
                                { label: 'Zalo', value: 'zalo' },
                                { label: 'Facebook', value: 'facebook' },
                                { label: 'Telegram', value: 'telegram' },
                                { label: 'Website', value: 'website' },
                            ]}
                        />

                        {/* Priority Filter */}
                        <Select
                            value={priorityFilter}
                            onChange={setPriorityFilter}
                            style={{ width: 140 }}
                            options={[
                                { label: 'Mọi mức ưu tiên', value: 'all' },
                                { label: '🔴 Khẩn cấp', value: 'urgent' },
                                { label: '🟡 Ưu tiên cao', value: 'high' },
                                { label: '🔵 Bình thường', value: 'medium' },
                                { label: '⚪ Thấp', value: 'low' },
                            ]}
                        />

                        {/* Category Filter */}
                        <Select
                            value={categoryFilter}
                            onChange={setCategoryFilter}
                            style={{ width: 150 }}
                            options={[
                                { label: 'Mọi phân loại', value: 'all' },
                                { label: 'Kỹ thuật / Lỗi', value: 'technical' },
                                { label: 'Tư vấn bán hàng', value: 'sales' },
                                { label: 'Thanh toán', value: 'billing' },
                                { label: 'Khiếu nại', value: 'complaint' },
                                { label: 'Hỏi đáp chung', value: 'inquiry' },
                            ]}
                        />
                    </div>

                    {/* View Switcher */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <Radio.Group
                            value={viewMode}
                            onChange={(e) => setViewMode(e.target.value)}
                            buttonStyle="solid"
                            size="middle"
                        >
                            <Radio.Button value="kanban">
                                <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                                    <Kanban size={14} /> Kanban
                                </span>
                            </Radio.Button>
                            <Radio.Button value="list">
                                <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                                    <ListFilter size={14} /> Danh sách
                                </span>
                            </Radio.Button>
                        </Radio.Group>
                    </div>
                </div>

                {/* ── Main Content: Kanban or List View ── */}
                {isLoading ? (
                    <div style={{ textAlign: 'center', padding: '60px 0' }}>
                        <Spin size="large" />
                        <div style={{ marginTop: 12, color: '#64748b' }}>Đang tải danh sách công việc...</div>
                    </div>
                ) : viewMode === 'kanban' ? (
                    /* ── KANBAN BOARD (3 COLUMNS) ── */
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 18, alignItems: 'start' }}>
                        {/* Column 1: Cần xử lý (Todo) */}
                        <div style={{ background: '#f1f5f9', borderRadius: 14, padding: '14px', minHeight: 400 }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14, padding: '0 4px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                    <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#ef4444' }} />
                                    <span style={{ fontWeight: 800, fontSize: 13, color: '#0f172a', textTransform: 'uppercase' }}>
                                        CẦN XỬ LÝ (TODO)
                                    </span>
                                </div>
                                <Tag color="red" style={{ margin: 0, fontWeight: 700, borderRadius: 999 }}>
                                    {todoTasks.length}
                                </Tag>
                            </div>

                            {todoTasks.length === 0 ? (
                                <Empty description="Không có việc cần xử lý" style={{ padding: '40px 0' }} />
                            ) : (
                                todoTasks.map(renderTaskCard)
                            )}
                        </div>

                        {/* Column 2: Đang xử lý (In Progress) */}
                        <div style={{ background: '#fefce8', borderRadius: 14, padding: '14px', minHeight: 400, border: '1px solid #fef08a' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14, padding: '0 4px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                    <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#f59e0b' }} />
                                    <span style={{ fontWeight: 800, fontSize: 13, color: '#854d0e', textTransform: 'uppercase' }}>
                                        ĐANG XỬ LÝ (IN PROGRESS)
                                    </span>
                                </div>
                                <Tag color="orange" style={{ margin: 0, fontWeight: 700, borderRadius: 999 }}>
                                    {inProgressTasks.length}
                                </Tag>
                            </div>

                            {inProgressTasks.length === 0 ? (
                                <Empty description="Chưa có việc đang làm" style={{ padding: '40px 0' }} />
                            ) : (
                                inProgressTasks.map(renderTaskCard)
                            )}
                        </div>

                        {/* Column 3: Đã hoàn tất (Done) */}
                        <div style={{ background: '#f0fdf4', borderRadius: 14, padding: '14px', minHeight: 400, border: '1px solid #bbf7d0' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14, padding: '0 4px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                    <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#16a34a' }} />
                                    <span style={{ fontWeight: 800, fontSize: 13, color: '#166534', textTransform: 'uppercase' }}>
                                        ĐÃ HOÀN TẤT (DONE)
                                    </span>
                                </div>
                                <Tag color="green" style={{ margin: 0, fontWeight: 700, borderRadius: 999 }}>
                                    {resolvedTasks.length}
                                </Tag>
                            </div>

                            {resolvedTasks.length === 0 ? (
                                <Empty description="Chưa có việc hoàn tất" style={{ padding: '40px 0' }} />
                            ) : (
                                resolvedTasks.map(renderTaskCard)
                            )}
                        </div>
                    </div>
                ) : (
                    /* ── LIST VIEW ── */
                    <div style={{ background: '#fff', borderRadius: 14, padding: '16px', border: '1px solid #e2e8f0' }}>
                        {tasks.length === 0 ? (
                            <Empty description="Không có công việc nào" style={{ padding: '60px 0' }} />
                        ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                                {tasks.map(renderTaskCard)}
                            </div>
                        )}
                    </div>
                )}

                {/* ── Modal: AI Báo cáo Ca trực (Shift Summary) ── */}
                <Modal
                    title={
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 16 }}>
                            <Sparkles size={18} style={{ color: '#6366f1' }} />
                            <span>Báo cáo Tóm tắt Ca trực CSKH (AI Shift Report)</span>
                        </div>
                    }
                    open={isSummaryModalOpen}
                    onCancel={() => setIsSummaryModalOpen(false)}
                    footer={[
                        <Button key="copy" icon={<Copy size={14} />} onClick={copySummary}>
                            Sao chép báo cáo
                        </Button>,
                        <Button key="refresh" icon={<RotateCcw size={14} />} onClick={() => refetchSummary()}>
                            Làm mới
                        </Button>,
                        <Button key="close" type="primary" onClick={() => setIsSummaryModalOpen(false)}>
                            Đóng
                        </Button>,
                    ]}
                    width={680}
                >
                    {isSummaryLoading ? (
                        <div style={{ textAlign: 'center', padding: '40px 0' }}>
                            <Spin />
                            <div style={{ marginTop: 10, color: '#64748b' }}>AI đang tổng hợp và phân tích các công việc tồn đọng...</div>
                        </div>
                    ) : shiftSummary ? (
                        <div style={{ padding: '10px 0' }}>
                            <div
                                style={{
                                    background: '#f8fafc',
                                    padding: '16px',
                                    borderRadius: 10,
                                    border: '1px solid #e2e8f0',
                                    fontSize: 13,
                                    lineHeight: 1.6,
                                    whiteSpace: 'pre-wrap',
                                    color: '#1e293b',
                                }}
                            >
                                {shiftSummary.summaryMarkdown}
                            </div>
                            <div style={{ marginTop: 12, fontSize: 11, color: '#94a3b8', textAlign: 'right' }}>
                                Cập nhật lúc: {new Date(shiftSummary.generatedAt).toLocaleString('vi-VN')}
                            </div>
                        </div>
                    ) : (
                        <Empty description="Không có dữ liệu báo cáo" />
                    )}
                </Modal>

                {/* ── Modal: Tạo công việc mới ── */}
                <Modal
                    title="Tạo công việc CSKH mới"
                    open={isCreateModalOpen}
                    onCancel={() => setIsCreateModalOpen(false)}
                    onOk={() => createForm.submit()}
                    okText="Tạo việc"
                    cancelText="Hủy"
                    confirmLoading={createTaskMutation.isPending}
                >
                    <Form
                        form={createForm}
                        layout="vertical"
                        onFinish={handleCreateTask}
                        initialValues={{
                            priority: 'medium',
                            category: 'general',
                            channel: 'zalo',
                            status: 'todo',
                        }}
                    >
                        <Form.Item
                            name="title"
                            label="Tiêu đề công việc"
                            rules={[{ required: true, message: 'Vui lòng nhập tiêu đề' }]}
                        >
                            <Input placeholder="VD: Khách cần cấp link active Gemini Pro 5TB" />
                        </Form.Item>

                        <Form.Item name="customerName" label="Tên khách hàng">
                            <Input placeholder="VD: Anh Nam (Zalo)" />
                        </Form.Item>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                            <Form.Item name="channel" label="Kênh">
                                <Select
                                    options={[
                                        { label: 'Zalo', value: 'zalo' },
                                        { label: 'Facebook', value: 'facebook' },
                                        { label: 'Telegram', value: 'telegram' },
                                        { label: 'Website', value: 'website' },
                                    ]}
                                />
                            </Form.Item>

                            <Form.Item name="priority" label="Mức ưu tiên">
                                <Select
                                    options={[
                                        { label: '🔴 Khẩn cấp', value: 'urgent' },
                                        { label: '🟡 Ưu tiên cao', value: 'high' },
                                        { label: '🔵 Bình thường', value: 'medium' },
                                        { label: '⚪ Thấp', value: 'low' },
                                    ]}
                                />
                            </Form.Item>
                        </div>

                        <Form.Item name="category" label="Phân loại">
                            <Select
                                options={[
                                    { label: 'Kỹ thuật / Lỗi', value: 'technical' },
                                    { label: 'Tư vấn bán hàng', value: 'sales' },
                                    { label: 'Thanh toán', value: 'billing' },
                                    { label: 'Khiếu nại', value: 'complaint' },
                                    { label: 'Hỏi đáp chung', value: 'inquiry' },
                                ]}
                            />
                        </Form.Item>

                        <Form.Item name="description" label="Chi tiết vấn đề / Ghi chú">
                            <Input.TextArea rows={3} placeholder="Mô tả chi tiết vấn đề khách gặp phải..." />
                        </Form.Item>

                        <Form.Item name="suggestedAction" label="Hành động gợi ý cho CSKH">
                            <Input placeholder="VD: Gửi link kích hoạt mới và xác nhận với khách" />
                        </Form.Item>
                    </Form>
                </Modal>
            </div>
        </AppLayout>
    );
}
