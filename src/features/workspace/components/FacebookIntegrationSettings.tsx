/* eslint-disable @typescript-eslint/no-explicit-any */
import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Spin, Modal, Form, Input, Button, message, Tooltip } from 'antd';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { httpClient } from '../../../lib/http/client';
import {
    Facebook,
    Link2,
    ExternalLink,
    CheckCircle2,
    Plus,
    Trash2,
    Globe,
    MessageCircle,
    AlertTriangle,
    Activity,
    Settings,
    Key,
    Info,
} from 'lucide-react';

interface FBPage {
    id: string;
    pageId: string;
    pageName: string;
    pageAvatar: string;
    status: 'active' | 'disconnected' | 'token_expired';
    createdAt: string;
}

function useFBPages(workspaceId: string) {
    return useQuery({
        queryKey: ['facebook', 'pages', workspaceId],
        queryFn: async () => {
            const res = await httpClient.get(`/workspaces/${workspaceId}/facebook/pages`);
            return res.data?.data;
        },
        enabled: !!workspaceId,
    });
}

function useConnectFB() {
    return useMutation({
        mutationFn: async (workspaceId: string) => {
            const res = await httpClient.get(`/workspaces/${workspaceId}/facebook/oauth-url`);
            return res.data?.data?.url;
        },
    });
}

type FacebookConfigStatus = {
    oauthReady: boolean;
    webhookReady: boolean;
    redirectUri: string;
    webhookUrl: string;
    missing: string[];
};

function useFacebookConfigStatus(workspaceId: string) {
    return useQuery({
        queryKey: ['facebook', 'config-status', workspaceId],
        queryFn: async () => {
            const res = await httpClient.get(`/workspaces/${workspaceId}/facebook/status`);
            return res.data?.data as FacebookConfigStatus;
        },
        enabled: !!workspaceId,
        retry: false,
    });
}

function useDisconnectFBPage() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async ({ workspaceId, pageDbId }: { workspaceId: string; pageDbId: string }) => {
            const res = await httpClient.delete(`/workspaces/${workspaceId}/facebook/pages/${pageDbId}`);
            return res.data;
        },
        onSuccess: (_, { workspaceId }) => {
            message.success('Đã ngắt kết nối Facebook Page');
            queryClient.invalidateQueries({ queryKey: ['facebook', 'pages', workspaceId] });
        },
        onError: (error: unknown) => {
            const err = error as { response?: { data?: { error?: string } } };
            message.error(err.response?.data?.error || 'Lỗi ngắt kết nối');
        },
    });
}

