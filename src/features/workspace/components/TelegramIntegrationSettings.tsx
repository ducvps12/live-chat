import React, { useState } from 'react';
import Link from 'next/link';
import { Spin, Modal, Form, Input, Button, message, Popconfirm, Tag, Tooltip } from 'antd';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { httpClient } from '../../../lib/http/client';
import {
    Send,
    Bot,
    Plus,
    Trash2,
    ExternalLink,
    CheckCircle2,
    AlertCircle,
    Inbox,
    RefreshCw,
    Copy,
    Info,
    ShieldCheck,
    MessageSquare,
} from 'lucide-react';

interface TelegramBotItem {
    id: string;
    botId: string;
    botName: string;
    botUsername: string;
    status: 'active' | 'disconnected' | 'error';
    lastActiveAt: string;
    createdAt: string;
}

export default function TelegramIntegrationSettings({ workspaceId }: { workspaceId: string }) {
    const [connectModalOpen, setConnectModalOpen] = useState(false);
    const [form] = Form.useForm();
    const queryClient = useQueryClient();

    // Fetch bots list
    const { data: bots = [], isLoading, refetch } = useQuery<TelegramBotItem[]>({
        queryKey: ['telegram', 'bots', workspaceId],
        queryFn: async () => {
            const res = await httpClient.get(`/workspaces/${workspaceId}/telegram/bots`);
            return res.data?.data || [];
        },
        enabled: !!workspaceId,
    });

    // Connect bot mutation
    const connectMutation = useMutation({
        mutationFn: async (botToken: string) => {
            const res = await httpClient.post(`/workspaces/${workspaceId}/telegram/connect`, { botToken });
            return res.data;
        },
        onSuccess: (res) => {
            const botName = res?.data?.bot?.botName || 'Telegram Bot';
            const username = res?.data?.bot?.botUsername ? `@${res.data.bot.botUsername}` : '';
            message.success(`Đã kết nối thành công bot ${botName} ${username}!`);
            setConnectModalOpen(false);
            form.resetFields();
            queryClient.invalidateQueries({ queryKey: ['telegram', 'bots', workspaceId] });
        },
        onError: (err: any) => {
            const errMsg = err?.response?.data?.error || err?.message || 'Không thể kết nối Telegram Bot. Vui lòng kiểm tra lại Token.';
            message.error(errMsg);
        },
    });

    // Disconnect bot mutation
    const disconnectMutation = useMutation({
        mutationFn: async (botDbId: string) => {
            const res = await httpClient.delete(`/workspaces/${workspaceId}/telegram/bots/${botDbId}`);
            return res.data;
        },
        onSuccess: () => {
            message.success('Đã ngắt kết nối Telegram Bot');
            queryClient.invalidateQueries({ queryKey: ['telegram', 'bots', workspaceId] });
        },
        onError: (err: any) => {
            message.error(err?.response?.data?.error || 'Lỗi khi ngắt kết nối');
        },
    });

    const handleConnectSubmit = async (values: { botToken: string }) => {
        connectMutation.mutate(values.botToken.trim());
    };

    const activeBots = bots.filter(b => b.status === 'active').length;

    return (
        <div style={{ background: '#fff', borderRadius: 16, border: '1px solid #e2e8f0', overflow: 'hidden' }}>
            {/* Header */}
            <div style={{ padding: '20px 24px', borderBottom: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                    <div
                        style={{
                            width: 44,
                            height: 44,
                            borderRadius: 12,
                            background: 'linear-gradient(135deg, #229ED9, #0088cc)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: '#fff',
                            boxShadow: '0 4px 12px rgba(34, 158, 217, 0.25)',
                        }}
                    >
                        <Send size={22} style={{ transform: 'translate(-1px, 1px)' }} />
                    </div>
                    <div>
                        <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#0f172a' }}>
                            Tích hợp Telegram Bot
                        </h3>
                        <p style={{ margin: '2px 0 0', fontSize: 13, color: '#64748b' }}>
                            Kết nối Bot Telegram để nhận và trả lời tin nhắn của khách hàng trực tiếp trong Inbox CSKH.
                        </p>
                    </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <Button
                        icon={<RefreshCw size={14} />}
                        onClick={() => refetch()}
                        loading={isLoading}
                        style={{ borderRadius: 8 }}
                    >
                        Làm mới
                    </Button>
                    <Button
                        type="primary"
                        icon={<Plus size={15} />}
                        onClick={() => setConnectModalOpen(true)}
                        style={{
                            borderRadius: 8,
                            background: '#229ED9',
                            borderColor: '#229ED9',
                            fontWeight: 600,
                        }}
                    >
                        Kết nối Bot mới
                    </Button>
                </div>
            </div>

            {/* Content body */}
            <div style={{ padding: 24 }}>
                {isLoading ? (
                    <div style={{ padding: '40px 0', textAlign: 'center' }}>
                        <Spin size="large" />
                    </div>
                ) : (
                    <>
                        {/* Summary Metrics */}
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12, marginBottom: 24 }}>
                            <div style={{ padding: '16px', borderRadius: 12, background: '#f8fafc', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: 12 }}>
                                <div style={{ width: 38, height: 38, borderRadius: 10, background: '#e0f2fe', color: '#0284c7', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                    <Bot size={20} />
                                </div>
                                <div>
                                    <div style={{ fontSize: 20, fontWeight: 800, color: '#0f172a' }}>{bots.length}</div>
                                    <div style={{ fontSize: 12, color: '#64748b', fontWeight: 500 }}>Bot đã kết nối</div>
                                </div>
                            </div>
                            <div style={{ padding: '16px', borderRadius: 12, background: '#f8fafc', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: 12 }}>
                                <div style={{ width: 38, height: 38, borderRadius: 10, background: '#ecfdf5', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                    <CheckCircle2 size={20} />
                                </div>
                                <div>
                                    <div style={{ fontSize: 20, fontWeight: 800, color: '#059669' }}>{activeBots}</div>
                                    <div style={{ fontSize: 12, color: '#64748b', fontWeight: 500 }}>Đang hoạt động</div>
                                </div>
                            </div>
                            <div style={{ padding: '16px', borderRadius: 12, background: '#f8fafc', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: 12 }}>
                                <div style={{ width: 38, height: 38, borderRadius: 10, background: '#f5f3ff', color: '#7c3aed', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                    <ShieldCheck size={20} />
                                </div>
                                <div>
                                    <div style={{ fontSize: 20, fontWeight: 800, color: '#7c3aed' }}>100% Miễn phí</div>
                                    <div style={{ fontSize: 12, color: '#64748b', fontWeight: 500 }}>Telegram Bot API</div>
                                </div>
                            </div>
                        </div>

                        {/* Bots List */}
                        {bots.length === 0 ? (
                            <div
                                style={{
                                    textAlign: 'center',
                                    padding: '48px 24px',
                                    borderRadius: 12,
                                    border: '1px dashed #cbd5e1',
                                    background: '#fafafa',
                                }}
                            >
                                <div
                                    style={{
                                        width: 56,
                                        height: 56,
                                        borderRadius: 16,
                                        background: '#e0f2fe',
                                        color: '#0284c7',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        marginBottom: 14,
                                    }}
                                >
                                    <Bot size={28} />
                                </div>
                                <h4 style={{ margin: '0 0 6px', fontSize: 15, fontWeight: 700, color: '#1e293b' }}>
                                    Chưa có Telegram Bot nào được kết nối
                                </h4>
                                <p style={{ margin: '0 0 20px', fontSize: 13, color: '#64748b', maxWidth: 460, marginLeft: 'auto', marginRight: 'auto', lineHeight: 1.5 }}>
                                    Tạo bot miễn phí qua <strong>@BotFather</strong> trên Telegram trong 1 phút, sau đó dán Bot Token vào đây để bắt đầu nhận tin nhắn khách hàng.
                                </p>
                                <Button
                                    type="primary"
                                    icon={<Plus size={15} />}
                                    onClick={() => setConnectModalOpen(true)}
                                    style={{
                                        borderRadius: 8,
                                        background: '#229ED9',
                                        borderColor: '#229ED9',
                                        fontWeight: 600,
                                        height: 38,
                                        padding: '0 20px',
                                    }}
                                >
                                    Kết nối Telegram Bot
                                </Button>
                            </div>
                        ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                                {bots.map((bot) => (
                                    <div
                                        key={bot.id}
                                        style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            padding: '16px 20px',
                                            borderRadius: 12,
                                            border: '1px solid #e2e8f0',
                                            background: '#fff',
                                            transition: 'all 0.15s ease',
                                        }}
                                    >
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                                            <div
                                                style={{
                                                    width: 44,
                                                    height: 44,
                                                    borderRadius: 12,
                                                    background: '#e0f2fe',
                                                    color: '#0284c7',
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    fontWeight: 700,
                                                    fontSize: 16,
                                                }}
                                            >
                                                <Send size={20} />
                                            </div>
                                            <div>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                                    <span style={{ fontSize: 15, fontWeight: 700, color: '#0f172a' }}>
                                                        {bot.botName || 'Telegram Bot'}
                                                    </span>
                                                    {bot.botUsername && (
                                                        <a
                                                            href={`https://t.me/${bot.botUsername}`}
                                                            target="_blank"
                                                            rel="noreferrer"
                                                            style={{
                                                                fontSize: 13,
                                                                fontWeight: 600,
                                                                color: '#0284c7',
                                                                textDecoration: 'none',
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                gap: 3,
                                                            }}
                                                        >
                                                            @{bot.botUsername}
                                                            <ExternalLink size={12} />
                                                        </a>
                                                    )}
                                                    <Tag color={bot.status === 'active' ? 'success' : 'default'} style={{ borderRadius: 12, fontSize: 11 }}>
                                                        {bot.status === 'active' ? '● Đang hoạt động' : 'Mất kết nối'}
                                                    </Tag>
                                                </div>
                                                <div style={{ fontSize: 12, color: '#64748b', marginTop: 3 }}>
                                                    Bot ID: <code style={{ background: '#f1f5f9', padding: '1px 5px', borderRadius: 4 }}>{bot.botId}</code>
                                                    {' · '}
                                                    Kết nối: {new Date(bot.createdAt).toLocaleDateString('vi-VN')}
                                                </div>
                                            </div>
                                        </div>

                                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                            <Link
                                                href={`/workspace/${workspaceId}/inbox?channel=telegram`}
                                                style={{
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    gap: 6,
                                                    padding: '6px 12px',
                                                    borderRadius: 7,
                                                    fontSize: 12,
                                                    fontWeight: 600,
                                                    color: '#0284c7',
                                                    background: '#f0f9ff',
                                                    border: '1px solid #bae6fd',
                                                    textDecoration: 'none',
                                                }}
                                            >
                                                <Inbox size={14} />
                                                Xem trong Inbox
                                            </Link>

                                            <Popconfirm
                                                title="Ngắt kết nối Telegram Bot?"
                                                description="Khách hàng nhắn qua bot này sẽ không chuyển tiếp vào NemarkChat nữa."
                                                onConfirm={() => disconnectMutation.mutate(bot.id)}
                                                okText="Ngắt kết nối"
                                                cancelText="Hủy"
                                                okButtonProps={{ danger: true, loading: disconnectMutation.isPending }}
                                            >
                                                <Button
                                                    danger
                                                    size="small"
                                                    icon={<Trash2 size={14} />}
                                                    style={{ borderRadius: 7 }}
                                                >
                                                    Hủy
                                                </Button>
                                            </Popconfirm>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </>
                )}
            </div>

            {/* Connect Modal */}
            <Modal
                title={
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 16, fontWeight: 700 }}>
                        <Send size={18} style={{ color: '#229ED9' }} />
                        Kết nối Telegram Bot mới
                    </div>
                }
                open={connectModalOpen}
                onCancel={() => setConnectModalOpen(false)}
                footer={null}
                width={520}
            >
                <div style={{ padding: '8px 0 16px' }}>
                    {/* Instructions */}
                    <div style={{ background: '#f0f9ff', border: '1px solid #bae6fd', borderRadius: 10, padding: '12px 14px', marginBottom: 18 }}>
                        <div style={{ fontSize: 13, fontWeight: 700, color: '#0369a1', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                            <Info size={15} />
                            Cách lấy Bot Token từ Telegram:
                        </div>
                        <ol style={{ margin: 0, paddingLeft: 18, fontSize: 12, color: '#334155', lineHeight: 1.6 }}>
                            <li>Mở Telegram và tìm bot chính thức <a href="https://t.me/BotFather" target="_blank" rel="noreferrer" style={{ fontWeight: 700, color: '#0284c7' }}>@BotFather</a></li>
                            <li>Gõ lệnh <code>/newbot</code> và làm theo hướng dẫn để đặt tên bot</li>
                            <li>Copy chuỗi <strong>HTTP API Token</strong> (dạng <code>123456789:ABCdef...</code>) và dán vào ô bên dưới</li>
                        </ol>
                    </div>

                    <Form form={form} layout="vertical" onFinish={handleConnectSubmit}>
                        <Form.Item
                            name="botToken"
                            label={<span style={{ fontWeight: 600 }}>Telegram Bot Token</span>}
                            rules={[
                                { required: true, message: 'Vui lòng nhập Bot Token' },
                                { min: 20, message: 'Bot Token không hợp lệ' },
                            ]}
                        >
                            <Input.Password
                                placeholder="VD: 7123456789:AAFlkB_2u8..."
                                size="large"
                                style={{ borderRadius: 8 }}
                            />
                        </Form.Item>

                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 24 }}>
                            <Button onClick={() => setConnectModalOpen(false)} style={{ borderRadius: 8 }}>
                                Hủy
                            </Button>
                            <Button
                                type="primary"
                                htmlType="submit"
                                loading={connectMutation.isPending}
                                style={{
                                    borderRadius: 8,
                                    background: '#229ED9',
                                    borderColor: '#229ED9',
                                    fontWeight: 600,
                                }}
                            >
                                {connectMutation.isPending ? 'Đang xác thực...' : 'Xác thực & Kết nối'}
                            </Button>
                        </div>
                    </Form>
                </div>
            </Modal>
        </div>
    );
}
