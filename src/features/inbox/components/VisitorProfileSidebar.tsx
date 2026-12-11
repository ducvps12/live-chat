import React, { useState, useEffect } from 'react';
import { Spin, Button, Form, Input, Empty, message, Tag, Select } from 'antd';
import {
    Edit2, Mail, Phone, User, Tag as TagIcon,
    Image, FileText, Link as LinkIcon,
    ChevronDown, Copy, Clock,
    BellOff, Pin, UserPlus, Users as UsersIcon, ChevronRight
} from 'lucide-react';
import { useGetVisitor, useUpdateVisitor } from '../hooks/useVisitor';

const LEAD_STAGES = [
    { key: 'intake', label: 'Intake', color: '#1a73e8', bg: '#e8f0fe', icon: '📥' },
    { key: 'qualified', label: 'Qualified', color: '#0d652d', bg: '#e6f4ea', icon: '✅' },
    { key: 'potential', label: 'Tiềm năng', color: '#e37400', bg: '#fef7e0', icon: '🔥' },
    { key: 'purchased', label: 'Đã mua', color: '#137333', bg: '#ceead6', icon: '🛒' },
    { key: 'skipped', label: 'Bỏ qua', color: '#5f6368', bg: '#f1f3f4', icon: '⏭️' },
];

/* ─── Zalo PC-style Accordion Section ─── */
const Section: React.FC<{
    title: string;
    icon?: React.ReactNode;
    defaultOpen?: boolean;
    count?: number | string;
    children: React.ReactNode;
}> = ({ title, icon, defaultOpen = true, count, children }) => {
    const [open, setOpen] = useState(defaultOpen);
    return (
        <div style={{ borderBottom: '1px solid #f0f2f5' }}>
            <button
                onClick={() => setOpen(!open)}
                style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '12px 16px',
                    background: 'transparent',
                    border: 'none',
                    cursor: 'pointer',
                    fontSize: 13.5,
                    fontWeight: 650,
                    color: '#081c36',
                    transition: 'background 0.15s',
                }}
                onMouseEnter={e => (e.currentTarget.style.background = '#f8fafc')}
                onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
            >
                {icon && <span style={{ display: 'flex', color: '#72808e' }}>{icon}</span>}
                <span style={{ flex: 1, textAlign: 'left' }}>{title}</span>
                {count !== undefined && (
                    <span style={{
                        fontSize: 11,
                        fontWeight: 600,
                        color: '#0068ff',
                        background: '#e5efff',
                        padding: '1px 8px',
                        borderRadius: 10,
                        lineHeight: '18px',
                    }}>{count}</span>
                )}
                <ChevronDown
                    size={16}
                    color="#72808e"
                    style={{
                        transition: 'transform 0.2s ease',
                        transform: open ? 'rotate(0)' : 'rotate(-90deg)',
                    }}
                />
            </button>
            <div style={{
                overflow: 'hidden',
                maxHeight: open ? 1200 : 0,
                transition: 'max-height 0.25s ease',
                padding: open ? '0 16px 14px' : '0 16px 0',
            }}>
                {children}
            </div>
        </div>
    );
};