export default function FacebookIntegrationSettings({ workspaceId }: { workspaceId: string }) {
    const [hoverBtn, setHoverBtn] = useState<string | null>(null);
    const [confirmDisconnect, setConfirmDisconnect] = useState<string | null>(null);
    const [syncingPageId, setSyncingPageId] = useState<string | null>(null);
    const [manualModalOpen, setManualModalOpen] = useState(false);
    const [manualForm] = Form.useForm();
    const oauthPopupRef = useRef<Window | null>(null);
    const queryClient = useQueryClient();

    const { data, isLoading } = useFBPages(workspaceId);
    const { data: configStatus } = useFacebookConfigStatus(workspaceId);
    const { mutate: connectFB, isPending: isConnecting } = useConnectFB();
    const { mutate: disconnectPage, isPending: isDisconnecting } = useDisconnectFBPage();

    // Manual connect mutation
    const manualConnectMutation = useMutation({
        mutationFn: async (values: { pageId: string; pageName: string; accessToken: string }) => {
            const res = await httpClient.post(`/workspaces/${workspaceId}/facebook/pages`, values);
            return res.data;
        },
        onSuccess: (res) => {
            const pageName = res?.data?.pageName || 'Fanpage';
            message.success(`Đã kết nối thành công Fanpage "${pageName}"!`);
            setManualModalOpen(false);
            manualForm.resetFields();
            queryClient.invalidateQueries({ queryKey: ['facebook', 'pages', workspaceId] });
        },
        onError: (err: any) => {
            message.error(err?.response?.data?.error || err?.message || 'Không thể kết nối Fanpage. Vui lòng kiểm tra lại Page ID và Token.');
        },
    });

    const pages: FBPage[] = data?.pages || [];

    useEffect(() => {
        const handleOAuthMessage = (event: MessageEvent) => {
            if (event.origin !== window.location.origin) return;
            const payload = event.data as {
                type?: string;
                success?: boolean;
                workspaceId?: string;
                pages?: number;
                failed?: number;
                error?: string;
            } | null;
            if (!payload || payload.type !== 'nemarkchat:facebook-oauth') return;
            if (payload.workspaceId && payload.workspaceId !== workspaceId) return;

            if (oauthPopupRef.current && !oauthPopupRef.current.closed) oauthPopupRef.current.close();
            oauthPopupRef.current = null;

            if (payload.success) {
                void queryClient.invalidateQueries({ queryKey: ['facebook', 'pages', workspaceId] });
                void queryClient.invalidateQueries({ queryKey: ['facebook', 'config-status', workspaceId] });
                const failed = payload.failed || 0;
                if (failed > 0) {
                    message.warning(`Kết nối ${payload.pages || 0} Fanpage; ${failed} Fanpage chưa subscribe được webhook`);
                } else {
                    message.success(`Đã kết nối ${payload.pages || 0} Fanpage Facebook`);
                }
            } else {
                message.error(payload.error || 'Chưa thể kết nối Facebook Fanpage');
            }
        };

        window.addEventListener('message', handleOAuthMessage);
        return () => window.removeEventListener('message', handleOAuthMessage);
    }, [queryClient, workspaceId]);

    const statusMap: Record<string, { color: string; bg: string; border: string; label: string }> = {
        active: { color: '#059669', bg: '#ecfdf5', border: '#a7f3d0', label: 'Đang hoạt động' },
        disconnected: { color: '#9ca3af', bg: '#f9fafb', border: '#e5e7eb', label: 'Mất kết nối' },
        token_expired: { color: '#d97706', bg: '#fffbeb', border: '#fde68a', label: 'Token hết hạn' },
    };

    const activePages = pages.filter((page) => page.status === 'active').length;
    const warningPages = pages.filter((page) => page.status !== 'active').length;

    const handleConnect = () => {
        if (configStatus && !configStatus.oauthReady) {
            message.error('Facebook App chưa được cấu hình đầy đủ trên máy chủ. Bạn có thể dùng tính năng "Thêm bằng Page Token" bên cạnh.');
            return;
        }
        connectFB(workspaceId, {
            onSuccess: (url: string) => {
                if (!url) return;
                const popup = window.open(url, 'nemarkchat-facebook-oauth', 'width=600,height=700');
                oauthPopupRef.current = popup;
                if (!popup) message.warning('Trình duyệt đang chặn popup. Hãy cho phép popup rồi thử lại.');
            },
            onError: () => {
                message.error('Chưa thể tạo link Facebook OAuth. Bạn có thể dùng tính năng "Thêm bằng Page Token" bên cạnh.');
            },
        });
    };

    const handleDisconnect = (pageDbId: string) => {
        disconnectPage({ workspaceId, pageDbId }, {
            onSuccess: () => setConfirmDisconnect(null),
        });
    };

    const handleSync = async (page: FBPage) => {
        setSyncingPageId(page.id);
        try {
            const res = await httpClient.post(`/workspaces/${workspaceId}/facebook/pages/${page.id}/sync`);
            message.success(res.data?.message || `Đồng bộ hoàn tất: ${res.data?.data?.synced || 0} tin nhắn`);
        } catch (error: unknown) {
            const err = error as { response?: { data?: { error?: string } } };
            message.error(err.response?.data?.error || 'Lỗi đồng bộ tin nhắn');
        } finally {
            setSyncingPageId(null);
        }
    };

    return (
        <div
            className="rounded-[28px] border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)] overflow-hidden"
            style={{ marginTop: 24 }}
        >
            <div className="flex items-center gap-4 border-b border-slate-100" style={{ padding: '24px 28px' }}>
                <div
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white ring-1 ring-blue-100 transition-transform duration-200 hover:scale-[1.03]"
                    style={{ background: 'linear-gradient(135deg, #1877F2, #42A5F5)' }}
                >
                    <Facebook size={22} strokeWidth={1.8} />
                </div>
                <div className="min-w-0 flex-1">
                    <h3 className="m-0 text-[16px] font-semibold tracking-tight text-slate-900">
                        Tích hợp Facebook Fanpage
                    </h3>
                    <p className="m-0 text-[13px] text-slate-500 leading-6">
                        Kết nối Fanpage để nhận và trả lời tin nhắn Messenger tập trung trong NemarkChat
                    </p>
                </div>

                {!isLoading && pages.length > 0 && (
                    <span className="inline-flex h-7 items-center gap-2 rounded-full px-3 text-[12px] font-semibold shrink-0 border border-blue-200 bg-blue-50 text-blue-700">
                        <Globe size={13} />
                        {pages.length} trang
                    </span>
                )}
            </div>

            <div style={{ padding: '28px' }}>
                {isLoading ? (
                    <div className="flex min-h-[200px] items-center justify-center">
                        <Spin size="large" />
                    </div>
                ) : (
                    <div className="space-y-5">
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12 }}>
                            {[
                                { label: 'Fanpage đã kết nối', value: pages.length, hint: `${activePages} đang hoạt động`, icon: Globe, color: '#1877F2', bg: '#eff6ff' },
                                { label: 'Sức khoẻ kênh', value: warningPages > 0 ? `${warningPages} cảnh báo` : 'Ổn định', hint: warningPages > 0 ? 'Cần kiểm tra token' : 'Webhook sẵn sàng', icon: warningPages > 0 ? AlertTriangle : Activity, color: warningPages > 0 ? '#d97706' : '#059669', bg: warningPages > 0 ? '#fffbeb' : '#ecfdf5' },
                                { label: 'Inbox Facebook', value: pages.length > 0 ? 'Sẵn sàng' : 'Chưa bật', hint: 'Lọc riêng trong Inbox CSKH', icon: MessageCircle, color: '#4f46e5', bg: '#eef2ff' },
                            ].map((item) => {
                                const Icon = item.icon;
                                return (
                                    <div key={item.label} style={{ border: '1px solid #e2e8f0', borderRadius: 16, padding: 14, background: '#fff', display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                                        <div style={{ minWidth: 0 }}>
                                            <div style={{ color: '#64748b', fontSize: 11, fontWeight: 800, textTransform: 'uppercase', letterSpacing: 0 }}>{item.label}</div>
                                            <div style={{ marginTop: 6, color: '#0f172a', fontSize: 20, fontWeight: 900, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.value}</div>
                                            <div style={{ marginTop: 6, color: '#64748b', fontSize: 12, fontWeight: 600 }}>{item.hint}</div>
                                        </div>
                                        <div style={{ width: 38, height: 38, borderRadius: 12, background: item.bg, color: item.color, display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                                            <Icon size={18} />
                                        </div>
                                    </div>
                                );
                            })}
                        </div>

                        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                            <Link href={`/workspace/${workspaceId}/inbox?channel=facebook`} className="enterprise-button enterprise-button-primary" style={{ height: 38, padding: '0 14px', textDecoration: 'none' }}>
                                <MessageCircle size={15} />
                                Mở Inbox Facebook
                            </Link>
                            <Link href={`/workspace/${workspaceId}/settings?tab=webhook`} className="enterprise-button" style={{ height: 38, padding: '0 14px', textDecoration: 'none' }}>
                                <Settings size={15} />
                                Kiểm tra Webhook
                            </Link>
                        </div>

                        {/* Note about Facebook App Dev mode vs Page Token */}
                        <div className="rounded-2xl border border-blue-200/80 bg-blue-50/70 p-4 text-[12px] text-blue-900 space-y-1.5">
                            <div className="flex items-center gap-2 font-bold text-[13px] text-blue-950">
                                <Info size={16} className="text-blue-600" />
                                <span>2 Cách kết nối Facebook Fanpage</span>
                            </div>
                            <p className="m-0 leading-5">
                                <strong>Cách 1:</strong> Bấm <strong>"Đăng nhập Facebook"</strong> để tự động cấp quyền và chọn Fanpage (yêu cầu Facebook App ở chế độ Live Mode hoặc tài khoản đã thêm vào Roles).
                            </p>
                            <p className="m-0 leading-5">
                                <strong>Cách 2 (Khuyên dùng khi App Dev):</strong> Bấm <strong>"Thêm bằng Page Token"</strong> — Nhập Page ID & Token trực tiếp, kết nối thành công 100% không bị chặn bởi quyền Meta!
                            </p>
                        </div>

                        {pages.length > 0 && (
                            <div className="space-y-3">
                                {pages.map((page) => {
                                    const st = statusMap[page.status] || statusMap.disconnected;
                                    return (
                                        <div
                                            key={page.id}
                                            className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-slate-200/70 bg-slate-50/70 transition-all duration-200 hover:border-slate-300/80 hover:shadow-sm"
                                            style={{ padding: '16px 20px' }}
                                        >
                                            <div className="flex items-center gap-3.5 min-w-0">
                                                <div className="shrink-0">
                                                    {page.pageAvatar ? (
                                                        <img src={page.pageAvatar} alt={page.pageName} className="rounded-xl object-cover" style={{ width: 44, height: 44 }} />
                                                    ) : (
                                                        <div className="flex items-center justify-center rounded-xl text-white" style={{ width: 44, height: 44, fontSize: 18, fontWeight: 600, background: '#1877F2' }}>
                                                            {page.pageName?.charAt(0) || 'F'}
                                                        </div>
                                                    )}
                                                </div>

                                                <div className="min-w-0 flex-1">
                                                    <h4 className="m-0 text-[15px] font-semibold tracking-tight text-slate-900 truncate">{page.pageName}</h4>
                                                    <div className="flex items-center gap-2 mt-0.5">
                                                        <span className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold" style={{ background: st.bg, color: st.color, border: `1px solid ${st.border}` }}>
                                                            <span className="h-1.5 w-1.5 rounded-full" style={{ background: st.color }} />
                                                            {st.label}
                                                        </span>
                                                        <span className="text-[11px] text-slate-400">ID: {page.pageId}</span>
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="flex items-center gap-2 shrink-0">
                                                <button
                                                    onClick={() => handleSync(page)}
                                                    disabled={syncingPageId === page.id}
                                                    onMouseEnter={() => setHoverBtn(`sync-${page.id}`)}
                                                    onMouseLeave={() => setHoverBtn(null)}
                                                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 transition-all duration-200 text-[12px] font-semibold"
                                                    style={{
                                                        cursor: syncingPageId === page.id ? 'not-allowed' : 'pointer',
                                                        opacity: syncingPageId === page.id ? 0.6 : 1,
                                                        background: hoverBtn === `sync-${page.id}` ? '#eff6ff' : 'white',
                                                        borderColor: hoverBtn === `sync-${page.id}` ? '#93c5fd' : '#e2e8f0',
                                                        color: '#1877F2',
                                                    }}
                                                    title="Đồng bộ tin nhắn từ Fanpage"
                                                >
                                                    {syncingPageId === page.id ? <Spin size="small" /> : <><ExternalLink size={13} /> Đồng bộ</>}
                                                </button>

                                                <button
                                                    onClick={() => setConfirmDisconnect(page.id)}
                                                    disabled={isDisconnecting}
                                                    onMouseEnter={() => setHoverBtn(`del-${page.id}`)}
                                                    onMouseLeave={() => setHoverBtn(null)}
                                                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl border transition-all duration-200"
                                                    style={{
                                                        cursor: isDisconnecting ? 'not-allowed' : 'pointer',
                                                        opacity: isDisconnecting ? 0.5 : 1,
                                                        background: hoverBtn === `del-${page.id}` ? '#fef2f2' : 'white',
                                                        borderColor: hoverBtn === `del-${page.id}` ? '#fecaca' : '#e2e8f0',
                                                        color: '#ef4444',
                                                    }}
                                                    title="Ngắt kết nối"
                                                >
                                                    <Trash2 size={15} />
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}

                        {/* Action buttons */}
                        <div className="grid gap-3 sm:grid-cols-2 pt-2">
                            <button
                                onClick={handleConnect}
                                disabled={isConnecting}
                                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#1877F2] text-white text-[13px] font-bold shadow-sm hover:bg-[#166fe5] transition-all"
                            >
                                {isConnecting ? <Spin size="small" /> : <Facebook size={17} />}
                                Đăng nhập Facebook (OAuth)
                            </button>

                            <button
                                onClick={() => setManualModalOpen(true)}
                                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-slate-300 bg-white text-slate-700 text-[13px] font-bold shadow-sm hover:bg-slate-50 hover:border-slate-400 transition-all"
                            >
                                <Key size={17} className="text-amber-600" />
                                Thêm bằng Page Token (Khuyên dùng)
                            </button>
                        </div>

                        <div className="space-y-4 pt-2">
                            <div className="flex flex-wrap justify-center gap-3">
                                {[
                                    { icon: Facebook, text: 'Messenger' },
                                    { icon: Globe, text: 'Nhiều Fanpage' },
                                    { icon: Link2, text: 'Webhook tự động' },
                                    { icon: CheckCircle2, text: 'Quản lý tập trung' },
                                ].map((feature) => (
                                    <span key={feature.text} className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50/80 px-3 py-1.5 text-[12px] font-medium text-slate-500">
                                        <feature.icon size={13} />
                                        {feature.text}
                                    </span>
                                ))}
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* Modal Manual Page Token */}
            <Modal
                open={manualModalOpen}
                title={
                    <div className="flex items-center gap-2 text-slate-900 font-bold text-[16px]">
                        <Key size={18} className="text-amber-600" />
                        <span>Kết nối Fanpage bằng Page Token</span>
                    </div>
                }
                onCancel={() => { setManualModalOpen(false); manualForm.resetFields(); }}
                footer={null}
                width={560}
            >
                <div className="mt-3 mb-4 rounded-xl bg-amber-50 p-3 text-[12px] text-amber-900 border border-amber-200">
                    💡 <strong>Cách lấy Page Access Token:</strong>
                    <ol className="m-0 pl-4 mt-1 space-y-1">
                        <li>Truy cập <strong>Graph API Explorer</strong> của Meta for Developers.</li>
                        <li>Chọn ứng dụng của bạn $ightarrow$ Chọn User/Page: <strong>Fanpage của bạn</strong>.</li>
                        <li>Copy chuỗi <strong>Access Token</strong> (bắt đầu bằng <code>EAA...</code>) và dán vào dưới đây.</li>
                    </ol>
                </div>

                <Form
                    form={manualForm}
                    layout="vertical"
                    onFinish={(values) => manualConnectMutation.mutate(values)}
                >
                    <Form.Item
                        name="pageId"
                        label="Page ID (ID Trang Facebook)"
                        rules={[{ required: true, message: 'Vui lòng nhập Page ID' }]}
                    >
                        <Input placeholder="Ví dụ: 102938475610293" size="large" />
                    </Form.Item>

                    <Form.Item
                        name="pageName"
                        label="Tên Fanpage"
                        rules={[{ required: true, message: 'Vui lòng nhập tên Fanpage' }]}
                    >
                        <Input placeholder="Ví dụ: Nemark Hỗ Trợ Khách Hàng" size="large" />
                    </Form.Item>

                    <Form.Item
                        name="accessToken"
                        label="Page Access Token (Token truy cập trang)"
                        rules={[{ required: true, message: 'Vui lòng dán Page Access Token' }]}
                    >
                        <Input.TextArea
                            placeholder="Dán mã Token bắt đầu bằng EAAB... hoặc EAAG..."
                            rows={4}
                            style={{ fontFamily: 'monospace', fontSize: 12 }}
                        />
                    </Form.Item>

                    <div className="flex justify-end gap-2 pt-2">
                        <Button onClick={() => setManualModalOpen(false)}>Hủy</Button>
                        <Button
                            type="primary"
                            htmlType="submit"
                            loading={manualConnectMutation.isPending}
                            style={{ background: '#1877F2' }}
                        >
                            Kết nối Fanpage
                        </Button>
                    </div>
                </Form>
            </Modal>

            {/* Confirm Disconnect Modal */}
            <Modal
                open={!!confirmDisconnect}
                title="Ngắt kết nối Facebook Page"
                onCancel={() => setConfirmDisconnect(null)}
                okText="Ngắt kết nối"
                cancelText="Huỷ"
                okButtonProps={{ danger: true, loading: isDisconnecting }}
                onOk={() => confirmDisconnect && handleDisconnect(confirmDisconnect)}
            >
                <p>Bạn có chắc muốn ngắt kết nối Facebook Page này? Tin nhắn Messenger mới sẽ không được đồng bộ nữa.</p>
            </Modal>
        </div>
    );
}
