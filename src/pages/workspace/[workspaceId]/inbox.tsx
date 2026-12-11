import Head from 'next/head';
import { useRouter } from 'next/router';
import { useEffect, useState, useRef, useCallback, useMemo, Fragment } from 'react';
import { Input, Badge, Spin, Empty, Tag, Button, message, Tooltip, Popover, Select, DatePicker, Form, Modal, Checkbox, Progress, Dropdown, ColorPicker, Drawer } from 'antd';
import {
    Search, Send, Paperclip, ArrowLeft, X as XIcon, Smile,
    MessageSquare, Clock, User, Image as ImageIcon, RotateCw, Filter, Check, CheckCheck, UserCheck, UserX, Users, Zap, Reply, Edit2, Trash2, Globe, Forward, Bookmark, Plus, Settings, ChevronDown, Copy, Megaphone, MoreHorizontal, BookOpen,
    Info, Phone, SlidersHorizontal, FileText, ChevronRight, RotateCcw, Video, PanelRight, ThumbsUp, UserPlus, Crop, Type, CheckSquare
} from 'lucide-react';
import { useGetMe } from '../../../domains/auth/auth.hooks';
import { httpClient } from '../../../lib/http/client';
import io, { Socket } from 'socket.io-client';
import { Conversation, Message } from '../../../types';
import { VisitorProfileSidebar } from '../../../features/inbox/components/VisitorProfileSidebar';
import ContactProfileModal from '../../../features/inbox/components/ContactProfileModal';
import KnowledgeSuggestPanel from '../../../features/workspace/components/KnowledgeSuggestPanel';
import { useQueryClient } from '@tanstack/react-query';
import { useTotalUnreadCount, conversationKeys, useAddInternalNote } from '../../../domains/conversation';
import AppLayout from '../../../components/layout/AppLayout';
import StickerPicker from '../../../features/inbox/components/StickerPicker';

const { RangePicker } = DatePicker;

interface MacroItem {
    _id: string;
    scope: 'personal' | 'team';
    title: string;
    content: string;
    shortcut?: string;
    category?: string;
}


// ── Normalizers (API may return `id` instead of `_id` after MySQL migration) ──
function normalizeConv(c: any): Conversation {
    if (c && !c._id && c.id) c._id = c.id;
    if (c && typeof c.metadata === 'string') {
        try { c.metadata = JSON.parse(c.metadata); } catch { /* silent */ }
    }
    if (c && typeof c.visitorInfo === 'string') {
        try { c.visitorInfo = JSON.parse(c.visitorInfo); } catch { /* silent */ }
    }
    return c;
}

function formatSnippet(snippet: string): string {
    if (!snippet) return '';
    if (
        snippet === '🎭 Sticker' ||
        snippet === '[Media/Sticker]' ||
        snippet.includes('[Sticker:') ||
        snippet.includes('&#x2F;Sticker]')
    ) {
        return '🎭 Nhãn dán';
    }
    return snippet;
}

function normalizeMsg(m: any): Message {
    if (!m) return m;
    if (!m._id && m.id) m._id = m.id;
    if (!m.id && m._id) m.id = m._id;
    if (!m._id) m._id = '';
    // Build sender object from Prisma flat fields if missing
    if (!m.sender) {
        if (m.senderType) {
            m.sender = { type: m.senderType, id: m.senderId || '', name: m.senderName || '' };
        } else {
            m.sender = { type: 'system', id: '', name: 'System' };
        }
    }
    // Safely parse attachments if string
    if (typeof m.attachments === 'string') {
        try { m.attachments = JSON.parse(m.attachments); } catch { m.attachments = []; }
    }
    // Build replyTo object from Prisma flat fields if missing
    if (m && !m.replyTo && m.replyToMessageId) {
        m.replyTo = { messageId: m.replyToMessageId, content: m.replyToContent || '', senderName: m.replyToSenderName || '' };
    }
    // Detect sticker: check attachments for sticker URL patterns
    if (m && !m.stickerUrl && m.attachments && Array.isArray(m.attachments)) {
        for (const att of m.attachments) {
            const url = att.url || att.data || '';
            // Match by filename OR by URL pattern (emoticon/sticker CDN)
            if (
                att.filename === 'Zalo Sticker' ||
                url.includes('emoticon') ||
                url.includes('/sticker') ||
                (att.mimeType === 'image/webp' && url.includes('zadn.vn'))
            ) {
                m.stickerUrl = url;
                break;
            }
        }
    }
    // Normalize sticker URL: sprite → sticker/webpc, small size → 240
    if (m && m.stickerUrl) {
        // Replace sprite endpoint with sticker/webpc for single-image display
        if (m.stickerUrl.includes('/sprite?')) {
            const eidMatch = m.stickerUrl.match(/eid=(\d+)/);
            if (eidMatch) {
                m.stickerUrl = `https://zalo-api.zadn.vn/api/emoticon/sticker/webpc?eid=${eidMatch[1]}&size=240`;
            }
        }
        // Upgrade small sizes to 240
        if (m.stickerUrl.match(/size=(1[0-9]{2}|[1-9][0-9]?)\b/)) {
            m.stickerUrl = m.stickerUrl.replace(/size=\d+/, 'size=240');
        }
    }
    // Detect sticker by content pattern [Sticker:id:cateId:type] (also handles HTML-encoded slashes)
    if (m && !m.stickerUrl && m.content) {
        const decoded = m.content.replace(/&amp;/g, '&').replace(/&#x2F;/g, '/').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
        const match = decoded.match(/\[Sticker:(\d+):(\d+):(\d+)\]/);
        if (match) {
            m.stickerUrl = `https://zalo-api.zadn.vn/api/emoticon/sticker/webpc?eid=${match[1]}&size=240`;
        }
    }
    return m;
}
function normalizeConvs(arr: any[]): Conversation[] { return arr.map(normalizeConv); }
function normalizeMsgs(arr: any[]): Message[] { return arr.map(normalizeMsg); }

// ── Helpers ──
function timeAgo(dateStr: string) {
    const d = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - d.getTime();
    const diffMin = Math.floor(diffMs / 60000);
    if (diffMin < 1) return 'vừa xong';
    if (diffMin < 60) return `${diffMin} phút`;
    const diffH = Math.floor(diffMin / 60);
    if (diffH < 24) return `${diffH} giờ`;
    const diffD = Math.floor(diffH / 24);
    return `${diffD} ngày`;
}

import { playNotificationSound } from '../../../utils/audio';

function visitorName(conv: Conversation) {
    return conv.visitorInfo?.name || conv.visitorInfo?.email || conv.visitorId?.slice(0, 8) || 'Khách';
}

function getAssignedId(conv: Conversation): string | undefined {
    if (!conv.assignedTo) return undefined;
    if (typeof conv.assignedTo === 'string') return conv.assignedTo;
    return conv.assignedTo._id;
}

function getAssignedName(conv: Conversation): string | undefined {
    if (!conv.assignedTo) return undefined;
    if (typeof conv.assignedTo === 'object' && conv.assignedTo.name) return conv.assignedTo.name;
    return undefined;
}

function getFacebookPageName(
    conv: Conversation,
    pages: Array<{ pageId: string; pageName: string }>,
): string | undefined {
    if ((conv as any).channel !== 'facebook') return undefined;
    const metadata = (conv.metadata || {}) as Record<string, unknown>;
    const metadataPageName = typeof metadata.pageName === 'string' ? metadata.pageName.trim() : '';
    if (metadataPageName) return metadataPageName;
    const pageId = typeof metadata.pageId === 'string' ? metadata.pageId : '';
    return pages.find((page) => page.pageId === pageId)?.pageName;
}

// ── URL detection & rendering ──
const URL_REGEX = /https?:\/\/[^\s<>"{}|\\^`\[\]]+/gi;

function isImageUrl(url: string): boolean {
    if (!url) return false;
    // Base64 data URL & blob URL
    if (url.startsWith('data:image/') || url.startsWith('blob:')) return true;
    // Standard image extensions
    if (/\.(jpg|jpeg|png|gif|webp|bmp|svg)(\?.*)?$/i.test(url)) return true;
    // Zalo CDN image patterns: photo-*.zadn.vn, photo-*.zdn.vn, f*.zpc.zdn.vn
    if (/photo[\w-]*\.(zadn|zdn)\.vn\//i.test(url)) return true;
    if (/(f\d+-zpc|zpc)\.(zadn|zdn)\.vn\//i.test(url)) return true;
    // Zalo image hosting: zalo-api.zadn.vn with sticker/emoticon (not for text content)
    if (/zalo-api\.zadn\.vn\/api\/emoticon/i.test(url)) return true;
    // Other common image CDNs
    if (/\/(img|image|photo|thumb|media)\//i.test(url) && /\.(zadn|zdn)\.vn/i.test(url)) return true;
    return false;
}

function openImagePreview(src: string) {
    if (!src) return;
    if (src.startsWith('data:')) {
        const w = window.open('');
        if (w) {
            w.document.write(`
                <!DOCTYPE html>
                <html>
                <head>
                    <title>Xem hình ảnh</title>
                    <meta name="viewport" content="width=device-width, initial-scale=1">
                    <style>
                        body { margin: 0; background: #0b0f19; display: flex; align-items: center; justify-content: center; min-height: 100vh; }
                        img { max-width: 95vw; max-height: 95vh; object-fit: contain; border-radius: 8px; box-shadow: 0 4px 24px rgba(0,0,0,0.5); }
                    </style>
                </head>
                <body>
                    <img src="${src}" alt="Preview" />
                </body>
                </html>
            `);
            w.document.close();
        }
    } else {
        window.open(src, '_blank');
    }
}

/** Decode common HTML entities that Zalo sometimes injects */
function decodeHTMLEntities(text: string): string {
    return text
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&#x2F;/g, '/')
        .replace(/&#x27;/g, "'")
        .replace(/&#96;/g, '`');
}

function renderMessageContent(content: string, isAgent: boolean, hasAttachments: boolean = false, stickerUrl?: string) {
    if (!content && !stickerUrl) return null;

    // ── Sticker rendering (image from Zalo CDN) ──
    if (stickerUrl) {
        return (
            <img
                src={stickerUrl}
                alt="Sticker"
                referrerPolicy="no-referrer"
                crossOrigin="anonymous"
                style={{ maxWidth: 180, maxHeight: 180, display: 'block', objectFit: 'contain' }}
                onError={(e) => {
                    const target = e.target as HTMLImageElement;
                    const retries = parseInt(target.dataset.retried || '0');
                    const eid = stickerUrl.match(/eid=(\d+)/);
                    // Try multiple CDN URL patterns
                    if (retries === 0 && eid) {
                        target.dataset.retried = '1';
                        target.src = `https://zalo-api.zadn.vn/api/emoticon/sprite?eid=${eid[1]}&size=240`;
                    } else if (retries <= 1 && eid) {
                        target.dataset.retried = '2';
                        target.src = `https://zalo-api.zadn.vn/api/emoticon/sticker/webpc?eid=${eid[1]}&size=240`;
                    } else if (retries <= 2 && eid) {
                        target.dataset.retried = '3';
                        target.src = `https://zalo-api.zadn.vn/api/emoticon/sticker?eid=${eid[1]}&size=240`;
                    } else {
                        // All CDN attempts failed — show elegant sticker badge fallback
                        const parent = target.parentElement;
                        if (parent) {
                            const fallback = document.createElement('div');
                            fallback.style.display = 'inline-flex';
                            fallback.style.alignItems = 'center';
                            fallback.style.gap = '6px';
                            fallback.style.padding = '6px 12px';
                            fallback.style.borderRadius = '10px';
                            fallback.style.background = isAgent ? 'rgba(255,255,255,0.18)' : '#f1f5f9';
                            fallback.style.border = isAgent ? '1px solid rgba(255,255,255,0.25)' : '1px solid #e2e8f0';
                            fallback.style.color = isAgent ? '#fff' : '#475569';
                            fallback.innerHTML = '<span style="font-size: 20px; line-height: 1;">🎭</span><span style="font-size: 12px; font-weight: 500;">Nhãn dán Zalo</span>';
                            parent.insertBefore(fallback, target);
                        }
                        target.style.display = 'none';
                    }
                }}
            />
        );
    }

    if (!content) return null;

    // Decode HTML entities first for pattern matching
    const decodedForMatch = decodeHTMLEntities(content);

    // ── Detect sticker pattern: [Sticker:id:cateId:type] ──
    const stickerMatch = decodedForMatch.match(/\[Sticker:(\d+):(\d+):(\d+)\]/);
    if (stickerMatch) {
        const stickerId = stickerMatch[1];
        const urls = [
            `https://zalo-api.zadn.vn/api/emoticon/sticker/webpc?eid=${stickerId}&size=240`,
            `https://zalo-api.zadn.vn/api/emoticon/sprite?eid=${stickerId}&size=240`,
            `https://zalo-api.zadn.vn/api/emoticon/sticker?eid=${stickerId}&size=240`,
        ];
        return (
            <img
                src={urls[0]}
                alt="Sticker"
                referrerPolicy="no-referrer"
                crossOrigin="anonymous"
                style={{ maxWidth: 180, maxHeight: 180, display: 'block', objectFit: 'contain' }}
                onError={(e) => {
                    const target = e.target as HTMLImageElement;
                    const retries = parseInt(target.dataset.retried || '0');
                    if (retries < urls.length - 1) {
                        target.dataset.retried = String(retries + 1);
                        target.src = urls[retries + 1];
                    } else {
                        target.style.display = 'none';
                        const parent = target.parentElement;
                        if (parent) {
                            const fallback = document.createElement('div');
                            fallback.style.display = 'inline-flex';
                            fallback.style.alignItems = 'center';
                            fallback.style.gap = '6px';
                            fallback.style.padding = '6px 12px';
                            fallback.style.borderRadius = '10px';
                            fallback.style.background = isAgent ? 'rgba(255,255,255,0.18)' : '#f1f5f9';
                            fallback.style.border = isAgent ? '1px solid rgba(255,255,255,0.25)' : '1px solid #e2e8f0';
                            fallback.style.color = isAgent ? '#fff' : '#475569';
                            fallback.innerHTML = '<span style="font-size: 20px; line-height: 1;">🎭</span><span style="font-size: 12px; font-weight: 500;">Nhãn dán Zalo</span>';
                            parent.insertBefore(fallback, target);
                        }
                    }
                }}
            />
        );
    }

    // ── Detect sticker text placeholder ("🎭 Sticker") and render as styled badge ──
    if (decodedForMatch === '🎭 Sticker' || decodedForMatch === '[Media/Sticker]') {
        return (
            <div style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '4px 10px',
                borderRadius: 8,
                background: isAgent ? 'rgba(255,255,255,0.18)' : '#f1f5f9',
                border: isAgent ? '1px solid rgba(255,255,255,0.25)' : '1px solid #e2e8f0',
                color: isAgent ? '#fff' : '#475569',
            }}>
                <span style={{ fontSize: 20, lineHeight: 1 }}>🎭</span>
                <span style={{ fontSize: 13, fontWeight: 500 }}>Nhãn dán Zalo</span>
            </div>
        );
    }

    // First decode HTML entities
    const decoded = decodeHTMLEntities(content);

    // ── Detect Zalo Contact Card / QR JSON (e.g. {"phone":"0914659183","qrCodeUrl":"..."}) ──
    const cardMatch = decoded.match(/\{[\s\S]*?"phone"\s*:\s*"([^"]+)"[\s\S]*?\}/);
    if (cardMatch) {
        try {
            const parsed = JSON.parse(cardMatch[0]);
            const rawPrefix = decoded.substring(0, cardMatch.index).trim();
            const contactName = rawPrefix.replace(/^(Zalo\s*Image|Danh\s*thiếp)/i, '').trim() || 'Danh thiếp Zalo';
            const phone = parsed.phone || cardMatch[1];
            const qrUrl = parsed.qrCodeUrl;
            return (
                <div style={{
                    padding: '12px 14px',
                    borderRadius: 14,
                    background: isAgent ? 'rgba(255,255,255,0.18)' : '#ffffff',
                    border: isAgent ? '1px solid rgba(255,255,255,0.3)' : '1px solid #e2e8f0',
                    color: isAgent ? '#ffffff' : '#1e293b',
                    minWidth: 230,
                    maxWidth: 290,
                    boxShadow: '0 4px 12px rgba(0,0,0,0.06)',
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginBottom: 10 }}>
                        <div style={{
                            width: 38, height: 38, borderRadius: 12,
                            background: isAgent ? 'rgba(255,255,255,0.25)' : '#0068ff',
                            color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center',
                            fontSize: 18, flexShrink: 0
                        }}>
                            👤
                        </div>
                        <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ fontWeight: 750, fontSize: 13.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {contactName}
                            </div>
                            <div style={{ fontSize: 11, opacity: 0.85, marginTop: 1 }}>
                                Danh thiếp liên hệ Zalo
                            </div>
                        </div>
                    </div>

                    <div style={{
                        padding: '9px 12px',
                        borderRadius: 10,
                        background: isAgent ? 'rgba(0,0,0,0.12)' : '#f8fafc',
                        border: isAgent ? 'none' : '1px solid #edf2f7',
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                        marginBottom: 10, gap: 8
                    }}>
                        <div style={{ fontWeight: 800, fontSize: 14.5, letterSpacing: 0.5, color: isAgent ? '#fff' : '#0f172a' }}>
                            {phone}
                        </div>
                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                navigator.clipboard.writeText(phone);
                                message.success('Đã sao chép SĐT: ' + phone);
                            }}
                            style={{
                                border: 'none', background: isAgent ? 'rgba(255,255,255,0.25)' : '#e2e8f0',
                                color: isAgent ? '#fff' : '#334155', borderRadius: 7,
                                padding: '4px 9px', fontSize: 11, fontWeight: 700, cursor: 'pointer',
                                display: 'inline-flex', alignItems: 'center', gap: 4
                            }}
                        >
                            Sao chép
                        </button>
                    </div>

                    {qrUrl && (
                        <div style={{ textAlign: 'center', marginBottom: 10 }}>
                            <img
                                src={qrUrl}
                                alt="QR Code"
                                style={{ width: 130, height: 130, borderRadius: 8, objectFit: 'contain', background: '#fff', padding: 4, display: 'inline-block', border: '1px solid #e2e8f0', cursor: 'pointer' }}
                                onClick={() => window.open(qrUrl, '_blank')}
                            />
                        </div>
                    )}

                    <a
                        href={`tel:${phone}`}
                        style={{
                            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                            width: '100%', padding: '8px 0', borderRadius: 9,
                            background: isAgent ? '#ffffff' : '#0068ff',
                            color: isAgent ? '#0068ff' : '#ffffff',
                            fontWeight: 750, fontSize: 12.5, textDecoration: 'none',
                            boxShadow: '0 2px 6px rgba(0,0,0,0.08)'
                        }}
                    >
                        📞 Gọi điện ngay
                    </a>
                </div>
            );
        } catch {
            // fall through
        }
    }

    // Find all URLs (images + regular links)
    const parts: Array<{ type: 'text' | 'image' | 'link'; value: string }> = [];
    let lastIndex = 0;

    const urlRegex = new RegExp(URL_REGEX.source, 'gi');
    urlRegex.lastIndex = 0;
    let match;
    while ((match = urlRegex.exec(decoded)) !== null) {
        const url = match[0].replace(/[.,;:!?)]+$/, ''); // trim trailing punctuation

        if (match.index > lastIndex) {
            const text = decoded.slice(lastIndex, match.index);
            if (text) parts.push({ type: 'text', value: text });
        }
        // When message has attachments, SKIP image URLs entirely to avoid duplicate display
        // (image is already rendered via the attachment block above)
        if (isImageUrl(url) && hasAttachments) {
            // Skip - don't add to parts at all
        } else if (isImageUrl(url) && !hasAttachments) {
            parts.push({ type: 'image', value: url });
        } else {
            parts.push({ type: 'link', value: url });
        }
        lastIndex = match.index + match[0].length;
    }

    if (lastIndex < decoded.length) {
        const text = decoded.slice(lastIndex);
        if (text) parts.push({ type: 'text', value: text });
    }

    // If no content parts remain (e.g. content was just an image URL stripped because attachment exists)
    if (parts.length === 0) return null;

    // If no URLs found, render as plain text
    if (parts.every(p => p.type === 'text')) {
        const textOnly = parts.map(p => p.value).join('').trim();
        if (!textOnly) return null; // All content was stripped image URLs
        return <div style={{ whiteSpace: 'pre-wrap' }}>{decoded}</div>;
    }

    return (
        <div>
            {parts.map((part, i) =>
                part.type === 'image' ? (
                    <img
                        key={i}
                        src={part.value}
                        alt="Zalo Image"
                        style={{
                            maxWidth: '100%',
                            maxHeight: 280,
                            borderRadius: 8,
                            cursor: 'pointer',
                            display: 'block',
                            marginTop: i > 0 ? 6 : 0,
                            marginBottom: 4,
                        }}
                        onClick={() => window.open(part.value, '_blank')}
                        onError={(e) => {
                            const target = e.target as HTMLImageElement;
                            target.style.display = 'none';
                            const link = document.createElement('a');
                            link.href = part.value;
                            link.target = '_blank';
                            link.textContent = '🔗 ' + part.value;
                            link.style.color = isAgent ? '#e0e7ff' : '#6366f1';
                            link.style.fontSize = '12px';
                            link.style.wordBreak = 'break-all';
                            target.parentElement?.insertBefore(link, target);
                        }}
                    />
                ) : part.type === 'link' ? (
                    <a
                        key={i}
                        href={part.value}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                            color: isAgent ? '#c7d2fe' : '#4f46e5',
                            textDecoration: 'underline',
                            wordBreak: 'break-all',
                            fontSize: 'inherit',
                        }}
                    >
                        {part.value.length > 60 ? part.value.slice(0, 60) + '…' : part.value}
                    </a>
                ) : (
                    <span key={i} style={{ whiteSpace: 'pre-wrap' }}>{part.value}</span>
                )
            )}
        </div>
    );
}

