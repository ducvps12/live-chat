import React, { useState, useEffect, useCallback } from 'react';
import { Card, Button, Switch, Tag, Typography, Alert, Space, Input, message, Divider, Modal } from 'antd';
import {
    VideoCameraOutlined,
    CheckCircleOutlined,
    SyncOutlined,
    DownloadOutlined,
    ThunderboltOutlined,
    SendOutlined,
    CopyOutlined,
    RobotOutlined,
    BankOutlined,
    ShopOutlined,
} from '@ant-design/icons';
import axios from 'axios';
import { resolveApiBaseUrl } from '../../../lib/http/api-base';

const { Title, Text, Paragraph } = Typography;
const API = resolveApiBaseUrl();

function getHeaders() {
    const token = typeof window !== 'undefined' ? localStorage.getItem('nemark_token') : '';
    return { Authorization: `Bearer ${token}` };
}

export default function TikTokIntegrationSettings({ workspaceId }: { workspaceId: string }) {
    const [status, setStatus] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [autoReply, setAutoReply] = useState(true);
    const [testInput, setTestInput] = useState('hướng dẫn em dki gói gemini với ạ');
    const [testResponse, setTestResponse] = useState('');
    const [simulating, setSimulating] = useState(false);

    const fetchStatus = useCallback(async () => {
        try {
            const { data } = await axios.get(`${API}/workspaces/${workspaceId}/tiktok/status`, {
                headers: getHeaders(),
            });
            if (data.success && data.data) {
                setStatus(data.data);
                setAutoReply(data.data.autoReplyEnabled !== false);
            }
        } catch (e) {
            console.error('Failed to load TikTok status', e);
        } finally {
            setLoading(false);
        }
    }, [workspaceId]);

    useEffect(() => {
        fetchStatus();
        const timer = setInterval(fetchStatus, 15000);
        return () => clearInterval(timer);
    }, [fetchStatus]);

    const handleToggleAutoReply = async (checked: boolean) => {
        setAutoReply(checked);
        try {
            await axios.patch(
                `${API}/workspaces/${workspaceId}/tiktok/settings`,
                { autoReplyEnabled: checked },
                { headers: getHeaders() }
            );
            message.success(checked ? 'Đã bật AI Agent tự động chốt đơn' : 'Đã tạm dừng AI Agent chốt đơn');
        } catch (e: any) {
            message.error('Lỗi khi cập nhật cài đặt');
        }
    };

    const handleSimulate = async () => {
        if (!testInput.trim()) return;
        setSimulating(true);
        setTestResponse('');
        try {
            const { data } = await axios.post(
                `${API}/workspaces/${workspaceId}/tiktok/simulate`,
                {
                    content: testInput.trim(),
                    senderUsername: status?.username || '@khach_hang_tiktok',
                    senderName: 'Khách hàng TikTok Test',
                },
                { headers: getHeaders() }
            );

            if (data.success) {
                message.success('Đã nhận phản hồi từ AI Agent!');
                // Wait briefly then check pending outbound
                setTimeout(async () => {
                    try {
                        const outRes = await axios.get(`${API}/workspaces/${workspaceId}/tiktok/outbound`, {
                            headers: getHeaders(),
                        });
                        const jobs = outRes.data?.data || [];
                        const lastJob = jobs[jobs.length - 1];
                        if (lastJob) {
                            setTestResponse(lastJob.content);
                        } else {
                            setTestResponse('Đã tiếp nhận tin nhắn vào CRM Inbox! Hãy kiểm tra tab Inbox.');
                        }
                    } catch {
                        setTestResponse('Đã tiếp nhận tin nhắn vào CRM Inbox!');
                    }
                }, 1800);
            }
        } catch (e: any) {
            message.error('Lỗi khi kiểm thử phản hồi AI');
        } finally {
            setSimulating(false);
        }
    };

    const copyText = (txt: string, label: string) => {
        navigator.clipboard.writeText(txt);
        message.success(`Đã copy ${label}`);
    };

    const isConnected = status?.isOnline;

    return (
        <div style={{ maxWidth: 960 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 }}>
                <div>
                    <Title level={3} style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            width: 38,
                            height: 38,
                            borderRadius: 10,
                            background: '#000',
                            color: '#ff0050',
                            boxShadow: '0 4px 12px rgba(255,0,80,0.2)'
                        }}>
                            <VideoCameraOutlined style={{ fontSize: 20 }} />
                        </span>
                        Tích hợp TikTok Direct Messages (DM) & AI Chốt Đơn
                    </Title>
                    <Paragraph type="secondary" style={{ marginTop: 6, fontSize: 13.5 }}>
                        Đấu nối trực tiếp với <code>tiktok.com/messages</code> qua Chrome Extension Bridge an toàn 100%. Tự động gom tin nhắn vào Inbox và chốt đơn 24/7.
                    </Paragraph>
                </div>
                <Button icon={<SyncOutlined spin={loading} />} onClick={fetchStatus}>
                    Làm mới
                </Button>
            </div>

            {/* Status Card */}
            <Card style={{ marginBottom: 24, borderRadius: 12, border: isConnected ? '1px solid #bbf7d0' : '1px solid #e2e8f0', background: isConnected ? '#f0fdf4' : '#fff' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                        <div style={{
                            width: 14,
                            height: 14,
                            borderRadius: '50%',
                            background: isConnected ? '#16a34a' : '#94a3b8',
                            boxShadow: isConnected ? '0 0 0 4px rgba(22,163,74,0.2)' : 'none'
                        }} />
                        <div>
                            <div style={{ fontWeight: 700, fontSize: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
                                {isConnected ? (
                                    <>
                                        <span>Đang kết nối: {status?.username || '@thdtoiyeu'}</span>
                                        <Tag color="success">Live Extension</Tag>
                                    </>
                                ) : (
                                    <>
                                        <span>Chờ kết nối Extension</span>
                                        <Tag color="default">Chưa mở tab tiktok.com/messages</Tag>
                                    </>
                                )}
                            </div>
                            <Text type="secondary" style={{ fontSize: 13 }}>
                                {isConnected
                                    ? `Tên hiển thị: ${status?.displayName || 'bmlmd*'} • Tin chưa đọc: ${status?.unreadCount || 0} tin`
                                    : 'Vui lòng cài đặt Extension và giữ mở tab tiktok.com/messages trên Chrome để đồng bộ.'}
                            </Text>
                        </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 12, background: 'rgba(255,255,255,0.8)', padding: '8px 16px', borderRadius: 10, border: '1px solid #e2e8f0' }}>
                        <RobotOutlined style={{ fontSize: 18, color: autoReply ? '#2563eb' : '#94a3b8' }} />
                        <div>
                            <div style={{ fontWeight: 600, fontSize: 13 }}>AI Agent Chốt Đơn</div>
                            <div style={{ fontSize: 11, color: '#64748b' }}>Tự động tư vấn & báo giá</div>
                        </div>
                        <Switch checked={autoReply} onChange={handleToggleAutoReply} />
                    </div>
                </div>
            </Card>

            {/* Quick Pricing & Knowledge Preview */}
            <Card title={<span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><ShopOutlined /> Bảng Giá & Kịch Bản Chốt Đơn Đang Chạy</span>} style={{ marginBottom: 24, borderRadius: 12 }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>
                    <div style={{ padding: 14, background: '#f8fafc', borderRadius: 10, border: '1px solid #e2e8f0' }}>
                        <div style={{ fontWeight: 700, color: '#1e293b' }}>⭐ Gói Gemini Advanced</div>
                        <div style={{ fontSize: 20, fontWeight: 800, color: '#2563eb', margin: '4px 0' }}>189.000đ</div>
                        <Text type="secondary" style={{ fontSize: 12 }}>Hỗ trợ kích hoạt trực tiếp theo yêu cầu khách hàng.</Text>
                    </div>

                    <div style={{ padding: 14, background: '#f8fafc', borderRadius: 10, border: '1px solid #e2e8f0' }}>
                        <div style={{ fontWeight: 700, color: '#1e293b' }}>⚡ Gói Antigravity</div>
                        <div style={{ fontSize: 20, fontWeight: 800, color: '#059669', margin: '4px 0' }}>100.000đ / tháng</div>
                        <Text type="secondary" style={{ fontSize: 12 }}>Full tính năng, quota lớn phục vụ anh em MMO/lập trình.</Text>
                    </div>

                    <div style={{ padding: 14, background: '#f8fafc', borderRadius: 10, border: '1px solid #e2e8f0' }}>
                        <div style={{ fontWeight: 700, color: '#1e293b' }}>🤖 Gói ChatGPT</div>
                        <div style={{ fontSize: 20, fontWeight: 800, color: '#d97706', margin: '4px 0' }}>59.000đ</div>
                        <Text type="secondary" style={{ fontSize: 12 }}>Cấp sẵn tài khoản active sẵn dùng luôn, đặt trên web.</Text>
                    </div>

                    <div style={{ padding: 14, background: '#f8fafc', borderRadius: 10, border: '1px solid #e2e8f0' }}>
                        <div style={{ fontWeight: 700, color: '#1e293b' }}>🏦 Tài Khoản Thanh Toán (MB Bank)</div>
                        <div style={{ fontSize: 15, fontWeight: 700, color: '#dc2626', margin: '4px 0' }}>
                            070028386 - PHAM TRONG DUONG
                        </div>
                        <Text type="secondary" style={{ fontSize: 12 }}>AI tự động gửi STK và nhắc khách gửi bill để duyệt liền.</Text>
                    </div>
                </div>
            </Card>

            {/* Test Simulator */}
            <Card title={<span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><ThunderboltOutlined /> Simulator Kiểm Thử Phản Xạ AI Chốt Đơn</span>} style={{ marginBottom: 24, borderRadius: 12 }}>
                <Paragraph type="secondary" style={{ fontSize: 13 }}>
                    Gõ thử một câu khách hàng hay hỏi trên TikTok (VD: hỏi mua Gemini, hỏi giá Antigravity, hỏi buff fl...) để xem phản hồi thực tế của AI:
                </Paragraph>
                <div style={{ display: 'flex', gap: 10, marginBottom: 16 }}>
                    <Input
                        value={testInput}
                        onChange={e => setTestInput(e.target.value)}
                        placeholder="Nhập câu hỏi thử nghiệm..."
                        onPressEnter={handleSimulate}
                    />
                    <Button type="primary" icon={<SendOutlined />} loading={simulating} onClick={handleSimulate}>
                        Gửi thử
                    </Button>
                </div>

                {testResponse && (
                    <Alert
                        type="success"
                        showIcon
                        message="Câu trả lời tự động của AI Agent:"
                        description={<div style={{ fontSize: 14, fontWeight: 600, color: '#0f172a', marginTop: 4 }}>{testResponse}</div>}
                    />
                )}
            </Card>

            {/* Extension Setup Guide */}
            <Card title={<span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><DownloadOutlined /> Hướng Dẫn Cài Đặt NemarkChat TikTok Extension (3 Bước)</span>} style={{ borderRadius: 12 }}>
                <div style={{ lineHeight: 1.8 }}>
                    <div style={{ marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <strong>Thư mục Extension sẵn sàng tại:</strong>{' '}
                        <Text code style={{ fontSize: 13 }}>C:\Users\Administrator\Desktop\live-chat\live-chat\extensions\tiktok-bridge</Text>
                        <Button size="small" icon={<CopyOutlined />} onClick={() => copyText('C:\\Users\\Administrator\\Desktop\\live-chat\\live-chat\\extensions\\tiktok-bridge', 'đường dẫn thư mục Extension')}>
                            Copy đường dẫn
                        </Button>
                        <a href="/extensions/nemarkchat-tiktok-bridge.zip" download="nemarkchat-tiktok-bridge.zip">
                            <Button size="small" type="primary" icon={<DownloadOutlined />}>
                                Tải file .ZIP (Cài đặt thủ công)
                            </Button>
                        </a>
                    </div>

                    <ol style={{ paddingLeft: 20, margin: '12px 0' }}>
                        <li>
                            Mở Google Chrome, truy cập vào đường dẫn: <code>chrome://extensions</code>
                        </li>
                        <li>
                            Gạt bật công tắc <strong>Developer mode</strong> (Chế độ cho nhà phát triển) ở góc trên bên phải.
                        </li>
                        <li>
                            Bấm nút <strong>Load unpacked</strong> (Tải tiện ích đã giải nén) ➔ Dán hoặc chọn thư mục <code>extensions\tiktok-bridge</code>.
                        </li>
                        <li>
                            Mở tab <code>https://www.tiktok.com/messages</code> (như bạn đang mở). Extension sẽ tự nhận diện tài khoản TikTok và kết nối với NemarkChat!
                        </li>
                    </ol>

                    <Alert
                        type="info"
                        message="Lưu ý quan trọng về độ an toàn"
                        description="Extension chạy trực tiếp trên chính phiên đăng nhập thật của bạn trong Chrome. Mọi tin nhắn gửi đi đều được thực hiện với độ trễ người thật tự nhiên (2 - 4 giây), đảm bảo 100% không lo bị TikTok khóa nick hay bắt giải captcha."
                        style={{ marginTop: 12 }}
                    />
                </div>
            </Card>
        </div>
    );
}
