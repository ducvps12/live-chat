/* eslint-disable @typescript-eslint/no-explicit-any */
import React, { useState, useEffect, useCallback } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import {
    Card,
    Table,
    Button,
    Tag,
    Switch,
    Modal,
    Form,
    Input,
    InputNumber,
    Space,
    Typography,
    Tooltip,
    Badge,
    Spin,
    message,
    Tabs,
    Divider,
    Alert,
} from 'antd';
import {
    ShieldCheck,
    ShieldAlert,
    Users,
    MessageSquare,
    Zap,
    Trash2,
    RefreshCw,
    UserCheck,
    Send,
    Flame,
    CheckCircle2,
    AlertTriangle,
    Eye,
    Sliders,
} from 'lucide-react';
import AppLayout from '../../../components/layout/AppLayout';
import { zaloService } from '../../../services/zalo.service';

const { Title, Text, Paragraph } = Typography;

interface ZaloGroup {
    groupId: string;
    name: string;
    avatar: string;
    memberCount: number;
    creatorId?: string;
    description?: string;
}

interface AuditLogItem {
    id: string;
    workspaceId: string;
    groupId: string;
    groupName: string;
    senderId: string;
    senderName: string;
    content: string;
    category: string;
    actionTaken: string;
    timestamp: string;
}