/* ─── Info Row ─── */
const InfoRow: React.FC<{
    icon: React.ReactNode;
    iconBg: string;
    label: string;
    value: string;
    copyable?: boolean;
    isLink?: boolean;
}> = ({ icon, iconBg, label, value, copyable, isLink }) => (
    <div style={{
        display: 'flex', alignItems: 'center', gap: 10,
        padding: '8px 12px',
        borderRadius: 8,
        background: '#f8fafc',
        border: '1px solid #edf2f7',
        transition: 'all 0.15s',
        cursor: copyable ? 'pointer' : 'default',
    }}
    onClick={() => {
        if (copyable) {
            navigator.clipboard.writeText(value);
            message.success('Đã sao chép');
        }
    }}
    onMouseEnter={e => {
        (e.currentTarget as HTMLElement).style.background = '#f1f5f9';
    }}
    onMouseLeave={e => {
        (e.currentTarget as HTMLElement).style.background = '#f8fafc';
    }}
    >
        <div style={{
            width: 30, height: 30, borderRadius: 6, background: iconBg,
            display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
        }}>{icon}</div>
        <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 10, color: '#72808e', fontWeight: 500, marginBottom: 1 }}>{label}</div>
            {isLink ? (
                <a href={value} target="_blank" rel="noreferrer" style={{ fontSize: 12.5, color: '#0068ff', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', display: 'block', textDecoration: 'none' }}>{value}</a>
            ) : (
                <div style={{ fontSize: 12.5, color: '#081c36', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{value}</div>
            )}
        </div>
        {copyable && <Copy size={13} color="#94a3b8" style={{ flexShrink: 0 }} />}
    </div>
);

type SidebarMessage = {
    _id?: string;
    id?: string;
    content?: string | null;
    createdAt: string;
    attachments?: Array<{ url?: string; data?: string; filename?: string; mimeType?: string }>;
    sender?: { type?: string | null; name?: string | null } | null;
    senderType?: string | null;
    senderName?: string | null;
};

const getMessageSender = (msg?: SidebarMessage) => ({
    type: msg?.sender?.type || msg?.senderType || '',
    name: msg?.sender?.name || msg?.senderName || '',
});

interface VisitorProfileSidebarProps {
    workspaceId: string;
    visitorId: string | null;
    conversationTags?: string[];
    workspaceTags?: string[];
    workspaceLabels?: Array<{ name: string; color: string }>;
    workspaceMembers?: Array<{ _id: string; name: string; email?: string }>;
    onAddTag?: (tag: string) => void;
    onRemoveTag?: (tag: string) => void;
    onAddNote?: (content: string, mentionedUserIds?: string[]) => void;
    conversationMetadata?: any;
    conversationChannel?: string;
    onUpdateMetadata?: (data: { leadStage?: string; isStarred?: boolean }) => void;
    messages?: SidebarMessage[];
}

export const VisitorProfileSidebar: React.FC<VisitorProfileSidebarProps> = ({
    workspaceId, visitorId, conversationTags = [], workspaceTags = [], workspaceLabels = [], workspaceMembers = [],
    onAddTag, onRemoveTag, onAddNote,
    conversationMetadata, conversationChannel, onUpdateMetadata,
    messages = [],
}) => {
    const { data: visitor, isLoading, refetch } = useGetVisitor(workspaceId, visitorId || undefined);
    const { mutate: updateVisitor, isPending: isUpdating } = useUpdateVisitor();

    const [isEditing, setIsEditing] = useState(false);
    const [noteText, setNoteText] = useState('');
    const [showAllMedia, setShowAllMedia] = useState(false);
    const [showAllFiles, setShowAllFiles] = useState(false);
    const [showAllLinks, setShowAllLinks] = useState(false);
    const [form] = Form.useForm();

    useEffect(() => {
        if (visitor && isEditing) {
            form.setFieldsValue({
                name: visitor.name || '', email: visitor.email || '',
                phone: visitor.phone || '', notes: visitor.attributes?.notes || '',
            });
        }
    }, [visitor, isEditing, form]);

    if (!visitorId) {
        return (
            <div style={{ width: '100%', height: '100%', background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 14 }}>
                <div style={{ width: 56, height: 56, borderRadius: '50%', background: '#eaedf0', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <User size={24} color="#72808e" />
                </div>
                <div style={{ fontSize: 13.5, color: '#72808e', fontWeight: 500, textAlign: 'center', maxWidth: 220 }}>
                    Chọn cuộc hội thoại để xem thông tin
                </div>
            </div>
        );
    }
    if (isLoading) {
        return <div style={{ width: '100%', height: '100%', background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Spin /></div>;
    }
    if (!visitor) {
        return <div style={{ width: '100%', height: '100%', background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Empty description="Không tìm thấy thông tin" /></div>;
    }

    const handleSave = async (values: any) => {
        updateVisitor({ workspaceId, visitorId, data: { name: values.name, email: values.email, phone: values.phone, attributes: { ...visitor.attributes, notes: values.notes } } }, {
            onSuccess: () => { message.success('Đã cập nhật tên gợi nhớ'); setIsEditing(false); refetch(); },
            onError: () => message.error('Lỗi cập nhật'),
        });
    };

    const displayName = visitor.name || visitor.email || `Khách ${visitor.visitorId.slice(0, 8)}`;
    const isStarred = conversationMetadata?.isStarred;

    // ── Media extraction ──
    const IMG_RE = /\.(jpg|jpeg|png|gif|webp|bmp|svg)/i;
    const mediaItems = messages.flatMap(m => {
        const results: Array<{ url: string; date: string }> = [];
        m.attachments?.forEach(a => {
            const src = a.url || a.data || '';
            if (a.mimeType?.startsWith('image/') || a.mimeType?.startsWith('video/') || IMG_RE.test(src))
                results.push({ url: src, date: new Date(m.createdAt).toLocaleDateString('vi-VN') });
        });
        const urlMatches = m.content?.match(/https?:\/\/\S+\.(jpg|jpeg|png|gif|webp)[^\s]*/gi) || [];
        urlMatches.forEach(u => results.push({ url: u, date: new Date(m.createdAt).toLocaleDateString('vi-VN') }));
        return results;
    }).reverse();

    const fileItems = messages.flatMap(m =>
        (m.attachments || []).filter(a => a.filename && !a.mimeType?.startsWith('image/') && !a.mimeType?.startsWith('video/')).map(a => ({
            name: a.filename || 'file', url: a.url || a.data || '#', date: new Date(m.createdAt).toLocaleDateString('vi-VN'),
        }))
    ).reverse();

    const URL_RE = /https?:\/\/[^\s<>"']+/gi;
    const IMG_EXT = /\.(jpg|jpeg|png|gif|webp|bmp|svg)(\?.*)?$/i;
    const seen = new Set<string>();
    const linkItems = messages.flatMap(m => {
        URL_RE.lastIndex = 0;
        return (m.content?.match(URL_RE) || []).filter(u => !IMG_EXT.test(u)).map(u => ({
            url: u, domain: (() => { try { return new URL(u).hostname; } catch { return u; } })(),
            date: new Date(m.createdAt).toLocaleDateString('vi-VN'),
            sender: getMessageSender(m).name || (getMessageSender(m).type === 'agent' ? 'Bạn' : 'Khách'),
        }));
    }).reverse().filter(l => { if (seen.has(l.url)) return false; seen.add(l.url); return true; });

    const avatarColors = ['#0068ff', '#0d652d', '#e37400', '#7c4dff', '#e91e63', '#0ea5e9'];
    const avatarColor = avatarColors[displayName.charCodeAt(0) % avatarColors.length];

    return (
        <div style={{
            width: '100%', height: '100%', background: '#fff',
            display: 'flex', flexDirection: 'column', overflowY: 'auto', overflowX: 'hidden',
            fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
        }}>
            {/* ═══════ ZALO PC TITLE HEADER ═══════ */}
            <div style={{
                height: 56,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                borderBottom: '1px solid #f0f2f5',
                background: '#fff',
                fontSize: 16,
                fontWeight: 700,
                color: '#081c36',
                position: 'sticky',
                top: 0,
                zIndex: 10,
                flexShrink: 0,
            }}>
                Thông tin hội thoại
            </div>

            {/* ═══════ ZALO PC PROFILE CARD ═══════ */}
            <div style={{
                padding: '20px 16px 16px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                textAlign: 'center',
                borderBottom: '1px solid #f0f2f5',
                background: '#fff',
                flexShrink: 0,
            }}>
                {/* Large Avatar */}
                <div style={{ position: 'relative', marginBottom: 10 }}>
                    {visitor.avatar ? (
                        <img
                            src={visitor.avatar}
                            alt=""
                            style={{
                                width: 66,
                                height: 66,
                                borderRadius: '50%',
                                objectFit: 'cover',
                                border: '1.5px solid #edf2f7',
                            }}
                            onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                        />
                    ) : (
                        <div style={{
                            width: 66,
                            height: 66,
                            borderRadius: '50%',
                            background: avatarColor,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: 26,
                            fontWeight: 600,
                            color: '#fff',
                        }}>
                            {displayName.charAt(0).toUpperCase()}
                        </div>
                    )}
                </div>

                {/* Name + Edit Pencil */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, justifyContent: 'center' }}>
                    <h3 style={{
                        margin: 0,
                        fontSize: 16,
                        fontWeight: 700,
                        color: '#081c36',
                        maxWidth: 220,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                    }}>
                        {displayName}
                    </h3>
                    <button
                        onClick={() => setIsEditing(!isEditing)}
                        style={{
                            border: 'none',
                            background: 'transparent',
                            cursor: 'pointer',
                            padding: 3,
                            color: '#72808e',
                            display: 'flex',
                            alignItems: 'center',
                            borderRadius: 4,
                        }}
                        title="Chỉnh sửa tên gợi nhớ"
                    >
                        <Edit2 size={14} />
                    </button>
                </div>

                {/* 3 Circular Action Buttons */}
                <div style={{
                    display: 'flex',
                    justifyContent: 'center',
                    gap: 18,
                    marginTop: 18,
                    width: '100%',
                }}>
                    {/* 1. Tắt thông báo */}
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                        <button
                            onClick={() => message.info('Đã bật/tắt thông báo cuộc hội thoại')}
                            style={{
                                width: 38,
                                height: 38,
                                borderRadius: '50%',
                                background: '#eaedf0',
                                border: 'none',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                cursor: 'pointer',
                                transition: 'all 0.15s',
                                color: '#081c36',
                            }}
                            onMouseEnter={e => { e.currentTarget.style.background = '#dfe3e8'; }}
                            onMouseLeave={e => { e.currentTarget.style.background = '#eaedf0'; }}
                            title="Tắt thông báo"
                        >
                            <BellOff size={16} />
                        </button>
                        <span style={{ fontSize: 11, color: '#475569', fontWeight: 500 }}>Tắt thông báo</span>
                    </div>

                    {/* 2. Ghim hội thoại */}
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                        <button
                            onClick={() => onUpdateMetadata?.({ isStarred: !isStarred })}
                            style={{
                                width: 38,
                                height: 38,
                                borderRadius: '50%',
                                background: isStarred ? '#e5efff' : '#eaedf0',
                                color: isStarred ? '#0068ff' : '#081c36',
                                border: 'none',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                cursor: 'pointer',
                                transition: 'all 0.15s',
                            }}
                            onMouseEnter={e => { e.currentTarget.style.background = isStarred ? '#d6e8ff' : '#dfe3e8'; }}
                            onMouseLeave={e => { e.currentTarget.style.background = isStarred ? '#e5efff' : '#eaedf0'; }}
                            title="Ghim hội thoại"
                        >
                            <Pin size={16} />
                        </button>
                        <span style={{ fontSize: 11, color: isStarred ? '#0068ff' : '#475569', fontWeight: isStarred ? 600 : 500 }}>
                            {isStarred ? 'Đã ghim' : 'Ghim hội thoại'}
                        </span>
                    </div>

                    {/* 3. Tạo nhóm trò chuyện */}
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                        <button
                            onClick={() => message.info('Tính năng tạo nhóm trò chuyện đang khả dụng')}
                            style={{
                                width: 38,
                                height: 38,
                                borderRadius: '50%',
                                background: '#eaedf0',
                                border: 'none',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                cursor: 'pointer',
                                transition: 'all 0.15s',
                                color: '#081c36',
                            }}
                            onMouseEnter={e => { e.currentTarget.style.background = '#dfe3e8'; }}
                            onMouseLeave={e => { e.currentTarget.style.background = '#eaedf0'; }}
                            title="Tạo nhóm trò chuyện"
                        >
                            <UserPlus size={16} />
                        </button>
                        <span style={{ fontSize: 11, color: '#475569', fontWeight: 500 }}>Tạo nhóm</span>
                    </div>
                </div>
            </div>

            {/* ═══════ QUICK MENU ROWS ═══════ */}
            <div style={{ borderBottom: '1px solid #f0f2f5', padding: '4px 0' }}>
                <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '10px 16px',
                    cursor: 'pointer',
                    transition: 'background 0.15s',
                    color: '#081c36',
                    fontSize: 13,
                    fontWeight: 500,
                }}
                onMouseEnter={e => (e.currentTarget.style.background = '#f8fafc')}
                onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                onClick={() => message.info('Danh sách nhắc hẹn của hội thoại')}
                >
                    <Clock size={16} color="#72808e" />
                    <span style={{ flex: 1 }}>Danh sách nhắc hẹn</span>
                    <ChevronRight size={15} color="#94a3b8" />
                </div>
                <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '10px 16px',
                    cursor: 'pointer',
                    transition: 'background 0.15s',
                    color: '#081c36',
                    fontSize: 13,
                    fontWeight: 500,
                }}
                onMouseEnter={e => (e.currentTarget.style.background = '#f8fafc')}
                onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                >
                    <UsersIcon size={16} color="#72808e" />
                    <span style={{ flex: 1 }}>1 nhóm chung</span>
                    <ChevronRight size={15} color="#94a3b8" />
                </div>
            </div>

            {/* ═══════ BODY ACCORDIONS ═══════ */}
            <div style={{ flex: 1, paddingBottom: 24 }}>
                {isEditing ? (
                    <div style={{ padding: '16px 16px' }}>
                        <Form form={form} layout="vertical" onFinish={handleSave}>
                            <Form.Item name="name" label={<span style={{ fontSize: 12, fontWeight: 600, color: '#081c36' }}>Tên gợi nhớ</span>} style={{ marginBottom: 12 }}>
                                <Input placeholder="Họ tên" prefix={<User size={14} color="#72808e" />} style={{ borderRadius: 6, height: 38 }} />
                            </Form.Item>
                            <Form.Item name="email" label={<span style={{ fontSize: 12, fontWeight: 600, color: '#081c36' }}>Email</span>} style={{ marginBottom: 12 }}>
                                <Input placeholder="Email" prefix={<Mail size={14} color="#72808e" />} style={{ borderRadius: 6, height: 38 }} />
                            </Form.Item>
                            <Form.Item name="phone" label={<span style={{ fontSize: 12, fontWeight: 600, color: '#081c36' }}>Số điện thoại</span>} style={{ marginBottom: 12 }}>
                                <Input placeholder="Số điện thoại" prefix={<Phone size={14} color="#72808e" />} style={{ borderRadius: 6, height: 38 }} />
                            </Form.Item>
                            <Form.Item name="notes" label={<span style={{ fontSize: 12, fontWeight: 600, color: '#081c36' }}>Ghi chú</span>} style={{ marginBottom: 14 }}>
                                <Input.TextArea placeholder="Ghi chú khách hàng..." rows={3} style={{ borderRadius: 6 }} />
                            </Form.Item>
                            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                                <Button onClick={() => setIsEditing(false)} style={{ borderRadius: 6, height: 32, fontSize: 12 }}>Hủy</Button>
                                <Button type="primary" htmlType="submit" loading={isUpdating} style={{ borderRadius: 6, height: 32, fontSize: 12, background: '#0068ff' }}>Lưu thay đổi</Button>
                            </div>
                        </Form>
                    </div>
                ) : (
                    <>
                        {/* ── 1. Ảnh/Video (4 columns x 2 rows grid) ── */}
                        <Section title="Ảnh/Video" defaultOpen={true} count={mediaItems.length || undefined}>
                            {mediaItems.length === 0 ? (
                                <div style={{ fontSize: 12.5, color: '#72808e', textAlign: 'center', padding: '10px 0' }}>
                                    Chưa có Ảnh/Video được chia sẻ
                                </div>
                            ) : (
                                <>
                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 4 }}>
                                        {(showAllMedia ? mediaItems : mediaItems.slice(0, 8)).map((item, i) => (
                                            <div
                                                key={i}
                                                style={{
                                                    aspectRatio: '1',
                                                    borderRadius: 4,
                                                    overflow: 'hidden',
                                                    cursor: 'pointer',
                                                    background: '#eaedf0',
                                                    border: '1px solid rgba(0,0,0,0.05)',
                                                }}
                                                onClick={() => window.open(item.url, '_blank')}
                                            >
                                                <img
                                                    src={item.url}
                                                    alt=""
                                                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                                    onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }}
                                                />
                                            </div>
                                        ))}
                                    </div>
                                    <button
                                        onClick={() => setShowAllMedia(!showAllMedia)}
                                        style={{
                                            width: '100%',
                                            marginTop: 8,
                                            padding: '7px 0',
                                            borderRadius: 6,
                                            border: 'none',
                                            background: '#eaedf0',
                                            color: '#081c36',
                                            fontSize: 12,
                                            fontWeight: 600,
                                            cursor: 'pointer',
                                            transition: 'background 0.15s',
                                        }}
                                        onMouseEnter={e => (e.currentTarget.style.background = '#dfe3e8')}
                                        onMouseLeave={e => (e.currentTarget.style.background = '#eaedf0')}
                                    >
                                        {showAllMedia ? 'Thu gọn' : 'Xem tất cả'}
                                    </button>
                                </>
                            )}
                        </Section>

                        {/* ── 2. File ── */}
                        <Section title="File" defaultOpen={true} count={fileItems.length || undefined}>
                            {fileItems.length === 0 ? (
                                <div style={{ fontSize: 12.5, color: '#72808e', textAlign: 'center', padding: '8px 0' }}>
                                    Chưa có File được chia sẻ trong hội thoại này
                                </div>
                            ) : (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                                    {(showAllFiles ? fileItems : fileItems.slice(0, 4)).map((f, i) => (
                                        <a key={i} href={f.url} target="_blank" rel="noreferrer" style={{
                                            display: 'flex', alignItems: 'center', gap: 10,
                                            padding: '8px 10px', borderRadius: 6, textDecoration: 'none',
                                            background: '#f8fafc', border: '1px solid #eaedf0',
                                        }}>
                                            <FileText size={16} color="#0068ff" />
                                            <div style={{ flex: 1, minWidth: 0 }}>
                                                <div style={{ fontSize: 12, color: '#081c36', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.name}</div>
                                                <div style={{ fontSize: 10.5, color: '#72808e' }}>{f.date}</div>
                                            </div>
                                        </a>
                                    ))}
                                    {fileItems.length > 4 && (
                                        <button
                                            onClick={() => setShowAllFiles(!showAllFiles)}
                                            style={{
                                                width: '100%', padding: '6px 0', borderRadius: 6,
                                                border: 'none', background: '#eaedf0', color: '#081c36',
                                                fontSize: 12, fontWeight: 600, cursor: 'pointer'
                                            }}
                                        >
                                            {showAllFiles ? 'Thu gọn' : 'Xem tất cả'}
                                        </button>
                                    )}
                                </div>
                            )}
                        </Section>

                        {/* ── 3. Link ── */}
                        <Section title="Link" defaultOpen={true} count={linkItems.length || undefined}>
                            {linkItems.length === 0 ? (
                                <div style={{ fontSize: 12.5, color: '#72808e', textAlign: 'center', padding: '8px 0' }}>
                                    Chưa có Link được chia sẻ trong hội thoại này
                                </div>
                            ) : (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                                    {(showAllLinks ? linkItems : linkItems.slice(0, 4)).map((l, i) => (
                                        <a key={i} href={l.url} target="_blank" rel="noreferrer" style={{
                                            display: 'flex', alignItems: 'center', gap: 10,
                                            padding: '8px 10px', borderRadius: 6, textDecoration: 'none',
                                            background: '#f8fafc', border: '1px solid #eaedf0',
                                        }}>
                                            <div style={{ width: 26, height: 26, borderRadius: 6, background: '#eaedf0', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                                <LinkIcon size={13} color="#72808e" />
                                            </div>
                                            <div style={{ flex: 1, minWidth: 0 }}>
                                                <div style={{ fontSize: 12, color: '#0068ff', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{l.url}</div>
                                                <div style={{ fontSize: 10.5, color: '#72808e', display: 'flex', justifyContent: 'space-between' }}>
                                                    <span>{l.domain}</span>
                                                    <span>{l.date}</span>
                                                </div>
                                            </div>
                                        </a>
                                    ))}
                                    {linkItems.length > 4 && (
                                        <button
                                            onClick={() => setShowAllLinks(!showAllLinks)}
                                            style={{
                                                width: '100%', padding: '6px 0', borderRadius: 6,
                                                border: 'none', background: '#eaedf0', color: '#081c36',
                                                fontSize: 12, fontWeight: 600, cursor: 'pointer'
                                            }}
                                        >
                                            {showAllLinks ? 'Thu gọn' : 'Xem tất cả'}
                                        </button>
                                    )}
                                </div>
                            )}
                        </Section>

                        {/* ── 4. Hồ sơ & Ghi chú CRM ── */}
                        <Section title="Hồ sơ & Ghi chú CRM" defaultOpen={false}>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                                {/* Stage */}
                                <div>
                                    <div style={{ fontSize: 11, fontWeight: 700, color: '#72808e', marginBottom: 6, textTransform: 'uppercase' }}>Giai đoạn Lead</div>
                                    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                                        {LEAD_STAGES.map(st => (
                                            <button
                                                key={st.key}
                                                onClick={() => onUpdateMetadata?.({ leadStage: st.key })}
                                                style={{
                                                    padding: '3px 8px', borderRadius: 12, fontSize: 11, fontWeight: 600,
                                                    border: conversationMetadata?.leadStage === st.key ? `1.5px solid ${st.color}` : '1px solid #e2e8f0',
                                                    background: conversationMetadata?.leadStage === st.key ? st.bg : '#fff',
                                                    color: conversationMetadata?.leadStage === st.key ? st.color : '#64748b',
                                                    cursor: 'pointer',
                                                }}
                                            >
                                                {st.icon} {st.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                {/* Tags */}
                                <div>
                                    <div style={{ fontSize: 11, fontWeight: 700, color: '#72808e', marginBottom: 6, textTransform: 'uppercase' }}>Thẻ phân loại</div>
                                    {conversationTags.length > 0 && (
                                        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 6 }}>
                                            {conversationTags.map(t => (
                                                <Tag key={t} closable onClose={() => onRemoveTag?.(t)} style={{ borderRadius: 10, margin: 0, fontSize: 11 }}>
                                                    {t}
                                                </Tag>
                                            ))}
                                        </div>
                                    )}
                                    <Select
                                        size="small"
                                        mode="tags"
                                        placeholder="+ Gắn tag..."
                                        style={{ width: '100%' }}
                                        value={[]}
                                        onChange={(vals: string[]) => {
                                            const newTag = vals[vals.length - 1];
                                            if (newTag && !conversationTags.includes(newTag)) onAddTag?.(newTag.trim());
                                        }}
                                        options={workspaceTags.filter(t => !conversationTags.includes(t)).map(t => ({ label: t, value: t }))}
                                        tokenSeparators={[',']}
                                    />
                                </div>

                                {/* Contact Details */}
                                <div>
                                    <div style={{ fontSize: 11, fontWeight: 700, color: '#72808e', marginBottom: 6, textTransform: 'uppercase' }}>Chi tiết liên hệ</div>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                                        {visitor.phone && <InfoRow icon={<Phone size={14} color="#0068ff" />} iconBg="#e5efff" label="Số điện thoại" value={visitor.phone} copyable />}
                                        {visitor.email && <InfoRow icon={<Mail size={14} color="#ea4335" />} iconBg="#fce8e6" label="Email" value={visitor.email} copyable />}
                                        {visitor.attributes?.notes && (
                                            <div style={{ padding: '8px 10px', borderRadius: 6, background: '#fef7e0', border: '1px solid #fdd663', fontSize: 12, color: '#3c4043' }}>
                                                {visitor.attributes.notes}
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {/* Internal Note Input */}
                                <div>
                                    <div style={{ fontSize: 11, fontWeight: 700, color: '#72808e', marginBottom: 4, textTransform: 'uppercase' }}>Ghi chú nội bộ</div>
                                    <Input.TextArea
                                        rows={2}
                                        placeholder="Viết ghi chú (chỉ nội bộ xem)..."
                                        value={noteText}
                                        onChange={e => setNoteText(e.target.value)}
                                        style={{ borderRadius: 6, fontSize: 12 }}
                                    />
                                    <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 6 }}>
                                        <Button
                                            size="small"
                                            disabled={!noteText.trim()}
                                            onClick={() => {
                                                if (noteText.trim()) {
                                                    onAddNote?.(noteText.trim());
                                                    setNoteText('');
                                                }
                                            }}
                                            style={{ borderRadius: 6, fontSize: 11, background: noteText.trim() ? '#0068ff' : undefined, color: noteText.trim() ? '#fff' : undefined }}
                                        >
                                            Lưu ghi chú
                                        </Button>
                                    </div>
                                </div>
                            </div>
                        </Section>
                    </>
                )}
            </div>
        </div>
    );
};