export default function InboxPage() {
    const router = useRouter();
    const { workspaceId } = router.query as { workspaceId: string };
    const { data: meData, isLoading: meLoading } = useGetMe();
    const me = meData?.data;

    const queryClient = useQueryClient();
    const { data: unreadCounts } = useTotalUnreadCount(workspaceId, !!workspaceId && !!meData);
    const totalUnreadCount = unreadCounts?.totalUnread || 0;

    useEffect(() => {
        if (totalUnreadCount > 0) {
            document.title = `(${totalUnreadCount}) Inbox | NemarkChat`;
        } else {
            document.title = `Inbox | NemarkChat`;
        }
    }, [totalUnreadCount]);

    // State
    const [conversations, setConversations] = useState<Conversation[]>([]);
    const [loadingConvs, setLoadingConvs] = useState(true);
    const [convPage, setConvPage] = useState(1);
    const [convPerPage, setConvPerPage] = useState(50);
    const [hasMoreConvs, setHasMoreConvs] = useState(true);
    const [serverInboxSummary, setServerInboxSummary] = useState({ total: 0, unread: 0, open: 0 });
    const [loadingMoreConvs, setLoadingMoreConvs] = useState(false);
    const [selectedConvId, setSelectedConvId] = useState<string | null>(null);
    const [showRightSidebar, setShowRightSidebar] = useState(true);
    const [messages, setMessages] = useState<Message[]>([]);
    const [loadingMsgs, setLoadingMsgs] = useState(false);
    // Instant message cache for 0ms transition between conversations
    const messagesCacheRef = useRef<Map<string, { items: Message[]; hasMore: boolean; page: number }>>(new Map());
    const [hasInputText, setHasInputText] = useState(false);
    // Helper to set the input value without triggering a full re-render
    const setInputValue = useCallback((val: string) => {
        const el = chatInputRef.current;
        if (el) { el.value = val; el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight, 120) + 'px'; }
        setHasInputText(val.trim().length > 0);
    }, []);
    const getInputValue = useCallback(() => chatInputRef.current?.value || '', []);
    const [sending, setSending] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [filterStatus, setFilterStatus] = useState<'all' | 'open' | 'pending' | 'closed'>('all');
    const [filterAssignee, setFilterAssignee] = useState<string>('all');
    const [filterChannel, setFilterChannel] = useState<string>('all');
    const [filterDateFrom, setFilterDateFrom] = useState<string | null>(null);
    const [filterDateTo, setFilterDateTo] = useState<string | null>(null);
    const [filterTags, setFilterTags] = useState<string[]>([]);
    const [filterSortBy, setFilterSortBy] = useState<'newest' | 'oldest'>('newest');
    const [filterDomain, setFilterDomain] = useState<string[]>([]);
    const [domainOptions, setDomainOptions] = useState<{label: string, value: string}[]>([]);
    const [filterPageId, setFilterPageId] = useState<string>('all');
    const [fbPages, setFbPages] = useState<Array<{ id: string; pageId: string; pageName: string; pageAvatar: string; status: string }>>([]);
    const [filterZaloAccountId, setFilterZaloAccountId] = useState<string>('all');
    const [zaloAccounts, setZaloAccounts] = useState<Array<{ accountId: string; name: string; isOnline: boolean }>>([]);
    const [socketStatus, setSocketStatus] = useState<'connecting' | 'connected' | 'disconnected'>('connecting');
    const [lastRealtimeEvent, setLastRealtimeEvent] = useState('Đang khởi tạo realtime');
    const [aiRuntimeMeta, setAiRuntimeMeta] = useState<{ enabled: boolean; provider?: string; model?: string; baseUrl?: string }>({ enabled: false });

    // ── Mobile UX states ──
    const [showMobileProfileDrawer, setShowMobileProfileDrawer] = useState(false);
    const [showMobileFilterDrawer, setShowMobileFilterDrawer] = useState(false);
    const [showMobileMacroSheet, setShowMobileMacroSheet] = useState(false);
    const [showMobileSearchBar, setShowMobileSearchBar] = useState(false);
    const [isInternalNoteMode, setIsInternalNoteMode] = useState(false);
    const [internalNoteDraft, setInternalNoteDraft] = useState('');
    const [mobileCopilotExpanded, setMobileCopilotExpanded] = useState(false);

    const handleChannelFilterChange = useCallback((channel: string) => {
        setFilterChannel(channel);

        const nextQuery = { ...router.query };
        if (channel === 'all') delete nextQuery.channel;
        else nextQuery.channel = channel;

        void router.replace(
            { pathname: router.pathname, query: nextQuery },
            undefined,
            { shallow: true, scroll: false }
        );
    }, [router]);

    useEffect(() => {
        const channel = router.query.channel;
        const validChannel = channel === 'zalo' || channel === 'facebook' || channel === 'widget' || channel === 'email' || channel === 'tiktok' || channel === 'telegram';
        setFilterChannel(validChannel ? channel : 'all');
    }, [router.query.channel]);

    useEffect(() => {
        if (!workspaceId) return;
        let alive = true;
        httpClient.get(`/workspaces/${workspaceId}/ai-runtime`)
            .then((res) => {
                if (!alive) return;
                const runtime = res.data?.data || {};
                setAiRuntimeMeta({
                    enabled: Boolean(runtime.enabled && runtime.provider !== 'disabled'),
                    provider: runtime.provider,
                    model: runtime.model,
                    baseUrl: runtime.baseUrl,
                });
            })
            .catch(() => {
                if (alive) setAiRuntimeMeta({ enabled: false });
            });
        return () => { alive = false; };
    }, [workspaceId]);

    const [typingVisitor, setTypingVisitor] = useState<string | null>(null);
    const [aiTyping, setAiTyping] = useState<{
        conversationId: string;
        typingId: string;
        label: string;
        senderName: string;
    } | null>(null);
    const [msgPage, setMsgPage] = useState(1);
    const [hasMoreMsgs, setHasMoreMsgs] = useState(true);
    const [loadingOlder, setLoadingOlder] = useState(false);
    const [workspaceMembers, setWorkspaceMembers] = useState<Array<{ _id: string; name: string; email?: string; role?: string }>>([]);

    const isMemberOnly = workspaceMembers.find(m => m._id === me?.user?.id)?.role === 'member';
    const [workspaceTags, setWorkspaceTags] = useState<string[]>([]);
    const [workspaceLabels, setWorkspaceLabels] = useState<Array<{ name: string; color: string }>>([]);
    const [filterLabel, setFilterLabel] = useState<string | null>(null);
    const [searchMatchMap, setSearchMatchMap] = useState<Record<string, { snippet: string; messageId: string }>>({});
    const [searchResultIds, setSearchResultIds] = useState<string[] | null>(null);
    const [searchingMessages, setSearchingMessages] = useState(false);
    const [showLabelManager, setShowLabelManager] = useState(false);
    const [newLabelName, setNewLabelName] = useState('');
    const [newLabelColor, setNewLabelColor] = useState('#6366f1');
    const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const [noteText, setNoteText] = useState('');
    const [showNoteInput, setShowNoteInput] = useState(false);
    const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
    const [editingContent, setEditingContent] = useState('');
    const [macros, setMacros] = useState<MacroItem[]>([]);
    const [showMacroPopover, setShowMacroPopover] = useState(false);
    const [macroSearchText, setMacroSearchText] = useState('');
    const [showMacroSuggestions, setShowMacroSuggestions] = useState(false);
    const [macroSuggestionIndex, setMacroSuggestionIndex] = useState(0);
    const [replyingTo, setReplyingTo] = useState<Message | null>(null);
    const [agentPresence, setAgentPresence] = useState<Record<string, 'online' | 'away' | 'offline'>>({});
    const [visitorOnlineMap, setVisitorOnlineMap] = useState<Record<string, 'online' | 'idle' | 'offline'>>({});
    const [profileModalConv, setProfileModalConv] = useState<Conversation | null>(null);
    const [showStickerPicker, setShowStickerPicker] = useState(false);
    const [hoveredMsgId, setHoveredMsgId] = useState<string | null>(null);
    const [messageReactions, setMessageReactions] = useState<Record<string, Record<string, string[]>>>({});

    // ── Context menu ──
    const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number; convId: string; showLabels: boolean } | null>(null);

    // ── Forward/Broadcast mode ──
    const [forwardMode, setForwardMode] = useState(false);
    const [selectedMsgIds, setSelectedMsgIds] = useState<Set<string>>(new Set());
    const [showForwardModal, setShowForwardModal] = useState(false);
    const [forwardFriends, setForwardFriends] = useState<Array<{ threadId: string; displayName: string; avatar: string }>>([]);
    const [forwardContacts, setForwardContacts] = useState<Array<{ threadId: string; displayName: string; avatar: string }>>([]);
    const [forwardTab, setForwardTab] = useState<'friends' | 'contacts' | 'conversations'>('friends');
    const [forwardFriendsLoading, setForwardFriendsLoading] = useState(false);
    const [forwardSearch, setForwardSearch] = useState('');
    const [selectedRecipients, setSelectedRecipients] = useState<Set<string>>(new Set());
    const [broadcasting, setBroadcasting] = useState(false);
    const [broadcastProgress, setBroadcastProgress] = useState<{ current: number; total: number; successCount: number; failedCount: number; batchInfo?: string; status?: 'sending' | 'paused' | 'stopped' | 'completed' } | null>(null);
    const broadcastPausedRef = useRef(false);
    const broadcastCancelledRef = useRef(false);

    const addInternalNote = useAddInternalNote();

    // Refs
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const messagesContainerRef = useRef<HTMLDivElement>(null);
    const isAtBottomRef = useRef(true);
    const [newMsgCount, setNewMsgCount] = useState(0);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const socketRef = useRef<Socket | null>(null);
    const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const aiTypingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const selectedConvIdRef = useRef<string | null>(null);
    const convListRef = useRef<HTMLDivElement>(null);
    const messagesRef = useRef<Message[]>([]);
    const chatInputRef = useRef<HTMLTextAreaElement>(null);

    useEffect(() => {
        messagesRef.current = messages;
    }, [messages]);

    // Keep ref in sync with state (so socket callbacks always see latest value)
    useEffect(() => {
        selectedConvIdRef.current = selectedConvId;
    }, [selectedConvId]);

    // ── Fetch conversations ──
    const fetchConversations = useCallback(async () => {
        if (!workspaceId) return;
        const currentWorkspaceId = workspaceId;
        try {
            setLoadingConvs(true);
            setConvPage(1);
            const params = new URLSearchParams();
            params.append('page', '1');
            params.append('limit', String(convPerPage));
            if (filterStatus !== 'all') params.append('status', filterStatus);
            if (filterAssignee !== 'all') params.append('assignee', filterAssignee);
            if (filterChannel !== 'all') params.append('channel', filterChannel);
            if (filterChannel === 'facebook' && filterPageId !== 'all') params.append('pageId', filterPageId);
            if (filterDateFrom) params.append('dateFrom', filterDateFrom);
            if (filterDateTo) params.append('dateTo', filterDateTo);
            if (filterDomain && filterDomain.length > 0) {
                filterDomain.forEach(d => params.append('domain', d));
            }
            filterTags.forEach(tag => params.append('tags', tag));
            if (filterSortBy !== 'newest') params.append('sortBy', filterSortBy);

            const res = await httpClient.get(`/conversations/workspace/${workspaceId}?${params.toString()}`);
            if (workspaceId !== currentWorkspaceId) return; // Prevent race conditions on workspace switch
            if (res.data?.success) {
                const items = res.data.data.items || res.data.data || [];
                const total = res.data.data.total ?? items.length;
                setConversations(normalizeConvs(items));
                setServerInboxSummary(res.data.data.summary ?? {
                    total,
                    unread: items.reduce((sum: number, conv: any) => sum + Math.max(0, Number(conv.unreadCount) || 0), 0),
                    open: items.filter((conv: any) => conv.status === 'open').length,
                });
                setHasMoreConvs(items.length < total);
            }
        } catch { /* handled by interceptor */ }
        finally { setLoadingConvs(false); }
    }, [workspaceId, filterStatus, filterAssignee, filterChannel, filterPageId, filterDateFrom, filterDateTo, filterTags, filterSortBy, filterDomain, convPerPage]);

    const loadMoreConversations = useCallback(async () => {
        if (!workspaceId || !hasMoreConvs || loadingMoreConvs) return;
        const nextPage = convPage + 1;
        try {
            setLoadingMoreConvs(true);
            const params = new URLSearchParams();
            params.append('page', String(nextPage));
            params.append('limit', String(convPerPage));
            if (filterStatus !== 'all') params.append('status', filterStatus);
            if (filterAssignee !== 'all') params.append('assignee', filterAssignee);
            if (filterChannel !== 'all') params.append('channel', filterChannel);
            if (filterChannel === 'facebook' && filterPageId !== 'all') params.append('pageId', filterPageId);
            if (filterDateFrom) params.append('dateFrom', filterDateFrom);
            if (filterDateTo) params.append('dateTo', filterDateTo);
            if (filterDomain && filterDomain.length > 0) {
                filterDomain.forEach(d => params.append('domain', d));
            }
            filterTags.forEach(tag => params.append('tags', tag));
            if (filterSortBy !== 'newest') params.append('sortBy', filterSortBy);

            const res = await httpClient.get(`/conversations/workspace/${workspaceId}?${params.toString()}`);
            if (res.data?.success) {
                const items = res.data.data.items || res.data.data || [];
                const total = res.data.data.total || 0;
                setConversations(prev => {
                    const normalized = normalizeConvs(items);
                    // Deduplicate
                    const existingIds = new Set(prev.map(c => c._id));
                    const newItems = normalized.filter((c: Conversation) => !existingIds.has(c._id));
                    return [...prev, ...newItems];
                });
                setConvPage(nextPage);
                setHasMoreConvs(nextPage * convPerPage < total);
            }
        } catch { /* silent */ }
        finally { setLoadingMoreConvs(false); }
    }, [workspaceId, convPage, hasMoreConvs, loadingMoreConvs, convPerPage, filterStatus, filterAssignee, filterChannel, filterPageId, filterDateFrom, filterDateTo, filterTags, filterSortBy, filterDomain]);

    useEffect(() => {
        setConversations([]);
        setServerInboxSummary({ total: 0, unread: 0, open: 0 });
        setMessages([]);
        setMsgPage(1);
        setHasMoreMsgs(false);
        fetchConversations();
    }, [workspaceId]); // Explicitly clear state on workspace switch so React does not persist it across route changes

    // ── Re-fetch when any filter changes ──
    useEffect(() => {
        if (!workspaceId) return;
        fetchConversations();
    }, [fetchConversations]);

    // ── Auto-select Zalo conversation from friends page ──
    useEffect(() => {
        const zaloThread = router.query.zaloThread as string;
        if (!zaloThread || conversations.length === 0) return;

        // Find conversation matching this Zalo threadId
        const match = conversations.find((c: any) =>
            c.visitorId === `zalo_${zaloThread}` ||
            c.metadata?.zaloUserId === zaloThread
        );

        if (match) {
            setSelectedConvId(match._id);
            // Clean up URL
            const newQuery = { ...router.query };
            delete newQuery.zaloThread;
            delete newQuery.zaloName;
            router.replace({ pathname: router.pathname, query: newQuery }, undefined, { shallow: true });
        } else {
            // No existing conversation — try fetching all statuses to find closed/pending ones
            if (filterStatus !== 'all') {
                // Switch to 'all' filter to find the conversation in any status
                setFilterStatus('all');
            } else {
                // Still not found after fetching all — clean up and show inbox normally
                const newQuery = { ...router.query };
                delete newQuery.zaloThread;
                delete newQuery.zaloName;
                router.replace({ pathname: router.pathname, query: newQuery }, undefined, { shallow: true });
                // Show a message that user needs to send a message first from Zalo
                const friendName = router.query.zaloName as string;
                if (friendName) {
                    message.info(`Chưa có hội thoại với ${decodeURIComponent(friendName)}. Hãy gửi tin nhắn đầu tiên từ Zalo.`);
                }
            }
        }
    }, [conversations, router.query.zaloThread]);

    // ── Fetch workspace tags & labels ──
    useEffect(() => {
        if (!workspaceId) return;
        httpClient.get(`/workspaces/${workspaceId}/tags`)
            .then(res => setWorkspaceTags(res.data?.data || []))
            .catch(() => {});
        httpClient.get(`/workspaces/${workspaceId}/labels`)
            .then(res => setWorkspaceLabels(res.data?.data || []))
            .catch(() => {});
        // Also fetch macros
        httpClient.get(`/macros/workspace/${workspaceId}`)
            .then(res => setMacros(res.data?.data || []))
            .catch(() => {});
        // Also fetch domains
        httpClient.get(`/conversations/workspace/${workspaceId}/domains`)
            .then(res => setDomainOptions((res.data?.data || []).map((d: string) => ({ label: d, value: d }))))
            .catch(() => {});
        // Fetch connected Facebook pages for fanpage filter
        httpClient.get(`/workspaces/${workspaceId}/facebook/pages`)
            .then(res => setFbPages(res.data?.data?.pages || []))
            .catch(() => {});
        // Fetch Zalo accounts for account filter
        httpClient.get(`/workspaces/${workspaceId}/zalo/status`)
            .then(res => {
                const accounts = res.data?.data?.accounts || [];
                setZaloAccounts(accounts.map((a: any) => ({ accountId: a.accountId, name: a.name || 'Zalo', isOnline: a.isOnline })));
            })
            .catch(() => {});
    }, [workspaceId]);

    // ── Debounced message content search ──
    useEffect(() => {
        if (!workspaceId) return;
        if (!searchQuery || searchQuery.trim().length < 2) {
            setSearchResultIds(null);
            setSearchMatchMap({});
            setSearchingMessages(false);
            return;
        }
        setSearchingMessages(true);
        if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
        searchTimerRef.current = setTimeout(async () => {
            try {
                const res = await httpClient.get(`/conversations/workspace/${workspaceId}/search`, {
                    params: { q: searchQuery.trim(), status: filterStatus !== 'all' ? filterStatus : undefined }
                });
                if (res.data?.success) {
                    const data = res.data.data;
                    const searchItems = normalizeConvs(data.items || []);
                    setSearchResultIds(searchItems.map((c: any) => c._id));
                    setSearchMatchMap(data.matchMap || {});
                    // Also merge any NEW conversations from search that aren't in our list
                    setConversations(prev => {
                        const existingIds = new Set(prev.map(c => c._id));
                        const newOnes = searchItems.filter((c: any) => !existingIds.has(c._id));
                        return newOnes.length > 0 ? [...prev, ...newOnes] : prev;
                    });
                }
            } catch { /* silent */ }
            finally { setSearchingMessages(false); }
        }, 400);
        return () => { if (searchTimerRef.current) clearTimeout(searchTimerRef.current); };
    }, [searchQuery, workspaceId, filterStatus]);

    // ── Fetch messages for selected conversation ──
    const fetchMessages = useCallback(async (convId: string, jumpToMessageId?: string) => {
        const cached = messagesCacheRef.current.get(convId);
        if (!cached || jumpToMessageId) {
            setLoadingMsgs(true);
        }
        let targetLimit = 30;
        let targetPageNum = 1;

        try {
            if (jumpToMessageId) {
                // Fetch context page
                const ctxRes = await httpClient.get(`/conversations/workspace/${workspaceId}/${convId}/messages/${jumpToMessageId}/context`);
                if (ctxRes.data?.success && ctxRes.data.data?.page) {
                    targetPageNum = ctxRes.data.data.page;
                    targetLimit = targetPageNum * 30;
                }
            }

            const res = await httpClient.get(
                `/conversations/workspace/${workspaceId}/${convId}/messages`,
                { params: { page: 1, limit: targetLimit } }
            );
            if (res.data?.success) {
                const items = res.data.data.items || [];
                const total = res.data.data.total || 0;
                const normalizedMsgs = normalizeMsgs(items);
                const hasMore = items.length < total;
                setMessages(normalizedMsgs);
                setMsgPage(targetPageNum);
                setHasMoreMsgs(hasMore);

                // Save to instant memory cache
                messagesCacheRef.current.set(convId, { items: normalizedMsgs, hasMore, page: targetPageNum });

                // Load reactions from message data (persisted in DB)
                const reactionsMap: Record<string, Record<string, string[]>> = {};
                for (const msg of normalizedMsgs) {
                    const raw = (msg as any).reactions;
                    if (raw && typeof raw === 'object' && Object.keys(raw).length > 0) {
                        reactionsMap[msg._id] = raw;
                    }
                }
                if (Object.keys(reactionsMap).length > 0) {
                    setMessageReactions(prev => ({ ...prev, ...reactionsMap }));
                }

                // Scroll and highlight if jumping
                if (jumpToMessageId) {
                    setTimeout(() => {
                        const el = document.getElementById(`msg-${jumpToMessageId}`);
                        if (el) {
                            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                            el.style.transition = 'background-color 1s ease';
                            el.style.backgroundColor = 'rgba(99, 102, 241, 0.2)';
                            el.style.borderRadius = '8px';
                            setTimeout(() => {
                                el.style.backgroundColor = 'transparent';
                            }, 3000);
                        }
                    }, 500); // Wait for render
                }
            }
        } catch { /* */ }
        finally { setLoadingMsgs(false); }
    }, [workspaceId]);

    const loadOlderMessages = useCallback(async () => {
        if (!selectedConvId || !hasMoreMsgs || loadingOlder) return;
        setLoadingOlder(true);
        const nextPage = msgPage + 1;
        try {
            const res = await httpClient.get(
                `/conversations/workspace/${workspaceId}/${selectedConvId}/messages`,
                { params: { page: nextPage, limit: 30 } }
            );
            if (res.data?.success) {
                const olderItems = res.data.data.items || [];
                const total = res.data.data.total || 0;
                const normalizedOlder = normalizeMsgs(olderItems);
                setMessages((prev) => [...normalizedOlder, ...prev]);
                setMsgPage(nextPage);
                setHasMoreMsgs(nextPage * 30 < total);

                // Load reactions from older messages
                const reactionsMap: Record<string, Record<string, string[]>> = {};
                for (const msg of normalizedOlder) {
                    const raw = (msg as any).reactions;
                    if (raw && typeof raw === 'object' && Object.keys(raw).length > 0) {
                        reactionsMap[msg._id] = raw;
                    }
                }
                if (Object.keys(reactionsMap).length > 0) {
                    setMessageReactions(prev => ({ ...prev, ...reactionsMap }));
                }
            }
        } catch { /* */ }
        finally { setLoadingOlder(false); }
    }, [selectedConvId, workspaceId, msgPage, hasMoreMsgs, loadingOlder]);

    useEffect(() => {
        setAiTyping(prev => prev?.conversationId === selectedConvId ? prev : null);
        if (selectedConvId) {
            const jumpToMsgId = router.query.messageId as string;

            // Instant render from cache (0ms delay)
            const cached = messagesCacheRef.current.get(selectedConvId);
            if (cached && !jumpToMsgId) {
                setMessages(cached.items);
                setHasMoreMsgs(cached.hasMore);
                setMsgPage(cached.page);
                setLoadingMsgs(false);
            } else {
                setMessages([]);
                setLoadingMsgs(true);
            }

            fetchMessages(selectedConvId, jumpToMsgId);

            // Clean up the URL after jumping so clicking other convs doesn't jump
            if (jumpToMsgId) {
                const newQuery = { ...router.query };
                delete newQuery.messageId;
                router.replace({ pathname: router.pathname, query: newQuery }, undefined, { shallow: true });
            }

            // Ensure agent is in this conversation's socket room
            socketRef.current?.emit('join:conversation', { conversationId: selectedConvId });
            // Mark as read (reset unread count) — preserve scroll position
            httpClient.patch(`/conversations/workspace/${workspaceId}/${selectedConvId}/read`).then(() => {
                queryClient.invalidateQueries({ queryKey: conversationKeys.unreadCount(workspaceId) });
            }).catch(() => { });
            const scrollPos = convListRef.current?.scrollTop ?? 0;
            setConversations((prev) =>
                prev.map((c) => c._id === selectedConvId ? { ...c, unreadCount: 0 } : c)
            );
            requestAnimationFrame(() => {
                if (convListRef.current) convListRef.current.scrollTop = scrollPos;
                // Only auto-focus chat input on desktop; avoid mobile keyboard jitter
                if (typeof window !== 'undefined' && window.innerWidth > 900) {
                    chatInputRef.current?.focus();
                }
            });
        } else {
            setMessages([]);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedConvId, fetchMessages, workspaceId]);

    // ── Smart auto-scroll (only when user is at bottom) ──
    const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
        requestAnimationFrame(() => {
            messagesEndRef.current?.scrollIntoView({ behavior });
        });
        setNewMsgCount(0);
    }, []);

    const handleMessagesScroll = useCallback(() => {
        const el = messagesContainerRef.current;
        if (!el) return;
        // Consider "at bottom" if within 150px of the bottom (more generous threshold)
        const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 150;
        isAtBottomRef.current = atBottom;
        if (atBottom) setNewMsgCount(0);
    }, []);

    useEffect(() => {
        if (messages.length === 0) return;
        const lastMsg = messages[messages.length - 1];
        const isOwnMsg = lastMsg?.sender?.type === 'agent';

        if (isOwnMsg || isAtBottomRef.current) {
            // Always scroll for own messages; scroll for others only if near bottom
            requestAnimationFrame(() => {
                messagesEndRef.current?.scrollIntoView({ behavior: isOwnMsg ? 'instant' : 'smooth' });
            });
        } else {
            // Count new messages while scrolled up (only from non-self senders)
            if (lastMsg && lastMsg.sender?.type === 'visitor') {
                setNewMsgCount(prev => prev + 1);
            }
        }
    }, [messages]);

    // Always scroll on typing indicator (lightweight)
    useEffect(() => {
        if ((typingVisitor || aiTyping) && isAtBottomRef.current) {
            messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
        }
    }, [typingVisitor, aiTyping]);

    // Scroll to bottom when switching conversations
    useEffect(() => {
        if (selectedConvId) {
            isAtBottomRef.current = true;
            setNewMsgCount(0);
            // Instant scroll — no delay for crisp conversation switching
            requestAnimationFrame(() => {
                const el = messagesContainerRef.current;
                if (el) el.scrollTop = el.scrollHeight;
            });
        }
    }, [selectedConvId]);

    // ── Socket.IO connection ──
    useEffect(() => {
        if (!workspaceId || !me) return;

        const token = localStorage.getItem('nemark_token');
        if (!token) {
            window.setTimeout(() => {
                setSocketStatus('disconnected');
                setLastRealtimeEvent('Thiếu token đăng nhập');
            }, 0);
            return;
        }

        const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4010';
        const baseUrl = apiUrl.replace(/\/api$/, '');
        window.setTimeout(() => {
            setSocketStatus('connecting');
            setLastRealtimeEvent('Đang kết nối socket');
        }, 0);

        const socket = io(`${baseUrl}/agent`, {
            auth: { token },
            query: { workspaceId },
            // Start with HTTP polling so realtime still connects through VPS/CDN
            // proxies that reject the initial WebSocket upgrade. Socket.IO will
            // upgrade to WebSocket automatically when the route supports it.
            transports: ['polling', 'websocket'],
            reconnection: true,
            reconnectionDelay: 2000,
            reconnectionDelayMax: 30000,
            reconnectionAttempts: Infinity,
            randomizationFactor: 0.5,
        });

        socketRef.current = socket;
        const markRealtimeEvent = (label: string) => {
            setLastRealtimeEvent(`${label} · ${new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`);
        };

        socket.on('connect', () => {
            console.log('[Inbox] Socket connected:', socket.id);
            setSocketStatus('connected');
            setLastRealtimeEvent(`Đã kết nối · ${new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`);
            // Join all open conversation rooms
            conversations.forEach((c) => {
                socket.emit('join:conversation', { conversationId: c._id });
            });

            // ── Backfill missed receipts on reconnect ──
            // Re-fetch conversation list (includes fresh unread counts)
            fetchConversations();
            // Invalidate total unread count
            queryClient.invalidateQueries({ queryKey: conversationKeys.unreadCount(workspaceId) });

            // Backfill message statuses for the currently open conversation
            const activeConvId = selectedConvIdRef.current;
            if (activeConvId) {
                httpClient.get(`/conversations/workspace/${workspaceId}/${activeConvId}/receipts`)
                    .then((res) => {
                        if (res.data?.success) {
                            const { statuses } = res.data.data as {
                                readCursors: Array<{ participantId: string; participantType: string; lastReadMessageId: string }>;
                                statuses: Record<string, string>;
                            };
                            setMessages((prev) =>
                                prev.map((m) => {
                                    const msgId = m._id || m.id;
                                    if (!msgId) return m;
                                    const freshStatus = statuses[String(msgId)];
                                    if (freshStatus && freshStatus !== m.status) {
                                        return { ...m, status: freshStatus as any };
                                    }
                                    return m;
                                })
                            );
                        }
                    })
                    .catch(() => { /* silent */ });
            }
        });

        socket.on('connect_error', (error) => {
            const latestToken = localStorage.getItem('nemark_token');
            const socketToken = typeof socket.auth === 'object' && socket.auth
                ? String((socket.auth as { token?: string }).token || '')
                : '';

            // REST requests can refresh an expired access token while Socket.IO is
            // still retrying with the token captured when this effect started.
            if (latestToken && latestToken !== socketToken) {
                socket.auth = { token: latestToken };
                setSocketStatus('connecting');
                setLastRealtimeEvent('Đang xác thực lại realtime');
                socket.connect();
                return;
            }

            console.warn('[Inbox] Socket connection error:', error.message);
            setSocketStatus('disconnected');
            setLastRealtimeEvent(
                error.message === 'INVALID_TOKEN' || error.message === 'UNAUTHORIZED'
                    ? 'Phiên realtime hết hạn · tải lại trang để xác thực'
                    : `Socket lỗi: ${error.message || 'không thể kết nối'}`,
            );
        });

        socket.on('disconnect', () => {
            setSocketStatus('disconnected');
            setLastRealtimeEvent(`Mất kết nối · ${new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`);
        });

        // ── Heartbeat (30s) to keep agent online ──
        const heartbeatInterval = setInterval(() => {
            socket.emit('heartbeat');
        }, 30000);

        // ── Fetch initial agent presence ──
        httpClient.get(`/workspaces/${workspaceId}/presence`)
            .then(res => {
                const agents = res.data?.data?.agents || [];
                const map: Record<string, 'online' | 'away' | 'offline'> = {};
                agents.forEach((a: { userId: string; status: 'online' | 'away' | 'offline' }) => {
                    map[a.userId] = a.status;
                });
                setAgentPresence(map);
            })
            .catch(() => {});

        // ── New conversation ──
        socket.on('conversation:new', (data: { conversation: Conversation }) => {
            const nc = normalizeConv(data.conversation);
            if ((nc as any).workspaceId?.toString() !== workspaceId && nc.workspaceId !== workspaceId) return;
            markRealtimeEvent('Hội thoại mới');
            setConversations((prev) => {
                const exists = prev.find((c) => c._id === nc._id);
                if (exists) return prev;
                playNotificationSound(); // sound on new active incoming lead
                return [nc, ...prev];
            });
            // Auto-join room
            socket.emit('join:conversation', { conversationId: nc._id });
        });

        // ── Conversation updated (new message) ──
        socket.on('conversation:updated', (data: { conversationId: string; lastMessage?: any; metadata?: Record<string, any>; unreadCount?: number }) => {
            const lm = data.lastMessage;
            if (!lm) {
                // Read receipts and AI-mode changes are metadata-only updates.
                // Keep the current preview, timestamp and list position intact.
                setConversations((prev) => prev.map((conversation) => (
                    conversation._id === data.conversationId
                        ? {
                            ...conversation,
                            metadata: data.metadata
                                ? { ...conversation.metadata, ...data.metadata }
                                : conversation.metadata,
                            unreadCount: typeof data.unreadCount === 'number'
                                ? data.unreadCount
                                : conversation.unreadCount,
                        }
                        : conversation
                )));
                return;
            }
            const rawContent = lm?.content ? decodeHTMLEntities(lm.content) : '';
            const preview = rawContent
                ? (lm.sender?.type === 'visitor' ? '' : `${lm.sender?.name || 'Agent'}: `) +
                (rawContent.length > 50 ? rawContent.slice(0, 50) + '…' : rawContent)
                : lm?.type === 'image' ? '📷 Hình ảnh'
                    : lm?.type === 'file' ? '📎 Tệp đính kèm'
                        : '';

            const isFromVisitor = lm?.sender?.type === 'visitor';
            markRealtimeEvent(isFromVisitor ? 'Tin nhắn mới' : 'Hội thoại cập nhật');
            const isWindowFocused = !document.hidden;
            const isTargetSelected = data.conversationId === selectedConvIdRef.current;

            // If the message is from a visitor, and the agent is NOT actively looking at this conversation, 
            // play sound and increment. 
            // BUT if the agent IS looking at it, we should automatically mark it as read on the server
            // and NOT increment the local unread count.
            if (isFromVisitor) {
                if (!isTargetSelected || !isWindowFocused) {
                    playNotificationSound();
                } else {
                    // Agent is actively looking at this conversation, mark it as read automatically
                    httpClient.patch(`/conversations/workspace/${workspaceId}/${data.conversationId}/read`).then(() => {
                        queryClient.invalidateQueries({ queryKey: conversationKeys.unreadCount(workspaceId) });
                    }).catch(() => { });
                }
            }

            if (isFromVisitor && (!isTargetSelected || !isWindowFocused)) {
                queryClient.invalidateQueries({ queryKey: conversationKeys.unreadCount(workspaceId) });
            }

            // ALWAYS move conversation to top on new message (latest = first)
            setConversations((prev) => {
                const idx = prev.findIndex(c => c._id === data.conversationId);
                if (idx === -1) return prev;

                // Create updated conversation object
                const updated = {
                    ...prev[idx],
                    metadata: data.metadata
                        ? { ...prev[idx].metadata, ...data.metadata }
                        : prev[idx].metadata,
                    lastMessageAt: lm?.createdAt || new Date().toISOString(),
                    lastMessagePreview: preview,
                    unreadCount: (isFromVisitor && (!isTargetSelected || !isWindowFocused))
                        ? (prev[idx].unreadCount || 0) + 1
                        : ((isFromVisitor && isTargetSelected && isWindowFocused) ? 0 : prev[idx].unreadCount)
                };

                // Already at top? Just update in place
                if (idx === 0) {
                    return [updated, ...prev.slice(1)];
                }

                // Move to top: remove from current position, insert at front
                const next = [...prev];
                next.splice(idx, 1);
                next.unshift(updated);
                return next;
            });
        });

        // ── Conversation closed ──
        socket.on('conversation:closed', (data: { conversationId: string }) => {
            markRealtimeEvent('Đã đóng hội thoại');
            setConversations((prev) =>
                prev.map((c) => c._id === data.conversationId ? { ...c, status: 'closed' } : c)
            );
        });

        // ── Conversation reopened ──
        socket.on('conversation:reopened', (data: { conversationId: string }) => {
            markRealtimeEvent('Mở lại hội thoại');
            setConversations((prev) =>
                prev.map((c) => c._id === data.conversationId ? { ...c, status: 'open' } : c)
            );
        });

        // ── Conversation assigned/unassigned ──
        socket.on('conversation:assigned', (data: { conversationId: string; assignedTo: { id: string; name: string } | null }) => {
            markRealtimeEvent(data.assignedTo ? 'Đã phân công agent' : 'Bỏ phân công agent');
            setConversations((prev) =>
                prev.map((c) => c._id === data.conversationId
                    ? { ...c, assignedTo: data.assignedTo ? { _id: data.assignedTo.id, name: data.assignedTo.name } : undefined }
                    : c
                )
            );
        });

        // ── Conversation status changed (pending) ──
        socket.on('conversation:statusChanged', (data: { conversationId: string; status: string }) => {
            markRealtimeEvent('Đổi trạng thái hội thoại');
            setConversations((prev) =>
                prev.map((c) => c._id === data.conversationId ? { ...c, status: data.status as Conversation['status'] } : c)
            );
        });

        // ── Priority changed ──
        socket.on('conversation:priorityChanged', (data: { conversationId: string; priority: string; slaDeadline: string | null }) => {
            markRealtimeEvent('Đổi ưu tiên SLA');
            setConversations((prev) =>
                prev.map((c) => c._id === data.conversationId
                    ? { ...c, priority: data.priority as Conversation['priority'], slaDeadline: data.slaDeadline || undefined }
                    : c
                )
            );
        });

        // ── SLA warning ──
        socket.on('sla:warning', (data: { conversationId: string; type: 'approaching' | 'breached'; priority: string }) => {
            if (data.type === 'breached') {
                message.error(`⚠️ SLA đã quá hạn cho cuộc hội thoại ${data.conversationId.slice(-6)}`);
            } else {
                message.warning(`⏰ SLA sắp hết hạn cho cuộc hội thoại ${data.conversationId.slice(-6)}`);
            }
        });

        // ── Conversations requeued (agent offline) ──
        socket.on('conversation:requeued', (data: { agentId: string; count: number }) => {
            message.info(`${data.count} cuộc hội thoại đã được trả về hàng đợi (agent offline)`);
            // Refresh conversation list
            setConversations((prev) =>
                prev.map((c) =>
                    (c.assignedTo && typeof c.assignedTo === 'object' && (c.assignedTo as any)._id === data.agentId)
                        ? { ...c, assignedTo: undefined }
                        : c
                )
            );
        });

        // ── Tags changed ──
        socket.on('conversation:tagsChanged', (data: { conversationId: string; tags: string[] }) => {
            markRealtimeEvent('Cập nhật tag');
            setConversations((prev) =>
                prev.map((c) => c._id === data.conversationId ? { ...c, tags: data.tags } : c)
            );
        });

        // ── Internal note ──
        socket.on('note:new', (data: { conversationId: string; note: Message }) => {
            markRealtimeEvent('Ghi chú nội bộ mới');
            if (data.conversationId === selectedConvIdRef.current) {
                const nn = normalizeMsg(data.note);
                setMessages((prev) => {
                    if (prev.find(m => m._id === nn._id)) return prev;
                    return [...prev, nn];
                });
            }
        });

        // ── New message in active conversation ──
        socket.on('message:new', (rawMsg: Message) => {
            const msg = normalizeMsg(rawMsg);
            if (
                msg.conversationId === selectedConvIdRef.current
                && msg.sender?.type === 'agent'
                && String(msg.sender?.id || '').startsWith('bot_')
            ) {
                setAiTyping(null);
                if (aiTypingTimeoutRef.current) clearTimeout(aiTypingTimeoutRef.current);
            }
            // Emit received for visitor messages
            if (msg.sender?.type === 'visitor') {
                socket.emit('message:delivered', {
                    messageIds: [msg._id],
                    conversationId: msg.conversationId
                });
            }

            // Skip own agent messages (already shown via optimistic UI + API ACK)
            if (msg.sender?.type === 'agent' && msg.sender?.id === me?.user?.id) return;

            // Only add to messages list if it belongs to the currently viewed conversation
            if (msg.conversationId !== selectedConvIdRef.current) return;

            markRealtimeEvent(msg.sender?.type === 'visitor' ? 'Tin nhắn khách đang xem' : 'Tin nhắn agent');
            setMessages((prev) => {
                if (prev.find((m) => m._id === msg._id)) return prev; // dedup
                return [...prev, msg];
            });
        });

        // ── Message Edited/Recalled ──
        socket.on('message:edited', (editedMsg: Message) => {
            const em = normalizeMsg(editedMsg);
            setMessages((prev) => prev.map(m => m._id === em._id ? em : m));
        });
        socket.on('message:recalled', (data: { messageId: string; conversationId: string }) => {
            if (data.conversationId === selectedConvIdRef.current) {
                setMessages((prev) => prev.map(m => m._id === data.messageId ? { ...m, isDeleted: true } : m));
            }
        });

        // ── Message Status Updates ──
        socket.on('message:updated', (data: { messageIds: string[], status: 'delivered' | 'read' }) => {
            setMessages((prev) =>
                prev.map((m) =>
                    data.messageIds.includes(m._id) ? { ...m, status: data.status } : m
                )
            );
        });

        socket.on('messages:read', (data: { conversationId: string, lastReadMessageId: string, participantId: string, participantType: string }) => {
            // If the current agent read this conversation on another device
            if (data.participantType === 'agent' && data.participantId === me?.user?.id) {
                setConversations(prev => prev.map(c => c._id === data.conversationId ? { ...c, unreadCount: 0 } : c));
                queryClient.invalidateQueries({ queryKey: conversationKeys.unreadCount(workspaceId) });
            }

            if (data.conversationId !== selectedConvIdRef.current) return;
            
            setMessages((prev) => {
                const targetIdx = prev.findIndex(m => m._id === data.lastReadMessageId);
                if (targetIdx === -1) return prev;
                const targetTime = new Date(prev[targetIdx].createdAt).getTime();

                return prev.map((m) => {
                    const isOppositeSender = (data.participantType === 'visitor' && m.sender?.type === 'agent') ||
                                             (data.participantType === 'agent' && m.sender?.type === 'visitor');
                    if (isOppositeSender && new Date(m.createdAt).getTime() <= targetTime && m.status !== 'read') {
                        return { ...m, status: 'read' as any };
                    }
                    return m;
                });
            });
        });

        // ── Typing indicators ──
        socket.on('typing:start', (data: {
            conversationId: string;
            sender: any;
            source?: string;
            label?: string;
            typingId?: string;
        }) => {
            if (
                data.source === 'auto-reply'
                && data.conversationId === selectedConvIdRef.current
            ) {
                setAiTyping({
                    conversationId: data.conversationId,
                    typingId: typeof data.typingId === 'string' ? data.typingId : 'auto-reply',
                    label: typeof data.label === 'string' && data.label.trim()
                        ? data.label.trim().slice(0, 40)
                        : 'Đang soạn…',
                    senderName: typeof data.sender?.name === 'string' && data.sender.name.trim()
                        ? data.sender.name.trim().slice(0, 80)
                        : 'Trợ lý',
                });
                if (aiTypingTimeoutRef.current) clearTimeout(aiTypingTimeoutRef.current);
                aiTypingTimeoutRef.current = setTimeout(() => setAiTyping(null), 15_000);
                return;
            }
            if (data.sender?.type === 'visitor') {
                setTypingVisitor(data.sender.id);
                // Auto-clear after 3s
                if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
                typingTimeoutRef.current = setTimeout(() => setTypingVisitor(null), 3000);
            }
        });

        socket.on('typing:stop', (data: {
            conversationId?: string;
            sender: any;
            source?: string;
            typingId?: string;
        }) => {
            if (
                data.source === 'auto-reply'
                && (!data.conversationId || data.conversationId === selectedConvIdRef.current)
            ) {
                setAiTyping(current => (
                    !current
                    || !data.typingId
                    || current.typingId === data.typingId
                        ? null
                        : current
                ));
                if (aiTypingTimeoutRef.current) clearTimeout(aiTypingTimeoutRef.current);
                return;
            }
            if (data.sender?.type === 'visitor') setTypingVisitor(null);
        });
        // ── Reaction events from Zalo ──
        socket.on('message:reaction', (data: { messageId: string; conversationId: string; reactions: Record<string, string[]> }) => {
            if (data.messageId && data.reactions) {
                setMessageReactions(prev => ({ ...prev, [data.messageId]: data.reactions }));
            }
        });

        // ── Presence events ──
        socket.on('presence:agentStatus', (data: { userId: string; name?: string; status: 'online' | 'away' | 'offline' }) => {
            setAgentPresence(prev => ({ ...prev, [data.userId]: data.status }));
        });

        socket.on('presence:visitorOnline', (data: { visitorId: string }) => {
            setVisitorOnlineMap(prev => ({ ...prev, [data.visitorId]: 'online' }));
        });

        socket.on('presence:visitorOffline', (data: { visitorId: string }) => {
            setVisitorOnlineMap(prev => ({ ...prev, [data.visitorId]: 'offline' }));
        });

        // ── Visibility Change Listener ──
        // If the window regains focus and the agent is on a conversation, mark it as read immediately
        const handleVisibilityChange = () => {
            if (!document.hidden && selectedConvIdRef.current) {
                httpClient.patch(`/conversations/workspace/${workspaceId}/${selectedConvIdRef.current}/read`).catch(() => { });
                setConversations((prev) =>
                    prev.map((c) => c._id === selectedConvIdRef.current ? { ...c, unreadCount: 0 } : c)
                );

                // Emit message:seen for the latest visitor message if exists
                const visitorMsgs = messagesRef.current.filter(m => m.sender.type === 'visitor');
                if (visitorMsgs.length > 0) {
                    socket.emit('message:seen', {
                        conversationId: selectedConvIdRef.current,
                        messageId: visitorMsgs[visitorMsgs.length - 1]._id
                    });
                }
            }
        };
        document.addEventListener('visibilitychange', handleVisibilityChange);

        return () => {
            document.removeEventListener('visibilitychange', handleVisibilityChange);
            clearInterval(heartbeatInterval);
            if (aiTypingTimeoutRef.current) clearTimeout(aiTypingTimeoutRef.current);
            socket.disconnect();
            socketRef.current = null;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [workspaceId, me]);

    // Join new conversation rooms when list updates
    useEffect(() => {
        const socket = socketRef.current;
        if (!socket?.connected) return;
        conversations.forEach((c) => {
            socket.emit('join:conversation', { conversationId: c._id });
        });
    }, [conversations]);

    // ── Send text message ──
    const handleSend = async () => {
        const currentText = getInputValue();
        if (!currentText.trim() || !selectedConvId || !workspaceId || sending) return;
        const text = currentText.trim();
        if (isInternalNoteMode) {
            setInputValue('');
            try {
                await addInternalNote.mutateAsync({
                    workspaceId: workspaceId as string,
                    conversationId: selectedConvId,
                    content: text,
                });
                message.success('Đã thêm ghi chú nội bộ');
                setIsInternalNoteMode(false);
            } catch {
                message.error('Lỗi khi thêm ghi chú nội bộ');
            }
            return;
        }
        setInputValue('');
        const replyContext = replyingTo ? {
            messageId: replyingTo._id,
            content: replyingTo.content,
            senderName: replyingTo.sender.name || (replyingTo.sender.type === 'visitor' ? 'Khách' : 'Agent')
        } : undefined;
        setReplyingTo(null);
        setSending(true);

        // Force scroll position to bottom before adding message
        isAtBottomRef.current = true;

        // Optimistic
        const tempMsg: Message = {
            _id: 'tmp_' + Date.now(),
            conversationId: selectedConvId,
            sender: { type: 'agent', id: me?.user?.id || '', name: me?.user?.name || 'Agent' },
            content: text,
            type: 'text',
            createdAt: new Date().toISOString(),
            replyTo: replyContext,
        };
        setMessages((prev) => [...prev, tempMsg]);
        const takeoverAt = new Date().toISOString();
        setConversations((prev) => prev.map((conv) => conv._id === selectedConvId
            ? {
                ...conv,
                metadata: {
                    ...conv.metadata,
                    humanTakeover: true,
                    aiPaused: true,
                    autoReplyEnabled: false,
                    autoReplyDisabled: true,
                    aiMode: 'manual',
                    lastHumanReplyAt: takeoverAt,
                    lastHumanAgentId: me?.user?.id || '',
                    lastHumanAgentName: me?.user?.name || 'Agent',
                },
            }
            : conv));

        try {
            const clientMessageId = crypto.randomUUID();
            const res = await httpClient.post(
                `/conversations/workspace/${workspaceId}/${selectedConvId}/messages`,
                { content: text, type: 'text', clientMessageId, replyTo: replyContext }
            );
            if (res.data?.success) {
                const normalized = normalizeMsg(res.data.data);
                setMessages((prev) =>
                    prev.map((m) => m._id === tempMsg._id ? normalized : m)
                );
            }
        } catch {
            message.error('Gửi tin nhắn thất bại');
            setMessages((prev) => prev.map((m) => m._id === tempMsg._id ? { ...m, status: 'error' } : m));
        }
        setSending(false);
        // Re-focus input so user can keep typing
        chatInputRef.current?.focus();
    };

    // ── Retry sending message ──
    const retryMessage = async (msg: Message) => {
        if (!selectedConvId || !workspaceId) return;

        // Optimistically set back to sending state
        setMessages((prev) => prev.map((m) => m._id === msg._id ? { ...m, status: undefined } : m));

        try {
            const clientMessageId = msg.clientMessageId || crypto.randomUUID();
            const payload = {
                content: msg.content,
                type: msg.type,
                attachments: msg.attachments,
                clientMessageId
            };
            const res = await httpClient.post(
                `/conversations/workspace/${workspaceId}/${selectedConvId}/messages`,
                payload
            );
            if (res.data?.success) {
                const normalized = normalizeMsg(res.data.data);
                setMessages((prev) =>
                    prev.map((m) => m._id === msg._id ? normalized : m)
                );
            }
        } catch {
            setMessages((prev) => prev.map((m) => m._id === msg._id ? { ...m, status: 'error' } : m));
        }
    };

    // ── Auto-retry on network reconnect ──
    useEffect(() => {
        const handleOnline = () => {
            const failedMessages = messagesRef.current.filter(m => m.status === 'error');
            if (failedMessages.length > 0) {
                console.log(`[Inbox] Network restored. Retrying ${failedMessages.length} messages...`);
                failedMessages.forEach(msg => retryMessage(msg));
            }
        };
        window.addEventListener('online', handleOnline);
        return () => window.removeEventListener('online', handleOnline);
    }, [workspaceId, selectedConvId]);

    // ── Send file/image ──
    const sendFile = (file: File) => {
        if (!file || !selectedConvId || !workspaceId) return;

        const reader = new FileReader();
        reader.onload = async (ev) => {
            const b64 = ev.target?.result as string;
            const msgType = file.type.startsWith('image/') ? 'image' : 'file';
            const attachment = {
                data: b64,
                filename: file.name || (msgType === 'image' ? 'image.png' : 'file'),
                mimeType: file.type || (msgType === 'image' ? 'image/png' : 'application/octet-stream'),
                size: file.size,
            };

            const tempId = 'tmp_' + Date.now();
            const tempMsg: Message = {
                _id: tempId,
                conversationId: selectedConvId,
                sender: { type: 'agent', id: me?.user?.id || '', name: me?.user?.name || 'Agent' },
                content: '',
                type: msgType as any,
                attachments: [attachment],
                createdAt: new Date().toISOString(),
            };
            setMessages((prev) => [...prev, tempMsg]);
            scrollToBottom('smooth');

            try {
                const clientMessageId = crypto.randomUUID();
                const res = await httpClient.post(
                    `/conversations/workspace/${workspaceId}/${selectedConvId}/messages`,
                    { content: '', type: msgType, attachments: [attachment], clientMessageId }
                );
                if (res.data?.success) {
                    const normalized = normalizeMsg(res.data.data);
                    setMessages((prev) =>
                        prev.map((m) => m._id === tempId ? normalized : m)
                    );
                    scrollToBottom('smooth');
                }
            } catch (err: any) {
                console.error('[Inbox] Gửi file/ảnh thất bại:', err);
                message.error('Gửi file/ảnh thất bại');
                setMessages((prev) => prev.map((m) => m._id === tempId ? { ...m, status: 'error' } : m));
            }
        };
        reader.readAsDataURL(file);
    };

    const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (e.target) e.target.value = ''; // Reset input so same file can be selected again
        if (file) sendFile(file);
    };

    // ── Close conversation ──
    const handleClose = async (convId: string) => {
        try {
            await httpClient.patch(`/conversations/workspace/${workspaceId}/${convId}/close`);
            setConversations((prev) =>
                prev.map((c) => c._id === convId ? { ...c, status: 'closed' } : c)
            );
            message.success('Đã đóng cuộc hội thoại');
        } catch {
            message.error('Lỗi khi đóng cuộc hội thoại');
        }
    };

    // ── Reopen conversation ──
    const handleReopen = async (convId: string) => {
        try {
            await httpClient.patch(`/conversations/workspace/${workspaceId}/${convId}/reopen`);
            setConversations((prev) =>
                prev.map((c) => c._id === convId ? { ...c, status: 'open' } : c)
            );
            message.success('Đã mở lại cuộc hội thoại');
        } catch {
            message.error('Lỗi khi mở lại cuộc hội thoại');
        }
    };

    // ── Set pending ──
    const handleSetPending = async (convId: string) => {
        try {
            await httpClient.patch(`/conversations/workspace/${workspaceId}/${convId}/pending`);
            setConversations((prev) =>
                prev.map((c) => c._id === convId ? { ...c, status: 'pending' } : c)
            );
            message.success('Đã chuyển sang chờ xử lý');
        } catch {
            message.error('Lỗi khi chuyển trạng thái');
        }
    };

    // ── Set priority ──
    const handleSetPriority = async (convId: string, priority: string) => {
        try {
            // Set SLA deadline based on priority
            const slaMinutes: Record<string, number> = { urgent: 15, high: 30, normal: 60, low: 240 };
            const mins = slaMinutes[priority];
            const slaDeadline = mins ? new Date(Date.now() + mins * 60 * 1000).toISOString() : undefined;

            await httpClient.patch(`/conversations/workspace/${workspaceId}/${convId}/priority`, { priority, slaDeadline });
            setConversations((prev) =>
                prev.map((c) => c._id === convId ? { ...c, priority: priority as Conversation['priority'], slaDeadline } : c)
            );
            const labels: Record<string, string> = { urgent: 'Khẩn cấp', high: 'Cao', normal: 'Bình thường', low: 'Thấp' };
            message.success(`Đã đặt mức ưu tiên: ${labels[priority]}`);
        } catch {
            message.error('Lỗi khi đặt mức ưu tiên');
        }
    };

    // ── Tags ──
    const handleAddTag = async (convId: string, tag: string) => {
        try {
            await httpClient.post(`/conversations/workspace/${workspaceId}/${convId}/tags`, { tag });
            setConversations((prev) =>
                prev.map((c) => c._id === convId ? { ...c, tags: [...(c.tags || []), tag] } : c)
            );
            // Auto-register tag in workspace tags registry for future suggestions
            if (!workspaceTags.includes(tag)) {
                httpClient.post(`/workspaces/${workspaceId}/tags`, { tag })
                    .then(() => setWorkspaceTags(prev => [...prev, tag]))
                    .catch(() => { /* silent - tag registry is best-effort */ });
            }
        } catch { message.error('Lỗi khi gắn tag'); }
    };

    const handleRemoveTag = async (convId: string, tag: string) => {
        try {
            await httpClient.delete(`/conversations/workspace/${workspaceId}/${convId}/tags`, { data: { tag } });
            setConversations((prev) =>
                prev.map((c) => c._id === convId ? { ...c, tags: (c.tags || []).filter(t => t !== tag) } : c)
            );
        } catch { message.error('Lỗi khi gỡ tag'); }
    };

    // ── Internal note ──
    const handleAddNote = async (convId: string) => {
        if (!noteText.trim()) return;
        try {
            await httpClient.post(`/conversations/workspace/${workspaceId}/${convId}/notes`, { content: noteText.trim() });
            setNoteText('');
            setShowNoteInput(false);
            message.success('Ghi chú nội bộ đã thêm');
        } catch { message.error('Lỗi khi thêm ghi chú'); }
    };

    // ── Assign to me ──
    const handleAssign = async (convId: string) => {
        try {
            await httpClient.patch(`/conversations/workspace/${workspaceId}/${convId}/assign`);
            setConversations((prev) =>
                prev.map((c) => c._id === convId ? { ...c, assignedTo: { _id: me?.user?.id || '', name: me?.user?.name || 'Agent' } } : c)
            );
            message.success('Đã nhận cuộc hội thoại');
        } catch (err: any) {
            const serverMsg = err?.response?.data?.message;
            if (err?.response?.status === 409) {
                message.warning(serverMsg || 'Cuộc hội thoại đã được agent khác nhận trước');
            } else {
                message.error(serverMsg || 'Lỗi khi nhận cuộc hội thoại');
            }
        }
    };

    // ── Unassign ──
    const handleUnassign = async (convId: string) => {
        try {
            await httpClient.patch(`/conversations/workspace/${workspaceId}/${convId}/unassign`);
            setConversations((prev) =>
                prev.map((c) => c._id === convId ? { ...c, assignedTo: undefined } : c)
            );
            message.success('Đã trả cuộc hội thoại về hàng đợi');
        } catch {
            message.error('Lỗi khi bỏ nhận cuộc hội thoại');
        }
    };

    // ── Assign/Transfer to specific agent ──
    const handleAssignToAgent = async (convId: string, agentId: string, agentName: string) => {
        try {
            const conv = conversations.find((c) => c._id === convId);
            const currentAssignee = conv ? getAssignedId(conv) : null;
            const isTransfer = currentAssignee && currentAssignee === me?.user?.id;

            if (isTransfer) {
                // Current agent transferring → use transfer endpoint
                await httpClient.patch(`/conversations/workspace/${workspaceId}/${convId}/transfer`, { toAgentId: agentId, toAgentName: agentName });
                message.success(`Đã chuyển cuộc hội thoại cho ${agentName}`);
            } else {
                // Admin/manager assigning → use assign-agent endpoint
                await httpClient.patch(`/conversations/workspace/${workspaceId}/${convId}/assign-agent`, { agentId, agentName });
                message.success(`Đã gán cho ${agentName}`);
            }
            setConversations((prev) =>
                prev.map((c) => c._id === convId ? { ...c, assignedTo: { _id: agentId, name: agentName } } : c)
            );
        } catch {
            message.error('Lỗi khi gán/chuyển agent');
        }
    };

    // ── Edit / Recall Message ──
    const handleSaveEdit = async (msgId: string) => {
        if (!selectedConvIdRef.current || !editingContent.trim()) return;
        try {
            const res = await httpClient.patch(`/conversations/workspace/${workspaceId}/${selectedConvIdRef.current}/messages/${msgId}`, {
                content: editingContent
            });
            setMessages(prev => prev.map(m => m._id === msgId ? (res.data?.data ? normalizeMsg(res.data.data) : m) : m));
            setEditingMessageId(null);
            setEditingContent('');
        } catch (err: any) {
            message.error(err.response?.data?.message || 'Lỗi khi sửa tin nhắn');
        }
    };

    const handleRecall = async (msgId: string) => {
        if (!selectedConvIdRef.current) return;
        try {
            await httpClient.delete(`/conversations/workspace/${workspaceId}/${selectedConvIdRef.current}/messages/${msgId}`);
            setMessages(prev => prev.map(m => m._id === msgId ? { ...m, isDeleted: true } : m));
        } catch (err: any) {
            message.error(err.response?.data?.message || 'Lỗi khi thu hồi tin nhắn');
        }
    };

    // ── Reactions ──
    const REACTION_EMOJIS = ['👍', '❤️', '😆', '😮', '😢', '😡'];
    const handleToggleReaction = (msgId: string, emoji: string) => {
        const myId = me?.user?.id || '';
        let updatedReactions: Record<string, string[]> = {};
        setMessageReactions(prev => {
            const msgReactions = { ...(prev[msgId] || {}) };
            const users = [...(msgReactions[emoji] || [])];
            const idx = users.indexOf(myId);
            if (idx >= 0) {
                users.splice(idx, 1);
                if (users.length === 0) delete msgReactions[emoji];
                else msgReactions[emoji] = users;
            } else {
                Object.keys(msgReactions).forEach(e => {
                    msgReactions[e] = (msgReactions[e] || []).filter(u => u !== myId);
                    if (msgReactions[e].length === 0) delete msgReactions[e];
                });
                msgReactions[emoji] = [...(msgReactions[emoji] || []), myId];
            }
            updatedReactions = msgReactions;
            return { ...prev, [msgId]: msgReactions };
        });

        // Persist to DB
        httpClient.put(
            `/conversations/workspace/${workspaceId}/messages/${msgId}/reactions`,
            { reactions: updatedReactions }
        ).catch(err => console.error('[Reaction] Failed to persist:', err));
    };

    // ── Reset all messages ──
    const handleResetAllMessages = () => {
        let deleteConversations = false;
        Modal.confirm({
            title: 'Dọn dữ liệu Inbox?',
            content: (
                <div>
                    <p style={{ marginBottom: 8 }}>
                        Thao tác này sẽ <strong>xóa vĩnh viễn</strong> toàn bộ:
                    </p>
                    <ul style={{ marginLeft: 16, marginBottom: 8, color: '#555' }}>
                        <li>Tất cả tin nhắn trong Inbox</li>
                        <li>Tất cả tin nhắn Zalo đã lưu</li>
                    </ul>
                    <p style={{ color: '#666', fontSize: 13 }}>
                        ✔ Thông tin khách hàng (visitor profiles) sẽ được giữ nguyên.
                    </p>
                    <div style={{ marginTop: 14, padding: '12px 14px', border: '1px solid #fecaca', borderRadius: 10, background: '#fff7f7' }}>
                        <Checkbox onChange={event => { deleteConversations = event.target.checked; }}>
                            <strong>Xóa luôn toàn bộ cuộc hội thoại khỏi Inbox</strong>
                        </Checkbox>
                        <div style={{ marginTop: 6, paddingLeft: 24, color: '#b42318', fontSize: 12, lineHeight: 1.5 }}>
                            Khi chọn, danh sách hội thoại cũng bị xóa vĩnh viễn. Hồ sơ khách hàng và đơn hàng vẫn được giữ.
                        </div>
                    </div>
                </div>
            ),
            okText: 'Xác nhận xóa',
            okType: 'danger',
            cancelText: 'Hủy',
            onOk: async () => {
                try {
                    const res = await httpClient.delete(
                        `/conversations/workspace/${workspaceId}/reset-messages`,
                        { params: { deleteConversations } },
                    );
                    const d = res.data?.data || {};
                    message.success(deleteConversations
                        ? `Đã xóa ${d.deletedConversations || 0} cuộc hội thoại và toàn bộ tin nhắn liên quan`
                        : `Đã xóa ${d.deletedMessages || 0} tin nhắn, ${d.deletedZaloMessages || 0} tin Zalo`);
                    setMessages([]);
                    setSelectedConvId(null);
                    setConversations(prev => deleteConversations
                        ? []
                        : prev.map(c => ({ ...c, lastMessage: undefined, unreadCount: 0 })));
                    void queryClient.invalidateQueries({ queryKey: conversationKeys.all });
                } catch (err: any) {
                    message.error(err.response?.data?.message || 'Xóa thất bại');
                }
            },
        });
    };

    useEffect(() => {
        if (!workspaceId) return;
        httpClient.get(`/workspaces/${workspaceId}/members`)
            .then((res: any) => {
                const members = (res.data?.data || []).map((m: any) => ({
                    _id: m.userId?._id || m.userId,
                    name: m.userId?.name || 'Agent',
                    email: m.userId?.email,
                    role: m.role,
                }));
                setWorkspaceMembers(members);
            })
            .catch(() => { /* ignore */ });
    }, [workspaceId]);

    // ── Agent typing emit ──
    const handleTyping = () => {
        if (!socketRef.current?.connected || !selectedConvId) return;
        socketRef.current.emit('typing:start', { conversationId: selectedConvId });
        // Auto-stop after 2s idle
        if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
        typingTimeoutRef.current = setTimeout(() => {
            socketRef.current?.emit('typing:stop', { conversationId: selectedConvId });
        }, 2000);
    };

    // ── Filter + search ──
    const filteredConvs = useMemo(() => {
        const filtered = conversations.filter((c) => {
            if (filterStatus !== 'all' && c.status !== filterStatus) return false;
            // Label filter
            if (filterLabel && !(c.tags || []).includes(filterLabel)) return false;
            // Zalo account filter
            if (filterZaloAccountId !== 'all') {
                const convAccountId = (c as any).metadata?.accountId;
                if (!convAccountId || convAccountId !== filterZaloAccountId) return false;
            }
            if (searchQuery && searchQuery.trim().length >= 2) {
                const q = searchQuery.toLowerCase();
                const name = visitorName(c).toLowerCase();
                const email = (c.visitorInfo?.email || '').toLowerCase();
                const phone = (c.visitorInfo?.phone || '').toLowerCase();
                const visitorIdFull = (c.visitorId || '').toLowerCase();
                const ip = (c.metadata?.ip || '').toLowerCase();
                const domain = (c.metadata?.domain || '').toLowerCase();
                const snippet = (c.lastMessageSnippet || c.lastMessagePreview || '').toLowerCase();
                const tagMatch = (c.tags || []).some(t => t.toLowerCase().includes(q));
                const metaMatch = name.includes(q) || email.includes(q) || phone.includes(q)
                    || visitorIdFull.includes(q) || ip.includes(q) || domain.includes(q)
                    || snippet.includes(q) || tagMatch;
                const serverMatch = searchResultIds?.includes(c._id);
                return metaMatch || serverMatch;
            }
            if (searchQuery && searchQuery.trim().length > 0 && searchQuery.trim().length < 2) {
                const q = searchQuery.toLowerCase();
                const name = visitorName(c).toLowerCase();
                return name.includes(q);
            }
            return true;
        });
        // Sort: pinned first, then by lastMessageAt
        filtered.sort((a, b) => {
            const aPinned = a.isPinned ? 1 : 0;
            const bPinned = b.isPinned ? 1 : 0;
            if (aPinned !== bPinned) return bPinned - aPinned;
            return 0; // keep existing order within same pin status
        });
        return filtered;
    }, [conversations, filterStatus, filterLabel, filterZaloAccountId, searchQuery, searchResultIds]);

    const inboxSummary = useMemo(() => {
        const hasClientOnlyFilter = Boolean(
            filterLabel
            || filterZaloAccountId !== 'all'
            || searchQuery.trim().length > 0
        );
        if (!hasClientOnlyFilter) return serverInboxSummary;
        return {
            total: filteredConvs.length,
            unread: filteredConvs.reduce((sum, conv) => sum + (conv.unreadCount || 0), 0),
            open: filteredConvs.filter((conv) => conv.status === 'open').length,
        };
    }, [filteredConvs, filterLabel, filterZaloAccountId, searchQuery, serverInboxSummary]);

    const socketStatusMeta = {
        connected: { label: 'Realtime', color: '#12b76a', background: '#ecfdf5' },
        connecting: { label: 'Đang nối', color: '#f79009', background: '#fffbeb' },
        disconnected: { label: 'Mất kết nối', color: '#ef4444', background: '#fef2f2' },
    }[socketStatus];

    const selectedConv = conversations.find((c) => c._id === selectedConvId);
    const selectedConversationMetadata = (selectedConv?.metadata || {}) as Record<string, any>;
    const selectedConversationAiMode = String(selectedConversationMetadata.aiMode || '').toLowerCase();
    const isConversationAssigned = Boolean(selectedConv?.assignedTo);
    const selectedConversationAssigneeName = selectedConv ? getAssignedName(selectedConv) : undefined;
    const isConversationAiPaused = isConversationAssigned
        || selectedConversationMetadata.autoReplyEnabled === false
        || selectedConversationMetadata.humanTakeover === true
        || selectedConversationMetadata.aiPaused === true
        || selectedConversationMetadata.autoReplyDisabled === true
        || ['human', 'agent', 'manual', 'paused', 'disabled', 'off'].includes(selectedConversationAiMode);
    const isAiComposing = Boolean(
        aiTyping
        && aiTyping.conversationId === selectedConvId
        && !isConversationAiPaused,
    );
    const handleToggleConversationAI = async () => {
        if (!selectedConv || !workspaceId || !aiRuntimeMeta.enabled) return;
        const shouldEnable = isConversationAiPaused;
        try {
            const res = await httpClient.patch(
                `/conversations/workspace/${workspaceId}/${selectedConv._id}/metadata`,
                { autoReplyEnabled: shouldEnable },
            );
            if (shouldEnable && isConversationAssigned) {
                await httpClient.patch(`/conversations/workspace/${workspaceId}/${selectedConv._id}/unassign`);
            }
            const serverMetadata = res.data?.data?.metadata;
            const localMetadata = shouldEnable
                ? {
                    autoReplyEnabled: true,
                    humanTakeover: false,
                    aiPaused: false,
                    botPaused: false,
                    autoReplyDisabled: false,
                    aiMode: 'auto',
                }
                : {
                    autoReplyEnabled: false,
                    humanTakeover: true,
                    aiPaused: true,
                    autoReplyDisabled: true,
                    aiMode: 'manual',
                };
            setConversations((prev) => prev.map((conv) => conv._id === selectedConv._id
                ? {
                    ...conv,
                    ...(shouldEnable && isConversationAssigned ? { assignedTo: undefined } : {}),
                    metadata: serverMetadata || { ...conv.metadata, ...localMetadata },
                }
                : conv));
            message.success(shouldEnable
                ? (isConversationAssigned ? 'Đã bỏ phân công và trả hội thoại về cho AI' : 'Đã bật lại AI cho khách hàng này')
                : 'Agent đã tiếp quản, AI sẽ tạm dừng');
        } catch {
            message.error('Chưa cập nhật được trạng thái AI');
        }
    };

    // ── Context menu handlers ──
    const handleCtxPin = async (convId: string) => {
        try {
            const res = await httpClient.patch(`/conversations/workspace/${workspaceId}/${convId}/pin`);
            setConversations(prev => prev.map(c => c._id === convId ? { ...c, isPinned: res.data?.data?.isPinned } : c));
            message.success(res.data?.data?.isPinned ? 'Đã ghim hội thoại' : 'Đã bỏ ghim');
        } catch { message.error('Lỗi ghim'); }
        setCtxMenu(null);
    };

    const handleCtxLabel = async (convId: string, labelName: string) => {
        const conv = conversations.find(c => c._id === convId);
        const tags = conv?.tags || [];
        try {
            if (tags.includes(labelName)) {
                await httpClient.delete(`/conversations/workspace/${workspaceId}/${convId}/tags`, { data: { tag: labelName } });
                setConversations(prev => prev.map(c => c._id === convId ? { ...c, tags: (c.tags || []).filter(t => t !== labelName) } : c));
            } else {
                await httpClient.post(`/conversations/workspace/${workspaceId}/${convId}/tags`, { tag: labelName });
                setConversations(prev => prev.map(c => c._id === convId ? { ...c, tags: [...(c.tags || []), labelName] } : c));
            }
        } catch { message.error('Lỗi phân loại'); }
    };

    const handleCtxMarkUnread = async (convId: string) => {
        try {
            await httpClient.patch(`/conversations/workspace/${workspaceId}/${convId}/mark-unread`);
            setConversations(prev => prev.map(c => c._id === convId ? { ...c, unreadCount: 1 } : c));
            message.success('Đã đánh dấu chưa đọc');
        } catch { message.error('Lỗi'); }
        setCtxMenu(null);
    };

    const advancedFilterContent = (
        <Form layout="vertical" style={{ width: 260 }}>
            <Form.Item label="Sắp xếp hoạt động" style={{ marginBottom: 12 }}>
                <Select
                    value={filterSortBy}
                    onChange={setFilterSortBy as any}
                    options={[
                        { label: 'Mới nhất', value: 'newest' },
                        { label: 'Cũ nhất', value: 'oldest' },
                    ]}
                />
            </Form.Item>
            <Form.Item label="Người phụ trách" style={{ marginBottom: 12 }}>
                <Select
                    value={filterAssignee}
                    onChange={setFilterAssignee}
                    options={[
                        { label: 'Tất cả', value: 'all' },
                        { label: 'Chưa phân công', value: 'unassigned' },
                        { label: 'Của tôi', value: (me as any)?._id || (me as any)?.user?._id || 'me' },
                    ]}
                />
            </Form.Item>
            <Form.Item label="Kênh" style={{ marginBottom: 12 }}>
                <Select
                    value={filterChannel}
                    onChange={handleChannelFilterChange}
                    options={[
                        { label: 'Tất cả', value: 'all' },
                        { label: '🌐 Live Chat (Widget)', value: 'widget' },
                        { label: '💬 Zalo', value: 'zalo' },
                        { label: '📘 Facebook', value: 'facebook' },
                    ]}
                />
            </Form.Item>
            <Form.Item label={<span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><Bookmark size={13} /> Nhãn phân loại</span>} style={{ marginBottom: 12 }}>
                <Select
                    value={filterLabel || undefined}
                    onChange={(v) => setFilterLabel(v || null)}
                    allowClear
                    placeholder="Tất cả nhãn"
                    style={{ width: '100%' }}
                    dropdownRender={(menu) => (
                        <>
                            {menu}
                            <div style={{ padding: '6px 8px', borderTop: '1px solid #f0f0f0' }}>
                                <Button type="link" size="small" icon={<Settings size={11} />} onClick={() => setShowLabelManager(true)} style={{ padding: 0, fontSize: 12 }}>
                                    Quản lý nhãn
                                </Button>
                            </div>
                        </>
                    )}
                >
                    {workspaceLabels.map(lb => (
                        <Select.Option key={lb.name} value={lb.name}>
                            <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                <span style={{ width: 10, height: 10, borderRadius: '50%', background: lb.color, flexShrink: 0 }} />
                                {lb.name}
                            </span>
                        </Select.Option>
                    ))}
                </Select>
            </Form.Item>
            <Form.Item label="Thẻ (Tags)" style={{ marginBottom: 12 }}>
                <Select
                    mode="tags"
                    placeholder="Nhập thẻ..."
                    value={filterTags}
                    onChange={setFilterTags}
                    style={{ width: '100%' }}
                />
            </Form.Item>
            <Form.Item label="Ngày tạo" style={{ marginBottom: 0 }}>
                <RangePicker
                    style={{ width: '100%' }}
                    onChange={(dates) => {
                        if (dates && dates[0] && dates[1]) {
                            setFilterDateFrom(dates[0].toISOString());
                            setFilterDateTo(dates[1].toISOString());
                        } else {
                            setFilterDateFrom(null);
                            setFilterDateTo(null);
                        }
                    }}
                />
            </Form.Item>
        </Form>
    );

    if (meLoading) {
        return <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh' }}>
            <Spin size="large" />
        </div>;
    }

    return (
        <AppLayout hideHeader={true} hideMobileNav={Boolean(selectedConvId)}>
            <Head>
                <title>Inbox | NemarkChat</title>
                <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
            </Head>

            <style>{`
                /* ── Desktop View Styling ── */
                @media (min-width: 901px) {
                    .inbox-sidebar { display: flex !important; flex-direction: column; width: 340px !important; min-width: 320px !important; }
                    .inbox-chat-panel { display: flex !important; flex-direction: column; flex: 1 !important; }
                    .mobile-back-btn { display: none !important; }
                    .mobile-profile-btn { display: none !important; }
                    .mobile-only-inline { display: none !important; }
                    .inbox-desktop-filters { display: block !important; }
                    .inbox-mobile-topbar { display: none !important; }
                    .msg-row:hover .msg-actions { opacity: 1 !important; }
                }

                @media (max-width: 1100px) and (min-width: 901px) {
                    .visitor-profile-sidebar { width: 280px !important; }
                }

                /* ── Mobile View Styling (<= 900px) ── */
                @media (max-width: 900px) {
                    .enterprise-main {
                        padding-bottom: 0 !important;
                    }
                    .inbox-workbench {
                        height: 100% !important;
                        height: 100dvh !important;
                        max-height: 100dvh !important;
                        width: 100% !important;
                        position: relative !important;
                        overflow: hidden !important;
                    }

                    /* Hide desktop filters on mobile, show streamlined mobile topbar */
                    .inbox-desktop-filters { display: none !important; }
                    .inbox-mobile-topbar { display: block !important; }
                    .mobile-profile-btn { display: inline-flex !important; }
                    .mobile-back-btn { display: inline-flex !important; }
                    .mobile-only-inline { display: inline-block !important; }
                    .visitor-profile-sidebar { display: none !important; }

                    /* 1. When NO conversation is selected (Mobile Conversation List) */
                    .inbox-sidebar:not(.conv-selected) {
                        width: 100% !important;
                        min-width: 100% !important;
                        max-width: 100% !important;
                        display: flex !important;
                        flex-direction: column !important;
                        height: calc(100dvh - 72px) !important;
                        overflow-y: auto !important;
                        border-right: none !important;
                        padding-bottom: 20px !important;
                    }
                    .inbox-chat-panel:not(.conv-selected) {
                        display: none !important;
                    }

                    /* 2. When conversation IS selected (Mobile Chat Detail Fullscreen) */
                    .inbox-sidebar.conv-selected {
                        display: none !important;
                    }
                    .inbox-chat-panel.conv-selected {
                        display: flex !important;
                        flex-direction: column !important;
                        width: 100% !important;
                        min-width: 100% !important;
                        max-width: 100% !important;
                        height: 100% !important;
                        height: 100dvh !important;
                        max-height: 100dvh !important;
                        position: fixed !important;
                        top: 0 !important;
                        left: 0 !important;
                        right: 0 !important;
                        bottom: 0 !important;
                        z-index: 999 !important;
                        background: #ffffff !important;
                        overflow: hidden !important;
                    }

                    /* Hide bottom nav bar on mobile chat view */
                    body:has(.inbox-chat-panel.conv-selected) .app-mobile-bottom-nav,
                    .inbox-workbench:has(.inbox-chat-panel.conv-selected) ~ .app-mobile-bottom-nav {
                        display: none !important;
                    }

                    .inbox-chat-header {
                        position: sticky !important;
                        top: 0 !important;
                        z-index: 20 !important;
                        background: rgba(255, 255, 255, 0.98) !important;
                        backdrop-filter: blur(12px) !important;
                        padding: 8px 12px !important;
                        min-height: 54px !important;
                        border-bottom: 1px solid #e5e7eb !important;
                        box-shadow: 0 1px 3px rgba(0,0,0,0.04) !important;
                    }

                    .mobile-back-btn {
                        display: inline-flex !important;
                        align-items: center !important;
                        justify-content: center !important;
                        width: 32px !important;
                        height: 32px !important;
                        border-radius: 8px !important;
                        background: transparent !important;
                        color: #1e293b !important;
                        border: none !important;
                        flex-shrink: 0 !important;
                        cursor: pointer !important;
                    }
                    .conv-item-card {
                        -webkit-tap-highlight-color: rgba(99, 102, 241, 0.08) !important;
                        transition: background-color 0.1s ease, transform 0.08s ease !important;
                        user-select: none !important;
                    }
                    .conv-item-card:active {
                        background-color: #f1f5f9 !important;
                        transform: scale(0.99) !important;
                    }
                    @keyframes mobileChatPanelSlideIn {
                        from {
                            opacity: 0.92;
                            transform: translateX(18px);
                        }
                        to {
                            opacity: 1;
                            transform: translateX(0);
                        }
                    }
                    .inbox-chat-panel.conv-selected {
                        animation: mobileChatPanelSlideIn 0.16s cubic-bezier(0.16, 1, 0.3, 1) forwards !important;
                        will-change: transform, opacity !important;
                    }
                    @keyframes msgSkeletonPulse {
                        0%, 100% { opacity: 0.45; }
                        50% { opacity: 0.95; }
                    }
                    .msg-skeleton-pulse {
                        animation: msgSkeletonPulse 1.2s infinite ease-in-out !important;
                    }

                    .mobile-profile-btn {
                        display: inline-flex !important;
                        align-items: center !important;
                        justify-content: center !important;
                        width: 34px !important;
                        height: 34px !important;
                        border-radius: 8px !important;
                        background: #eef2ff !important;
                        color: #4f46e5 !important;
                        border: 1px solid #c7d2fe !important;
                        flex-shrink: 0 !important;
                        cursor: pointer !important;
                    }

                    .inbox-chat-panel.conv-selected .inbox-composer-shell {
                        position: relative !important;
                        flex-shrink: 0 !important;
                        z-index: 30 !important;
                        background: #ffffff !important;
                        padding: 8px 10px calc(8px + env(safe-area-inset-bottom, 0px)) !important;
                        border-top: 1px solid #e2e8f0 !important;
                        box-shadow: 0 -2px 10px rgba(0,0,0,0.05) !important;
                    }

                    .inbox-messages-area {
                        padding: 12px 10px 16px !important;
                        background: #eef0f3 !important;
                    }

                    .inbox-ai-copilot-bar {
                        margin: 0 6px !important;
                        padding: 6px 10px !important;
                        min-height: 48px !important;
                        gap: 6px !important;
                    }
                    .inbox-ai-copilot-chip,
                    .inbox-ai-config-button {
                        display: none !important;
                    }
                }

                @keyframes ai-composing-pulse {
                    0%, 60%, 100% { opacity: .35; transform: translateY(0); }
                    30% { opacity: 1; transform: translateY(-2px); }
                }
                .ai-composing-dot {
                    width: 5px;
                    height: 5px;
                    border-radius: 999px;
                    background: #6366f1;
                    animation: ai-composing-pulse 1.15s infinite ease-in-out;
                }
            `}</style>
            <div style={styles.container} className="inbox-workbench">
                {/* ── Sidebar: Conversation List ── */}
                <div style={styles.sidebar}
                    className={`inbox-sidebar${selectedConvId ? ' conv-selected' : ''}`}
                >
                    {/* ── Mobile Topbar ── */}
                    <div className="inbox-mobile-topbar" style={{ background: '#fff', borderBottom: '1px solid #f1f5f9' }}>
                        {/* Header row */}
                        <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '10px 12px 6px',
                            minHeight: 48,
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <Button
                                    type="text"
                                    icon={<ArrowLeft size={18} />}
                                    onClick={() => router.push(`/workspace/${workspaceId}`)}
                                    style={{ padding: '4px 6px', height: 32, width: 32, borderRadius: 8 }}
                                />
                                <h2 style={{ margin: 0, fontSize: 17, fontWeight: 750, display: 'flex', alignItems: 'center', gap: 6, color: '#0f172a' }}>
                                    <span>Inbox CSKH</span>
                                    <Badge count={totalUnreadCount} style={{ backgroundColor: '#ef4444' }} />
                                    <span style={{
                                        width: 7, height: 7, borderRadius: '50%',
                                        background: socketStatus === 'connected' ? '#22c55e' : '#eab308',
                                        boxShadow: socketStatus === 'connected' ? '0 0 0 3px rgba(34, 197, 94, 0.2)' : 'none',
                                        marginLeft: 2
                                    }} title={socketStatusMeta.label} />
                                </h2>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                <button
                                    type="button"
                                    onClick={() => setShowMobileSearchBar(prev => !prev)}
                                    style={{
                                        width: 34, height: 34, borderRadius: 8,
                                        border: showMobileSearchBar ? '1.5px solid #6366f1' : '1px solid #e2e8f0',
                                        background: showMobileSearchBar ? '#eef2ff' : '#fff',
                                        color: showMobileSearchBar ? '#4f46e5' : '#64748b',
                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        cursor: 'pointer'
                                    }}
                                    title="Tìm kiếm"
                                >
                                    <Search size={16} />
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setShowMobileFilterDrawer(true)}
                                    style={{
                                        height: 34, padding: '0 10px', borderRadius: 8,
                                        border: (filterStatus !== 'all' || filterChannel !== 'all' || filterDomain.length > 0 || filterLabel || filterAssignee !== 'all') ? '1.5px solid #6366f1' : '1px solid #e2e8f0',
                                        background: (filterStatus !== 'all' || filterChannel !== 'all' || filterDomain.length > 0 || filterLabel || filterAssignee !== 'all') ? '#eef2ff' : '#fff',
                                        color: (filterStatus !== 'all' || filterChannel !== 'all' || filterDomain.length > 0 || filterLabel || filterAssignee !== 'all') ? '#4f46e5' : '#64748b',
                                        display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 650,
                                        cursor: 'pointer'
                                    }}
                                    title="Bộ lọc nâng cao"
                                >
                                    <SlidersHorizontal size={14} />
                                    <span>Lọc</span>
                                    {(filterStatus !== 'all' || filterChannel !== 'all' || filterDomain.length > 0 || filterLabel || filterAssignee !== 'all') && (
                                        <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#4f46e5' }} />
                                    )}
                                </button>
                            </div>
                        </div>

                        {/* Collapsible Mobile Search Input */}
                        {showMobileSearchBar && (
                            <div style={{ padding: '0 12px 8px' }}>
                                <Input
                                    autoFocus
                                    prefix={<Search size={14} color="#94a3b8" />}
                                    placeholder="Tìm theo tên, SĐT, email..."
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    style={{ borderRadius: 8, height: 36 }}
                                    allowClear
                                />
                            </div>
                        )}

                        {/* 1-Row Horizontal Scrollable Filter Chips */}
                        <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                            overflowX: 'auto',
                            padding: '4px 12px 10px',
                            scrollbarWidth: 'none',
                            WebkitOverflowScrolling: 'touch',
                        }}>
                            <button
                                type="button"
                                onClick={() => { setFilterStatus('all'); setFilterChannel('all'); }}
                                style={{
                                    whiteSpace: 'nowrap', flexShrink: 0, height: 30, padding: '0 11px', borderRadius: 16,
                                    border: (filterStatus === 'all' && filterChannel === 'all') ? '1px solid #4f46e5' : '1px solid #e2e8f0',
                                    background: (filterStatus === 'all' && filterChannel === 'all') ? '#eef2ff' : '#fff',
                                    color: (filterStatus === 'all' && filterChannel === 'all') ? '#4f46e5' : '#475569',
                                    fontSize: 12, fontWeight: 650, cursor: 'pointer'
                                }}
                            >
                                Tất cả ({inboxSummary.total})
                            </button>
                            <button
                                type="button"
                                onClick={() => { setFilterStatus(filterStatus === 'open' ? 'all' : 'open'); }}
                                style={{
                                    whiteSpace: 'nowrap', flexShrink: 0, height: 30, padding: '0 11px', borderRadius: 16,
                                    border: filterStatus === 'open' ? '1px solid #059669' : '1px solid #e2e8f0',
                                    background: filterStatus === 'open' ? '#ecfdf5' : '#fff',
                                    color: filterStatus === 'open' ? '#059669' : '#475569',
                                    fontSize: 12, fontWeight: 650, cursor: 'pointer'
                                }}
                            >
                                Đang mở ({inboxSummary.open})
                            </button>
                            <button
                                type="button"
                                onClick={() => handleChannelFilterChange(filterChannel === 'zalo' ? 'all' : 'zalo')}
                                style={{
                                    whiteSpace: 'nowrap', flexShrink: 0, height: 30, padding: '0 11px', borderRadius: 16,
                                    border: filterChannel === 'zalo' ? '1px solid #0068ff' : '1px solid #e2e8f0',
                                    background: filterChannel === 'zalo' ? '#eff6ff' : '#fff',
                                    color: filterChannel === 'zalo' ? '#0068ff' : '#475569',
                                    fontSize: 12, fontWeight: 650, display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer'
                                }}
                            >
                                <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#0068ff' }} />
                                Zalo
                            </button>
                            <button
                                type="button"
                                onClick={() => handleChannelFilterChange(filterChannel === 'facebook' ? 'all' : 'facebook')}
                                style={{
                                    whiteSpace: 'nowrap', flexShrink: 0, height: 30, padding: '0 11px', borderRadius: 16,
                                    border: filterChannel === 'facebook' ? '1px solid #1877f2' : '1px solid #e2e8f0',
                                    background: filterChannel === 'facebook' ? '#eff6ff' : '#fff',
                                    color: filterChannel === 'facebook' ? '#1877f2' : '#475569',
                                    fontSize: 12, fontWeight: 650, display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer'
                                }}
                            >
                                <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#1877f2' }} />
                                Facebook
                            </button>
                            <button
                                type="button"
                                onClick={() => handleChannelFilterChange(filterChannel === 'widget' ? 'all' : 'widget')}
                                style={{
                                    whiteSpace: 'nowrap', flexShrink: 0, height: 30, padding: '0 11px', borderRadius: 16,
                                    border: filterChannel === 'widget' ? '1px solid #0ea5e9' : '1px solid #e2e8f0',
                                    background: filterChannel === 'widget' ? '#f0f9ff' : '#fff',
                                    color: filterChannel === 'widget' ? '#0284c7' : '#475569',
                                    fontSize: 12, fontWeight: 650, display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer'
                                }}
                            >
                                <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#0ea5e9' }} />
                                Website
                            </button>
                            <button
                                type="button"
                                onClick={() => handleChannelFilterChange(filterChannel === 'tiktok' ? 'all' : 'tiktok')}
                                style={{
                                    whiteSpace: 'nowrap', flexShrink: 0, height: 30, padding: '0 11px', borderRadius: 16,
                                    border: filterChannel === 'tiktok' ? '1px solid #ff0050' : '1px solid #e2e8f0',
                                    background: filterChannel === 'tiktok' ? '#fff1f4' : '#fff',
                                    color: filterChannel === 'tiktok' ? '#ff0050' : '#475569',
                                    fontSize: 12, fontWeight: 650, display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer'
                                }}
                            >
                                <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#ff0050' }} />
                                TikTok
                            </button>
                            <button
                                type="button"
                                onClick={() => setFilterStatus(filterStatus === 'pending' ? 'all' : 'pending')}
                                style={{
                                    whiteSpace: 'nowrap', flexShrink: 0, height: 30, padding: '0 11px', borderRadius: 16,
                                    border: filterStatus === 'pending' ? '1px solid #d97706' : '1px solid #e2e8f0',
                                    background: filterStatus === 'pending' ? '#fffbeb' : '#fff',
                                    color: filterStatus === 'pending' ? '#d97706' : '#475569',
                                    fontSize: 12, fontWeight: 650, cursor: 'pointer'
                                }}
                            >
                                Chờ xử lý
                            </button>
                            <button
                                type="button"
                                onClick={() => setShowMobileFilterDrawer(true)}
                                style={{
                                    whiteSpace: 'nowrap', flexShrink: 0, height: 30, padding: '0 10px', borderRadius: 16,
                                    border: '1px dashed #cbd5e1', background: '#f8fafc', color: '#64748b',
                                    fontSize: 12, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 4, cursor: 'pointer'
                                }}
                            >
                                <Plus size={12} /> Thêm bộ lọc
                            </button>
                        </div>
                    </div>

                    {/* Mobile Advanced Filter Drawer */}
                    <Drawer
                        title={
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                                <span style={{ fontWeight: 750, fontSize: 16 }}>Bộ lọc hội thoại</span>
                                <Button
                                    type="link"
                                    size="small"
                                    onClick={() => {
                                        setFilterStatus('all');
                                        setFilterChannel('all');
                                        setFilterDomain([]);
                                        setFilterLabel(null);
                                        setFilterAssignee('all');
                                        setFilterTags([]);
                                    }}
                                    style={{ color: '#ef4444', fontWeight: 600, padding: 0 }}
                                >
                                    Đặt lại
                                </Button>
                            </div>
                        }
                        placement="bottom"
                        height="85%"
                        open={showMobileFilterDrawer}
                        onClose={() => setShowMobileFilterDrawer(false)}
                        styles={{ body: { padding: '16px 20px 24px', overflowY: 'auto' } }}
                    >
                        {/* Stats in Drawer */}
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginBottom: 18 }}>
                            <div style={{ background: '#f8fafc', padding: '10px 12px', borderRadius: 10, border: '1px solid #edf2f7' }}>
                                <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 750 }}>ĐANG LỌC</div>
                                <div style={{ fontSize: 18, fontWeight: 850, color: '#0f172a', marginTop: 3 }}>{inboxSummary.total}</div>
                            </div>
                            <div style={{ background: '#f8fafc', padding: '10px 12px', borderRadius: 10, border: '1px solid #edf2f7' }}>
                                <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 750 }}>CHƯA ĐỌC</div>
                                <div style={{ fontSize: 18, fontWeight: 850, color: '#ef4444', marginTop: 3 }}>{inboxSummary.unread}</div>
                            </div>
                            <div style={{ background: '#f8fafc', padding: '10px 12px', borderRadius: 10, border: '1px solid #edf2f7' }}>
                                <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 750 }}>ĐANG MỞ</div>
                                <div style={{ fontSize: 18, fontWeight: 850, color: '#059669', marginTop: 3 }}>{inboxSummary.open}</div>
                            </div>
                        </div>

                        {/* Status */}
                        <div style={{ marginBottom: 16 }}>
                            <div style={{ fontSize: 12, fontWeight: 750, color: '#64748b', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 }}>Trạng thái</div>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
                                {(['all', 'open', 'pending', 'closed'] as const).map(s => (
                                    <button
                                        type="button"
                                        key={s}
                                        onClick={() => setFilterStatus(s)}
                                        style={{
                                            height: 36, borderRadius: 8, fontSize: 12, fontWeight: filterStatus === s ? 700 : 500,
                                            border: filterStatus === s ? '1.5px solid #6366f1' : '1px solid #e2e8f0',
                                            background: filterStatus === s ? '#eef2ff' : '#fff',
                                            color: filterStatus === s ? '#4f46e5' : '#475569',
                                        }}
                                    >
                                        {s === 'all' ? 'Tất cả' : s === 'open' ? 'Đang mở' : s === 'pending' ? 'Chờ xử lý' : 'Đã đóng'}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Channel */}
                        <div style={{ marginBottom: 16 }}>
                            <div style={{ fontSize: 12, fontWeight: 750, color: '#64748b', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 }}>Kênh tiếp nhận</div>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
                                {[
                                    { key: 'all', label: 'Mọi kênh' },
                                    { key: 'widget', label: 'Website' },
                                    { key: 'zalo', label: 'Zalo' },
                                    { key: 'facebook', label: 'Facebook' },
                                ].map(ch => (
                                    <button
                                        type="button"
                                        key={ch.key}
                                        onClick={() => handleChannelFilterChange(ch.key)}
                                        style={{
                                            height: 36, borderRadius: 8, fontSize: 12, fontWeight: filterChannel === ch.key ? 700 : 500,
                                            border: filterChannel === ch.key ? '1.5px solid #6366f1' : '1px solid #e2e8f0',
                                            background: filterChannel === ch.key ? '#eef2ff' : '#fff',
                                            color: filterChannel === ch.key ? '#4f46e5' : '#475569',
                                        }}
                                    >
                                        {ch.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Domain filter */}
                        <div style={{ marginBottom: 16 }}>
                            <div style={{ fontSize: 12, fontWeight: 750, color: '#64748b', marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.5 }}>Lọc theo domain</div>
                            <Select
                                mode="tags"
                                placeholder="Chọn domain..."
                                value={filterDomain}
                                onChange={setFilterDomain}
                                style={{ width: '100%' }}
                                allowClear
                                options={domainOptions}
                            />
                        </div>

                        {/* Assignee filter */}
                        <div style={{ marginBottom: 16 }}>
                            <div style={{ fontSize: 12, fontWeight: 750, color: '#64748b', marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.5 }}>Nhân viên phụ trách</div>
                            <Select
                                value={filterAssignee}
                                onChange={setFilterAssignee}
                                style={{ width: '100%' }}
                                options={[
                                    { label: 'Tất cả nhân viên', value: 'all' },
                                    { label: 'Chưa phân công', value: 'unassigned' },
                                    ...workspaceMembers.map(m => ({ label: m.name, value: m._id }))
                                ]}
                            />
                        </div>

                        {/* Labels filter */}
                        <div style={{ marginBottom: 20 }}>
                            <div style={{ fontSize: 12, fontWeight: 750, color: '#64748b', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 }}>Nhãn phân loại</div>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                                <button
                                    type="button"
                                    onClick={() => setFilterLabel(null)}
                                    style={{
                                        padding: '5px 12px', borderRadius: 16, fontSize: 12,
                                        border: !filterLabel ? '1.5px solid #6366f1' : '1px solid #e2e8f0',
                                        background: !filterLabel ? '#eef2ff' : '#fff',
                                        color: !filterLabel ? '#4f46e5' : '#475569',
                                    }}
                                >
                                    Tất cả
                                </button>
                                {workspaceLabels.map(lb => (
                                    <button
                                        type="button"
                                        key={lb.name}
                                        onClick={() => setFilterLabel(filterLabel === lb.name ? null : lb.name)}
                                        style={{
                                            padding: '5px 12px', borderRadius: 16, fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 5,
                                            border: filterLabel === lb.name ? `1.5px solid ${lb.color}` : '1px solid #e2e8f0',
                                            background: filterLabel === lb.name ? `${lb.color}15` : '#fff',
                                            color: filterLabel === lb.name ? lb.color : '#475569',
                                        }}
                                    >
                                        <span style={{ width: 8, height: 8, borderRadius: '50%', background: lb.color }} />
                                        {lb.name}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Items per page */}
                        <div style={{ marginBottom: 20, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <span style={{ fontSize: 13, color: '#475569', fontWeight: 600 }}>Số hội thoại / trang</span>
                            <Select
                                size="small"
                                value={convPerPage}
                                onChange={(v) => setConvPerPage(v)}
                                style={{ width: 120 }}
                                options={[
                                    { label: '50 / trang', value: 50 },
                                    { label: '100 / trang', value: 100 },
                                    { label: '500 / trang', value: 500 },
                                    { label: '1000 / trang', value: 1000 },
                                ]}
                            />
                        </div>

                        {/* Apply button */}
                        <Button
                            type="primary"
                            size="large"
                            block
                            onClick={() => setShowMobileFilterDrawer(false)}
                            style={{ height: 44, borderRadius: 10, background: '#4f46e5', fontWeight: 700 }}
                        >
                            Áp dụng bộ lọc
                        </Button>
                    </Drawer>

                    {/* ── Desktop Filters Wrapper ── */}
                    <div className="inbox-desktop-filters">
                    {/* Header */}
                    <div style={styles.sidebarHeader} className="inbox-sidebar-header">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <Button
                                type="text"
                                icon={<ArrowLeft size={18} />}
                                onClick={() => router.push(`/workspace/${workspaceId}`)}
                                style={{ padding: '4px 8px' }}
                            />
                            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, display: 'flex', alignItems: 'center' }}>
                                <MessageSquare size={20} style={{ marginRight: 6 }} />
                                Inbox CSKH
                                <Badge count={totalUnreadCount} style={{ marginLeft: 8 }} />
                            </h2>
                        </div>
                        <Tooltip title="Xóa dữ liệu tin nhắn thử nghiệm" placement="bottom">
                            <button
                                onClick={handleResetAllMessages}
                                aria-label="Xóa dữ liệu tin nhắn thử nghiệm"
                                style={{
                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                    width: 30, height: 30, borderRadius: 6,
                                    border: '1px solid #e2e8f0', cursor: 'pointer',
                                    background: '#fff', color: '#94a3b8',
                                    transition: 'all 0.15s',
                                }}
                                onMouseEnter={e => { e.currentTarget.style.background = '#fff1f2'; e.currentTarget.style.color = '#e11d48'; e.currentTarget.style.borderColor = '#fecdd3'; }}
                                onMouseLeave={e => { e.currentTarget.style.background = '#fff'; e.currentTarget.style.color = '#94a3b8'; e.currentTarget.style.borderColor = '#e2e8f0'; }}
                            >
                                <Trash2 size={13} />
                            </button>
                        </Tooltip>
                    </div>

                    <div style={{ padding: '10px 20px 0', background: 'var(--color-bg, #fff)' }}>
                        <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 8,
                            padding: '9px 10px',
                            borderRadius: 12,
                            border: '1px solid #e5e7eb',
                            background: socketStatusMeta.background,
                            minWidth: 0,
                        }}>
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 7, color: socketStatusMeta.color, fontSize: 12, fontWeight: 800, whiteSpace: 'nowrap' }}>
                                <span style={{ width: 7, height: 7, borderRadius: 999, background: socketStatusMeta.color, boxShadow: `0 0 0 3px ${socketStatusMeta.color}1f` }} />
                                <Zap size={13} />
                                {socketStatusMeta.label}
                            </div>
                            <Tooltip title={lastRealtimeEvent}>
                                <div style={{ color: '#64748b', fontSize: 11, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>
                                    {lastRealtimeEvent}
                                </div>
                            </Tooltip>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6, marginTop: 8 }}>
                            {[
                                { label: 'Đang lọc', value: inboxSummary.total },
                                { label: 'Chưa đọc', value: inboxSummary.unread },
                                { label: 'Đang mở', value: inboxSummary.open },
                            ].map((item) => (
                                <div key={item.label} style={{ border: '1px solid #edf2f7', borderRadius: 10, padding: '8px 7px', background: '#f8fafc', minWidth: 0 }}>
                                    <div style={{ fontSize: 10, color: '#94a3b8', fontWeight: 800, textTransform: 'uppercase', letterSpacing: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                        {item.label}
                                    </div>
                                    <div style={{ marginTop: 4, fontSize: 17, lineHeight: 1, color: '#0f172a', fontWeight: 900 }}>
                                        {item.value}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Search + filter */}
                    <div style={styles.searchArea} className="inbox-search-area">
                        <div style={{ display: 'flex', gap: 8, flexDirection: 'column' }}>
                            <Input
                                prefix={<Search size={14} color="#999" />}
                                placeholder="Tìm theo tên, email, IP, SĐT..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                style={{ borderRadius: 8 }}
                                allowClear
                            />
                            <Select
                                mode="tags"
                                placeholder="Lọc theo domain"
                                value={filterDomain}
                                onChange={setFilterDomain}
                                style={{ width: '100%' }}
                                allowClear
                                options={domainOptions}
                            />
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 9, marginTop: 10 }}>
                            <div>
                                <div style={{ marginBottom: 5, fontSize: 10, lineHeight: 1, color: '#94a3b8', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '.04em' }}>
                                    Trạng thái
                                </div>
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 5 }}>
                                {(['all', 'open', 'pending', 'closed'] as const).map((s) => (
                                    <button
                                        type="button"
                                        key={s}
                                        onClick={() => setFilterStatus(s)}
                                        aria-pressed={filterStatus === s}
                                        style={{
                                            minWidth: 0,
                                            height: 29,
                                            padding: '0 4px',
                                            borderRadius: 8,
                                            border: `1px solid ${filterStatus === s ? '#c7d2fe' : '#e2e8f0'}`,
                                            background: filterStatus === s ? '#eef2ff' : '#fff',
                                            color: filterStatus === s ? '#4f46e5' : '#475569',
                                            fontSize: 11,
                                            fontWeight: filterStatus === s ? 700 : 500,
                                            cursor: 'pointer',
                                            whiteSpace: 'nowrap',
                                        }}
                                    >
                                        {s === 'all' ? 'Tất cả' : s === 'open' ? 'Đang mở' : s === 'pending' ? 'Chờ xử lý' : 'Đã đóng'}
                                    </button>
                                ))}
                                </div>
                            </div>
                            <div>
                                <div style={{ marginBottom: 5, fontSize: 10, lineHeight: 1, color: '#94a3b8', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '.04em' }}>
                                    Kênh
                                </div>
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 5 }}>
                                {[
                                    { key: 'all', label: 'Mọi kênh', color: '#64748b' },
                                    { key: 'widget', label: 'Website', color: '#0ea5e9' },
                                    { key: 'zalo', label: 'Zalo', color: '#2563eb' },
                                    { key: 'facebook', label: 'Facebook', color: '#1877f2' },
                                ].map((ch) => (
                                    <button
                                        type="button"
                                        key={ch.key}
                                        onClick={() => handleChannelFilterChange(ch.key)}
                                        aria-pressed={filterChannel === ch.key}
                                        style={{
                                            minWidth: 0,
                                            height: 29,
                                            padding: '0 5px',
                                            borderRadius: 8,
                                            border: `1px solid ${filterChannel === ch.key ? '#bfdbfe' : '#e2e8f0'}`,
                                            background: filterChannel === ch.key ? '#eff6ff' : '#fff',
                                            color: filterChannel === ch.key ? '#1d4ed8' : '#475569',
                                            fontSize: 11,
                                            fontWeight: filterChannel === ch.key ? 700 : 500,
                                            cursor: 'pointer',
                                            whiteSpace: 'nowrap',
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            gap: 5,
                                        }}
                                    >
                                        <span aria-hidden="true" style={{ width: 6, height: 6, borderRadius: '50%', background: ch.color, flexShrink: 0 }} />
                                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{ch.label}</span>
                                    </button>
                                ))}
                                </div>
                            </div>
                            {(filterChannel === 'facebook' && fbPages.length > 0) || ((filterChannel === 'zalo' || filterChannel === 'all') && zaloAccounts.length > 1) ? (
                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                {filterChannel === 'facebook' && fbPages.length > 0 && (
                                <Select
                                    size="small"
                                    value={filterPageId}
                                    onChange={(v) => setFilterPageId(v)}
                                    style={{ minWidth: 140, fontSize: 11 }}
                                    popupMatchSelectWidth={false}
                                    options={[
                                        { label: 'Tất cả Fanpage', value: 'all' },
                                        ...fbPages.filter(p => p.status === 'active').map(p => ({
                                            label: p.pageName,
                                            value: p.pageId,
                                        })),
                                    ]}
                                />
                                )}
                                {(filterChannel === 'zalo' || filterChannel === 'all') && zaloAccounts.length > 1 && (
                                <Select
                                    size="small"
                                    value={filterZaloAccountId}
                                    onChange={(v) => setFilterZaloAccountId(v)}
                                    style={{ minWidth: 160, fontSize: 11 }}
                                    popupMatchSelectWidth={false}
                                    options={[
                                        { label: 'Tất cả tài khoản Zalo', value: 'all' },
                                        ...zaloAccounts.map((acc, idx) => ({
                                            label: `${acc.isOnline ? 'Đang hoạt động' : 'Mất kết nối'} · ${acc.name || `Zalo ${idx + 1}`}`,
                                            value: acc.accountId,
                                        })),
                                    ]}
                                />
                                )}
                            </div>
                            ) : null}
                            <div style={{ display: 'flex', gap: 6, alignItems: 'center', justifyContent: 'space-between' }}>
                            <Select
                                size="small"
                                value={convPerPage}
                                onChange={(v) => setConvPerPage(v)}
                                style={{ width: 104, fontSize: 11 }}
                                options={[
                                    { label: '50 / trang', value: 50 },
                                    { label: '100 / trang', value: 100 },
                                    { label: '500 / trang', value: 500 },
                                    { label: '1000 / trang', value: 1000 },
                                ]}
                            />
                            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                                {/* Label filter dropdown */}
                                <Popover
                                    trigger="click"
                                    placement="bottomRight"
                                    title={
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                            <span>Phân loại</span>
                                            <Button type="link" size="small" icon={<Settings size={12} />} onClick={() => setShowLabelManager(true)}>Quản lý</Button>
                                        </div>
                                    }
                                    content={
                                        <div style={{ width: 200 }}>
                                            <div
                                                onClick={() => setFilterLabel(null)}
                                                style={{
                                                    padding: '6px 8px', cursor: 'pointer', borderRadius: 6, display: 'flex', alignItems: 'center', gap: 8,
                                                    background: !filterLabel ? '#f0f0ff' : 'transparent',
                                                    fontWeight: !filterLabel ? 600 : 400,
                                                }}
                                            >
                                                <Bookmark size={14} color="#999" /> Tất cả
                                            </div>
                                            {workspaceLabels.map(lb => (
                                                <div
                                                    key={lb.name}
                                                    onClick={() => setFilterLabel(filterLabel === lb.name ? null : lb.name)}
                                                    style={{
                                                        padding: '6px 8px', cursor: 'pointer', borderRadius: 6, display: 'flex', alignItems: 'center', gap: 8,
                                                        background: filterLabel === lb.name ? '#f0f0ff' : 'transparent',
                                                        fontWeight: filterLabel === lb.name ? 600 : 400,
                                                    }}
                                                >
                                                    <span style={{ width: 12, height: 12, borderRadius: '50%', background: lb.color, display: 'inline-block', flexShrink: 0 }} />
                                                    {lb.name}
                                                </div>
                                            ))}
                                            {workspaceLabels.length === 0 && (
                                                <div style={{ padding: '12px 8px', color: '#999', fontSize: 12, textAlign: 'center' }}>Chưa có nhãn. Bấm Quản lý để tạo.</div>
                                            )}
                                        </div>
                                    }
                                >
                                    <Button
                                        size="small"
                                        icon={<Bookmark size={13} />}
                                        style={{ color: filterLabel ? '#4f46e5' : '#64748b', borderColor: filterLabel ? '#c7d2fe' : '#e2e8f0', borderRadius: 7 }}
                                    >
                                        Nhãn
                                    </Button>
                                </Popover>
                                {searchingMessages && <Spin size="small" />}
                                <Popover content={advancedFilterContent} title="Lọc nâng cao" trigger="click" placement="bottomRight">
                                    <Button
                                        size="small"
                                        icon={<Filter size={13} />}
                                        style={{
                                            color: (filterAssignee !== 'all' || filterTags.length > 0 || filterDateFrom) ? '#4f46e5' : '#64748b',
                                            borderColor: (filterAssignee !== 'all' || filterTags.length > 0 || filterDateFrom) ? '#c7d2fe' : '#e2e8f0',
                                            borderRadius: 7,
                                        }}
                                    >
                                        Bộ lọc
                                    </Button>
                                </Popover>
                            </div>
                            </div>
                        </div>
                    </div>

                    </div>{/* end inbox-desktop-filters */}

                    {/* Label Manager Modal */}
                    <Modal
                        open={showLabelManager}
                        onCancel={() => setShowLabelManager(false)}
                        title={
                            <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <Bookmark size={18} style={{ color: '#6366f1' }} />
                                Quản lý nhãn phân loại
                            </span>
                        }
                        footer={null}
                        width={440}
                    >
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                            {workspaceLabels.length === 0 && (
                                <div style={{ textAlign: 'center', padding: '20px 0 12px', color: '#999' }}>
                                    <Bookmark size={32} style={{ color: '#d1d5db', marginBottom: 8 }} />
                                    <div style={{ fontSize: 13 }}>Chưa có nhãn nào. Tạo nhãn đầu tiên bên dưới.</div>
                                </div>
                            )}
                            {workspaceLabels.map(lb => (
                                <div key={lb.name} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', borderRadius: 8, border: '1px solid #f0f0f0', background: '#fafafa', transition: 'all .15s' }}>
                                    <ColorPicker
                                        size="small"
                                        value={lb.color}
                                        onChange={async (c) => {
                                            try {
                                                const res = await httpClient.put(`/workspaces/${workspaceId}/labels`, { oldName: lb.name, name: lb.name, color: c.toHexString() });
                                                setWorkspaceLabels(res.data?.data || []);
                                            } catch { message.error('Lỗi khi đổi màu'); }
                                        }}
                                        presets={[{
                                            label: 'Mặc định',
                                            colors: ['#ef4444', '#f59e0b', '#10b981', '#3b82f6', '#6366f1', '#8b5cf6', '#ec4899', '#06b6d4', '#84cc16', '#f97316'],
                                        }]}
                                    />
                                    <span style={{
                                        flex: 1, fontWeight: 500, fontSize: 13,
                                        padding: '2px 8px', borderRadius: 14,
                                        background: lb.color + '15', color: lb.color,
                                        border: `1px solid ${lb.color}30`,
                                        display: 'inline-flex', alignItems: 'center', gap: 4,
                                    }}>
                                        <span style={{ width: 8, height: 8, borderRadius: '50%', background: lb.color }} />
                                        {lb.name}
                                    </span>
                                    <Tooltip title="Đổi tên">
                                        <Button
                                            size="small"
                                            type="text"
                                            icon={<Edit2 size={12} />}
                                            onClick={() => {
                                                const newName = prompt('Nhập tên mới cho nhãn:', lb.name);
                                                if (newName && newName.trim() && newName.trim() !== lb.name) {
                                                    httpClient.put(`/workspaces/${workspaceId}/labels`, { oldName: lb.name, name: newName.trim(), color: lb.color })
                                                        .then(res => {
                                                            setWorkspaceLabels(res.data?.data || []);
                                                            if (filterLabel === lb.name) setFilterLabel(newName.trim());
                                                            message.success('Đã đổi tên nhãn');
                                                        })
                                                        .catch(() => message.error('Lỗi đổi tên'));
                                                }
                                            }}
                                            style={{ color: '#999' }}
                                        />
                                    </Tooltip>
                                    <Tooltip title="Xóa nhãn">
                                        <Button
                                            size="small"
                                            danger
                                            type="text"
                                            icon={<Trash2 size={12} />}
                                            onClick={async () => {
                                                try {
                                                    const res = await httpClient.delete(`/workspaces/${workspaceId}/labels`, { data: { name: lb.name } });
                                                    setWorkspaceLabels(res.data?.data || []);
                                                    if (filterLabel === lb.name) setFilterLabel(null);
                                                    message.success('Đã xóa nhãn');
                                                } catch { message.error('Lỗi'); }
                                            }}
                                        />
                                    </Tooltip>
                                </div>
                            ))}
                            {/* Create new label */}
                            <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 12, padding: '8px 10px', borderRadius: 8, border: '1px dashed #d1d5db', background: '#f9fafb' }}>
                                <ColorPicker
                                    size="small"
                                    value={newLabelColor}
                                    onChange={(c) => setNewLabelColor(c.toHexString())}
                                    presets={[{
                                        label: 'Mặc định',
                                        colors: ['#ef4444', '#f59e0b', '#10b981', '#3b82f6', '#6366f1', '#8b5cf6', '#ec4899', '#06b6d4', '#84cc16', '#f97316'],
                                    }]}
                                />
                                <Input
                                    size="small"
                                    placeholder="Tên nhãn mới..."
                                    value={newLabelName}
                                    onChange={e => setNewLabelName(e.target.value)}
                                    style={{ flex: 1, borderRadius: 6 }}
                                    onPressEnter={async () => {
                                        if (!newLabelName.trim()) return;
                                        try {
                                            const res = await httpClient.post(`/workspaces/${workspaceId}/labels`, { name: newLabelName.trim(), color: newLabelColor });
                                            setWorkspaceLabels(res.data?.data || []);
                                            setNewLabelName('');
                                            message.success('Đã thêm nhãn');
                                        } catch { message.error('Lỗi khi thêm nhãn'); }
                                    }}
                                />
                                <Button
                                    size="small"
                                    type="primary"
                                    icon={<Plus size={12} />}
                                    style={{ background: newLabelColor, borderColor: newLabelColor, borderRadius: 6 }}
                                    onClick={async () => {
                                        if (!newLabelName.trim()) return;
                                        try {
                                            const res = await httpClient.post(`/workspaces/${workspaceId}/labels`, { name: newLabelName.trim(), color: newLabelColor });
                                            setWorkspaceLabels(res.data?.data || []);
                                            setNewLabelName('');
                                            message.success('Đã thêm nhãn');
                                        } catch { message.error('Lỗi khi thêm nhãn'); }
                                    }}
                                >
                                    Thêm
                                </Button>
                            </div>
                        </div>
                    </Modal>

                    {/* Conversation list */}
                    <div ref={convListRef} style={styles.convList} className="inbox-conversation-list" onScroll={(e) => {
                        const el = e.currentTarget;
                        if (el.scrollTop + el.clientHeight >= el.scrollHeight - 80) {
                            loadMoreConversations();
                        }
                    }}>
                        {loadingConvs ? (
                            <div style={{ textAlign: 'center', padding: 40 }}><Spin /></div>
                        ) : filteredConvs.length === 0 ? (
                            <Empty description="Chưa có cuộc hội thoại" style={{ marginTop: 60 }} />
                        ) : (
                            filteredConvs.map((conv) => (
                                <div
                                    key={conv._id}
                                    className="conv-item-card"
                                    style={{
                                        ...styles.convItem,
                                        ...(selectedConvId === conv._id ? styles.convItemActive : {}),
                                        borderLeft: conv.priority === 'urgent' ? '3px solid #ef4444'
                                            : conv.priority === 'high' ? '3px solid #f59e0b'
                                            : conv.priority === 'low' ? '3px solid #9ca3af'
                                            : '3px solid transparent',
                                        backgroundColor: selectedConvId === conv._id
                                            ? '#eef2ff'
                                            : conv.priority === 'urgent' ? '#fef2f2'
                                            : conv.priority === 'high' ? '#fffbeb'
                                            : conv.priority === 'low' ? '#f9fafb'
                                            : undefined,
                                    }}
                                    onClick={() => setSelectedConvId(conv._id)}
                                    onContextMenu={(e) => {
                                        e.preventDefault();
                                        setCtxMenu({ x: e.clientX, y: e.clientY, convId: conv._id, showLabels: false });
                                    }}
                                >
                                    <div style={{ ...styles.convAvatar, cursor: 'pointer' }} onClick={(e) => { e.stopPropagation(); setProfileModalConv(conv); }}>
                                        {conv.visitorInfo?.avatar ? (
                                            <img
                                                src={conv.visitorInfo.avatar}
                                                alt=""
                                                style={{ width: 42, height: 42, borderRadius: 14, objectFit: 'cover' }}
                                                onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; (e.target as HTMLImageElement).nextElementSibling && ((e.target as HTMLImageElement).nextElementSibling as HTMLElement).style.removeProperty('display'); }}
                                            />
                                        ) : null}
                                        <span style={{
                                            display: conv.visitorInfo?.avatar ? 'none' : 'flex',
                                            width: 42, height: 42, borderRadius: 14,
                                            alignItems: 'center', justifyContent: 'center',
                                            background: `hsl(${(visitorName(conv).charCodeAt(0) * 37) % 360}, 55%, 55%)`,
                                            color: '#fff', fontWeight: 700, fontSize: 16,
                                        }}>
                                            {visitorName(conv).charAt(0).toUpperCase()}
                                        </span>
                                    </div>
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                            <span style={styles.convName}>
                                                {conv.isPinned && <span title="Đã ghim" style={{ marginRight: 4, fontSize: 11 }}>📌</span>}
                                                {(conv as any).channel === 'facebook' && (() => {
                                                    const pageName = getFacebookPageName(conv, fbPages);
                                                    const shortPageName = pageName && pageName.length > 22
                                                        ? `${pageName.slice(0, 22)}…`
                                                        : pageName;
                                                    return (
                                                        <Tooltip title={pageName || 'Facebook'}>
                                                            <span style={{
                                                                display: 'inline-flex', alignItems: 'center', gap: 2,
                                                                fontSize: 9, fontWeight: 700, color: '#fff',
                                                                background: '#1877F2', borderRadius: 4,
                                                                padding: '1px 5px', marginRight: 5, lineHeight: '14px',
                                                                verticalAlign: 'middle', maxWidth: 150,
                                                                overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                                                            }}>
                                                                {shortPageName ? `FB · ${shortPageName}` : 'FB'}
                                                            </span>
                                                        </Tooltip>
                                                    );
                                                })()}
                                                {(conv as any).channel === 'zalo' && (() => {
                                                    const acctId = (conv as any).metadata?.accountId;
                                                    const acctInfo = acctId ? zaloAccounts.find(a => a.accountId === acctId) : null;
                                                    const shortName = acctInfo?.name ? (acctInfo.name.length > 15 ? acctInfo.name.slice(0, 15) + '…' : acctInfo.name) : null;
                                                    // Generate a unique hue per accountId for distinguishing multiple accounts
                                                    const hue = acctId ? (acctId.charCodeAt(0) * 37 + acctId.charCodeAt(acctId.length - 1) * 53) % 360 : 210;
                                                    const badgeBg = zaloAccounts.length > 1 && acctId ? `hsl(${hue}, 70%, 48%)` : '#0068ff';
                                                    return (
                                                        <Tooltip title={acctInfo?.name || 'Zalo'}>
                                                            <span style={{
                                                                display: 'inline-flex', alignItems: 'center', gap: 2,
                                                                fontSize: 9, fontWeight: 700, color: '#fff',
                                                                background: badgeBg, borderRadius: 4,
                                                                padding: '1px 5px', marginRight: 5, lineHeight: '14px',
                                                                verticalAlign: 'middle', maxWidth: 120,
                                                                overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                                                            }}>{shortName ? `Z·${shortName}` : 'Zalo'}</span>
                                                        </Tooltip>
                                                    );
                                                })()}
                                                {(conv as any).channel === 'tiktok' && (
                                                    <span style={{
                                                        display: 'inline-flex', alignItems: 'center', gap: 2,
                                                        fontSize: 9, fontWeight: 700, color: '#fff',
                                                        background: '#000', borderRadius: 4,
                                                        padding: '1px 5px', marginRight: 5, lineHeight: '14px',
                                                        verticalAlign: 'middle',
                                                        border: '1px solid #ff0050'
                                                    }}>
                                                        <span style={{ color: '#ff0050' }}>TT</span>
                                                    </span>
                                                )}
                                                {(!(conv as any).channel || (conv as any).channel === 'widget') && (
                                                    <span style={{
                                                        display: 'inline-flex', alignItems: 'center', gap: 2,
                                                        fontSize: 9, fontWeight: 700, color: '#fff',
                                                        background: '#10b981', borderRadius: 4,
                                                        padding: '1px 5px', marginRight: 5, lineHeight: '14px',
                                                        verticalAlign: 'middle',
                                                    }}>Web</span>
                                                )}
                                                {visitorName(conv)}
                                            </span>
                                            <span style={styles.convTime}>
                                                {conv.lastMessageAt ? timeAgo(conv.lastMessageAt) : timeAgo(conv.createdAt)}
                                            </span>
                                        </div>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 2 }}>
                                            <span style={{ ...styles.convPreview, fontWeight: conv.unreadCount ? 600 : 400, color: conv.unreadCount ? '#111' : '#666' }}>
                                                {searchMatchMap[conv._id]
                                                    ? <><Search size={10} style={{ marginRight: 3, verticalAlign: 'middle', color: '#6366f1' }} />{searchMatchMap[conv._id].snippet}</>
                                                    : formatSnippet(decodeHTMLEntities(conv.lastMessagePreview || conv.lastMessageSnippet || conv.visitorInfo?.email || 'Cuộc hội thoại mới'))}
                                            </span>
                                            {conv.unreadCount ? (
                                                <Badge count={conv.unreadCount} style={{ backgroundColor: '#ef4444' }} />
                                            ) : (
                                                <Tag
                                                    color={conv.status === 'open' ? 'green' : 'default'}
                                                    style={{ fontSize: 10, lineHeight: '16px', padding: '0 6px', borderRadius: 8, margin: 0 }}
                                                >
                                                    {conv.status === 'open' ? 'Mở' : 'Đóng'}
                                                </Tag>
                                            )}
                                        </div>
                                         {conv.metadata?.domain && (
                                            <div style={{ fontSize: 10, color: '#6366f1', marginTop: 2, display: 'flex', alignItems: 'center' }}>
                                              {conv.metadata.domain}
                                            </div>
                                         )}
                                        {getAssignedName(conv) && (
                                            <div style={{ fontSize: 10, color: '#10b981', marginTop: 2, display: 'flex', alignItems: 'center', gap: 3 }}>
                                                <UserCheck size={10} />
                                                {getAssignedName(conv)}
                                            </div>
                                        )}
                                        {/* Lead stage badge */}
                                        {conv.metadata?.leadStage && (() => {
                                            const stageMap: Record<string, { label: string; icon: string; color: string; bg: string }> = {
                                                intake: { label: 'Intake', icon: '📥', color: '#1a73e8', bg: '#e8f0fe' },
                                                qualified: { label: 'Qualified', icon: '✅', color: '#0d652d', bg: '#e6f4ea' },
                                                potential: { label: 'Tiềm năng', icon: '🔥', color: '#e37400', bg: '#fef7e0' },
                                                purchased: { label: 'Đã mua', icon: '🛒', color: '#137333', bg: '#ceead6' },
                                                skipped: { label: 'Bỏ qua', icon: '⏭️', color: '#5f6368', bg: '#f1f3f4' },
                                            };
                                            const stage = stageMap[conv.metadata.leadStage];
                                            if (!stage) return null;
                                            return (
                                                <div style={{
                                                    display: 'inline-flex', alignItems: 'center', gap: 3,
                                                    fontSize: 10, fontWeight: 600, marginTop: 3,
                                                    color: stage.color, background: stage.bg,
                                                    padding: '1px 8px', borderRadius: 10, lineHeight: '16px',
                                                    border: `1px solid ${stage.color}20`,
                                                }}>
                                                    <span style={{ fontSize: 10 }}>{stage.icon}</span> {stage.label}
                                                </div>
                                            );
                                        })()}
                                        {/* Tags/Labels on conversation item */}
                                        {conv.tags && conv.tags.length > 0 && (
                                            <div style={{ display: 'flex', gap: 3, marginTop: 3, flexWrap: 'wrap', alignItems: 'center' }}>
                                                {conv.tags.slice(0, 4).map(t => {
                                                    const label = workspaceLabels.find(l => l.name === t);
                                                    return label ? (
                                                        <span key={t} style={{
                                                            fontSize: 9, lineHeight: '16px', padding: '0 6px', borderRadius: 8, margin: 0,
                                                            background: label.color + '18', color: label.color, border: `1px solid ${label.color}40`,
                                                            fontWeight: 500, display: 'inline-flex', alignItems: 'center', gap: 3,
                                                        }}>
                                                            <span style={{ width: 6, height: 6, borderRadius: '50%', background: label.color }} />
                                                            {t}
                                                        </span>
                                                    ) : (
                                                        <Tag key={t} style={{ fontSize: 9, lineHeight: '14px', padding: '0 4px', borderRadius: 6, margin: 0 }}>{t}</Tag>
                                                    );
                                                })}
                                                {conv.tags.length > 4 && <span style={{ fontSize: 9, color: '#999' }}>+{conv.tags.length - 4}</span>}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            ))
                        )}
                        {/* Load more indicator */}
                        {loadingMoreConvs && (
                            <div style={{ textAlign: 'center', padding: '12px 0' }}><Spin size="small" /><span style={{ marginLeft: 8, fontSize: 12, color: '#999' }}>Đang tải thêm...</span></div>
                        )}
                        {!loadingConvs && !loadingMoreConvs && hasMoreConvs && filteredConvs.length > 0 && (
                            <div style={{ textAlign: 'center', padding: '8px 0', fontSize: 11, color: '#aaa', cursor: 'pointer' }} onClick={loadMoreConversations}>↓ Kéo xuống để tải thêm</div>
                        )}
                    </div>

                    {/* Right-click context menu */}
                    {ctxMenu && (
                        <>
                            <div
                                style={{ position: 'fixed', inset: 0, zIndex: 9998 }}
                                onClick={() => setCtxMenu(null)}
                                onContextMenu={(e) => { e.preventDefault(); setCtxMenu(null); }}
                            />
                            <div
                                style={{
                                    position: 'fixed',
                                    top: ctxMenu.y,
                                    left: ctxMenu.x,
                                    zIndex: 9999,
                                    background: '#fff',
                                    borderRadius: 10,
                                    boxShadow: '0 6px 24px rgba(0,0,0,.18)',
                                    padding: '6px 0',
                                    minWidth: 200,
                                    border: '1px solid #e5e7eb',
                                    animation: 'fadeIn .12s ease-out',
                                }}
                            >
                                {/* Pin */}
                                <div
                                    style={ctxMenuItemStyle}
                                    onClick={() => handleCtxPin(ctxMenu.convId)}
                                    onMouseEnter={(e) => (e.currentTarget.style.background = '#f3f4f6')}
                                    onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                                >
                                    <Bookmark size={15} style={{ color: '#6366f1' }} />
                                    <span>{conversations.find(c => c._id === ctxMenu.convId)?.isPinned ? 'Bỏ ghim hội thoại' : 'Ghim hội thoại'}</span>
                                </div>

                                {/* Labels submenu */}
                                <div
                                    style={{ ...ctxMenuItemStyle, justifyContent: 'space-between' }}
                                    onClick={() => setCtxMenu(m => m ? { ...m, showLabels: !m.showLabels } : null)}
                                    onMouseEnter={(e) => (e.currentTarget.style.background = '#f3f4f6')}
                                    onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                                >
                                    <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                        <Tag color="purple" style={{ margin: 0, fontSize: 10, lineHeight: '16px', padding: '0 4px' }}>●</Tag>
                                        <span>Phân loại</span>
                                    </span>
                                    <ChevronDown size={14} style={{ transform: ctxMenu.showLabels ? 'rotate(180deg)' : 'none', transition: 'transform .15s', color: '#999' }} />
                                </div>
                                {ctxMenu.showLabels && (
                                    <div style={{ padding: '4px 8px', maxHeight: 260, overflowY: 'auto' }}>
                                        {workspaceLabels.map(label => {
                                            const ctxConvTags = conversations.find(c => c._id === ctxMenu.convId)?.tags || [];
                                            const isChecked = ctxConvTags.includes(label.name);
                                            return (
                                                <div
                                                    key={label.name}
                                                    style={{
                                                        display: 'flex', alignItems: 'center', gap: 8, padding: '6px 8px',
                                                        borderRadius: 6, cursor: 'pointer', fontSize: 13, color: '#333',
                                                        background: isChecked ? label.color + '10' : 'transparent',
                                                    }}
                                                    onClick={() => handleCtxLabel(ctxMenu.convId, label.name)}
                                                    onMouseEnter={(e) => (e.currentTarget.style.background = label.color + '18')}
                                                    onMouseLeave={(e) => (e.currentTarget.style.background = isChecked ? label.color + '10' : 'transparent')}
                                                >
                                                    <Checkbox checked={isChecked} style={{ pointerEvents: 'none' }} />
                                                    <span style={{ width: 10, height: 10, borderRadius: '50%', background: label.color, flexShrink: 0 }} />
                                                    <span>{label.name}</span>
                                                </div>
                                            );
                                        })}
                                        {/* Inline label creation in context menu */}
                                        <div style={{ borderTop: workspaceLabels.length > 0 ? '1px solid #f0f0f0' : 'none', marginTop: workspaceLabels.length > 0 ? 6 : 0, paddingTop: 6 }}>
                                            <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                                                <ColorPicker
                                                    size="small"
                                                    value={newLabelColor}
                                                    onChange={(c) => setNewLabelColor(c.toHexString())}
                                                    presets={[{
                                                        label: 'Mặc định',
                                                        colors: ['#ef4444', '#f59e0b', '#10b981', '#3b82f6', '#6366f1', '#8b5cf6', '#ec4899', '#06b6d4', '#84cc16', '#f97316'],
                                                    }]}
                                                />
                                                <Input
                                                    size="small"
                                                    placeholder="Tạo nhãn mới..."
                                                    value={newLabelName}
                                                    onChange={e => setNewLabelName(e.target.value)}
                                                    style={{ flex: 1, fontSize: 12, borderRadius: 6 }}
                                                    onPressEnter={async (e) => {
                                                        e.stopPropagation();
                                                        if (!newLabelName.trim()) return;
                                                        try {
                                                            const res = await httpClient.post(`/workspaces/${workspaceId}/labels`, { name: newLabelName.trim(), color: newLabelColor });
                                                            setWorkspaceLabels(res.data?.data || []);
                                                            setNewLabelName('');
                                                            message.success('Đã thêm nhãn');
                                                        } catch { message.error('Lỗi khi thêm nhãn'); }
                                                    }}
                                                    onClick={e => e.stopPropagation()}
                                                />
                                                <Button
                                                    size="small"
                                                    type="primary"
                                                    icon={<Plus size={10} />}
                                                    style={{ background: newLabelColor, borderColor: newLabelColor, minWidth: 28, padding: '0 4px', height: 24, borderRadius: 6 }}
                                                    onClick={async (e) => {
                                                        e.stopPropagation();
                                                        if (!newLabelName.trim()) return;
                                                        try {
                                                            const res = await httpClient.post(`/workspaces/${workspaceId}/labels`, { name: newLabelName.trim(), color: newLabelColor });
                                                            setWorkspaceLabels(res.data?.data || []);
                                                            setNewLabelName('');
                                                            message.success('Đã thêm nhãn');
                                                        } catch { message.error('Lỗi khi thêm nhãn'); }
                                                    }}
                                                />
                                            </div>
                                            <Button
                                                type="link"
                                                size="small"
                                                icon={<Settings size={11} />}
                                                onClick={(e) => { e.stopPropagation(); setShowLabelManager(true); setCtxMenu(null); }}
                                                style={{ padding: '4px 0 0 0', fontSize: 11, color: '#999' }}
                                            >
                                                Quản lý nhãn
                                            </Button>
                                        </div>
                                    </div>
                                )}

                                <div style={{ height: 1, background: '#f0f0f0', margin: '4px 0' }} />

                                {/* Mark unread */}
                                <div
                                    style={ctxMenuItemStyle}
                                    onClick={() => handleCtxMarkUnread(ctxMenu.convId)}
                                    onMouseEnter={(e) => (e.currentTarget.style.background = '#f3f4f6')}
                                    onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                                >
                                    <MessageSquare size={15} style={{ color: '#f59e0b' }} />
                                    <span>Đánh dấu chưa đọc</span>
                                </div>
                            </div>
                        </>
                    )}

                </div>

                {/* ── Chat Panel ── */}
                <div style={styles.chatPanel}
                    className={`inbox-chat-panel${selectedConvId ? ' conv-selected' : ''}`}
                >
                    {selectedConvId && selectedConv ? (
                        <>
                            {/* Chat header — clean minimal */}
                            <div style={styles.chatHeader} className="inbox-chat-header">
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
                                    <button
                                        type="button"
                                        onClick={() => setSelectedConvId(null)}
                                        className="mobile-back-btn"
                                        aria-label="Quay lại"
                                        style={{ border: 'none', background: 'transparent', padding: '6px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 8, color: '#1e293b', flexShrink: 0 }}
                                    >
                                        <ArrowLeft size={20} />
                                    </button>
                                    <div
                                        style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1, cursor: 'pointer' }}
                                        onClick={() => {
                                            if (typeof window !== 'undefined' && window.innerWidth <= 900) {
                                                setShowMobileProfileDrawer(true);
                                            } else {
                                                setProfileModalConv(selectedConv);
                                            }
                                        }}
                                        title="Chạm để xem hồ sơ khách hàng & CRM"
                                    >
                                        <div style={{ position: 'relative', flexShrink: 0 }}>
                                            <div
                                                style={{
                                                    width: 36, height: 36, borderRadius: 12,
                                                    background: 'linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%)',
                                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                    overflow: 'hidden',
                                                }}
                                            >
                                                {selectedConv.visitorInfo?.avatar ? (
                                                    <img
                                                        src={selectedConv.visitorInfo.avatar}
                                                        alt=""
                                                        style={{ width: 36, height: 36, borderRadius: 12, objectFit: 'cover' }}
                                                        onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; (e.target as HTMLImageElement).nextElementSibling && ((e.target as HTMLImageElement).nextElementSibling as HTMLElement).style.removeProperty('display'); }}
                                                    />
                                                ) : null}
                                                <span style={{
                                                    display: selectedConv.visitorInfo?.avatar ? 'none' : 'flex',
                                                    width: 36, height: 36, borderRadius: 12,
                                                    alignItems: 'center', justifyContent: 'center',
                                                    color: '#fff', fontWeight: 600, fontSize: 14, letterSpacing: 0.3,
                                                }}>
                                                    {visitorName(selectedConv).charAt(0).toUpperCase()}
                                                </span>
                                            </div>
                                            <span style={{
                                                position: 'absolute', bottom: -1, right: -1,
                                                width: 9, height: 9, borderRadius: '50%',
                                                border: '2px solid #fff',
                                                background: visitorOnlineMap[selectedConv?.visitorId || ''] === 'online' ? '#22c55e'
                                                    : visitorOnlineMap[selectedConv?.visitorId || ''] === 'idle' ? '#eab308'
                                                        : '#d1d5db',
                                            }} />
                                        </div>
                                        <div style={{ minWidth: 0, flex: 1 }}>
                                            <div style={{ fontWeight: 700, fontSize: 14, color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: 5 }}>
                                                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{visitorName(selectedConv)}</span>
                                                <span style={{ color: '#6366f1', fontSize: 10, background: '#eef2ff', padding: '1px 5px', borderRadius: 4, fontWeight: 700, flexShrink: 0 }}>
                                                    CRM ›
                                                </span>
                                            </div>
                                            <div style={{ fontSize: 11, color: '#64748b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                {(selectedConv as any).channel === 'zalo'
                                                    ? 'Zalo'
                                                    : (selectedConv as any).channel === 'facebook'
                                                        ? `Facebook${getFacebookPageName(selectedConv, fbPages) ? ` · ${getFacebookPageName(selectedConv, fbPages)}` : ''}`
                                                        : (selectedConv as any).channel === 'tiktok'
                                                            ? `TikTok DM${selectedConv.metadata?.tiktokUsername ? ` · ${selectedConv.metadata.tiktokUsername}` : ''}`
                                                            : selectedConv.metadata?.domain || selectedConv.visitorInfo?.email || ''}
                                                {getAssignedName(selectedConv) && <> · <span style={{ color: '#6366f1', fontWeight: 500 }}>{getAssignedName(selectedConv)}</span></>}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                                    {/* Forward mode controls */}
                                    {forwardMode && (
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginRight: 4 }}>
                                            <span style={{ fontSize: 12, color: '#6366f1', fontWeight: 500 }}>{selectedMsgIds.size} đã chọn</span>
                                            {selectedMsgIds.size > 0 && (
                                                <>
                                                    <button
                                                        onClick={async () => {
                                                            setForwardFriendsLoading(true);
                                                            setShowForwardModal(true);
                                                            setSelectedRecipients(new Set());
                                                            setForwardSearch('');
                                                            setForwardTab('friends');
                                                            try {
                                                                const [friendsRes, contactsRes] = await Promise.all([
                                                                    httpClient.get(`/workspaces/${workspaceId}/zalo/friends`, { params: { limit: 500 } }),
                                                                    httpClient.get(`/workspaces/${workspaceId}/zalo/contacts`, { params: { limit: 5000 } }),
                                                                ]);
                                                                setForwardFriends(friendsRes.data?.data?.items || []);
                                                                const contactItems = (contactsRes.data?.data?.items || contactsRes.data?.data || []).map((c: any) => ({
                                                                    threadId: c.zaloUserId || c.threadId || c._id,
                                                                    displayName: c.displayName || c.name || 'Unknown',
                                                                    avatar: c.avatar || '',
                                                                }));
                                                                setForwardContacts(contactItems);
                                                            } catch { setForwardFriends([]); setForwardContacts([]); }
                                                            finally { setForwardFriendsLoading(false); }
                                                        }}
                                                        style={{
                                                            height: 30, padding: '0 12px', borderRadius: 8,
                                                            background: '#6366f1', color: '#fff', border: 'none',
                                                            fontSize: 12, fontWeight: 500, cursor: 'pointer',
                                                            display: 'flex', alignItems: 'center', gap: 4,
                                                        }}
                                                    >
                                                        <Send size={12} /> Gửi
                                                    </button>
                                                    <button
                                                        onClick={async () => {
                                                            const selectedTexts = messages
                                                                .filter(m => selectedMsgIds.has(m._id))
                                                                .map(m => {
                                                                    const time = new Date(m.createdAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
                                                                    const name = m.sender?.name || (m.sender?.type === 'agent' ? 'Agent' : 'Khách');
                                                                    return `[${time}] ${name}: ${m.content || '[Đính kèm]'}`;
                                                                })
                                                                .join('\n');
                                                            try {
                                                                await navigator.clipboard.writeText(selectedTexts);
                                                                message.success(`Đã sao chép ${selectedMsgIds.size} tin nhắn`);
                                                            } catch {
                                                                message.error('Không thể sao chép');
                                                            }
                                                        }}
                                                        style={{
                                                            height: 30, padding: '0 10px', borderRadius: 8,
                                                            background: '#fff', color: '#6366f1', border: '1px solid #c7d2fe',
                                                            fontSize: 12, fontWeight: 500, cursor: 'pointer',
                                                            display: 'flex', alignItems: 'center', gap: 4,
                                                        }}
                                                    >
                                                        Sao chép
                                                    </button>
                                                    {messages.some(m => selectedMsgIds.has(m._id) && m.sender?.type === 'agent' && m.sender?.id === me?.user?.id && !m.isDeleted) && (
                                                        <button
                                                            onClick={() => {
                                                                const recallableIds = messages
                                                                    .filter(m => selectedMsgIds.has(m._id) && m.sender?.type === 'agent' && m.sender?.id === me?.user?.id && !m.isDeleted)
                                                                    .map(m => m._id);
                                                                if (recallableIds.length === 0) { message.warning('Không có tin nhắn nào có thể thu hồi'); return; }
                                                                Modal.confirm({
                                                                    title: `Thu hồi ${recallableIds.length} tin nhắn?`,
                                                                    content: `Bạn sẽ thu hồi ${recallableIds.length} tin nhắn đã gửi. Hành động này không thể hoàn tác.`,
                                                                    okText: 'Thu hồi',
                                                                    okType: 'danger',
                                                                    cancelText: 'Hủy',
                                                                    onOk: async () => {
                                                                        let success = 0;
                                                                        for (const id of recallableIds) {
                                                                            try { await handleRecall(id); success++; } catch { /* skip */ }
                                                                        }
                                                                        message.success(`Đã thu hồi ${success}/${recallableIds.length} tin nhắn`);
                                                                        setForwardMode(false);
                                                                        setSelectedMsgIds(new Set());
                                                                    },
                                                                });
                                                            }}
                                                            style={{
                                                                height: 30, padding: '0 10px', borderRadius: 8,
                                                                background: '#fff', color: '#ef4444', border: '1px solid #fca5a5',
                                                                fontSize: 12, fontWeight: 500, cursor: 'pointer',
                                                            }}
                                                        >
                                                            Thu hồi
                                                        </button>
                                                    )}
                                                </>
                                            )}
                                            <button
                                                onClick={() => { setForwardMode(false); setSelectedMsgIds(new Set()); }}
                                                style={{
                                                    height: 30, width: 30, borderRadius: 8,
                                                    background: '#f3f4f6', border: 'none', cursor: 'pointer',
                                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                }}
                                            >
                                                <XIcon size={14} color="#6b7280" />
                                            </button>
                                        </div>
                                    )}
                                    {/* Action buttons (Zalo PC style) */}
                                    {!forwardMode && (
                                        <>
                                            <Tooltip title="Thêm bạn vào trò chuyện">
                                                <button
                                                    type="button"
                                                    onClick={() => message.info('Thêm thành viên vào cuộc trò chuyện')}
                                                    style={{
                                                        width: 32, height: 32, borderRadius: 6, border: 'none',
                                                        background: 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                        cursor: 'pointer', color: '#475569', transition: 'background 0.15s',
                                                    }}
                                                    onMouseEnter={e => e.currentTarget.style.background = '#f1f5f9'}
                                                    onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                                                >
                                                    <UserPlus size={18} />
                                                </button>
                                            </Tooltip>
                                            <Tooltip title="Tìm kiếm tin nhắn">
                                                <button
                                                    type="button"
                                                    onClick={() => setShowMobileSearchBar(prev => !prev)}
                                                    style={{
                                                        width: 32, height: 32, borderRadius: 6, border: 'none',
                                                        background: showMobileSearchBar ? '#e5efff' : 'transparent',
                                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                        cursor: 'pointer', color: showMobileSearchBar ? '#0068ff' : '#475569',
                                                        transition: 'background 0.15s',
                                                    }}
                                                    onMouseEnter={e => { if (!showMobileSearchBar) e.currentTarget.style.background = '#f1f5f9'; }}
                                                    onMouseLeave={e => { if (!showMobileSearchBar) e.currentTarget.style.background = 'transparent'; }}
                                                >
                                                    <Search size={18} />
                                                </button>
                                            </Tooltip>
                                            <Tooltip title="Cuộc gọi thoại">
                                                <button
                                                    type="button"
                                                    onClick={() => message.info('Tính năng cuộc gọi thoại')}
                                                    style={{
                                                        width: 32, height: 32, borderRadius: 6, border: 'none',
                                                        background: 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                        cursor: 'pointer', color: '#475569', transition: 'background 0.15s',
                                                    }}
                                                    onMouseEnter={e => e.currentTarget.style.background = '#f1f5f9'}
                                                    onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                                                >
                                                    <Phone size={18} />
                                                </button>
                                            </Tooltip>
                                            <Tooltip title="Cuộc gọi video">
                                                <button
                                                    type="button"
                                                    onClick={() => message.info('Tính năng cuộc gọi video')}
                                                    style={{
                                                        width: 32, height: 32, borderRadius: 6, border: 'none',
                                                        background: 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                        cursor: 'pointer', color: '#475569', transition: 'background 0.15s',
                                                    }}
                                                    onMouseEnter={e => e.currentTarget.style.background = '#f1f5f9'}
                                                    onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                                                >
                                                    <Video size={18} />
                                                </button>
                                            </Tooltip>
                                            <Tooltip title={showRightSidebar ? "Đóng thông tin hội thoại" : "Mở thông tin hội thoại"}>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        if (typeof window !== 'undefined' && window.innerWidth <= 900) {
                                                            setShowMobileProfileDrawer(true);
                                                        } else {
                                                            setShowRightSidebar(prev => !prev);
                                                        }
                                                    }}
                                                    style={{
                                                        width: 32, height: 32, borderRadius: 6, border: 'none',
                                                        background: showRightSidebar ? '#e5efff' : 'transparent',
                                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                        cursor: 'pointer', color: showRightSidebar ? '#0068ff' : '#475569',
                                                        transition: 'background 0.15s',
                                                    }}
                                                    onMouseEnter={e => { if (!showRightSidebar) e.currentTarget.style.background = '#f1f5f9'; }}
                                                    onMouseLeave={e => { if (!showRightSidebar) e.currentTarget.style.background = 'transparent'; }}
                                                >
                                                    <PanelRight size={18} />
                                                </button>
                                            </Tooltip>
                                        </>
                                    )}
                                    {/* Status pill with quick status change Dropdown */}
                                    {!forwardMode && (
                                        <Dropdown
                                            trigger={['click']}
                                            menu={{
                                                items: [
                                                    { key: 'open', label: '🟢 Đang mở', onClick: () => handleReopen(selectedConv._id) },
                                                    { key: 'pending', label: '🟡 Chờ xử lý', onClick: () => handleSetPending(selectedConv._id) },
                                                    { key: 'closed', label: '⚪ Đã đóng', onClick: () => handleClose(selectedConv._id) },
                                                ]
                                            }}
                                        >
                                            <button
                                                type="button"
                                                style={{
                                                    fontSize: 11, fontWeight: 700, padding: '4px 8px', borderRadius: 12, cursor: 'pointer',
                                                    background: selectedConv.status === 'open' ? '#ecfdf5' : selectedConv.status === 'pending' ? '#fffbeb' : '#f1f5f9',
                                                    color: selectedConv.status === 'open' ? '#059669' : selectedConv.status === 'pending' ? '#d97706' : '#64748b',
                                                    border: `1px solid ${selectedConv.status === 'open' ? '#a7f3d0' : selectedConv.status === 'pending' ? '#fde68a' : '#e2e8f0'}`,
                                                    display: 'inline-flex', alignItems: 'center', gap: 4, height: 28,
                                                }}
                                            >
                                                <span style={{
                                                    width: 6, height: 6, borderRadius: '50%',
                                                    background: selectedConv.status === 'open' ? '#10b981' : selectedConv.status === 'pending' ? '#f59e0b' : '#94a3b8'
                                                }} />
                                                <span>{selectedConv.status === 'open' ? 'Mở' : selectedConv.status === 'pending' ? 'Chờ' : 'Đóng'}</span>
                                                <ChevronDown size={11} />
                                            </button>
                                        </Dropdown>
                                    )}
                                    {/* Overflow menu */}
                                    {!forwardMode && !isMemberOnly && (
                                        <Dropdown
                                            trigger={['click']}
                                            placement="bottomRight"
                                            menu={{
                                                items: [
                                                    {
                                                        key: 'crm-profile',
                                                        label: '👤 Xem hồ sơ CRM khách hàng',
                                                        onClick: () => {
                                                            if (typeof window !== 'undefined' && window.innerWidth <= 900) {
                                                                setShowMobileProfileDrawer(true);
                                                            } else {
                                                                setProfileModalConv(selectedConv);
                                                            }
                                                        }
                                                    },
                                                    { type: 'divider' as const },
                                                    ...(getAssignedId(selectedConv) === me?.user?.id ? [{
                                                        key: 'unassign',
                                                        label: 'Bỏ nhận cuộc hội thoại',
                                                        onClick: () => handleUnassign(selectedConv._id),
                                                    }] : !getAssignedId(selectedConv) ? [{
                                                        key: 'assign',
                                                        label: 'Nhận cuộc hội thoại',
                                                        onClick: () => handleAssign(selectedConv._id),
                                                    }] : [{
                                                        key: 'unassign-other',
                                                        label: 'Trả về hàng đợi',
                                                        onClick: () => handleUnassign(selectedConv._id),
                                                    }]),
                                                    {
                                                        key: 'transfer',
                                                        label: 'Chuyển cho agent khác',
                                                        children: workspaceMembers
                                                            .filter(m => m._id !== getAssignedId(selectedConv))
                                                            .map(m => ({
                                                                key: `transfer-${m._id}`,
                                                                label: m.name,
                                                                onClick: () => handleAssignToAgent(selectedConv._id, m._id, m.name),
                                                            })),
                                                    },
                                                    { type: 'divider' as const },
                                                    {
                                                        key: 'forward',
                                                        label: 'Chuyển tiếp tin nhắn',
                                                        onClick: () => { setForwardMode(true); setSelectedMsgIds(new Set()); },
                                                    },
                                                    { type: 'divider' as const },
                                                    ...(selectedConv.status === 'open' ? [
                                                        { key: 'pending', label: 'Đánh dấu chờ xử lý', onClick: () => handleSetPending(selectedConv._id) },
                                                        { key: 'close', label: 'Đóng cuộc hội thoại', danger: true, onClick: () => handleClose(selectedConv._id) },
                                                    ] : selectedConv.status === 'pending' ? [
                                                        { key: 'reopen', label: 'Mở lại cuộc hội thoại', onClick: () => handleReopen(selectedConv._id) },
                                                        { key: 'close', label: 'Đóng cuộc hội thoại', danger: true, onClick: () => handleClose(selectedConv._id) },
                                                    ] : [
                                                        { key: 'reopen', label: 'Mở lại cuộc hội thoại', onClick: () => handleReopen(selectedConv._id) },
                                                    ]),
                                                    { type: 'divider' as const },
                                                    ...(selectedConv.status !== 'closed' ? [{
                                                        key: 'priority',
                                                        label: 'Độ ưu tiên',
                                                        children: [
                                                            { key: 'p-urgent', label: '🔴 Khẩn cấp', onClick: () => handleSetPriority(selectedConv._id, 'urgent') },
                                                            { key: 'p-high', label: '🟠 Cao', onClick: () => handleSetPriority(selectedConv._id, 'high') },
                                                            { key: 'p-normal', label: '🟢 Bình thường', onClick: () => handleSetPriority(selectedConv._id, 'normal') },
                                                            { key: 'p-low', label: '⚪ Thấp', onClick: () => handleSetPriority(selectedConv._id, 'low') },
                                                        ],
                                                    }] : []),
                                                ],
                                            }}
                                        >
                                            <button
                                                style={{
                                                    width: 34, height: 34, borderRadius: 10,
                                                    border: '1px solid #e5e7eb', background: '#fff',
                                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                    cursor: 'pointer', transition: 'all 0.15s',
                                                }}
                                                onMouseEnter={e => { e.currentTarget.style.background = '#f9fafb'; e.currentTarget.style.borderColor = '#d1d5db'; }}
                                                onMouseLeave={e => { e.currentTarget.style.background = '#fff'; e.currentTarget.style.borderColor = '#e5e7eb'; }}
                                            >
                                                <MoreHorizontal size={16} color="#6b7280" />
                                            </button>
                                        </Dropdown>
                                    )}
                                </div>
                            </div>

                            <div className="inbox-ai-copilot-bar" style={{
                                ...styles.aiCopilotBar,
                                borderColor: !aiRuntimeMeta.enabled ? '#e2e8f0' : isConversationAiPaused ? '#fed7aa' : '#bbf7d0',
                                background: !aiRuntimeMeta.enabled
                                    ? '#f8fafc'
                                    : isConversationAiPaused
                                        ? 'linear-gradient(135deg, #fffbeb 0%, #fff7ed 55%, #fff 100%)'
                                        : 'linear-gradient(135deg, #f0fdf4 0%, #eff6ff 55%, #f8fafc 100%)',
                            }}>
                                <div className="inbox-ai-copilot-lead" style={styles.aiCopilotLead}>
                                    <div style={{
                                        ...styles.aiCopilotIcon,
                                        background: !aiRuntimeMeta.enabled
                                            ? '#e5e7eb'
                                            : isConversationAiPaused
                                                ? 'linear-gradient(135deg, #f59e0b 0%, #f97316 100%)'
                                                : 'linear-gradient(135deg, #22c55e 0%, #6366f1 100%)',
                                        color: aiRuntimeMeta.enabled ? '#fff' : '#64748b',
                                    }}>
                                        <Zap size={15} />
                                    </div>
                                    <div style={{ minWidth: 0 }}>
                                        <div className="inbox-ai-copilot-title" style={styles.aiCopilotTitle}>
                                            Nemark AI Copilot
                                            <span style={{
                                                ...styles.aiCopilotStatus,
                                                background: !aiRuntimeMeta.enabled ? '#f1f5f9' : isConversationAiPaused ? '#fff7ed' : '#ecfdf5',
                                                color: !aiRuntimeMeta.enabled ? '#64748b' : isConversationAiPaused ? '#c2410c' : '#059669',
                                            }}>
                                                {!aiRuntimeMeta.enabled
                                                    ? 'Chưa bật'
                                                    : isConversationAiPaused
                                                        ? 'Agent tiếp quản'
                                                        : isAiComposing
                                                            ? 'Đang soạn phản hồi'
                                                            : 'AI tự động đang bật'}
                                            </span>
                                        </div>
                                        <div className="inbox-ai-copilot-text" style={styles.aiCopilotText}>
                                            {!aiRuntimeMeta.enabled
                                                ? 'Bật AI tại Trung tâm AI để sử dụng auto-reply.'
                                                : isConversationAssigned
                                                    ? `AI đang dừng vì hội thoại được phân công cho ${selectedConversationAssigneeName || 'agent'}. Trả về AI sẽ bỏ phân công.`
                                                    : isConversationAiPaused
                                                        ? `AI không tự trả lời khách này${selectedConversationMetadata.lastHumanAgentName ? ` sau khi ${selectedConversationMetadata.lastHumanAgentName} tiếp quản` : ''}.`
                                                        : isAiComposing
                                                            ? `${aiTyping?.senderName || 'Trợ lý'} · ${aiTyping?.label || 'Đang soạn…'} · sẽ gửi sau nhịp phản hồi tự nhiên.`
                                                            : `${aiRuntimeMeta.model || 'gpt-5'} · trả lời theo kho tri thức; agent nhắn thủ công sẽ tự tạm dừng AI.`}
                                        </div>
                                    </div>
                                </div>
                                <div className="inbox-ai-copilot-actions" style={styles.aiCopilotActions}>
                                    <span className="inbox-ai-copilot-chip" style={styles.aiCopilotChip}><BookOpen size={12} /> RAG</span>
                                    <span className="inbox-ai-copilot-chip" style={styles.aiCopilotChip}><MessageSquare size={12} /> Kịch bản</span>
                                    <button
                                        onClick={handleToggleConversationAI}
                                        disabled={!aiRuntimeMeta.enabled}
                                        title={!aiRuntimeMeta.enabled ? 'Hãy bật AI trong Trung tâm AI trước' : undefined}
                                        style={{
                                            ...styles.aiCopilotButton,
                                            borderColor: isConversationAiPaused ? '#bbf7d0' : '#fed7aa',
                                            color: isConversationAiPaused ? '#047857' : '#b45309',
                                            opacity: aiRuntimeMeta.enabled ? 1 : 0.55,
                                            cursor: aiRuntimeMeta.enabled ? 'pointer' : 'not-allowed',
                                        }}
                                    >
                                        {isConversationAiPaused ? <Zap size={13} /> : <UserCheck size={13} />}
                                        {isConversationAssigned ? 'Trả về AI' : isConversationAiPaused ? 'Bật lại AI' : 'Agent tiếp quản'}
                                    </button>
                                    <button
                                        className="inbox-ai-config-button"
                                        onClick={() => router.push(`/workspace/${workspaceId}/chatbot`)}
                                        style={styles.aiCopilotButton}
                                    >
                                        <Settings size={13} /> Cấu hình AI
                                    </button>
                                </div>
                            </div>

                            {/* Messages */}
                            <div ref={messagesContainerRef} onScroll={handleMessagesScroll} style={styles.messagesArea} className="inbox-messages-area">
                                <div style={{ maxWidth: 940, margin: '0 auto', width: '100%' }}>
                                {loadingMsgs ? (
                                    <div style={{ padding: '20px 14px', display: 'flex', flexDirection: 'column', gap: 14 }}>
                                        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8 }}>
                                            <div style={{ width: 32, height: 32, borderRadius: 12, background: '#e2e8f0', flexShrink: 0 }} className="msg-skeleton-pulse" />
                                            <div style={{ width: '62%', height: 42, borderRadius: '18px 18px 18px 4px', background: '#f1f5f9' }} className="msg-skeleton-pulse" />
                                        </div>
                                        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'flex-end', gap: 8 }}>
                                            <div style={{ width: '52%', height: 36, borderRadius: '18px 18px 4px 18px', background: 'rgba(99, 102, 241, 0.12)' }} className="msg-skeleton-pulse" />
                                        </div>
                                        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8 }}>
                                            <div style={{ width: 32, height: 32, borderRadius: 12, background: '#e2e8f0', flexShrink: 0 }} className="msg-skeleton-pulse" />
                                            <div style={{ width: '70%', height: 52, borderRadius: '18px 18px 18px 4px', background: '#f1f5f9' }} className="msg-skeleton-pulse" />
                                        </div>
                                        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'flex-end', gap: 8 }}>
                                            <div style={{ width: '45%', height: 38, borderRadius: '18px 18px 4px 18px', background: 'rgba(99, 102, 241, 0.12)' }} className="msg-skeleton-pulse" />
                                        </div>
                                    </div>
                                ) : messages.length === 0 ? (
                                    <Empty description="Chưa có tin nhắn" style={{ marginTop: 80 }} />
                                ) : (
                                    <>
                                        {hasMoreMsgs && (
                                            <div style={{ textAlign: 'center', margin: '16px 0' }}>
                                                <Button size="small" onClick={loadOlderMessages} loading={loadingOlder} shape="round">
                                                    Tải tin nhắn cũ hơn
                                                </Button>
                                            </div>
                                        )}
                                        {messages.map((msg, msgIdx) => {
                                            const isAgent = msg.sender?.type === 'agent';
                                            const isSystem = msg.sender?.type === 'system' || !msg.sender;
                                            const isNote = msg.isInternal === true;

                                            // Date separator header
                                            let showDateHeader = false;
                                            let dateLabel = '';
                                            const msgDate = new Date(msg.createdAt);
                                            const msgDay = msgDate.toDateString();
                                            if (msgIdx === 0) {
                                                showDateHeader = true;
                                            } else {
                                                const prevDate = new Date(messages[msgIdx - 1].createdAt);
                                                if (prevDate.toDateString() !== msgDay) showDateHeader = true;
                                            }
                                            if (showDateHeader) {
                                                const now = new Date();
                                                const yesterday = new Date(); yesterday.setDate(now.getDate() - 1);
                                                if (msgDay === now.toDateString()) dateLabel = 'Hôm nay';
                                                else if (msgDay === yesterday.toDateString()) dateLabel = 'Hôm qua';
                                                else dateLabel = msgDate.toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' });
                                            }

                                            if (isSystem) {
                                                return (
                                                    <Fragment key={msg._id}>
                                                        {showDateHeader && (
                                                            <div style={{ display: 'flex', justifyContent: 'center', margin: '14px 0 10px', userSelect: 'none' }}>
                                                                <span style={{ fontSize: 12, color: '#fff', fontWeight: 500, background: '#bcc5cf', padding: '2px 12px', borderRadius: 12 }}>{dateLabel}</span>
                                                            </div>
                                                        )}
                                                        <div id={`msg-${msg._id}`} style={styles.systemMsg}>
                                                            {decodeHTMLEntities(msg.content)}
                                                        </div>
                                                    </Fragment>
                                                );
                                            }

                                            // Internal note — distinct yellow style
                                            if (isNote) {
                                                const dateHeaderNode = showDateHeader ? (
                                                    <div style={{ display: 'flex', justifyContent: 'center', margin: '14px 0 10px', userSelect: 'none' }}>
                                                        <span style={{ fontSize: 12, color: '#fff', fontWeight: 500, background: '#bcc5cf', padding: '2px 12px', borderRadius: 12 }}>{dateLabel}</span>
                                                    </div>
                                                ) : null;
                                                return (
                                                    <Fragment key={msg._id}>
                                                        {dateHeaderNode}
                                                        <div id={`msg-${msg._id}`} style={{ display: 'flex', justifyContent: 'center', margin: '6px 0' }}>
                                                            <div style={{
                                                                background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 10,
                                                                padding: '8px 14px', maxWidth: '75%', fontSize: 13,
                                                            }}>
                                                                <div style={{ fontSize: 10, color: '#b45309', fontWeight: 600, marginBottom: 3, display: 'flex', alignItems: 'center', gap: 4 }}>
                                                                    📝 Ghi chú nội bộ · {msg.sender?.name || 'Agent'}
                                                                </div>
                                                                <div style={{ color: '#78350f' }}>{decodeHTMLEntities(msg.content)}</div>
                                                                <div style={{ fontSize: 10, color: '#d97706', marginTop: 3 }}>
                                                                    {new Date(msg.createdAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </Fragment>
                                                );
                                            }
                                            const dateHeaderElement = showDateHeader ? (
                                                <div style={{ display: 'flex', justifyContent: 'center', margin: '14px 0 10px', userSelect: 'none' }}>
                                                    <span style={{ fontSize: 12, color: '#fff', fontWeight: 500, background: '#bcc5cf', padding: '2px 12px', borderRadius: 12 }}>{dateLabel}</span>
                                                </div>
                                            ) : null;

                                            return (
                                                <Fragment key={msg._id}>
                                                {dateHeaderElement}
                                                <Dropdown
                                                    trigger={['contextMenu']}
                                                    menu={{
                                                        items: [
                                                            {
                                                                key: 'quick-forward',
                                                                icon: <Forward size={14} />,
                                                                label: 'Chuyển tiếp nhanh',
                                                                onClick: async () => {
                                                                    setSelectedMsgIds(new Set([msg._id]));
                                                                    setForwardFriendsLoading(true);
                                                                    setShowForwardModal(true);
                                                                    setSelectedRecipients(new Set());
                                                                    setForwardSearch('');
                                                                    setForwardTab('friends');
                                                                    try {
                                                                        const [friendsRes, contactsRes] = await Promise.all([
                                                                            httpClient.get(`/workspaces/${workspaceId}/zalo/friends`, { params: { limit: 500 } }),
                                                                            httpClient.get(`/workspaces/${workspaceId}/zalo/contacts`, { params: { limit: 5000 } }),
                                                                        ]);
                                                                        setForwardFriends(friendsRes.data?.data?.items || []);
                                                                        const contactItems = (contactsRes.data?.data?.items || contactsRes.data?.data || []).map((c: any) => ({
                                                                            threadId: c.zaloUserId || c.threadId || c._id,
                                                                            displayName: c.displayName || c.name || 'Unknown',
                                                                            avatar: c.avatar || '',
                                                                        }));
                                                                        setForwardContacts(contactItems);
                                                                    } catch { setForwardFriends([]); setForwardContacts([]); }
                                                                    finally { setForwardFriendsLoading(false); }
                                                                },
                                                            },
                                                            {
                                                                key: 'copy',
                                                                icon: <Copy size={14} />,
                                                                label: 'Copy nội dung',
                                                                onClick: () => {
                                                                    if (msg.content) {
                                                                        navigator.clipboard.writeText(msg.content);
                                                                        message.success('Đã copy nội dung');
                                                                    }
                                                                },
                                                            },
                                                            {
                                                                key: 'reply',
                                                                icon: <Reply size={14} />,
                                                                label: 'Trả lời',
                                                                onClick: () => {
                                                                    setReplyingTo(msg);
                                                                    setTimeout(() => document.getElementById('chat-input')?.focus(), 100);
                                                                },
                                                            },
                                                            ...(isAgent && msg.sender?.id === me?.user?.id && !msg.isDeleted && !(msg._id || '').startsWith('tmp_') ? [
                                                                { type: 'divider' as const },
                                                                {
                                                                    key: 'edit',
                                                                    icon: <Edit2 size={14} />,
                                                                    label: 'Sửa tin nhắn',
                                                                    onClick: () => {
                                                                        setEditingMessageId(msg._id);
                                                                        setEditingContent(msg.content);
                                                                    },
                                                                },
                                                                {
                                                                    key: 'recall',
                                                                    icon: <Trash2 size={14} />,
                                                                    label: 'Thu hồi',
                                                                    danger: true,
                                                                    onClick: () => handleRecall(msg._id),
                                                                },
                                                            ] : []),
                                                        ],
                                                    }}
                                                >
                                                <div
                                                    id={`msg-${msg._id}`}
                                                    className="msg-row"
                                                    style={{
                                                        ...styles.msgRow,
                                                        justifyContent: isAgent ? 'flex-end' : 'flex-start',
                                                        position: 'relative',
                                                        gap: !isAgent ? 8 : 0,
                                                    }}
                                                    onMouseEnter={() => !forwardMode && setHoveredMsgId(msg._id)}
                                                    onMouseLeave={() => setHoveredMsgId(null)}
                                                >
                                                    {forwardMode && (
                                                        <div style={{
                                                            position: 'absolute', left: 4, top: '50%', transform: 'translateY(-50%)',
                                                            zIndex: 2,
                                                        }}>
                                                            <Checkbox
                                                                checked={selectedMsgIds.has(msg._id)}
                                                                onChange={(e) => {
                                                                    setSelectedMsgIds(prev => {
                                                                        const next = new Set(prev);
                                                                        if (e.target.checked) next.add(msg._id);
                                                                        else next.delete(msg._id);
                                                                        return next;
                                                                    });
                                                                }}
                                                            />
                                                        </div>
                                                    )}
                                                    {/* Visitor Avatar */}
                                                    {!isAgent && (() => {
                                                        const prevMsg = msgIdx > 0 ? messages[msgIdx - 1] : null;
                                                        const isConsecutive = prevMsg && prevMsg.sender?.type === 'visitor' && prevMsg.sender?.name === msg.sender?.name;
                                                        const avatar = selectedConv?.visitorInfo?.avatar;
                                                        const senderName = msg.sender?.name || visitorName(selectedConv!);
                                                        if (!isConsecutive) {
                                                            return avatar ? (
                                                                <img src={avatar} alt="" style={{ width: 30, height: 30, borderRadius: 10, objectFit: 'cover' as const, flexShrink: 0, marginTop: 2 }} onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                                                            ) : (
                                                                <div style={{ width: 30, height: 30, borderRadius: 10, background: `hsl(${(senderName.charCodeAt(0) * 37) % 360}, 55%, 55%)`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: 600, fontSize: 12, flexShrink: 0, marginTop: 2 }}>
                                                                    {senderName.charAt(0).toUpperCase()}
                                                                </div>
                                                            );
                                                        }
                                                        return <div style={{ width: 30, flexShrink: 0 }} />;
                                                    })()}
                                                    <div style={{ display: 'flex', flexDirection: 'column', maxWidth: '75%', alignItems: isAgent ? 'flex-end' : 'flex-start' }}>
                                                    {/* Group chat: show sender name above bubble when sender changes */}
                                                    {!isAgent && msg.sender?.name && (() => {
                                                        const convTitle = visitorName(selectedConv!);
                                                        const isZaloGroup = selectedConv?.metadata?.threadType === 'group' || selectedConv?.visitorId?.includes('g_') || (selectedConv?.channel === 'zalo' && Boolean(msg.sender?.name && msg.sender.name !== convTitle));
                                                        const visitorNames = new Set(messages.filter(m => m.sender?.type === 'visitor' && m.sender?.name).map(m => m.sender!.name));
                                                        const isGroupChat = isZaloGroup || visitorNames.size > 1;
                                                        if (!isGroupChat) return null;
                                                        // Show name when this message starts a new sender block
                                                        const prevMsg = msgIdx > 0 ? messages[msgIdx - 1] : null;
                                                        const isFirstInBlock = !prevMsg || prevMsg.sender?.type !== 'visitor' || prevMsg.sender?.name !== msg.sender?.name;
                                                        if (!isFirstInBlock) return null;
                                                        const nameHash = (msg.sender?.name || '').split('').reduce((a: number, c: string) => a + c.charCodeAt(0), 0);
                                                        const hue = nameHash % 360;
                                                        return (
                                                            <div style={{
                                                                fontSize: 12, fontWeight: 600,
                                                                color: `hsl(${hue}, 65%, 45%)`,
                                                                marginBottom: 2, marginLeft: 4,
                                                                maxWidth: 240, overflow: 'hidden',
                                                                textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                                                            }}>
                                                                {msg.sender?.name}
                                                            </div>
                                                        );
                                                    })()}
                                                    <div
                                                        style={{
                                                            ...styles.msgBubble,
                                                            ...(isAgent ? styles.msgAgent : styles.msgVisitor),
                                                            ...((msg._id || '').startsWith('tmp_') ? { opacity: 0.6 } : {}),
                                                            ...(!msg.content && msg.attachments?.length ? {
                                                                background: 'transparent',
                                                                boxShadow: 'none',
                                                                border: 'none',
                                                                padding: '4px 0',
                                                            } : {}),
                                                            ...(msg.stickerUrl ? {
                                                                background: 'transparent',
                                                                boxShadow: 'none',
                                                                border: 'none',
                                                                padding: '4px 0',
                                                            } : {}),
                                                        }}
                                                    >
                                                        {/* Reply Block */}
                                                        {msg.replyTo && (
                                                            <div style={{
                                                                background: isAgent ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.05)',
                                                                borderLeft: `3px solid ${isAgent ? '#fff' : '#8b5cf6'}`,
                                                                padding: '6px 10px',
                                                                borderRadius: 4,
                                                                marginBottom: 8,
                                                                fontSize: 12,
                                                                cursor: 'pointer'
                                                            }} onClick={() => {
                                                                const el = document.getElementById(`msg-${msg.replyTo?.messageId}`);
                                                                if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                                            }}>
                                                                <div style={{ fontWeight: 600, color: isAgent ? '#fff' : '#8b5cf6', marginBottom: 2 }}>{msg.replyTo.senderName}</div>
                                                                <div style={{ opacity: 0.9, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{decodeHTMLEntities(msg.replyTo.content)}</div>
                                                            </div>
                                                        )}
                                                        {/* Attachments — skip ALL when stickerUrl is set (sticker rendered separately) */}
                                                        {msg.attachments?.filter(att => !msg.stickerUrl).map((att, i) => {
                                                            const src = att.url || att.data;
                                                            return (
                                                                <div key={i} style={{ marginBottom: msg.content ? 6 : 0, display: 'inline-block' }}>
                                                                    {att.mimeType?.startsWith('image/') || isImageUrl(src || '') ? (
                                                                        <img
                                                                            src={src}
                                                                            alt={att.filename || 'Image'}
                                                                            style={{
                                                                                ...styles.msgImage,
                                                                                display: 'block',
                                                                                maxWidth: 280,
                                                                                maxHeight: 320,
                                                                                objectFit: 'contain',
                                                                                background: '#f8fafc',
                                                                                border: '1px solid #e2e8f0',
                                                                            }}
                                                                            onClick={() => openImagePreview(src || '')}
                                                                            onError={(e) => {
                                                                                const target = e.target as HTMLImageElement;
                                                                                target.style.display = 'none';
                                                                                const link = document.createElement('a');
                                                                                link.href = src || '#';
                                                                                link.target = '_blank';
                                                                                link.textContent = `📎 ${att.filename || 'Tải ảnh'}`;
                                                                                link.style.color = isAgent ? '#e0e7ff' : '#6366f1';
                                                                                link.style.fontSize = '13px';
                                                                                link.style.wordBreak = 'break-all';
                                                                                target.parentElement?.appendChild(link);
                                                                            }}
                                                                        />
                                                                    ) : (
                                                                        <a href={src} download={att.filename} style={{...styles.fileLink, display: 'block', maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'}}>
                                                                            📎 {att.filename}
                                                                        </a>
                                                                    )}
                                                                </div>
                                                            );
                                                        })}
                                                        {/* Text and Actions */}
                                                        {editingMessageId === msg._id ? (
                                                            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 200, marginTop: 4 }}>
                                                                <Input.TextArea
                                                                    autoSize={{ minRows: 1, maxRows: 4 }}
                                                                    value={editingContent}
                                                                    onChange={e => setEditingContent(e.target.value)}
                                                                    style={{ fontSize: 13, borderRadius: 6, color: '#000' }}
                                                                />
                                                                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
                                                                    <Button size="small" onClick={() => {
                                                                        setEditingMessageId(null);
                                                                        setEditingContent('');
                                                                    }}>Hủy</Button>
                                                                    <Button size="small" type="primary" onClick={() => handleSaveEdit(msg._id)}>Lưu</Button>
                                                                </div>
                                                            </div>
                                                        ) : msg.isDeleted ? (
                                                            <div style={{ fontStyle: 'italic', opacity: 0.7, color: isAgent ? '#e5e7eb' : '#6b7280' }}>
                                                                🚫 Tin nhắn đã được thu hồi
                                                            </div>
                                                        ) : (
                                                            <div>
                                                                {(msg.content || msg.stickerUrl) && renderMessageContent(msg.content, isAgent, !!(msg.attachments?.length), msg.stickerUrl)}
                                                                {msg.editedAt && <div style={{ fontSize: 10, opacity: 0.6, marginTop: 2 }}>(Đã chỉnh sửa)</div>}
                                                            </div>
                                                        )}
                                                        {/* Time + Status (Zalo PC style) */}
                                                        <div style={{ ...styles.msgTime, color: isAgent ? '#7589a3' : '#94a3b8', display: 'flex', alignItems: 'center', justifyContent: isAgent ? 'flex-end' : 'flex-start', gap: 4, marginTop: 4 }}>
                                                            <Tooltip title={new Date(msg.createdAt).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' })}>
                                                                <span style={{ cursor: 'default', fontSize: 11 }}>
                                                                    {new Date(msg.createdAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                                                                </span>
                                                            </Tooltip>
                                                            {isAgent && msg.sender?.name && (
                                                                <span style={{ fontSize: 11 }}> · {msg.sender?.name}</span>
                                                            )}
                                                            {isAgent && (
                                                                <span style={{ marginLeft: 2 }}>
                                                                    {msg.status === 'error' ? (
                                                                        <Tooltip title="Chạm để gửi lại">
                                                                            <RotateCw
                                                                                size={12}
                                                                                color="#ff4d4f"
                                                                                style={{ cursor: 'pointer' }}
                                                                                onClick={() => retryMessage(msg)}
                                                                            />
                                                                        </Tooltip>
                                                                    ) : (msg._id || '').startsWith('tmp_') ? (
                                                                        <span style={{ fontSize: 10, color: '#7589a3', background: 'rgba(0,0,0,0.05)', padding: '1px 6px', borderRadius: 10 }}>Đang gửi...</span>
                                                                    ) : msg.status === 'read' ? (
                                                                        <span style={{ fontSize: 10, color: '#0068ff', background: '#e5efff', padding: '1px 6px', borderRadius: 10, fontWeight: 500 }}>✓ Đã xem</span>
                                                                    ) : (
                                                                        <span style={{ fontSize: 10, color: '#7589a3', background: 'rgba(0,0,0,0.06)', padding: '1px 6px', borderRadius: 10, fontWeight: 500 }}>✓ Đã gửi</span>
                                                                    )}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                    {/* Reaction display */}
                                                    {messageReactions[msg._id] && Object.keys(messageReactions[msg._id]).length > 0 && (
                                                        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' as const, marginTop: 2, justifyContent: isAgent ? 'flex-end' : 'flex-start' }}>
                                                            {Object.entries(messageReactions[msg._id]).map(([emoji, users]) => (
                                                                <span
                                                                    key={emoji}
                                                                    onClick={() => handleToggleReaction(msg._id, emoji)}
                                                                    style={{
                                                                        display: 'inline-flex', alignItems: 'center', gap: 3,
                                                                        padding: '2px 7px', borderRadius: 12,
                                                                        background: (users as string[]).includes(me?.user?.id || '') ? '#eef2ff' : '#f3f4f6',
                                                                        border: (users as string[]).includes(me?.user?.id || '') ? '1px solid #c7d2fe' : '1px solid #e5e7eb',
                                                                        fontSize: 13, cursor: 'pointer', transition: 'all 0.15s',
                                                                    }}
                                                                >
                                                                    {emoji} <span style={{ fontSize: 11, color: '#6b7280', fontWeight: 500 }}>{(users as string[]).length}</span>
                                                                </span>
                                                            ))}
                                                        </div>
                                                    )}
                                                    {/* Reaction picker on hover */}
                                                    {hoveredMsgId === msg._id && !msg.isDeleted && !forwardMode && !(msg._id || '').startsWith('tmp_') && (
                                                        <div style={{
                                                            display: 'flex', gap: 2, padding: '3px 6px', borderRadius: 20,
                                                            background: '#fff', boxShadow: '0 2px 12px rgba(0,0,0,0.12)',
                                                            border: '1px solid #e5e7eb', marginTop: 2,
                                                            alignSelf: isAgent ? 'flex-end' : 'flex-start',
                                                        }}>
                                                            {REACTION_EMOJIS.map(emoji => (
                                                                <span
                                                                    key={emoji}
                                                                    onClick={() => handleToggleReaction(msg._id, emoji)}
                                                                    style={{ cursor: 'pointer', fontSize: 17, padding: '2px 4px', borderRadius: 6, transition: 'transform 0.15s, background 0.15s', display: 'inline-flex' }}
                                                                    onMouseEnter={e => { e.currentTarget.style.transform = 'scale(1.35)'; e.currentTarget.style.background = '#f3f4f6'; }}
                                                                    onMouseLeave={e => { e.currentTarget.style.transform = 'scale(1)'; e.currentTarget.style.background = 'transparent'; }}
                                                                >
                                                                    {emoji}
                                                                </span>
                                                            ))}
                                                        </div>
                                                    )}
                                                    </div>{/* end group sender wrapper */}
                                                    {/* Message Actions (Reply) */}
                                                    <div className="msg-actions" style={{
                                                        display: 'flex', alignItems: 'center', opacity: 0, transition: 'opacity 0.2s', padding: '0 8px'
                                                    }}>
                                                        <Tooltip title="Trả lời">
                                                            <Button
                                                                type="text"
                                                                size="small"
                                                                icon={<Reply size={14} />}
                                                                onClick={() => {
                                                                    setReplyingTo(msg);
                                                                    // Focus input
                                                                    setTimeout(() => document.getElementById('chat-input')?.focus(), 100);
                                                                }}
                                                            />
                                                        </Tooltip>
                                                        {isAgent && msg.sender?.id === me?.user?.id && !msg.isDeleted && !(msg._id || '').startsWith('tmp_') && (
                                                            <>
                                                                <Tooltip title="Sửa">
                                                                    <Button
                                                                        type="text"
                                                                        size="small"
                                                                        icon={<Edit2 size={14} />}
                                                                        onClick={() => {
                                                                            setEditingMessageId(msg._id);
                                                                            setEditingContent(msg.content);
                                                                        }}
                                                                    />
                                                                </Tooltip>
                                                                <Tooltip title="Thu hồi">
                                                                    <Button
                                                                        type="text"
                                                                        size="small"
                                                                        danger
                                                                        icon={<Trash2 size={14} />}
                                                                        onClick={() => handleRecall(msg._id)}
                                                                    />
                                                                </Tooltip>
                                                            </>
                                                        )}
                                                    </div>
                                                </div>
                                                </Dropdown>
                                                </Fragment>
                                            );
                                        })}
                                    </>
                                )}
                                {/* Typing indicator */}
                                {typingVisitor && (
                                    <div style={{ ...styles.msgRow, justifyContent: 'flex-start' }}>
                                        <div style={{ ...styles.msgBubble, ...styles.msgVisitor, fontStyle: 'italic', color: '#999' }}>
                                            Đang nhập...
                                        </div>
                                    </div>
                                )}
                                {isAiComposing && (
                                    <div style={{ ...styles.msgRow, justifyContent: 'flex-end' }}>
                                        <div
                                            aria-live="polite"
                                            aria-label={aiTyping?.label || 'Đang soạn phản hồi'}
                                            style={{
                                                ...styles.msgBubble,
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: 8,
                                                border: '1px solid #c7d2fe',
                                                background: '#eef2ff',
                                                color: '#4f46e5',
                                                fontSize: 12,
                                                fontWeight: 700,
                                            }}
                                        >
                                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                                                {[0, 1, 2].map(index => (
                                                    <span
                                                        key={index}
                                                        className="ai-composing-dot"
                                                        style={{ animationDelay: `${index * 0.16}s` }}
                                                    />
                                                ))}
                                            </span>
                                            {aiTyping?.label || 'Đang soạn…'}
                                        </div>
                                    </div>
                                )}
                                <div ref={messagesEndRef} />
                                </div>
                                {/* Floating "New messages" button when scrolled up */}
                                {newMsgCount > 0 && (
                                    <div
                                        onClick={() => scrollToBottom('smooth')}
                                        style={{
                                            position: 'sticky',
                                            bottom: 8,
                                            left: '50%',
                                            transform: 'translateX(-50%)',
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: 6,
                                            padding: '8px 16px',
                                            borderRadius: 20,
                                            background: 'var(--color-primary, #6366f1)',
                                            color: '#fff',
                                            fontSize: 13,
                                            fontWeight: 600,
                                            cursor: 'pointer',
                                            boxShadow: '0 4px 16px rgba(99, 102, 241, 0.35)',
                                            zIndex: 10,
                                            transition: 'all 0.2s ease',
                                            width: 'fit-content',
                                            margin: '0 auto',
                                        }}
                                    >
                                        ↓ {newMsgCount} tin nhắn mới
                                    </div>
                                )}
                            </div>

                            {/* Input area */}
                            {selectedConv.status === 'closed' ? (
                                <div style={{
                                    ...styles.closedBanner,
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: 12,
                                    padding: '12px 16px',
                                    background: '#f8fafc',
                                }}>
                                    <span style={{ fontSize: 13, color: '#64748b' }}>Cuộc hội thoại này đã đóng.</span>
                                    <Button
                                        type="primary"
                                        size="small"
                                        icon={<RotateCcw size={14} />}
                                        onClick={() => handleReopen(selectedConv._id)}
                                        style={{ borderRadius: 8, fontWeight: 600, background: '#6366f1' }}
                                    >
                                        Mở lại để nhắn tin
                                    </Button>
                                </div>
                            ) : isMemberOnly ? (
                                <div style={{ ...styles.closedBanner, background: '#fef3c7', color: '#92400e', borderTop: '1px solid #fde68a' }}>
                                    <Users size={14} style={{ marginRight: 6, flexShrink: 0 }} />
                                    Tài khoản của bạn chỉ có quyền xem cuộc hội thoại (Member).
                                </div>
                            ) : getAssignedId(selectedConv) && getAssignedId(selectedConv) !== me?.user?.id ? (
                                <div style={{
                                    ...styles.closedBanner,
                                    background: '#fef3c7',
                                    color: '#92400e',
                                    borderTop: '1px solid #fde68a',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: 10,
                                    flexWrap: 'wrap',
                                    padding: '10px 14px',
                                }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                        <UserCheck size={14} style={{ flexShrink: 0 }} />
                                        <span>Đang được <strong>{getAssignedName(selectedConv) || 'agent khác'}</strong> phụ trách.</span>
                                    </div>
                                    <Button
                                        size="small"
                                        type="primary"
                                        onClick={() => handleAssign(selectedConv._id)}
                                        style={{ background: '#d97706', borderColor: '#b45309', borderRadius: 8, fontSize: 12, fontWeight: 600 }}
                                    >
                                        Tiếp quản để nhắn tin
                                    </Button>
                                </div>
                            ) : (
                                <div style={{ display: 'flex', flexDirection: 'column', width: '100%', flexShrink: 0 }}>
                                    {/* Quote Preview */}
                                    {replyingTo && (
                                        <div style={{
                                            padding: '8px 16px', background: '#f9fafb', borderLeft: '3px solid #6366f1',
                                            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                                            borderTop: '1px solid #f3f4f6',
                                        }}>
                                            <div style={{ overflow: 'hidden', minWidth: 0 }}>
                                                <div style={{ fontSize: 11, fontWeight: 600, color: '#6366f1', marginBottom: 1 }}>
                                                    Trả lời {replyingTo.sender.name || (replyingTo.sender.type === 'visitor' ? 'Khách' : 'Agent')}
                                                </div>
                                                <div style={{ fontSize: 12, color: '#9ca3af', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                    {replyingTo.content || 'Hình ảnh/File đính kèm'}
                                                </div>
                                            </div>
                                            <button
                                                onClick={() => setReplyingTo(null)}
                                                style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 4, borderRadius: 6, flexShrink: 0 }}
                                            >
                                                <XIcon size={14} color="#9ca3af" />
                                            </button>
                                        </div>
                                    )}
                                    {/* Zalo PC-style input bar */}
                                    <div className="inbox-composer-shell" style={{
                                        background: '#fff',
                                        borderTop: '1px solid #e5e7eb',
                                        flexShrink: 0,
                                        position: 'relative',
                                        display: 'flex',
                                        flexDirection: 'column',
                                    }}>
                                        {/* Knowledge Base Smart Suggest — above input */}
                                        <KnowledgeSuggestPanel
                                            workspaceId={workspaceId as string}
                                            lastCustomerMessage={(() => {
                                                const visitorMsgs = messages.filter(m => m.sender?.type === 'visitor' && !m.isDeleted);
                                                return visitorMsgs.length > 0 ? visitorMsgs[visitorMsgs.length - 1].content : undefined;
                                            })()}
                                            onInsertReply={(text) => { setInputValue(text); chatInputRef.current?.focus(); }}
                                        />
                                        {/* ═══ Sticker Picker Popup ═══ */}
                                        {showStickerPicker && (
                                            <StickerPicker
                                                onSend={(emoji) => {
                                                    setShowStickerPicker(false);
                                                    // Send sticker as text message directly
                                                    if (!selectedConvId || !workspaceId || sending) return;
                                                    setSending(true);
                                                    isAtBottomRef.current = true;
                                                    const tempMsg: Message = {
                                                        _id: 'tmp_' + Date.now(),
                                                        conversationId: selectedConvId,
                                                        sender: { type: 'agent', id: me?.user?.id || '', name: me?.user?.name || 'Agent' },
                                                        content: emoji,
                                                        type: 'text',
                                                        createdAt: new Date().toISOString(),
                                                    };
                                                    setMessages(prev => [...prev, tempMsg]);
                                                    httpClient.post(
                                                        `/conversations/workspace/${workspaceId}/${selectedConvId}/messages`,
                                                        { content: emoji, type: 'text', clientMessageId: crypto.randomUUID() }
                                                    ).then(res => {
                                                        if (res.data?.success) {
                                                            const normalized = normalizeMsg(res.data.data);
                                                            setMessages(prev => prev.map(m => m._id === tempMsg._id ? normalized : m));
                                                        }
                                                    }).catch(() => {
                                                        message.error('Gửi sticker thất bại');
                                                        setMessages(prev => prev.map(m => m._id === tempMsg._id ? { ...m, status: 'error' } : m));
                                                    }).finally(() => setSending(false));
                                                }}
                                                onClose={() => setShowStickerPicker(false)}
                                            />
                                        )}
                                        <input
                                            type="file"
                                            ref={fileInputRef}
                                            onChange={handleFileUpload}
                                            style={{ display: 'none' }}
                                            accept="image/*,.pdf,.doc,.docx,.txt"
                                        />
                                        {isInternalNoteMode && (
                                            <div style={{
                                                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                                                padding: '5px 12px', background: '#fefce8', border: '1px solid #fef08a',
                                                borderRadius: 10, marginBottom: 6, fontSize: 12, color: '#854d0e', fontWeight: 650
                                            }}>
                                                <span>📝 Ghi chú nội bộ (Khách không nhìn thấy)</span>
                                                <button
                                                    type="button"
                                                    onClick={() => setIsInternalNoteMode(false)}
                                                    style={{ border: 'none', background: 'transparent', color: '#b45309', cursor: 'pointer', fontSize: 11, fontWeight: 700 }}
                                                >
                                                    Hủy
                                                </button>
                                            </div>
                                        )}
                                        {/* Zalo PC Upper Toolbar */}
                                        <div style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: 4,
                                            padding: '6px 12px 4px',
                                            borderBottom: '1px solid #f1f5f9',
                                            background: '#fff',
                                        }}>
                                            {/* 1. Sticker Picker */}
                                            <Tooltip title="Gửi Sticker / Biểu cảm">
                                                <button
                                                    type="button"
                                                    onClick={() => setShowStickerPicker(prev => !prev)}
                                                    style={{
                                                        background: showStickerPicker ? '#e5efff' : 'transparent',
                                                        border: 'none', cursor: 'pointer',
                                                        padding: '5px 6px', borderRadius: 6, display: 'flex', alignItems: 'center',
                                                        color: showStickerPicker ? '#0068ff' : '#475569',
                                                        transition: 'all 0.15s',
                                                    }}
                                                    onMouseEnter={e => { if (!showStickerPicker) e.currentTarget.style.background = '#f1f5f9'; }}
                                                    onMouseLeave={e => { if (!showStickerPicker) e.currentTarget.style.background = 'transparent'; }}
                                                >
                                                    <Smile size={19} />
                                                </button>
                                            </Tooltip>

                                            {/* 2. Photo / Image */}
                                            <Tooltip title="Gửi hình ảnh">
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        if (fileInputRef.current) {
                                                            fileInputRef.current.accept = 'image/*';
                                                            fileInputRef.current.click();
                                                        }
                                                    }}
                                                    style={{
                                                        background: 'transparent', border: 'none', cursor: 'pointer',
                                                        padding: '5px 6px', borderRadius: 6, display: 'flex', alignItems: 'center',
                                                        color: '#475569', transition: 'all 0.15s',
                                                    }}
                                                    onMouseEnter={e => e.currentTarget.style.background = '#f1f5f9'}
                                                    onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                                                >
                                                    <ImageIcon size={19} />
                                                </button>
                                            </Tooltip>

                                            {/* 3. Attach File */}
                                            <Tooltip title="Đính kèm tập tin">
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        if (fileInputRef.current) {
                                                            fileInputRef.current.accept = '*/*';
                                                            fileInputRef.current.click();
                                                        }
                                                    }}
                                                    style={{
                                                        background: 'transparent', border: 'none', cursor: 'pointer',
                                                        padding: '5px 6px', borderRadius: 6, display: 'flex', alignItems: 'center',
                                                        color: '#475569', transition: 'all 0.15s',
                                                    }}
                                                    onMouseEnter={e => e.currentTarget.style.background = '#f1f5f9'}
                                                    onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                                                >
                                                    <Paperclip size={19} />
                                                </button>
                                            </Tooltip>

                                            {/* 4. Screenshot / Crop */}
                                            <Tooltip title="Chụp ảnh màn hình (Dán ảnh trực tiếp bằng Ctrl+V)">
                                                <button
                                                    type="button"
                                                    onClick={() => message.info('Dán ảnh trực tiếp vào ô chat bằng phím Ctrl+V')}
                                                    style={{
                                                        background: 'transparent', border: 'none', cursor: 'pointer',
                                                        padding: '5px 6px', borderRadius: 6, display: 'flex', alignItems: 'center',
                                                        color: '#475569', transition: 'all 0.15s',
                                                    }}
                                                    onMouseEnter={e => e.currentTarget.style.background = '#f1f5f9'}
                                                    onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                                                >
                                                    <Crop size={19} />
                                                </button>
                                            </Tooltip>

                                            {/* 5. Gửi Danh thiếp */}
                                            <Tooltip title="Gửi danh thiếp">
                                                <button
                                                    type="button"
                                                    onClick={() => message.info('Tính năng gửi danh thiếp')}
                                                    style={{
                                                        background: 'transparent', border: 'none', cursor: 'pointer',
                                                        padding: '5px 6px', borderRadius: 6, display: 'flex', alignItems: 'center',
                                                        color: '#475569', transition: 'all 0.15s',
                                                    }}
                                                    onMouseEnter={e => e.currentTarget.style.background = '#f1f5f9'}
                                                    onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                                                >
                                                    <UserCheck size={19} />
                                                </button>
                                            </Tooltip>

                                            {/* 6. Định dạng văn bản */}
                                            <Tooltip title="Định dạng văn bản (Shift+Enter để xuống dòng)">
                                                <button
                                                    type="button"
                                                    onClick={() => message.info('Nhấn Shift+Enter để xuống dòng khi nhập')}
                                                    style={{
                                                        background: 'transparent', border: 'none', cursor: 'pointer',
                                                        padding: '5px 6px', borderRadius: 6, display: 'flex', alignItems: 'center',
                                                        color: '#475569', transition: 'all 0.15s',
                                                    }}
                                                    onMouseEnter={e => e.currentTarget.style.background = '#f1f5f9'}
                                                    onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                                                >
                                                    <Type size={19} />
                                                </button>
                                            </Tooltip>

                                            {/* 7. Giao việc / Nhắc hẹn */}
                                            <Tooltip title="Tạo nhắc hẹn / Việc cần làm">
                                                <button
                                                    type="button"
                                                    onClick={() => message.info('Tính năng nhắc hẹn')}
                                                    style={{
                                                        background: 'transparent', border: 'none', cursor: 'pointer',
                                                        padding: '5px 6px', borderRadius: 6, display: 'flex', alignItems: 'center',
                                                        color: '#475569', transition: 'all 0.15s',
                                                    }}
                                                    onMouseEnter={e => e.currentTarget.style.background = '#f1f5f9'}
                                                    onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                                                >
                                                    <CheckSquare size={19} />
                                                </button>
                                            </Tooltip>

                                            {/* 8. Mẫu trả lời nhanh (Macro) */}
                                            <Popover
                                                open={showMacroPopover}
                                                onOpenChange={(open) => {
                                                    if (typeof window !== 'undefined' && window.innerWidth <= 900) {
                                                        setShowMacroPopover(false);
                                                        setShowMobileMacroSheet(true);
                                                        return;
                                                    }
                                                    setShowMacroPopover(open);
                                                    if (!open) setMacroSearchText('');
                                                }}
                                                trigger="click"
                                                placement="topLeft"
                                                content={
                                                    <div style={{ width: 320, maxHeight: 380, display: 'flex', flexDirection: 'column' }}>
                                                        <div style={{ fontWeight: 600, padding: '10px 14px', borderBottom: '1px solid #f0f0f0', fontSize: 13, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                            <span>Macro</span>
                                                            <a
                                                                href={`/workspace/${workspaceId}/settings?tab=templates`}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                style={{ fontSize: 11, color: '#6366f1', fontWeight: 500 }}
                                                            >
                                                                Quản lý
                                                            </a>
                                                        </div>
                                                        <div style={{ padding: '8px 12px', borderBottom: '1px solid #f5f5f5' }}>
                                                            <Input
                                                                size="small"
                                                                placeholder="Tìm macro..."
                                                                prefix={<Search size={14} color="#aaa" />}
                                                                value={macroSearchText}
                                                                onChange={e => setMacroSearchText(e.target.value)}
                                                                allowClear
                                                                style={{ borderRadius: 8 }}
                                                            />
                                                        </div>
                                                        <div style={{ overflowY: 'auto', flex: 1, padding: '4px 0' }}>
                                                            {(() => {
                                                                const q = macroSearchText.toLowerCase().trim();
                                                                const filtered = q
                                                                    ? macros.filter(m => m.title.toLowerCase().includes(q) || m.content.toLowerCase().includes(q) || m.shortcut?.toLowerCase().includes(q) || m.category?.toLowerCase().includes(q))
                                                                    : macros;
                                                                if (filtered.length === 0) return <Empty description={macros.length === 0 ? 'Chưa có macro' : 'Không tìm thấy'} image={Empty.PRESENTED_IMAGE_SIMPLE} style={{ padding: '20px 0' }} />;
                                                                return ['team', 'personal'].map(scope => {
                                                                    const scopeMacros = filtered.filter(m => m.scope === scope);
                                                                    if (scopeMacros.length === 0) return null;
                                                                    return (
                                                                        <div key={scope} style={{ marginBottom: 4 }}>
                                                                            <div style={{ fontSize: 10, fontWeight: 600, color: '#9ca3af', textTransform: 'uppercase', padding: '6px 14px 2px', letterSpacing: 0.5 }}>
                                                                                {scope === 'team' ? 'Team' : 'Cá nhân'}
                                                                            </div>
                                                                            {scopeMacros.map(m => (
                                                                                <Tooltip
                                                                                    key={m._id}
                                                                                    placement="right"
                                                                                    title={
                                                                                        <div style={{ maxWidth: 260, fontSize: 12, whiteSpace: 'pre-wrap' }}>
                                                                                            <div style={{ fontWeight: 600, marginBottom: 4 }}>{m.title}</div>
                                                                                            {m.content}
                                                                                        </div>
                                                                                    }
                                                                                    mouseEnterDelay={0.4}
                                                                                >
                                                                                    <div
                                                                                        onClick={() => {
                                                                                            const visitor = selectedConv?.visitorInfo;
                                                                                            const vName = visitor?.name || visitor?.email || 'Khách';
                                                                                            const agentName = me?.user?.name || 'Agent';
                                                                                            const now = new Date();
                                                                                            const channel = selectedConv?.channel || 'widget';
                                                                                            const filled = m.content
                                                                                                .replace(/\{\{customer_name\}\}/g, vName)
                                                                                                .replace(/\{\{agent_name\}\}/g, agentName)
                                                                                                .replace(/\{\{order_id\}\}/g, '[order_id]')
                                                                                                .replace(/\{\{date\}\}/g, now.toLocaleDateString('vi-VN'))
                                                                                                .replace(/\{\{time\}\}/g, now.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }))
                                                                                                .replace(/\{\{channel\}\}/g, channel);
                                                                                            setInputValue(getInputValue() + filled);
                                                                                            setShowMacroPopover(false);
                                                                                            setMacroSearchText('');
                                                                                            httpClient.post(`/macros/workspace/${workspaceId}/${m._id}/use`).catch(() => {});
                                                                                            chatInputRef.current?.focus();
                                                                                        }}
                                                                                        style={{ padding: '8px 14px', cursor: 'pointer', borderRadius: 6, transition: 'background 0.15s', margin: '0 4px' }}
                                                                                        onMouseEnter={e => (e.currentTarget.style.background = '#f5f3ff')}
                                                                                        onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                                                                                    >
                                                                                        <div style={{ fontWeight: 500, fontSize: 13, display: 'flex', alignItems: 'center', gap: 4 }}>
                                                                                            {m.title}
                                                                                            {m.shortcut && <Tag color="purple" style={{ fontSize: 10, lineHeight: '16px', padding: '0 4px', marginLeft: 4 }}>{m.shortcut}</Tag>}
                                                                                        </div>
                                                                                        <div style={{ fontSize: 12, color: '#9ca3af', marginTop: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                                                            {m.content.slice(0, 80)}{m.content.length > 80 ? '…' : ''}
                                                                                        </div>
                                                                                    </div>
                                                                                </Tooltip>
                                                                            ))}
                                                                        </div>
                                                                    );
                                                                });
                                                            })()}
                                                        </div>
                                                    </div>
                                                }
                                            >
                                                <Tooltip title="Mẫu trả lời nhanh (Macro)">
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            if (typeof window !== 'undefined' && window.innerWidth <= 900) {
                                                                e.stopPropagation();
                                                                setShowMobileMacroSheet(true);
                                                            }
                                                        }}
                                                        style={{
                                                            background: showMacroPopover ? '#e5efff' : 'transparent',
                                                            border: 'none', cursor: 'pointer',
                                                            padding: '5px 6px', borderRadius: 6, display: 'flex', alignItems: 'center',
                                                            color: showMacroPopover ? '#0068ff' : '#475569',
                                                            transition: 'all 0.15s',
                                                        }}
                                                        onMouseEnter={e => { if (!showMacroPopover) e.currentTarget.style.background = '#f1f5f9'; }}
                                                        onMouseLeave={e => { if (!showMacroPopover) e.currentTarget.style.background = 'transparent'; }}
                                                    >
                                                        <Zap size={19} />
                                                    </button>
                                                </Tooltip>
                                            </Popover>

                                            {/* 9. Ghi chú nội bộ */}
                                            <Tooltip title={isInternalNoteMode ? "Đang viết ghi chú nội bộ (Khách không thấy)" : "Chuyển sang Ghi chú nội bộ"}>
                                                <button
                                                    type="button"
                                                    onClick={() => setIsInternalNoteMode(prev => !prev)}
                                                    style={{
                                                        background: isInternalNoteMode ? '#fef08a' : 'transparent',
                                                        border: isInternalNoteMode ? '1px solid #facc15' : 'none',
                                                        borderRadius: 6,
                                                        cursor: 'pointer',
                                                        padding: '5px 6px',
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        color: isInternalNoteMode ? '#b45309' : '#475569',
                                                        transition: 'all 0.15s',
                                                    }}
                                                    onMouseEnter={e => { if (!isInternalNoteMode) e.currentTarget.style.background = '#f1f5f9'; }}
                                                    onMouseLeave={e => { if (!isInternalNoteMode) e.currentTarget.style.background = 'transparent'; }}
                                                >
                                                    <FileText size={19} />
                                                </button>
                                            </Tooltip>

                                            <div style={{ flex: 1 }} />

                                            {/* 10. More menu */}
                                            <Dropdown
                                                trigger={['click']}
                                                menu={{
                                                    items: [
                                                        { key: 'hotkey', label: '⌨️ Phím tắt: Enter để gửi, Shift+Enter xuống dòng' },
                                                        { key: 'macro-help', label: '⚡ Gõ / để chọn nhanh câu trả lời mẫu' },
                                                    ]
                                                }}
                                            >
                                                <button
                                                    type="button"
                                                    style={{
                                                        background: 'transparent', border: 'none', cursor: 'pointer',
                                                        padding: '5px 6px', borderRadius: 6, display: 'flex', alignItems: 'center',
                                                        color: '#64748b', transition: 'all 0.15s',
                                                    }}
                                                    onMouseEnter={e => e.currentTarget.style.background = '#f1f5f9'}
                                                    onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                                                >
                                                    <MoreHorizontal size={19} />
                                                </button>
                                            </Dropdown>
                                        </div>

                                        {/* Zalo PC Flat Textarea + Send / ThumbsUp */}
                                        <div style={{
                                            position: 'relative',
                                            display: 'flex',
                                            alignItems: 'flex-end',
                                            background: isInternalNoteMode ? '#fefce8' : '#fff',
                                            padding: '8px 12px 8px 14px',
                                            minHeight: 52,
                                        }}>
                                            <div style={{ position: 'relative', flex: 1, minWidth: 0 }}>
                                                {/* Macro shortcut suggestions dropdown */}
                                                {showMacroSuggestions && (() => {
                                                    const slashMatch = getInputValue().match(/\/([\w]*)$/);
                                                    const slashQuery = slashMatch ? slashMatch[1].toLowerCase() : '';
                                                    const suggestions = macros.filter(m => m.shortcut && m.shortcut.toLowerCase().startsWith('/' + slashQuery));
                                                    if (suggestions.length === 0) return null;
                                                    return (
                                                        <div style={{
                                                            position: 'absolute', bottom: '100%', left: 0, right: 0,
                                                            background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12,
                                                            boxShadow: '0 -4px 24px rgba(0,0,0,0.08)', zIndex: 100,
                                                            maxHeight: 200, overflowY: 'auto', marginBottom: 6,
                                                        }}>
                                                            <div style={{ padding: '6px 12px', fontSize: 10, color: '#9ca3af', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5, borderBottom: '1px solid #f3f4f6' }}>Macro</div>
                                                            {suggestions.map((m, idx) => (
                                                                <div
                                                                    key={m._id}
                                                                    onClick={() => {
                                                                        const visitor = selectedConv?.visitorInfo;
                                                                        const vName = visitor?.name || visitor?.email || 'Khách';
                                                                        const agentName = me?.user?.name || 'Agent';
                                                                        const now = new Date();
                                                                        const channel = selectedConv?.channel || 'widget';
                                                                        const filled = m.content
                                                                            .replace(/\{\{customer_name\}\}/g, vName)
                                                                            .replace(/\{\{agent_name\}\}/g, agentName)
                                                                            .replace(/\{\{order_id\}\}/g, '[order_id]')
                                                                            .replace(/\{\{date\}\}/g, now.toLocaleDateString('vi-VN'))
                                                                            .replace(/\{\{time\}\}/g, now.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }))
                                                                            .replace(/\{\{channel\}\}/g, channel);
                                                                        const newText = getInputValue().replace(/\/[\w]*$/, filled);
                                                                        setInputValue(newText);
                                                                        setShowMacroSuggestions(false);
                                                                        httpClient.post(`/macros/workspace/${workspaceId}/${m._id}/use`).catch(() => {});
                                                                        chatInputRef.current?.focus();
                                                                    }}
                                                                    style={{
                                                                        padding: '8px 12px', cursor: 'pointer', transition: 'background 0.15s',
                                                                        background: idx === macroSuggestionIndex ? '#f5f3ff' : 'transparent',
                                                                    }}
                                                                    onMouseEnter={e => { e.currentTarget.style.background = '#f5f3ff'; setMacroSuggestionIndex(idx); }}
                                                                    onMouseLeave={e => { if (idx !== macroSuggestionIndex) e.currentTarget.style.background = 'transparent'; }}
                                                                >
                                                                    <div style={{ fontWeight: 500, fontSize: 13, display: 'flex', alignItems: 'center', gap: 4 }}>
                                                                        <Tag color="purple" style={{ fontSize: 10, lineHeight: '16px', padding: '0 4px' }}>{m.shortcut}</Tag>
                                                                        {m.title}
                                                                    </div>
                                                                    <div style={{ fontSize: 12, color: '#9ca3af', marginTop: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                                        {m.content.slice(0, 80)}{m.content.length > 80 ? '…' : ''}
                                                                    </div>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    );
                                                })()}
                                                <textarea
                                                    id="chat-input"
                                                    ref={chatInputRef as any}
                                                    style={{
                                                        width: '100%', border: 'none', outline: 'none',
                                                        background: 'transparent', resize: 'none',
                                                        fontSize: 14, lineHeight: '20px',
                                                        padding: '4px 0', minHeight: 28, maxHeight: 120,
                                                        overflowY: 'auto',
                                                        fontFamily: "var(--font-sans, 'Segoe UI', -apple-system, sans-serif)",
                                                        color: '#081c36',
                                                    }}
                                                    placeholder={isInternalNoteMode ? "Nhập ghi chú nội bộ (khách không nhìn thấy)..." : (selectedConv ? `Nhập @, tin nhắn tới ${visitorName(selectedConv)}` : "Nhập tin nhắn...")}
                                                    rows={1}
                                                    defaultValue=""
                                                    onChange={(e) => {
                                                        const val = e.target.value;
                                                        const hadText = hasInputText;
                                                        const hasText = val.trim().length > 0;
                                                        if (hadText !== hasText) setHasInputText(hasText);
                                                        handleTyping();
                                                        e.target.style.height = 'auto';
                                                        e.target.style.height = Math.min(e.target.scrollHeight, 120) + 'px';
                                                        const slashMatch = val.match(/\/([\w]*)$/);
                                                        if (slashMatch && macros.some(m => m.shortcut)) {
                                                            setShowMacroSuggestions(true);
                                                            setMacroSuggestionIndex(0);
                                                        } else {
                                                            setShowMacroSuggestions(false);
                                                        }
                                                    }}
                                                    onKeyDown={(e) => {
                                                        if (showMacroSuggestions) {
                                                            const slashMatch = getInputValue().match(/\/([\w]*)$/);
                                                            const slashQuery = slashMatch ? slashMatch[1].toLowerCase() : '';
                                                            const suggestions = macros.filter(m => m.shortcut && m.shortcut.toLowerCase().startsWith('/' + slashQuery));
                                                            if (suggestions.length > 0) {
                                                                if (e.key === 'ArrowDown') { e.preventDefault(); setMacroSuggestionIndex(prev => Math.min(prev + 1, suggestions.length - 1)); return; }
                                                                if (e.key === 'ArrowUp') { e.preventDefault(); setMacroSuggestionIndex(prev => Math.max(prev - 1, 0)); return; }
                                                                if (e.key === 'Tab' || (e.key === 'Enter' && !e.shiftKey)) {
                                                                    e.preventDefault();
                                                                    const m = suggestions[macroSuggestionIndex];
                                                                    if (m) {
                                                                        const visitor = selectedConv?.visitorInfo;
                                                                        const vName = visitor?.name || visitor?.email || 'Khách';
                                                                        const agentName = me?.user?.name || 'Agent';
                                                                        const now = new Date();
                                                                        const channel = selectedConv?.channel || 'widget';
                                                                        const filled = m.content
                                                                            .replace(/\{\{customer_name\}\}/g, vName)
                                                                            .replace(/\{\{agent_name\}\}/g, agentName)
                                                                            .replace(/\{\{order_id\}\}/g, '[order_id]')
                                                                            .replace(/\{\{date\}\}/g, now.toLocaleDateString('vi-VN'))
                                                                            .replace(/\{\{time\}\}/g, now.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }))
                                                                            .replace(/\{\{channel\}\}/g, channel);
                                                                        const newText = getInputValue().replace(/\/[\w]*$/, filled);
                                                                        setInputValue(newText);
                                                                        setShowMacroSuggestions(false);
                                                                        httpClient.post(`/macros/workspace/${workspaceId}/${m._id}/use`).catch(() => {});
                                                                    }
                                                                    return;
                                                                }
                                                                if (e.key === 'Escape') { e.preventDefault(); setShowMacroSuggestions(false); return; }
                                                            }
                                                        }
                                                        if (e.key === 'Enter' && e.altKey) {
                                                            e.preventDefault();
                                                            const target = e.target as HTMLTextAreaElement;
                                                            const start = target.selectionStart;
                                                            const end = target.selectionEnd;
                                                            const curVal = getInputValue();
                                                            const newValue = curVal.substring(0, start) + '\n' + curVal.substring(end);
                                                            setInputValue(newValue);
                                                            setTimeout(() => {
                                                                target.selectionStart = target.selectionEnd = start + 1;
                                                                target.style.height = 'auto';
                                                                target.style.height = Math.min(target.scrollHeight, 120) + 'px';
                                                            }, 0);
                                                        } else if (e.key === 'Enter' && !e.shiftKey) {
                                                            e.preventDefault();
                                                            handleSend();
                                                        }
                                                    }}
                                                    onPaste={(e) => {
                                                        const items = e.clipboardData?.items;
                                                        if (items) {
                                                            for (let i = 0; i < items.length; i++) {
                                                                if (items[i].type.startsWith('image/')) {
                                                                    const file = items[i].getAsFile();
                                                                    if (file) {
                                                                        e.preventDefault();
                                                                        sendFile(file);
                                                                        return;
                                                                    }
                                                                }
                                                            }
                                                        }
                                                        const files = e.clipboardData?.files;
                                                        if (files && files.length > 0 && files[0].type.startsWith('image/')) {
                                                            e.preventDefault();
                                                            sendFile(files[0]);
                                                        }
                                                    }}
                                                />
                                            </div>
                                            {/* Send button or Thumbs-up button (Zalo PC style) */}
                                            {hasInputText ? (
                                                <button
                                                    onClick={handleSend}
                                                    disabled={sending}
                                                    style={{
                                                        padding: '6px 14px',
                                                        borderRadius: 4,
                                                        background: isInternalNoteMode ? '#f59e0b' : '#0068ff',
                                                        color: '#fff',
                                                        fontWeight: 600,
                                                        fontSize: 13,
                                                        border: 'none',
                                                        cursor: 'pointer',
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        gap: 4,
                                                        marginLeft: 8,
                                                        flexShrink: 0,
                                                        transition: 'all 0.15s',
                                                    }}
                                                >
                                                    <span>GỬI</span>
                                                    <Send size={13} />
                                                </button>
                                            ) : (
                                                <Tooltip title="Gửi biểu cảm thích 👍">
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            if (!selectedConvId || !workspaceId || sending) return;
                                                            setSending(true);
                                                            isAtBottomRef.current = true;
                                                            const tempMsg: Message = {
                                                                _id: 'tmp_' + Date.now(),
                                                                conversationId: selectedConvId,
                                                                sender: { type: 'agent', id: me?.user?.id || '', name: me?.user?.name || 'Agent' },
                                                                content: '👍',
                                                                type: 'text',
                                                                createdAt: new Date().toISOString(),
                                                            };
                                                            setMessages(prev => [...prev, tempMsg]);
                                                            httpClient.post(
                                                                `/conversations/workspace/${workspaceId}/${selectedConvId}/messages`,
                                                                { content: '👍', type: 'text', clientMessageId: crypto.randomUUID() }
                                                            ).then(res => {
                                                                if (res.data?.success) {
                                                                    setMessages(prev => prev.map(m => m._id === tempMsg._id ? normalizeMsg(res.data.data) : m));
                                                                }
                                                            }).catch(() => {
                                                                message.error('Gửi tin nhắn thất bại');
                                                                setMessages(prev => prev.map(m => m._id === tempMsg._id ? { ...m, status: 'error' } : m));
                                                            }).finally(() => setSending(false));
                                                        }}
                                                        disabled={sending}
                                                        style={{
                                                            width: 34, height: 34, borderRadius: 6,
                                                            background: 'transparent',
                                                            border: 'none', cursor: 'pointer',
                                                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                            color: '#0068ff',
                                                            marginLeft: 6,
                                                            flexShrink: 0,
                                                            transition: 'transform 0.15s',
                                                        }}
                                                        onMouseEnter={e => e.currentTarget.style.transform = 'scale(1.15)'}
                                                        onMouseLeave={e => e.currentTarget.style.transform = 'scale(1)'}
                                                    >
                                                        <ThumbsUp size={20} />
                                                    </button>
                                                </Tooltip>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            )}
                        </>
                    ) : (
                        <div className="empty-state" style={{ height: '100%' }}>
                            <div className="empty-state-icon" style={{ width: 96, height: 96, borderRadius: 28 }}>
                                <MessageSquare size={40} strokeWidth={1.5} />
                            </div>
                            <div className="empty-state-title" style={{ fontSize: 20 }}>Chọn cuộc hội thoại</div>
                            <div className="empty-state-desc">Chọn một cuộc trò chuyện từ danh sách bên trái để xem và trả lời tin nhắn</div>
                        </div>
                    )}
                </div>

                {/* ── Mobile Customer Profile Drawer ── */}
                <Drawer
                    title={
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <div style={{ position: 'relative' }}>
                                {selectedConv?.visitorInfo?.avatar ? (
                                    <img src={selectedConv.visitorInfo.avatar} alt="" style={{ width: 36, height: 36, borderRadius: 12, objectFit: 'cover' }} />
                                ) : (
                                    <div style={{ width: 36, height: 36, borderRadius: 12, background: 'linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: 700 }}>
                                        {selectedConv ? visitorName(selectedConv).charAt(0).toUpperCase() : 'K'}
                                    </div>
                                )}
                            </div>
                            <div style={{ minWidth: 0, flex: 1 }}>
                                <div style={{ fontWeight: 750, fontSize: 15, color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                    {selectedConv ? visitorName(selectedConv) : 'Khách hàng'}
                                </div>
                                <div style={{ fontSize: 11.5, color: '#64748b' }}>
                                    Hồ sơ khách hàng & CRM
                                </div>
                            </div>
                        </div>
                    }
                    placement="right"
                    width="min(100vw, 420px)"
                    open={showMobileProfileDrawer}
                    onClose={() => setShowMobileProfileDrawer(false)}
                    styles={{ body: { padding: 0 } }}
                >
                    {selectedConv && (
                        <VisitorProfileSidebar
                            workspaceId={workspaceId}
                            visitorId={selectedConv?.visitorId || null}
                            conversationTags={selectedConv?.tags || []}
                            workspaceTags={workspaceTags}
                            workspaceLabels={workspaceLabels}
                            workspaceMembers={workspaceMembers}
                            onAddTag={(tag) => !isMemberOnly && selectedConv && handleAddTag(selectedConv._id, tag)}
                            onRemoveTag={(tag) => !isMemberOnly && selectedConv && handleRemoveTag(selectedConv._id, tag)}
                            onAddNote={(content, mentionedUserIds) => {
                                if (isMemberOnly || !selectedConv) return;
                                addInternalNote.mutateAsync({ workspaceId: workspaceId as string, conversationId: selectedConv._id, content, mentionedUserIds })
                                    .then(() => message.success('Ghi chú nội bộ đã thêm'))
                                    .catch(() => message.error('Lỗi khi thêm ghi chú'));
                            }}
                            conversationMetadata={selectedConv?.metadata}
                            conversationChannel={selectedConv?.channel}
                            onUpdateMetadata={async (data) => {
                                if (!selectedConv) return;
                                try {
                                    await httpClient.patch(`/conversations/workspace/${workspaceId}/${selectedConv._id}/metadata`, data);
                                    setConversations(prev => prev.map(c =>
                                        c._id === selectedConv._id
                                            ? { ...c, metadata: { ...c.metadata, ...data } }
                                            : c
                                    ));
                                    if (data.leadStage !== undefined) {
                                        const stageLabels: Record<string, { label: string; icon: string }> = {
                                            intake: { label: 'Tiếp nhận', icon: '📥' },
                                            qualified: { label: 'Đạt chuẩn', icon: '✅' },
                                            potential: { label: 'Khách tiềm năng', icon: '🔥' },
                                            purchased: { label: 'Đã mua hàng', icon: '🛒' },
                                            skipped: { label: 'Bỏ qua', icon: '⏭️' },
                                        };
                                        if (data.leadStage) {
                                            const stage = stageLabels[data.leadStage] || { label: data.leadStage, icon: '📋' };
                                            message.success({
                                                content: `${stage.icon} Đã đánh dấu: ${stage.label}`,
                                                duration: 3,
                                            });
                                        } else {
                                            message.info('Đã xóa giai đoạn khách hàng');
                                        }
                                    }
                                    if (data.isStarred !== undefined) {
                                        message.success(data.isStarred ? '⭐ Đã đánh dấu quan trọng' : 'Đã bỏ đánh dấu quan trọng');
                                    }
                                } catch {
                                    message.error('Lỗi khi cập nhật metadata');
                                }
                            }}
                            messages={messages}
                        />
                    )}
                </Drawer>

                {/* ── Mobile Macro Drawer ── */}
                <Drawer
                    title={
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                            <span style={{ fontWeight: 750, fontSize: 15, display: 'flex', alignItems: 'center', gap: 6 }}>
                                <Zap size={16} color="#6366f1" /> Mẫu câu trả lời nhanh
                            </span>
                            <a
                                href={`/workspace/${workspaceId}/settings?tab=templates`}
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{ fontSize: 12, color: '#6366f1', fontWeight: 600 }}
                            >
                                Quản lý
                            </a>
                        </div>
                    }
                    placement="bottom"
                    height="75%"
                    open={showMobileMacroSheet}
                    onClose={() => { setShowMobileMacroSheet(false); setMacroSearchText(''); }}
                    styles={{ body: { padding: '12px 16px', display: 'flex', flexDirection: 'column' } }}
                >
                    <Input
                        size="large"
                        placeholder="Tìm kiếm mẫu trả lời..."
                        prefix={<Search size={16} color="#94a3b8" />}
                        value={macroSearchText}
                        onChange={e => setMacroSearchText(e.target.value)}
                        allowClear
                        style={{ borderRadius: 10, marginBottom: 12 }}
                    />
                    <div style={{ overflowY: 'auto', flex: 1 }}>
                        {(() => {
                            const q = macroSearchText.toLowerCase().trim();
                            const filtered = q
                                ? macros.filter(m => m.title.toLowerCase().includes(q) || m.content.toLowerCase().includes(q) || m.shortcut?.toLowerCase().includes(q) || m.category?.toLowerCase().includes(q))
                                : macros;
                            if (filtered.length === 0) return <Empty description={macros.length === 0 ? 'Chưa có macro' : 'Không tìm thấy'} image={Empty.PRESENTED_IMAGE_SIMPLE} style={{ padding: '20px 0' }} />;
                            return ['team', 'personal'].map(scope => {
                                const scopeMacros = filtered.filter(m => m.scope === scope);
                                if (scopeMacros.length === 0) return null;
                                return (
                                    <div key={scope} style={{ marginBottom: 12 }}>
                                        <div style={{ fontSize: 11, fontWeight: 750, color: '#94a3b8', textTransform: 'uppercase', padding: '4px 6px', letterSpacing: 0.5 }}>
                                            {scope === 'team' ? 'Dành cho nhóm' : 'Cá nhân'}
                                        </div>
                                        {scopeMacros.map(m => (
                                            <div
                                                key={m._id}
                                                onClick={() => {
                                                    const visitor = selectedConv?.visitorInfo;
                                                    const vName = visitor?.name || visitor?.email || 'Khách';
                                                    const agentName = me?.user?.name || 'Agent';
                                                    const now = new Date();
                                                    const channel = selectedConv?.channel || 'widget';
                                                    const filled = m.content
                                                        .replace(/\{\{customer_name\}\}/g, vName)
                                                        .replace(/\{\{agent_name\}\}/g, agentName)
                                                        .replace(/\{\{order_id\}\}/g, '[order_id]')
                                                        .replace(/\{\{date\}\}/g, now.toLocaleDateString('vi-VN'))
                                                        .replace(/\{\{time\}\}/g, now.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }))
                                                        .replace(/\{\{channel\}\}/g, channel);
                                                    setInputValue(getInputValue() + filled);
                                                    setShowMobileMacroSheet(false);
                                                    setMacroSearchText('');
                                                    httpClient.post(`/macros/workspace/${workspaceId}/${m._id}/use`).catch(() => {});
                                                    chatInputRef.current?.focus();
                                                }}
                                                style={{
                                                    padding: '10px 12px', cursor: 'pointer', borderRadius: 10,
                                                    border: '1px solid #edf2f7', background: '#fff', marginBottom: 8,
                                                    boxShadow: '0 1px 2px rgba(0,0,0,0.03)'
                                                }}
                                            >
                                                <div style={{ fontWeight: 650, fontSize: 13.5, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                                    <span>{m.title}</span>
                                                    {m.shortcut && <Tag color="purple" style={{ fontSize: 10, padding: '0 6px', borderRadius: 4 }}>{m.shortcut}</Tag>}
                                                </div>
                                                <div style={{ fontSize: 12, color: '#64748b', marginTop: 4, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                                                    {m.content}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                );
                            });
                        })()}
                    </div>
                </Drawer>

                {/* Visitor Profile Sidebar */}
                {selectedConvId && showRightSidebar && (
                    <div className="visitor-profile-sidebar" style={{
                        width: 340,
                        flexShrink: 0,
                        overflowY: 'auto',
                        background: '#fff',
                        borderLeft: '1px solid var(--color-border, #e2e8f0)',
                        display: 'flex',
                        flexDirection: 'column',
                    }}>
                        <VisitorProfileSidebar
                            workspaceId={workspaceId}
                            visitorId={selectedConv?.visitorId || null}
                            conversationTags={selectedConv?.tags || []}
                            workspaceTags={workspaceTags}
                            workspaceLabels={workspaceLabels}
                            workspaceMembers={workspaceMembers}
                            onAddTag={(tag) => !isMemberOnly && selectedConv && handleAddTag(selectedConv._id, tag)}
                            onRemoveTag={(tag) => !isMemberOnly && selectedConv && handleRemoveTag(selectedConv._id, tag)}
                            onAddNote={(content, mentionedUserIds) => {
                                if (isMemberOnly || !selectedConv) return;
                                addInternalNote.mutateAsync({ workspaceId: workspaceId as string, conversationId: selectedConv._id, content, mentionedUserIds })
                                    .then(() => message.success('Ghi chú nội bộ đã thêm'))
                                    .catch(() => message.error('Lỗi khi thêm ghi chú'));
                            }}
                            conversationMetadata={selectedConv?.metadata}
                            conversationChannel={selectedConv?.channel}
                            onUpdateMetadata={async (data) => {
                                if (!selectedConv) return;
                                try {
                                    await httpClient.patch(`/conversations/workspace/${workspaceId}/${selectedConv._id}/metadata`, data);
                                    // Update local state optimistically
                                    setConversations(prev => prev.map(c =>
                                        c._id === selectedConv._id
                                            ? { ...c, metadata: { ...c.metadata, ...data } }
                                            : c
                                    ));
                                    if (data.leadStage !== undefined) {
                                        const stageLabels: Record<string, { label: string; icon: string }> = {
                                            intake: { label: 'Tiếp nhận', icon: '📥' },
                                            qualified: { label: 'Đạt chuẩn', icon: '✅' },
                                            potential: { label: 'Khách tiềm năng', icon: '🔥' },
                                            purchased: { label: 'Đã mua hàng', icon: '🛒' },
                                            skipped: { label: 'Bỏ qua', icon: '⏭️' },
                                        };
                                        if (data.leadStage) {
                                            const stage = stageLabels[data.leadStage] || { label: data.leadStage, icon: '📋' };
                                            message.success({
                                                content: `${stage.icon} Đã đánh dấu: ${stage.label}`,
                                                duration: 3,
                                            });
                                        } else {
                                            message.info('Đã xóa giai đoạn khách hàng');
                                        }
                                    }
                                    if (data.isStarred !== undefined) {
                                        message.success(data.isStarred ? '⭐ Đã đánh dấu quan trọng' : 'Đã bỏ đánh dấu quan trọng');
                                    }
                                } catch {
                                    message.error('Lỗi khi cập nhật metadata');
                                }
                            }}
                            messages={messages}
                        />
                    </div>
                )}
            </div>



            {/* ── Forward/Broadcast Modal ── */}
            <Modal
                title={null}
                open={showForwardModal}
                onCancel={() => { if (!broadcasting) { setShowForwardModal(false); } }}
                footer={null}
                width={520}
                styles={{ body: { padding: 0 } }}
                closable={!broadcasting}
            >
                <div style={{ padding: '20px 24px 0' }}>
                    <h3 style={{ margin: '0 0 4px', fontSize: 17, fontWeight: 700, color: '#111827' }}>
                        <Forward size={18} style={{ verticalAlign: 'middle', marginRight: 8, color: '#6366f1' }} />
                        Chuyển tiếp tin nhắn
                    </h3>
                    <p style={{ color: '#6b7280', fontSize: 13, margin: '0 0 14px' }}>
                        {selectedMsgIds.size} tin nhắn → chọn người nhận
                    </p>

                    {/* Selected messages preview */}
                    <div style={{
                        background: '#f9fafb', borderRadius: 10, padding: '10px 14px',
                        marginBottom: 14, maxHeight: 100, overflow: 'auto',
                        border: '1px solid #e5e7eb', fontSize: 12.5, color: '#374151',
                    }}>
                        {messages.filter(m => selectedMsgIds.has(m._id)).map((m, i) => (
                            <div key={m._id} style={{ marginBottom: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                <span style={{ color: '#9ca3af' }}>{i + 1}.</span> {m.content?.slice(0, 80)}{(m.content?.length || 0) > 80 ? '...' : ''}
                            </div>
                        ))}
                    </div>

                    {/* Tabs: Friends vs Contacts */}
                    <div style={{ display: 'flex', gap: 0, marginBottom: 12, borderRadius: 10, overflow: 'hidden', border: '1px solid #e5e7eb' }}>
                        {(['friends', 'contacts', 'conversations'] as const).map(tab => (
                            <div
                                key={tab}
                                onClick={() => { setForwardTab(tab); setSelectedRecipients(new Set()); setForwardSearch(''); }}
                                style={{
                                    flex: 1, padding: '8px 12px', textAlign: 'center', cursor: 'pointer',
                                    fontSize: 12.5, fontWeight: 600, transition: 'all 0.2s',
                                    background: forwardTab === tab ? '#6366f1' : '#fff',
                                    color: forwardTab === tab ? '#fff' : '#6b7280',
                                }}
                            >
                                {tab === 'friends' ? `👤 Bạn bè (${forwardFriends.length})` : tab === 'contacts' ? `💬 Đã nhắn tin (${forwardContacts.length})` : `📋 Hội thoại (${conversations.filter(c => c._id !== selectedConvId).length})`}
                            </div>
                        ))}
                    </div>

                    {/* Search */}
                    <Input
                        prefix={<Search size={14} color="#9ca3af" />}
                        placeholder={forwardTab === 'friends' ? 'Tìm bạn bè Zalo...' : forwardTab === 'contacts' ? 'Tìm người đã nhắn tin...' : 'Tìm hội thoại...'}
                        value={forwardSearch}
                        onChange={e => setForwardSearch(e.target.value)}
                        allowClear
                        style={{ borderRadius: 8, marginBottom: 10, height: 36 }}
                    />

                    {/* Select all / count */}
                    {!forwardFriendsLoading && (() => {
                        if (forwardTab === 'conversations') {
                            const convList = conversations.filter(c => c._id !== selectedConvId);
                            const visibleConvs = convList.filter(c => !forwardSearch || visitorName(c).toLowerCase().includes(forwardSearch.toLowerCase()));
                            if (visibleConvs.length === 0) return null;
                            return (
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                                    <Checkbox
                                        checked={visibleConvs.length > 0 && visibleConvs.every(c => selectedRecipients.has(`conv_${c._id}`))}
                                        indeterminate={visibleConvs.some(c => selectedRecipients.has(`conv_${c._id}`)) && !visibleConvs.every(c => selectedRecipients.has(`conv_${c._id}`))}
                                        onChange={(e) => {
                                            if (e.target.checked) {
                                                setSelectedRecipients(prev => { const next = new Set(prev); visibleConvs.forEach(c => next.add(`conv_${c._id}`)); return next; });
                                            } else {
                                                setSelectedRecipients(prev => { const next = new Set(prev); visibleConvs.forEach(c => next.delete(`conv_${c._id}`)); return next; });
                                            }
                                        }}
                                    >
                                        <span style={{ fontSize: 12.5, color: '#6b7280' }}>Chọn tất cả ({visibleConvs.length})</span>
                                    </Checkbox>
                                    <span style={{ fontSize: 12, color: '#6366f1', fontWeight: 600 }}>{selectedRecipients.size} đã chọn</span>
                                </div>
                            );
                        }
                        const sourceList = forwardTab === 'friends' ? forwardFriends : forwardContacts;
                        const visibleList = sourceList.filter(f => !forwardSearch || f.displayName.toLowerCase().includes(forwardSearch.toLowerCase()));
                        if (visibleList.length === 0) return null;
                        return (
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                                <Checkbox
                                    checked={visibleList.length > 0 && visibleList.every(f => selectedRecipients.has(f.threadId))}
                                    indeterminate={visibleList.some(f => selectedRecipients.has(f.threadId)) && !visibleList.every(f => selectedRecipients.has(f.threadId))}
                                    onChange={(e) => {
                                        if (e.target.checked) {
                                            setSelectedRecipients(prev => {
                                                const next = new Set(prev);
                                                visibleList.forEach(f => next.add(f.threadId));
                                                return next;
                                            });
                                        } else {
                                            setSelectedRecipients(prev => {
                                                const next = new Set(prev);
                                                visibleList.forEach(f => next.delete(f.threadId));
                                                return next;
                                            });
                                        }
                                    }}
                                >
                                    <span style={{ fontSize: 12.5, color: '#6b7280' }}>Chọn tất cả ({visibleList.length})</span>
                                </Checkbox>
                                <span style={{ fontSize: 12, color: '#6366f1', fontWeight: 600 }}>
                                    {selectedRecipients.size} đã chọn
                                    {selectedRecipients.size > 50 && (
                                        <span style={{ color: '#f59e0b', fontWeight: 400, marginLeft: 6 }}>→ {Math.ceil(selectedRecipients.size / 50)} đợt</span>
                                    )}
                                </span>
                            </div>
                        );
                    })()}
                </div>

                {/* Recipients / Conversations list */}
                <div style={{ maxHeight: 300, overflow: 'auto', padding: '0 24px' }}>
                    {forwardFriendsLoading ? (
                        <div style={{ textAlign: 'center', padding: 40 }}><Spin /></div>
                    ) : forwardTab === 'conversations' ? (() => {
                        const convList = conversations.filter(c => c._id !== selectedConvId);
                        const filtered = convList.filter(c => !forwardSearch || visitorName(c).toLowerCase().includes(forwardSearch.toLowerCase()));
                        if (filtered.length === 0) return <Empty description="Kh\u00f4ng t\u00ecm th\u1ea5y h\u1ed9i tho\u1ea1i n\u00e0o" style={{ padding: 30 }} />;
                        return filtered.map(conv => {
                            const channelIcon = (conv as any).channel === 'zalo' ? '\ud83d\udc99' : (conv as any).channel === 'facebook' ? '\ud83d\udcd8' : '\ud83c\udf10';
                            const name = visitorName(conv);
                            const avatar = conv.visitorInfo?.avatar;
                            return (
                                <div
                                    key={conv._id}
                                    style={{
                                        display: 'flex', alignItems: 'center', gap: 10,
                                        padding: '8px 0', borderBottom: '1px solid #f3f4f6',
                                        cursor: 'pointer',
                                    }}
                                    onClick={() => {
                                        setSelectedRecipients(prev => {
                                            const next = new Set(prev);
                                            const key = `conv_${conv._id}`;
                                            if (next.has(key)) next.delete(key);
                                            else next.add(key);
                                            return next;
                                        });
                                    }}
                                >
                                    <Checkbox checked={selectedRecipients.has(`conv_${conv._id}`)} />
                                    {avatar ? (
                                        <img src={avatar} alt="" style={{ width: 36, height: 36, borderRadius: 10, objectFit: 'cover' }} />
                                    ) : (
                                        <div style={{
                                            width: 36, height: 36, borderRadius: 10,
                                            background: `hsl(${(name.charCodeAt(0) * 37) % 360}, 50%, 55%)`,
                                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                                            color: '#fff', fontWeight: 600, fontSize: 14,
                                        }}>
                                            {name[0]?.toUpperCase()}
                                        </div>
                                    )}
                                    <div style={{ flex: 1 }}>
                                        <div style={{ fontSize: 13.5, fontWeight: 500, color: '#1f2937' }}>
                                            {channelIcon} {name}
                                        </div>
                                        {conv.lastMessagePreview && (
                                            <div style={{ fontSize: 11.5, color: '#9ca3af', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 280 }}>
                                                {decodeHTMLEntities(conv.lastMessagePreview)}
                                            </div>
                                        )}
                                    </div>
                                    <span style={{
                                        fontSize: 10, padding: '2px 6px', borderRadius: 6,
                                        background: conv.status === 'open' ? '#ecfdf5' : conv.status === 'pending' ? '#fffbeb' : '#f3f4f6',
                                        color: conv.status === 'open' ? '#059669' : conv.status === 'pending' ? '#d97706' : '#9ca3af',
                                        fontWeight: 500,
                                    }}>
                                        {conv.status === 'open' ? 'Mở' : conv.status === 'pending' ? 'Chờ' : 'Đóng'}
                                    </span>
                                </div>
                            );
                        });
                    })() : (() => {
                        const sourceList = forwardTab === 'friends' ? forwardFriends : forwardContacts;
                        const filtered = sourceList.filter(f => !forwardSearch || f.displayName.toLowerCase().includes(forwardSearch.toLowerCase()));
                        if (filtered.length === 0) return <Empty description={forwardTab === 'friends' ? 'Không tìm thấy bạn bè' : 'Không có liên hệ nào'} style={{ padding: 30 }} />;
                        return filtered.map(person => (
                            <div
                                key={person.threadId}
                                style={{
                                    display: 'flex', alignItems: 'center', gap: 10,
                                    padding: '8px 0', borderBottom: '1px solid #f3f4f6',
                                    cursor: 'pointer',
                                }}
                                onClick={() => {
                                    setSelectedRecipients(prev => {
                                        const next = new Set(prev);
                                        if (next.has(person.threadId)) next.delete(person.threadId);
                                        else next.add(person.threadId);
                                        return next;
                                    });
                                }}
                            >
                                <Checkbox checked={selectedRecipients.has(person.threadId)} />
                                {person.avatar ? (
                                    <img src={person.avatar} alt="" style={{ width: 36, height: 36, borderRadius: 10, objectFit: 'cover' }} />
                                ) : (
                                    <div style={{
                                        width: 36, height: 36, borderRadius: 10,
                                        background: `hsl(${(person.displayName.charCodeAt(0) * 37) % 360}, 50%, 55%)`,
                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        color: '#fff', fontWeight: 600, fontSize: 14,
                                    }}>
                                        {person.displayName[0]?.toUpperCase()}
                                    </div>
                                )}
                                <div style={{ flex: 1, fontSize: 13.5, fontWeight: 500, color: '#1f2937' }}>
                                    {person.displayName}
                                </div>
                            </div>
                        ));
                    })()}
                </div>

                {/* Broadcast progress */}
                {broadcastProgress && (
                    <div style={{ padding: '14px 24px', background: broadcastProgress.status === 'paused' ? '#fffbeb' : broadcastProgress.status === 'stopped' ? '#fef2f2' : '#f0fdf4', borderTop: '1px solid #e5e7eb', transition: 'background 0.3s' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                            <div style={{ fontSize: 12.5, fontWeight: 600, color: broadcastProgress.status === 'paused' ? '#92400e' : broadcastProgress.status === 'stopped' ? '#991b1b' : '#166534' }}>
                                {broadcastProgress.status === 'paused' ? '⏸ Đã tạm ngưng' : broadcastProgress.status === 'stopped' ? '⬛ Đã dừng' : broadcastProgress.status === 'completed' ? '✅ Hoàn thành' : `⏳ Đang gửi... ${broadcastProgress.current}/${broadcastProgress.total}`}
                                <span style={{ color: '#6b7280', fontWeight: 400, marginLeft: 8 }}>
                                    ✓{broadcastProgress.successCount} ✗{broadcastProgress.failedCount}
                                </span>
                            </div>
                            {broadcasting && (
                                <div style={{ display: 'flex', gap: 6 }}>
                                    {broadcastProgress.status !== 'paused' ? (
                                        <button
                                            onClick={() => { broadcastPausedRef.current = true; setBroadcastProgress(p => p ? { ...p, status: 'paused' } : p); }}
                                            style={{
                                                height: 28, padding: '0 12px', borderRadius: 7,
                                                border: '1.5px solid #f59e0b', background: '#fffbeb',
                                                fontSize: 11.5, fontWeight: 600, color: '#d97706',
                                                cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4,
                                                transition: 'all 0.15s',
                                            }}
                                        >
                                            ⏸ Tạm ngưng
                                        </button>
                                    ) : (
                                        <button
                                            onClick={() => { broadcastPausedRef.current = false; setBroadcastProgress(p => p ? { ...p, status: 'sending' } : p); }}
                                            style={{
                                                height: 28, padding: '0 12px', borderRadius: 7,
                                                border: 'none', background: 'linear-gradient(135deg, #10b981, #059669)',
                                                fontSize: 11.5, fontWeight: 600, color: 'white',
                                                cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4,
                                                boxShadow: '0 2px 8px rgba(16,185,129,0.3)',
                                                transition: 'all 0.15s',
                                            }}
                                        >
                                            ▶ Tiếp tục
                                        </button>
                                    )}
                                    <button
                                        onClick={() => { broadcastCancelledRef.current = true; broadcastPausedRef.current = false; setBroadcastProgress(p => p ? { ...p, status: 'stopped' } : p); }}
                                        style={{
                                            height: 28, padding: '0 12px', borderRadius: 7,
                                            border: '1.5px solid #ef4444', background: '#fef2f2',
                                            fontSize: 11.5, fontWeight: 600, color: '#dc2626',
                                            cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4,
                                            transition: 'all 0.15s',
                                        }}
                                    >
                                        ⬛ Dừng
                                    </button>
                                </div>
                            )}
                        </div>
                        <Progress
                            percent={Math.round((broadcastProgress.current / broadcastProgress.total) * 100)}
                            strokeColor={broadcastProgress.status === 'paused' ? '#f59e0b' : broadcastProgress.status === 'stopped' ? '#ef4444' : '#10b981'}
                            size="small"
                        />
                    </div>
                )}

                {/* Footer */}
                <div style={{
                    padding: '14px 24px', borderTop: '1px solid #e5e7eb',
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                }}>
                    <div style={{ fontSize: 11.5, color: '#9ca3af' }}>
                        ⏱ Delay 3s/người · Tự chia 50 người/đợt
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                        <Button
                            onClick={() => { setShowForwardModal(false); setForwardMode(false); setSelectedMsgIds(new Set()); setBroadcastProgress(null); }}
                            disabled={broadcasting}
                            style={{ borderRadius: 8 }}
                        >
                            {!broadcasting && broadcastProgress ? 'Đóng' : 'Hủy'}
                        </Button>
                        {!broadcastProgress && (
                            <Button
                                type="primary"
                                disabled={selectedRecipients.size === 0 || broadcasting}
                                loading={broadcasting}
                                onClick={async () => {
                                if (selectedRecipients.size === 0) return;
                                setBroadcasting(true);
                                broadcastPausedRef.current = false;
                                broadcastCancelledRef.current = false;

                                const allRecipients = Array.from(selectedRecipients);
                                const msgContents = messages
                                    .filter(m => selectedMsgIds.has(m._id))
                                    .map(m => m.content || '')
                                    .filter(Boolean);

                                // Separate conversation recipients from Zalo recipients
                                const convRecipients = allRecipients.filter(r => r.startsWith('conv_')).map(r => r.replace('conv_', ''));
                                const recipientList = allRecipients.filter(r => !r.startsWith('conv_'));

                                let successCount = 0;
                                let failedCount = 0;
                                const totalAll = convRecipients.length + recipientList.length;
                                setBroadcastProgress({ current: 0, total: totalAll, successCount: 0, failedCount: 0, status: 'sending' });

                                // 1. Forward to internal conversations first
                                if (convRecipients.length > 0) {
                                    try {
                                        const messageIds = Array.from(selectedMsgIds);
                                        const res = await httpClient.post(`/conversations/workspace/${workspaceId}/forward`, {
                                            messageIds,
                                            targetConversationIds: convRecipients,
                                        });
                                        const data = res.data?.data;
                                        successCount += data?.totalSent || 0;
                                        failedCount += data?.totalFailed || 0;
                                    } catch (err: any) {
                                        failedCount += convRecipients.length;
                                        console.error('[Forward] Internal forward failed:', err);
                                    }
                                    setBroadcastProgress({
                                        current: convRecipients.length,
                                        total: totalAll,
                                        successCount,
                                        failedCount,
                                        status: broadcastCancelledRef.current ? 'stopped' : 'sending',
                                    });
                                }

                                // 2. Broadcast to Zalo recipients
                                if (recipientList.length === 0 && convRecipients.length > 0) {
                                    // Only conversations were selected, skip Zalo broadcast
                                    const finalStatus = broadcastCancelledRef.current ? 'stopped' : 'completed';
                                    setBroadcastProgress(p => p ? { ...p, status: finalStatus } : p);
                                    if (finalStatus === 'completed') {
                                        message.success(`Chuyển tiếp thành công ${successCount} cuộc hội thoại!`);
                                    }
                                    setBroadcasting(false);
                                    setTimeout(() => {
                                        setShowForwardModal(false);
                                        setForwardMode(false);
                                        setSelectedMsgIds(new Set());
                                        setBroadcastProgress(null);
                                    }, 2000);
                                    return;
                                }

                                const DELAY_MS = 3000;
                                const BATCH_SIZE = 50;
                                const BATCH_COOLDOWN = 30000;

                                for (let i = 0; i < recipientList.length; i++) {
                                    // Check cancel
                                    if (broadcastCancelledRef.current) break;

                                    // Check pause — wait until resumed
                                    while (broadcastPausedRef.current && !broadcastCancelledRef.current) {
                                        await new Promise(r => setTimeout(r, 300));
                                    }
                                    if (broadcastCancelledRef.current) break;

                                    // Batch cooldown
                                    if (i > 0 && i % BATCH_SIZE === 0) {
                                        setBroadcastProgress(p => p ? { ...p, batchInfo: `Nghỉ ${BATCH_COOLDOWN / 1000}s giữa đợt...` } : p);
                                        await new Promise(r => setTimeout(r, BATCH_COOLDOWN));
                                        setBroadcastProgress(p => p ? { ...p, batchInfo: undefined } : p);
                                    }

                                    // Send to this recipient
                                    try {
                                        await httpClient.post(`/workspaces/${workspaceId}/zalo/broadcast`, {
                                            messages: msgContents,
                                            recipientIds: [recipientList[i]],
                                            delayMs: 1000,
                                        });
                                        successCount++;
                                    } catch {
                                        failedCount++;
                                    }

                                    setBroadcastProgress({
                                        current: i + 1,
                                        total: recipientList.length,
                                        successCount,
                                        failedCount,
                                        status: broadcastCancelledRef.current ? 'stopped' : 'sending',
                                    });

                                    // Delay between recipients (anti-spam)
                                    if (i < recipientList.length - 1 && !broadcastCancelledRef.current) {
                                        await new Promise(r => setTimeout(r, DELAY_MS));
                                    }
                                }

                                // Final status
                                const finalStatus = broadcastCancelledRef.current ? 'stopped' : 'completed';
                                setBroadcastProgress(p => p ? { ...p, status: finalStatus } : p);

                                if (finalStatus === 'completed') {
                                    message.success(`Đã gửi thành công ${successCount}/${recipientList.length} người!`);
                                } else {
                                    message.warning(`Đã dừng: gửi ${successCount} thành công, ${failedCount} thất bại`);
                                }

                                setBroadcasting(false);
                                // Auto-close after 2s if completed
                                if (finalStatus === 'completed') {
                                    setTimeout(() => {
                                        setShowForwardModal(false);
                                        setForwardMode(false);
                                        setSelectedMsgIds(new Set());
                                        setBroadcastProgress(null);
                                    }, 2000);
                                }
                            }}
                            style={{ borderRadius: 8, background: '#6366f1', border: 'none', minWidth: 120 }}
                            icon={<Send size={14} />}
                        >
                            Gửi đến {selectedRecipients.size} người
                        </Button>
                        )}
                    </div>
                </div>
            </Modal>

            {/* ── Contact Profile Popup ── */}
            <ContactProfileModal
                open={!!profileModalConv}
                onClose={() => setProfileModalConv(null)}
                workspaceId={workspaceId}
                conversation={profileModalConv}
                onSendMessage={() => {
                    if (profileModalConv) {
                        setSelectedConvId(profileModalConv._id);
                        setProfileModalConv(null);
                        chatInputRef.current?.focus();
                    }
                }}
            />
        </AppLayout>
    );
}

// ── Styles ──
const ctxMenuItemStyle: React.CSSProperties = {
    display: 'flex', alignItems: 'center', gap: 8, padding: '8px 14px',
    cursor: 'pointer', fontSize: 13, color: '#333', transition: 'background .1s',
};

const styles: Record<string, React.CSSProperties> = {
    container: {
        position: 'relative',
        width: '100%',
        height: '100vh',
        display: 'flex',
        background: 'var(--color-bg-muted, #f1f5f9)',
        overflow: 'hidden',
        fontFamily: "var(--font-sans, 'Inter', -apple-system, sans-serif)",
    },
    // Sidebar
    sidebar: {
        width: 340,
        minWidth: 320,
        maxWidth: 380,
        background: 'var(--color-bg, #fff)',
        borderRight: '1px solid var(--color-border, #e2e8f0)',
        display: 'flex',
        flexDirection: 'column',
        flexShrink: 0,
    },
    sidebarHeader: {
        padding: '16px 20px',
        borderBottom: '1px solid var(--color-border, #e2e8f0)',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        background: 'var(--color-bg, #fff)',
    },
    searchArea: {
        padding: '12px 20px',
        borderBottom: '1px solid var(--color-border-light, #f1f5f9)',
        background: 'var(--color-bg, #fff)',
    },
    convList: {
        flex: 1,
        overflowY: 'auto' as const,
        minHeight: 0,
    },
    convItem: {
        display: 'flex',
        gap: 12,
        padding: '14px 20px',
        cursor: 'pointer',
        borderBottom: '1px solid var(--color-border-light, #f8fafc)',
        transition: 'all .15s ease',
    },
    convItemActive: {
        background: '#e5efff',
        borderLeft: '3px solid #0068ff',
    },
    convAvatar: {
        width: 48,
        height: 48,
        borderRadius: '50%',
        background: '#e5efff',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
    },
    convName: {
        fontWeight: 600,
        fontSize: 14,
        color: 'var(--color-text, #0f172a)',
    },
    convTime: {
        fontSize: 11,
        color: 'var(--color-text-muted, #94a3b8)',
    },
    convPreview: {
        fontSize: 13,
        color: 'var(--color-text-secondary, #475569)',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap' as const,
        maxWidth: 240,
    },
    // Chat panel
    chatPanel: {
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        background: 'var(--color-bg, #fff)',
        boxShadow: '-1px 0 4px rgba(0,0,0,0.02)',
        zIndex: 1,
        minWidth: 0,
        minHeight: 0,
        overflow: 'hidden',
    },
    chatHeader: {
        padding: '10px 16px',
        background: '#fff',
        borderBottom: '1px solid #f3f4f6',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        position: 'relative' as const,
        zIndex: 2,
        flexShrink: 0,
        minHeight: 56,
    },
    aiCopilotBar: {
        margin: '0 16px',
        padding: '10px 12px',
        border: '1px solid #dbeafe',
        borderTop: 'none',
        borderBottomLeftRadius: 14,
        borderBottomRightRadius: 14,
        background: 'linear-gradient(135deg, #f8fbff 0%, #eef6ff 55%, #f8fafc 100%)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        flexWrap: 'wrap' as const,
        flexShrink: 0,
        boxShadow: '0 8px 22px rgba(37, 99, 235, 0.06)',
    },
    aiCopilotLead: {
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        minWidth: 260,
        flex: 1,
    },
    aiCopilotIcon: {
        width: 32,
        height: 32,
        borderRadius: 10,
        display: 'grid',
        placeItems: 'center',
        flexShrink: 0,
        boxShadow: '0 8px 18px rgba(99, 102, 241, 0.14)',
    },
    aiCopilotTitle: {
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        fontSize: 13,
        fontWeight: 850,
        color: '#0f172a',
        lineHeight: 1.25,
    },
    aiCopilotStatus: {
        padding: '2px 7px',
        borderRadius: 999,
        fontSize: 10,
        fontWeight: 850,
        whiteSpace: 'nowrap' as const,
    },
    aiCopilotText: {
        marginTop: 2,
        color: '#64748b',
        fontSize: 12,
        lineHeight: 1.35,
        overflow: 'hidden',
        textOverflow: 'ellipsis',
    },
    aiCopilotActions: {
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        flexWrap: 'wrap' as const,
    },
    aiCopilotChip: {
        height: 28,
        padding: '0 9px',
        borderRadius: 999,
        background: '#fff',
        border: '1px solid #e2e8f0',
        color: '#475569',
        display: 'inline-flex',
        alignItems: 'center',
        gap: 5,
        fontSize: 11,
        fontWeight: 750,
        whiteSpace: 'nowrap' as const,
    },
    aiCopilotButton: {
        height: 30,
        padding: '0 10px',
        borderRadius: 10,
        border: '1px solid #c7d2fe',
        background: '#fff',
        color: '#4f46e5',
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        fontSize: 12,
        fontWeight: 850,
        cursor: 'pointer',
        whiteSpace: 'nowrap' as const,
    },
    chatAvatar: {
        width: 38,
        height: 38,
        borderRadius: 14,
        background: 'var(--gradient-primary, #6366f1)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: '0 4px 12px rgba(99, 102, 241, 0.2)',
    },
    messagesArea: {
        flex: 1,
        overflowY: 'auto' as const,
        padding: '16px 20px',
        minHeight: 0,
        background: '#eef0f3',
    },
    msgRow: {
        display: 'flex',
        marginBottom: 4,
    },
    msgBubble: {
        padding: '8px 12px',
        borderRadius: 8,
        fontSize: 14,
        lineHeight: 1.45,
        wordBreak: 'break-word' as const,
        width: 'fit-content' as const,
        maxWidth: '100%',
    },
    msgAgent: {
        background: '#e5efff',
        color: '#081c36',
        borderRadius: 8,
        boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
        border: 'none',
    },
    msgVisitor: {
        background: '#ffffff',
        border: '1px solid rgba(0,0,0,0.06)',
        color: '#081c36',
        borderRadius: 8,
        boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
    },
    systemMsg: {
        textAlign: 'center' as const,
        color: '#ffffff',
        fontSize: 12,
        padding: '2px 12px',
        background: '#bcc5cf',
        borderRadius: 12,
        display: 'inline-block',
        margin: '10px auto',
    },
    msgTime: {
        fontSize: 11,
        opacity: 0.65,
        marginTop: 4,
        textAlign: 'right' as const,
    },
    msgImage: {
        maxWidth: 240,
        borderRadius: 12,
        cursor: 'pointer',
    },
    fileLink: {
        color: 'var(--color-primary, #6366f1)',
        textDecoration: 'underline',
    },
    inputArea: {
        padding: '12px 14px',
        background: 'var(--color-bg, #fff)',
        borderTop: '1px solid var(--color-border, #e2e8f0)',
        display: 'flex',
        gap: 8,
        alignItems: 'center',
        flexShrink: 0,
    },
    textInput: {
        flex: 1,
        padding: '12px 20px',
        border: '1.5px solid var(--color-border, #cbd5e1)',
        borderRadius: 24,
        fontSize: 14,
        outline: 'none',
        transition: 'all .2s',
        boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.02)',
        background: 'var(--color-bg-soft, #f8fafc)',
    },
    closedBanner: {
        padding: '16px 24px',
        background: 'var(--color-bg-soft, #f8fafc)',
        borderTop: '1px solid var(--color-border, #e2e8f0)',
        textAlign: 'center' as const,
        color: 'var(--color-text-muted, #94a3b8)',
        fontSize: 13,
    },
};