export default function WorkspaceGroupsPage() {
    const router = useRouter();
    const workspaceId = typeof router.query.workspaceId === 'string' ? router.query.workspaceId : '';

    const [loading, setLoading] = useState(true);
    const [groups, setGroups] = useState<ZaloGroup[]>([]);
    const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
    const [stats, setStats] = useState({
        totalGroups: 0,
        totalMembers: 0,
        totalSpamBlocked: 0,
        kickedCount: 0,
    });

    // Config modal
    const [selectedGroup, setSelectedGroup] = useState<ZaloGroup | null>(null);
    const [configModalOpen, setConfigModalOpen] = useState(false);
    const [configLoading, setConfigLoading] = useState(false);
    const [configForm] = Form.useForm();

    // Simulator
    const [simPrompt, setSimPrompt] = useState('Có ô nào buff fl tt k');
    const [simSender, setSimSender] = useState('Nguyễn Duy Mạnh');
    const [simResult, setSimResult] = useState<any>(null);
    const [simLoading, setSimLoading] = useState(false);

    // Group-specific state (cached in memory)
    const [groupSettingsMap, setGroupSettingsMap] = useState<Record<string, any>>({});

    const fetchData = useCallback(async () => {
        if (!workspaceId) return;
        setLoading(true);
        try {
            const [groupsRes, auditRes] = await Promise.all([
                zaloService.getGroups(workspaceId).catch(() => ({ data: { items: [] } })),
                zaloService.getGroupAuditLogs(workspaceId).catch(() => ({ data: { logs: [] } })),
            ]);

            const groupItems: ZaloGroup[] = groupsRes?.data?.items || [];
            const logs: AuditLogItem[] = auditRes?.data?.logs || [];

            setGroups(groupItems);
            setAuditLogs(logs);

            const totalMembers = groupItems.reduce((acc, g) => acc + (g.memberCount || 0), 0);
            const totalBlocked = logs.length;
            const kicked = logs.filter(l => l.actionTaken === 'kicked').length;

            setStats({
                totalGroups: groupItems.length,
                totalMembers,
                totalSpamBlocked: totalBlocked,
                kickedCount: kicked,
            });
        } catch (err: any) {
            console.error('Fetch error:', err);
        } finally {
            setLoading(false);
        }
    }, [workspaceId]);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    const handleOpenSettings = async (group: ZaloGroup) => {
        setSelectedGroup(group);
        setConfigModalOpen(true);
        setConfigLoading(true);
        try {
            const res = await zaloService.getGroupSettings(workspaceId, group.groupId);
            const moderation = res?.data?.moderation || {};
            const engagement = res?.data?.engagement || {};

            configForm.setFieldsValue({
                antiSpamEnabled: moderation.antiSpamEnabled ?? true,
                autoDeleteSpam: moderation.autoDeleteSpam ?? true,
                autoKickSpammers: moderation.autoKickSpammers ?? true,
                antiFloodEnabled: moderation.antiFloodEnabled ?? true,
                customBannedKeywords: (moderation.customBannedKeywords || []).join(', '),
                engagementEnabled: engagement.engagementEnabled ?? true,
                botNameInGroup: engagement.botNameInGroup || 'Phạm Trọng Dương',
                cooldownSeconds: engagement.cooldownSeconds ?? 45,
                respondToDirectMention: engagement.respondToDirectMention ?? true,
                respondToServiceInquiries: engagement.respondToServiceInquiries ?? true,
                respondToTechSpark: engagement.respondToTechSpark ?? true,
            });
        } catch {
            message.error('Không thể tải cấu hình nhóm.');
        } finally {
            setConfigLoading(false);
        }
    };

    const handleSaveSettings = async () => {
        if (!selectedGroup) return;
        try {
            const values = await configForm.validateFields();
            const moderation = {
                antiSpamEnabled: values.antiSpamEnabled,
                autoDeleteSpam: values.autoDeleteSpam,
                autoKickSpammers: values.autoKickSpammers,
                antiFloodEnabled: values.antiFloodEnabled,
                customBannedKeywords: values.customBannedKeywords
                    ? values.customBannedKeywords.split(',').map((s: string) => s.trim()).filter(Boolean)
                    : [],
            };
            const engagement = {
                engagementEnabled: values.engagementEnabled,
                botNameInGroup: values.botNameInGroup,
                cooldownSeconds: values.cooldownSeconds,
                respondToDirectMention: values.respondToDirectMention,
                respondToServiceInquiries: values.respondToServiceInquiries,
                respondToTechSpark: values.respondToTechSpark,
            };

            await zaloService.saveGroupSettings(workspaceId, selectedGroup.groupId, { moderation, engagement });
            message.success('Đã lưu cấu hình nhóm thành công!');
            setConfigModalOpen(false);
            fetchData();
        } catch (err: any) {
            message.error(err?.response?.data?.error || 'Lỗi khi lưu cấu hình');
        }
    };

    const handleRunSimulation = async () => {
        if (!simPrompt.trim()) return;
        setSimLoading(true);
        try {
            const res = await zaloService.simulateGroupEngagement(workspaceId, {
                senderName: simSender,
                content: simPrompt,
            });
            setSimResult(res?.data);
        } catch {
            message.error('Mô phỏng thất bại.');
        } finally {
            setSimLoading(false);
        }
    };

    const logColumns = [
        {
            title: 'Thời gian',
            dataIndex: 'timestamp',
            key: 'timestamp',
            width: 140,
            render: (t: string) => new Date(t).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        },
        {
            title: 'Nhóm',
            dataIndex: 'groupName',
            key: 'groupName',
            render: (text: string) => <Text strong>{text || 'Nhóm Zalo'}</Text>,
        },
        {
            title: 'Thành viên',
            dataIndex: 'senderName',
            key: 'senderName',
            render: (text: string) => <Tag color="blue">{text || 'Ẩn danh'}</Tag>,
        },
        {
            title: 'Nội dung vi phạm',
            dataIndex: 'content',
            key: 'content',
            render: (text: string) => (
                <Text type="danger" style={{ maxWidth: 300, wordBreak: 'break-word' }}>
                    {text}
                </Text>
            ),
        },
        {
            title: 'Loại vi phạm',
            dataIndex: 'category',
            key: 'category',
            render: (cat: string) => {
                const map: Record<string, { label: string; color: string }> = {
                    gambling: { label: 'Cờ bạc / Tài xỉu', color: 'red' },
                    telegram_spam: { label: 'Kéo nhóm Telegram', color: 'orange' },
                    fraud_job: { label: 'Lừa đảo CTV', color: 'magenta' },
                    nsfw: { label: 'Nhạy cảm 18+', color: 'purple' },
                    flood: { label: 'Spam dồn dập (Flood)', color: 'volcano' },
                    custom_banned: { label: 'Từ khóa cấm', color: 'gold' },
                };
                const item = map[cat] || { label: cat, color: 'default' };
                return <Tag color={item.color}>{item.label}</Tag>;
            },
        },
        {
            title: 'Hành động',
            dataIndex: 'actionTaken',
            key: 'actionTaken',
            render: (act: string) => {
                if (act === 'kicked') return <Tag color="error">Đã kick khỏi nhóm</Tag>;
                if (act === 'deleted') return <Tag color="warning">Đã xóa tin nhắn</Tag>;
                return <Tag color="default">Đã ghi nhận</Tag>;
            },
        },
    ];

    return (
        <AppLayout headerTitle="Audit & Bảo Vệ Nhóm Zalo">
            <Head>
                <title>Audit & Bảo Vệ Nhóm Zalo | NemarkChat CRM</title>
            </Head>

            <div style={{ padding: '20px 28px', maxWidth: 1400, margin: '0 auto' }}>
                {/* ── Hero Banner ── */}
                <div style={{
                    background: 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)',
                    borderRadius: 16,
                    padding: '24px 32px',
                    color: '#fff',
                    marginBottom: 24,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 16,
                    boxShadow: '0 4px 20px rgba(0, 0, 0, 0.15)',
                }}>
                    <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                            <span style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 6,
                                padding: '4px 10px',
                                background: 'rgba(59, 130, 246, 0.2)',
                                border: '1px solid rgba(59, 130, 246, 0.4)',
                                borderRadius: 20,
                                fontSize: 12,
                                fontWeight: 600,
                                color: '#93c5fd',
                            }}>
                                <ShieldCheck size={14} /> Group Anti-Spam Shield & Social Engagement
                            </span>
                        </div>
                        <h2 style={{ color: '#fff', margin: '0 0 6px', fontSize: 22, fontWeight: 700 }}>
                            Audit & Bảo Vệ Nhóm Zalo (Phong cách Phạm Trọng Dương)
                        </h2>
                        <p style={{ color: '#94a3b8', margin: 0, fontSize: 13, maxWidth: 700 }}>
                            Tự động kiểm duyệt tin nhắn rác (cờ bạc, tài xỉu, kéo mem Telegram), thu hồi tin nhắn và kick kẻ quấy phá.
                            Đồng thời chả vờ tương tác bắt chuyện tự nhiên 100% như chủ shop để cộng đồng luôn sôi động!
                        </p>
                    </div>

                    <Space size="middle">
                        <Button
                            icon={<RefreshCw size={14} />}
                            onClick={fetchData}
                            loading={loading}
                            style={{
                                background: 'rgba(255, 255, 255, 0.1)',
                                borderColor: 'rgba(255, 255, 255, 0.2)',
                                color: '#fff',
                                borderRadius: 10,
                                height: 38,
                                fontWeight: 600,
                            }}
                        >
                            Làm mới
                        </Button>
                    </Space>
                </div>

                {/* ── Stats Metric Cards ── */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16, marginBottom: 24 }}>
                    <Card style={{ borderRadius: 12, border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                            <div style={{ width: 44, height: 44, borderRadius: 10, background: '#eff6ff', color: '#2563eb', display: 'grid', placeItems: 'center' }}>
                                <Users size={22} />
                            </div>
                            <div>
                                <Text type="secondary" style={{ fontSize: 12 }}>Nhóm đang quản lý</Text>
                                <div style={{ fontSize: 22, fontWeight: 700, color: '#1e293b' }}>{stats.totalGroups}</div>
                            </div>
                        </div>
                    </Card>

                    <Card style={{ borderRadius: 12, border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                            <div style={{ width: 44, height: 44, borderRadius: 10, background: '#f0fdf4', color: '#16a34a', display: 'grid', placeItems: 'center' }}>
                                <UserCheck size={22} />
                            </div>
                            <div>
                                <Text type="secondary" style={{ fontSize: 12 }}>Tổng thành viên</Text>
                                <div style={{ fontSize: 22, fontWeight: 700, color: '#1e293b' }}>{stats.totalMembers}</div>
                            </div>
                        </div>
                    </Card>

                    <Card style={{ borderRadius: 12, border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                            <div style={{ width: 44, height: 44, borderRadius: 10, background: '#fef2f2', color: '#dc2626', display: 'grid', placeItems: 'center' }}>
                                <ShieldAlert size={22} />
                            </div>
                            <div>
                                <Text type="secondary" style={{ fontSize: 12 }}>Spam đã tự động chặn</Text>
                                <div style={{ fontSize: 22, fontWeight: 700, color: '#dc2626' }}>{stats.totalSpamBlocked}</div>
                            </div>
                        </div>
                    </Card>

                    <Card style={{ borderRadius: 12, border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                            <div style={{ width: 44, height: 44, borderRadius: 10, background: '#fffbeb', color: '#d97706', display: 'grid', placeItems: 'center' }}>
                                <Flame size={22} />
                            </div>
                            <div>
                                <Text type="secondary" style={{ fontSize: 12 }}>Kẻ quấy phá đã Kick</Text>
                                <div style={{ fontSize: 22, fontWeight: 700, color: '#d97706' }}>{stats.kickedCount}</div>
                            </div>
                        </div>
                    </Card>
                </div>

                <Tabs defaultActiveKey="groups" size="large" items={[
                    {
                        key: 'groups',
                        label: (
                            <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <Users size={16} /> Danh sách Nhóm Zalo ({groups.length})
                            </span>
                        ),
                        children: (
                            <Card style={{ borderRadius: 12, border: '1px solid #e2e8f0' }}>
                                {groups.length === 0 && !loading ? (
                                    <div style={{ textAlign: 'center', padding: '40px 0' }}>
                                        <Users size={40} style={{ color: '#94a3b8', marginBottom: 12 }} />
                                        <Title level={4} style={{ color: '#475569', margin: 0 }}>Chưa phát hiện nhóm Zalo nào</Title>
                                        <Paragraph type="secondary" style={{ maxWidth: 450, margin: '8px auto 16px' }}>
                                            Hãy đảm bảo tài khoản Zalo của bạn đang trực tuyến và đã tham gia ít nhất 1 nhóm.
                                        </Paragraph>
                                    </div>
                                ) : (
                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: 16 }}>
                                        {groups.map(group => (
                                            <div
                                                key={group.groupId}
                                                style={{
                                                    borderRadius: 12,
                                                    border: '1px solid #e2e8f0',
                                                    padding: 18,
                                                    background: '#fff',
                                                    boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
                                                    display: 'flex',
                                                    flexDirection: 'column',
                                                    justifyContent: 'space-between',
                                                    gap: 16,
                                                }}
                                            >
                                                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                                                    <img
                                                        src={group.avatar || 'https://via.placeholder.com/48'}
                                                        alt=""
                                                        style={{ width: 46, height: 46, borderRadius: 12, objectFit: 'cover', border: '1px solid #cbd5e1' }}
                                                    />
                                                    <div style={{ minWidth: 0, flex: 1 }}>
                                                        <h4 style={{ margin: '0 0 4px', fontSize: 15, fontWeight: 700, color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                            {group.name}
                                                        </h4>
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#64748b' }}>
                                                            <Users size={13} />
                                                            <span>{group.memberCount} thành viên</span>
                                                            <span style={{ margin: '0 4px' }}>•</span>
                                                            <Badge status="success" text="Đang bảo vệ" />
                                                        </div>
                                                    </div>
                                                </div>

                                                <div style={{ background: '#f8fafc', borderRadius: 8, padding: '10px 12px', fontSize: 12, color: '#475569' }}>
                                                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                                                        <span>Shield Chống Spam:</span>
                                                        <Text strong style={{ color: '#16a34a' }}>Đang Bật</Text>
                                                    </div>
                                                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                                        <span>Tương tác giữ nhiệt:</span>
                                                        <Text strong style={{ color: '#2563eb' }}>Văn phong Phạm Trọng Dương</Text>
                                                    </div>
                                                </div>

                                                <div style={{ display: 'flex', gap: 8 }}>
                                                    <Button
                                                        type="primary"
                                                        icon={<Sliders size={14} />}
                                                        onClick={() => handleOpenSettings(group)}
                                                        style={{ flex: 1, borderRadius: 8, height: 34, fontWeight: 600 }}
                                                    >
                                                        Cấu hình Nhóm
                                                    </Button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </Card>
                        ),
                    },
                    {
                        key: 'audit-logs',
                        label: (
                            <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <ShieldAlert size={16} /> Live Spam Audit Log ({auditLogs.length})
                            </span>
                        ),
                        children: (
                            <Card style={{ borderRadius: 12, border: '1px solid #e2e8f0' }}>
                                <Table
                                    columns={logColumns}
                                    dataSource={auditLogs}
                                    rowKey="id"
                                    pagination={{ pageSize: 10 }}
                                    locale={{ emptyText: 'Chưa phát hiện vụ spam nào trong nhóm. Hệ thống hoạt động an toàn.' }}
                                />
                            </Card>
                        ),
                    },
                    {
                        key: 'simulator',
                        label: (
                            <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <Zap size={16} /> Kiểm Thử Văn Phong Tương Tác
                            </span>
                        ),
                        children: (
                            <Card style={{ borderRadius: 12, border: '1px solid #e2e8f0' }}>
                                <Alert
                                    message="Mô phỏng phản hồi tương tác nhóm theo văn phong Phạm Trọng Dương"
                                    description="Hệ thống học theo 100% DNA câu chữ thực tế từ 2 ảnh bạn cung cấp: cực ngắn gọn (3-10 từ), viết tắt tự nhiên ('b', 'k', 'đc', 'bt', 'lm', 'tt'), dẫn dắt về thientongtai.com khi hỏi dịch vụ và quote reply."
                                    type="info"
                                    showIcon
                                    style={{ marginBottom: 20 }}
                                />

                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24 }}>
                                    <div>
                                        <h4 style={{ marginBottom: 12 }}>Thành viên nhóm gửi tin nhắn:</h4>
                                        <div style={{ marginBottom: 12 }}>
                                            <Text type="secondary" style={{ fontSize: 12 }}>Tên thành viên:</Text>
                                            <Input
                                                value={simSender}
                                                onChange={e => setSimSender(e.target.value)}
                                                placeholder="VD: Nguyễn Duy Mạnh"
                                                style={{ marginTop: 4, borderRadius: 8 }}
                                            />
                                        </div>

                                        <div style={{ marginBottom: 16 }}>
                                            <Text type="secondary" style={{ fontSize: 12 }}>Nội dung câu chat:</Text>
                                            <Input.TextArea
                                                rows={3}
                                                value={simPrompt}
                                                onChange={e => setSimPrompt(e.target.value)}
                                                placeholder="VD: Có ô nào buff fl tt k"
                                                style={{ marginTop: 4, borderRadius: 8 }}
                                            />
                                        </div>

                                        <Space wrap style={{ marginBottom: 16 }}>
                                            <Button size="small" onClick={() => { setSimSender('Nguyễn Duy Mạnh'); setSimPrompt('Có ô nào buff fl tt k'); }}>
                                                Mẫu 1: Buff follow TikTok
                                            </Button>
                                            <Button size="small" onClick={() => { setSimSender('Huy Lê'); setSimPrompt('@Phạm Trọng Dương a lm ko'); }}>
                                                Mẫu 2: Tag hỏi làm không
                                            </Button>
                                            <Button size="small" onClick={() => { setSimSender('Ann'); setSimPrompt('@Huy Lê này làm dễ mà bác'); }}>
                                                Mẫu 3: Bàn về tool / crack
                                            </Button>
                                            <Button size="small" onClick={() => { setSimSender('Quốc Tuấn'); setSimPrompt('1 thang gravity la nhieu anh'); }}>
                                                Mẫu 4: Hỏi giá Antigravity
                                            </Button>
                                        </Space>

                                        <div>
                                            <Button
                                                type="primary"
                                                icon={<Send size={14} />}
                                                onClick={handleRunSimulation}
                                                loading={simLoading}
                                                style={{ borderRadius: 8, height: 38, fontWeight: 600 }}
                                            >
                                                Mô Phỏng Phản Hồi
                                            </Button>
                                        </div>
                                    </div>

                                    <div>
                                        <h4 style={{ marginBottom: 12 }}>Kết quả phản hồi của Bot (Văn phong Phạm Trọng Dương):</h4>
                                        {simResult ? (
                                            <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 12, padding: 20 }}>
                                                <div style={{ marginBottom: 12 }}>
                                                    <Tag color={simResult.trigger?.shouldEngage ? 'green' : 'orange'}>
                                                        {simResult.trigger?.shouldEngage ? 'Đủ điều kiện tương tác' : 'Bỏ qua (Tránh làm phiền)'}
                                                    </Tag>
                                                    {simResult.trigger?.reason && (
                                                        <Text type="secondary" style={{ fontSize: 12 }}>({simResult.trigger.reason})</Text>
                                                    )}
                                                </div>

                                                {/* Simulated Zalo Quote Bubble */}
                                                <div style={{
                                                    background: '#e0f2fe',
                                                    borderRadius: 12,
                                                    padding: 14,
                                                    border: '1px solid #bae6fd',
                                                    maxWidth: 400,
                                                    marginLeft: 'auto',
                                                }}>
                                                    {/* Quoted block */}
                                                    <div style={{
                                                        background: 'rgba(255, 255, 255, 0.7)',
                                                        borderRadius: 6,
                                                        padding: '6px 10px',
                                                        fontSize: 12,
                                                        color: '#0369a1',
                                                        borderLeft: '3px solid #0284c7',
                                                        marginBottom: 8,
                                                    }}>
                                                        <div style={{ fontWeight: 600 }}>{simSender}</div>
                                                        <div style={{ color: '#334155' }}>{simPrompt}</div>
                                                    </div>

                                                    {/* Bot response */}
                                                    <div style={{ color: '#0f172a', fontWeight: 600, fontSize: 14 }}>
                                                        {simResult.reply}
                                                    </div>
                                                </div>
                                            </div>
                                        ) : (
                                            <div style={{ background: '#f8fafc', border: '1px dashed #cbd5e1', borderRadius: 12, padding: 30, textAlign: 'center', color: '#94a3b8' }}>
                                                Bấm "Mô Phỏng Phản Hồi" để xem bot phản hồi trích dẫn chuẩn người thật
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </Card>
                        ),
                    },
                ]} />

                {/* ── Settings Drawer / Modal ── */}
                <Modal
                    title={`Cấu hình Bảo vệ & Tương tác: ${selectedGroup?.name || 'Nhóm Zalo'}`}
                    open={configModalOpen}
                    onCancel={() => setConfigModalOpen(false)}
                    onOk={handleSaveSettings}
                    okText="Lưu cấu hình"
                    cancelText="Hủy"
                    width={640}
                >
                    <Spin spinning={configLoading}>
                        <Form form={configForm} layout="vertical">
                            <Divider titlePlacement="start" style={{ margin: '12px 0 16px', fontSize: 13, color: '#dc2626' }}>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                    <ShieldAlert size={14} /> Shield Chống Spam & Lừa Đảo
                                </span>
                            </Divider>

                            <Form.Item name="antiSpamEnabled" label="Bật Khiên Bảo Vệ Nhóm (Anti-Spam Shield)" valuePropName="checked">
                                <Switch />
                            </Form.Item>

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                                <Form.Item name="autoDeleteSpam" label="Tự động thu hồi / xóa tin nhắn spam" valuePropName="checked">
                                    <Switch />
                                </Form.Item>

                                <Form.Item name="autoKickSpammers" label="Tự động kick thành viên spam/lừa đảo" valuePropName="checked">
                                    <Switch />
                                </Form.Item>
                            </div>

                            <Form.Item name="antiFloodEnabled" label="Chống spam dồn dập (Anti-Flood >3 tin/5s)" valuePropName="checked">
                                <Switch />
                            </Form.Item>

                            <Form.Item name="customBannedKeywords" label="Từ khóa cấm bổ sung (cách nhau bởi dấu phẩy)">
                                <Input.TextArea rows={2} placeholder="VD: cho vay, vay tien, ban clone" />
                            </Form.Item>

                            <Divider titlePlacement="start" style={{ margin: '16px 0', fontSize: 13, color: '#2563eb' }}>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                    <MessageSquare size={14} /> Bot Tương Tác Bắt Chuyện (Persona Phạm Trọng Dương)
                                </span>
                            </Divider>

                            <Form.Item name="engagementEnabled" label="Bật Bot Tương Tác Giữ Nhiệt Nhóm" valuePropName="checked">
                                <Switch />
                            </Form.Item>

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                                <Form.Item name="botNameInGroup" label="Tên hiển thị để nhận diện @Tag">
                                    <Input placeholder="Phạm Trọng Dương" />
                                </Form.Item>

                                <Form.Item name="cooldownSeconds" label="Thời gian giãn cách (Cooldown)">
                                    <InputNumber min={15} max={300} addonAfter="giây" style={{ width: '100%' }} />
                                </Form.Item>
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                                <Form.Item name="respondToDirectMention" label="Trả lời khi được @Tag / Quote" valuePropName="checked">
                                    <Switch />
                                </Form.Item>

                                <Form.Item name="respondToServiceInquiries" label="Dẫn về thientongtai.com khi hỏi buff/dịch vụ" valuePropName="checked">
                                    <Switch />
                                </Form.Item>
                            </div>

                            <Form.Item name="respondToTechSpark" label="Châm ngòi chém gió kỹ thuật (tool/crack/file)" valuePropName="checked">
                                <Switch />
                            </Form.Item>
                        </Form>
                    </Spin>
                </Modal>
            </div>
        </AppLayout>
    );
}
