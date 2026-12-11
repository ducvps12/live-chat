import Head from 'next/head';
import Image from 'next/image';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
    ArrowRight,
    ArrowUp,
    BarChart3,
    Bot,
    Building2,
    Calendar,
    Check,
    ChevronDown,
    ChevronUp,
    Clock,
    CreditCard,
    Database,
    FileText,
    Globe2,
    Headphones,
    HelpCircle,
    Info,
    Layers,
    Lock,
    Mail,
    Menu,
    MessageCircle,
    MessageSquare,
    Paperclip,
    Play,
    Plus,
    Puzzle,
    Radio,
    Search,
    Send,
    Shield,
    ShieldCheck,
    Smile,
    Sparkles,
    Star,
    TrendingUp,
    UserCheck,
    Users,
    X,
    Zap,
} from 'lucide-react';

const faqItems = [
    {
        q: 'AI có tự trả lời khách hay chỉ gợi ý cho agent?',
        a: 'Bạn có thể chọn theo từng kênh và từng thời điểm. NemarkChat hỗ trợ cả chế độ AI tự trả lời dựa trên Knowledge Base lẫn chế độ chỉ soạn gợi ý để agent duyệt. Khi khách cần xử lý ngoại lệ hoặc yêu cầu người thật, agent có thể tiếp quản ngay và AI sẽ tạm dừng.',
        icon: MessageSquare,
    },
    {
        q: 'Chúng tôi có thể phân chia dữ liệu cho các chi nhánh hoặc phòng ban riêng không?',
        a: 'Có. NemarkChat hỗ trợ mô hình Workspace hoàn toàn tách biệt. Mỗi thương hiệu, chi nhánh hoặc nhóm tư vấn sẽ có môi trường làm việc, danh mục kênh, tri thức và phân quyền truy cập riêng biệt, đảm bảo tính độc lập và bảo mật cao.',
        icon: Database,
    },
    {
        q: 'NemarkChat hỗ trợ gom những kênh tin nhắn nào?',
        a: 'Nền tảng hỗ trợ gom Website Live Chat widget, Zalo cá nhân & Zalo OA, Facebook Fanpage Messenger, Email CSKH, và kết nối mở rộng qua Public API / Webhook cho mọi hệ thống CRM nội bộ.',
        icon: Users,
    },
    {
        q: 'Doanh nghiệp mất bao lâu để bắt đầu triển khai?',
        a: 'Chỉ mất khoảng 2 đến 15 phút. Bạn chỉ cần quét mã QR Zalo, kết nối Fanpage Facebook và dán 1 đoạn mã widget lên website là có thể bắt đầu sử dụng ngay mà không cần cấu hình phức tạp hay can thiệp sâu vào source code.',
        icon: Clock,
    },
    {
        q: 'Tính năng theo dõi SLA thời gian thực hoạt động như thế nào?',
        a: 'Hệ thống tự động bấm giờ từ lúc khách nhắn tin, cảnh báo thị giác khi hội thoại sắp quá hạn phản hồi và xếp hạng hiệu suất phục vụ của từng nhân viên theo thời gian thực trên dashboard.',
        icon: BarChart3,
    },
    {
        q: 'Có thể dùng AI của NemarkChat cho website, Telegram hoặc ứng dụng riêng không?',
        a: 'Hoàn toàn có thể. NemarkChat cung cấp Public AI API và Webhook chuẩn RESTful tương thích OpenAI format, cho phép bạn gọi model AI và kho dữ liệu Knowledge Base vào bất kỳ ứng dụng, website hoặc bot Telegram nào.',
        icon: Globe2,
    },
    {
        q: 'Nếu máy AI riêng tạm tắt thì khách hàng có bị mất phản hồi không?',
        a: 'Không bao giờ mất. NemarkChat sở hữu cơ chế Fallback thông minh: nếu mô hình AI local hoặc private server tạm thời gián đoạn, hệ thống sẽ tự động chuyển sang API dự phòng hoặc đưa tin nhắn vào hàng đợi để agent xử lý ngay lập tức.',
        icon: ShieldCheck,
    },
];

const plans = [
    {
        name: 'Khởi đầu',
        monthlyPrice: 299000,
        yearlyPrice: 249000,
        desc: 'Dành cho đội CSKH nhỏ cần gom kênh, tự động hóa và bắt đầu dùng AI.',
        features: [
            '3 agent và 500 hội thoại/tháng',
            '500 lượt AI auto-reply/tháng',
            'Website, Zalo cá nhân & trả lời nhanh',
            'Bỏ thương hiệu và tùy chỉnh widget',
            'Public AI API: 1 ứng dụng, 1.000 lượt/tháng',
            'Radar: 10 nguồn và cảnh báo Telegram riêng',
        ],
        highlighted: false,
    },
    {
        name: 'Chuyên nghiệp',
        monthlyPrice: 799000,
        yearlyPrice: 666000,
        desc: 'Dành cho doanh nghiệp nhiều kênh cần AI, phân tích và tự động hóa ở quy mô lớn.',
        features: [
            '10 agent, hội thoại & AI không giới hạn',
            'White-label và tự code CSS widget',
            'Analytics, đồng bộ lịch sử Zalo & xuất CSV',
            'Public AI API: 3 ứng dụng, 5.000 lượt/tháng',
            'Radar: 50 nguồn, kiểm tra mỗi giờ',
            'Email Campaign và tự động hóa đa kênh',
        ],
        highlighted: true,
    },
    {
        name: 'Enterprise',
        monthlyPrice: null,
        yearlyPrice: null,
        desc: 'Dành cho tổ chức có nhiều thương hiệu, nhu cầu bảo mật và tích hợp sâu.',
        features: [
            'Không giới hạn agent và nhiều workspace',
            'AI Gateway riêng, SLA và mô hình theo yêu cầu',
            'Public AI API: 10 ứng dụng, 25.000 lượt/tháng',
            'Radar: 250 nguồn, kiểm tra mỗi 15 phút',
            'Tích hợp riêng, white-label và hỗ trợ ưu tiên',
        ],
        highlighted: false,
    },
];

export default function HomePage() {
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [activeTab, setActiveTab] = useState<'all' | 'unhandled' | 'handled'>('all');
    const [selectedConvId, setSelectedConvId] = useState<'zalo' | 'facebook' | 'web' | 'email'>('zalo');
    const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
    const [selectedGuidedOption, setSelectedGuidedOption] = useState<'controlled' | 'context' | 'ordered'>('context');
    const [isYearly, setIsYearly] = useState(false);

    // Dynamic mock conversations for interactive hero demo
    const mockConversations = {
        zalo: {
            id: 'zalo',
            name: 'Anh Hoàng (Zalo OA)',
            avatarText: 'H',
            avatarBg: 'bg-blue-100 text-blue-600',
            channelBadge: 'Zalo OA',
            channelBadgeColor: 'bg-blue-50 text-blue-600 border-blue-200',
            time: '2 phút',
            status: 'Khách hàng mới • Hà Nội',
            snippet: 'Shop ơi, mẫu áo vest này còn size M màu be không...',
            customerMsg: 'Shop ơi, mẫu áo vest dạ này còn size M màu be không ạ?',
            customerMsgTime: '10:24',
            aiSuggestion: 'Còn 2 chiếc size M màu be tại kho Hà Nội, freeship hôm nay!',
            agentMsg: 'Dạ chào anh Hoàng! Mẫu này bên em còn đúng 2 chiếc size M màu be ạ. Em giữ hàng và freeship hỏa tốc cho anh luôn nhé! 😊',
            agentMsgTime: '10:25',
            customerFollowUp: 'Tốt quá, gửi ảnh thật cho mình xem với',
            customerFollowUpTime: '10:26',
            productEmoji: '🧥',
            productTitle: 'Áo Vest Dạ Be (Size M)',
            productPrice: '890.000đ',
        },
        facebook: {
            id: 'facebook',
            name: 'Nguyễn Thảo (Fanpage FB)',
            avatarText: 'T',
            avatarBg: 'bg-purple-100 text-purple-600',
            channelBadge: 'Facebook',
            channelBadgeColor: 'bg-indigo-50 text-indigo-600 border-indigo-200',
            time: '15 phút',
            status: 'Khách VIP • TP.HCM',
            snippet: 'Cảm ơn shop nhé! Mình đã nhận được váy dự tiệc...',
            customerMsg: 'Cảm ơn shop nhé! Mình đã nhận được váy dạ hội dự tiệc rồi, form chuẩn đẹp lắm ạ!',
            customerMsgTime: '09:15',
            aiSuggestion: 'Tích 150 điểm VIP + gửi tặng voucher 15% tri ân khách hàng thân thiết.',
            agentMsg: 'Dạ Nemark cảm ơn chị Thảo nhiều ạ! Chị mặc đẹp là shop vui nhất rồi. Em đã cộng 150 điểm VIP và gửi tặng chị mã giảm 15% cho đơn sau nhé ạ! ❤️',
            agentMsgTime: '09:16',
            customerFollowUp: 'Dạ vâng shop chu đáo quá, tuần sau mình ủng hộ tiếp!',
            customerFollowUpTime: '09:18',
            productEmoji: '👗',
            productTitle: 'Đầm Dạ Hội Lụa Satin',
            productPrice: '1.250.000đ',
        },
        web: {
            id: 'web',
            name: 'Minh Khang (Live Chat Web)',
            avatarText: 'K',
            avatarBg: 'bg-emerald-100 text-emerald-600',
            channelBadge: 'Website',
            channelBadgeColor: 'bg-emerald-50 text-emerald-600 border-emerald-200',
            time: '32 phút',
            status: 'Khách B2B • Đà Nẵng',
            snippet: 'Bên mình có chuỗi 5 cửa hàng, muốn tư vấn kết nối...',
            customerMsg: 'Chào shop, bên mình có chuỗi 5 cửa hàng thời trang, muốn tích hợp Zalo + Fanpage vào NemarkChat thì thiết lập ra sao?',
            customerMsgTime: '08:42',
            aiSuggestion: 'Gói Chuyên Nghiệp hỗ trợ 10 agent, đa kênh không giới hạn và demo 1-1.',
            agentMsg: 'Dạ chào anh Khang! NemarkChat có sẵn tính năng phân luồng theo 5 chi nhánh và gán tự động cho nhân viên trực ca. Em xin phép gửi link demo 1-1 qua Zalo của anh nhé!',
            agentMsgTime: '08:44',
            customerFollowUp: 'Ok bạn, số Zalo mình là 0988.xxx.xxx nhé',
            customerFollowUpTime: '08:46',
            productEmoji: '💼',
            productTitle: 'NemarkChat Enterprise Plan',
            productPrice: 'Tùy biến quy mô',
        },
        email: {
            id: 'email',
            name: 'Thùy Trang (Email Support)',
            avatarText: 'E',
            avatarBg: 'bg-amber-100 text-amber-600',
            channelBadge: 'Email',
            channelBadgeColor: 'bg-amber-50 text-amber-600 border-amber-200',
            time: '1 giờ',
            status: 'Đối tác đại lý • Cần Thơ',
            snippet: 'Xin gửi bảng giá chiết khấu và hợp đồng đại lý...',
            customerMsg: 'Kính gửi Nemark, công ty chúng tôi muốn đăng ký làm đối tác phân phối tại khu vực Miền Tây, xin gửi chính sách chiết khấu đại lý.',
            customerMsgTime: '07:30',
            aiSuggestion: 'Gửi brochure đối tác đại lý cấp 1 và đặt lịch họp online trong ngày.',
            agentMsg: 'Kính chào chị Trang! Nemark đã gửi tài liệu chính sách đại lý kèm hợp đồng nguyên tắc vào email của chị. Trưởng bộ phận đối tác bên em sẽ liên hệ với chị trong sáng nay ạ!',
            agentMsgTime: '07:35',
            customerFollowUp: 'Cảm ơn em, chị đã nhận được email rồi nhé.',
            customerFollowUpTime: '07:40',
            productEmoji: '📑',
            productTitle: 'Bộ tài liệu Hợp tác Đại lý 2026',
            productPrice: 'Chính sách chiết khấu',
        },
    };

    const currentConv = mockConversations[selectedConvId];

    const formatCurrency = (val: number) => {
        return new Intl.NumberFormat('vi-VN').format(val) + 'đ';
    };

    // Live chat widget loader for Admin / System Support
    const [widgetLoaded, setWidgetLoaded] = useState(false);

    useEffect(() => {
        if (typeof window === 'undefined') return;

        let isMounted = true;
        const defaultWidgetId = 'w_69bfd57cfd909f6469310a48';

        async function initSystemSupportWidget() {
            try {
                let activeWidgetId = defaultWidgetId;
                try {
                    const res = await fetch('/api/workspaces/public/system-support-widget');
                    if (res.ok) {
                        const json = await res.json();
                        if (json?.data?.enabled === false) {
                            return; // Support widget explicitly disabled by admin
                        }
                        if (json?.data?.widgetId) {
                            activeWidgetId = json.data.widgetId;
                        }
                    }
                } catch {
                    // Use defaultWidgetId fallback
                }

                if (!isMounted) return;

                // Setup global NemarkChat queue/stub
                const win = window as any;
                win.NemarkChat = 'nchat';
                win.nchat = win.nchat || function () {
                    (win.nchat.q = win.nchat.q || []).push(arguments);
                };

                // Check if script already exists
                const selector = `script[data-widget-id="${activeWidgetId}"]`;
                if (!document.querySelector(selector)) {
                    const script = document.createElement('script');
                    script.src = '/widget/loader.js?v=20260731.2';
                    script.async = true;
                    script.setAttribute('data-widget-id', activeWidgetId);
                    script.setAttribute('data-api-base', window.location.origin);
                    script.onload = () => {
                        if (isMounted) setWidgetLoaded(true);
                    };
                    document.head.appendChild(script);
                } else {
                    setWidgetLoaded(true);
                }
            } catch (err) {
                console.error('[NemarkChat] Error initializing support widget:', err);
            }
        }

        initSystemSupportWidget();

        return () => {
            isMounted = false;
        };
    }, []);

    const openAdminLiveChat = useCallback(() => {
        if (typeof window === 'undefined') return;
        const bubble = document.getElementById('nchat-bubble');
        if (bubble) {
            bubble.click();
            return;
        }
        const win = window as any;
        if (win.nchat && typeof win.nchat.open === 'function') {
            win.nchat.open();
            return;
        }
        if (win.NemarkChat && typeof win.NemarkChat.open === 'function') {
            win.NemarkChat.open();
            return;
        }
    }, []);

    const scrollToTop = useCallback(() => {
        if (typeof window !== 'undefined') {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }
    }, []);

    return (
        <div className="nk-landing-page min-h-screen bg-white text-slate-800 selection:bg-blue-100 selection:text-blue-900">
            <Head>
                <title>NemarkChat — Nền tảng CSKH Đa kênh & AI Thông minh cho Doanh nghiệp Việt</title>
                <meta
                    name="description"
                    content="Gom Website, Zalo, Facebook và Email vào một inbox duy nhất. Tự động hóa CSKH bằng AI, phản hồi thần tốc, bảo mật dữ liệu tuyệt đối."
                />
                <meta name="viewport" content="width=device-width, initial-scale=1" />
                <link rel="icon" href="/favicon.ico" />
            </Head>

            {/* =========================================================================
               HEADER / NAVBAR WITH SAAS DROPDOWNS (IMAGE media_1789043002632.png)
               ========================================================================= */}
            <header className="nk-header-sticky sticky top-0 z-50 bg-white/90 backdrop-blur-md border-b border-slate-100 transition-all">
                <div className="nk-container flex items-center justify-between h-20">
                    {/* Brand Logo */}
                    <Link href="/" className="nk-logo-group flex items-center gap-2.5">
                        <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center text-white font-black text-xl shadow-md shadow-blue-500/20">
                            <MessageCircle size={22} className="fill-white" />
                        </div>
                        <span className="text-xl font-black tracking-tight text-slate-900">
                            Nemark<span className="text-blue-600">Chat</span>
                        </span>
                    </Link>

                    {/* Desktop Navigation Links with Dropdowns */}
                    <nav className="hidden lg:flex items-center gap-7 text-sm font-semibold text-slate-600">
                        {/* 1. Sản phẩm ▾ */}
                        <div className="nk-nav-item-dropdown">
                            <button type="button" className="nk-nav-dropdown-trigger flex items-center gap-1.5 hover:text-blue-600 transition-colors py-2">
                                <span>Sản phẩm</span>
                                <ChevronDown size={14} className="dropdown-arrow text-slate-400" />
                            </button>
                            <div className="nk-nav-dropdown-menu">
                                <Link href="/workspace" className="nk-nav-dropdown-item">
                                    <div className="dropdown-item-icon bg-blue-50 text-blue-600">
                                        <MessageSquare size={16} />
                                    </div>
                                    <div className="dropdown-item-content">
                                        <div className="dropdown-item-title">Inbox Hợp Nhất</div>
                                        <div className="dropdown-item-desc">Gom Zalo, Fanpage, Web vào 1 màn hình duy nhất</div>
                                    </div>
                                </Link>

                                <a href="#ai-automation" className="nk-nav-dropdown-item">
                                    <div className="dropdown-item-icon bg-purple-50 text-purple-600">
                                        <Bot size={16} />
                                    </div>
                                    <div className="dropdown-item-content">
                                        <div className="dropdown-item-title">AI Chatbot & Tri Thức</div>
                                        <div className="dropdown-item-desc">Học tài liệu nội bộ, tự động trả lời 24/7 có kiểm soát</div>
                                    </div>
                                </a>

                                <a href="#core-features" className="nk-nav-dropdown-item">
                                    <div className="dropdown-item-icon bg-amber-50 text-amber-600">
                                        <Zap size={16} />
                                    </div>
                                    <div className="dropdown-item-content">
                                        <div className="dropdown-item-title">Tự Động Hóa Hành Động</div>
                                        <div className="dropdown-item-desc">Chiến dịch Email, gửi tiếp nối, Webhook mở</div>
                                    </div>
                                </a>

                                <a href="#manager" className="nk-nav-dropdown-item">
                                    <div className="dropdown-item-icon bg-emerald-50 text-emerald-600">
                                        <BarChart3 size={16} />
                                    </div>
                                    <div className="dropdown-item-content">
                                        <div className="dropdown-item-title">Báo Cáo & Radar Insights</div>
                                        <div className="dropdown-item-desc">Đo lường SLA realtime, phát hiện tín hiệu khách hàng</div>
                                    </div>
                                </a>
                            </div>
                        </div>

                        {/* 2. AI & Tự động hóa */}
                        <a href="#ai-automation" className="hover:text-blue-600 transition-colors py-2">
                            AI & Tự động hóa
                        </a>

                        {/* 3. Giải pháp ▾ */}
                        <div className="nk-nav-item-dropdown">
                            <button type="button" className="nk-nav-dropdown-trigger flex items-center gap-1.5 hover:text-blue-600 transition-colors py-2">
                                <span>Giải pháp</span>
                                <ChevronDown size={14} className="dropdown-arrow text-slate-400" />
                            </button>
                            <div className="nk-nav-dropdown-menu">
                                <a href="#solutions" className="nk-nav-dropdown-item">
                                    <div className="dropdown-item-icon bg-blue-50 text-blue-600">
                                        <Globe2 size={16} />
                                    </div>
                                    <div className="dropdown-item-content">
                                        <div className="dropdown-item-title">Bán Lẻ & E-commerce</div>
                                        <div className="dropdown-item-desc">Chốt đơn Zalo & Fanpage thần tốc, chống sót tin</div>
                                    </div>
                                </a>

                                <a href="#solutions" className="nk-nav-dropdown-item">
                                    <div className="dropdown-item-icon bg-emerald-50 text-emerald-600">
                                        <Building2 size={16} />
                                    </div>
                                    <div className="dropdown-item-content">
                                        <div className="dropdown-item-title">Bất Động Sản & Dịch Vụ</div>
                                        <div className="dropdown-item-desc">Tự động sàng lọc lead và phân bổ cho nhân viên tư vấn</div>
                                    </div>
                                </a>

                                <a href="#solutions" className="nk-nav-dropdown-item">
                                    <div className="dropdown-item-icon bg-amber-50 text-amber-600">
                                        <FileText size={16} />
                                    </div>
                                    <div className="dropdown-item-content">
                                        <div className="dropdown-item-title">Giáo Dục & Khóa Học</div>
                                        <div className="dropdown-item-desc">Tư vấn lịch khai giảng, học phí và chăm sóc học viên</div>
                                    </div>
                                </a>

                                <a href="#solutions" className="nk-nav-dropdown-item">
                                    <div className="dropdown-item-icon bg-indigo-50 text-indigo-600">
                                        <Layers size={16} />
                                    </div>
                                    <div className="dropdown-item-content">
                                        <div className="dropdown-item-title">Doanh Nghiệp & Agency</div>
                                        <div className="dropdown-item-desc">Quản lý nhiều thương hiệu với từng workspace độc lập</div>
                                    </div>
                                </a>
                            </div>
                        </div>

                        {/* 4. Bảng giá */}
                        <a href="#pricing" className="hover:text-blue-600 transition-colors py-2">
                            Bảng giá
                        </a>

                        {/* 5. Tài nguyên ▾ */}
                        <div className="nk-nav-item-dropdown">
                            <button type="button" className="nk-nav-dropdown-trigger flex items-center gap-1.5 hover:text-blue-600 transition-colors py-2">
                                <span>Tài nguyên</span>
                                <ChevronDown size={14} className="dropdown-arrow text-slate-400" />
                            </button>
                            <div className="nk-nav-dropdown-menu">
                                <Link href="/help" className="nk-nav-dropdown-item">
                                    <div className="dropdown-item-icon bg-blue-50 text-blue-600">
                                        <HelpCircle size={16} />
                                    </div>
                                    <div className="dropdown-item-content">
                                        <div className="dropdown-item-title">Trung Tâm Trợ Giúp</div>
                                        <div className="dropdown-item-desc">Hướng dẫn kết nối Zalo, Fanpage và nhúng Web</div>
                                    </div>
                                </Link>

                                <Link href="/blog" className="nk-nav-dropdown-item">
                                    <div className="dropdown-item-icon bg-purple-50 text-purple-600">
                                        <FileText size={16} />
                                    </div>
                                    <div className="dropdown-item-content">
                                        <div className="dropdown-item-title">Blog & Case Study</div>
                                        <div className="dropdown-item-desc">Bí quyết tăng tỷ lệ phản hồi và chốt đơn đa kênh</div>
                                    </div>
                                </Link>

                                <Link href="/changelog" className="nk-nav-dropdown-item">
                                    <div className="dropdown-item-icon bg-emerald-50 text-emerald-600">
                                        <Sparkles size={16} />
                                    </div>
                                    <div className="dropdown-item-content">
                                        <div className="dropdown-item-title">Cập Nhật Tính Năng</div>
                                        <div className="dropdown-item-desc">Xem những cải tiến và tính năng mới nhất</div>
                                    </div>
                                </Link>

                                <Link href="/status" className="nk-nav-dropdown-item">
                                    <div className="dropdown-item-icon bg-slate-100 text-slate-700">
                                        <Radio size={16} />
                                    </div>
                                    <div className="dropdown-item-content">
                                        <div className="dropdown-item-title">Trạng Thái Hệ Thống</div>
                                        <div className="dropdown-item-desc">Kiểm tra thời gian uptime 99.9% của gateway</div>
                                    </div>
                                </Link>

                                <Link href="/security" className="nk-nav-dropdown-item">
                                    <div className="dropdown-item-icon bg-rose-50 text-rose-600">
                                        <ShieldCheck size={16} />
                                    </div>
                                    <div className="dropdown-item-content">
                                        <div className="dropdown-item-title">Trung Tâm Bảo Mật</div>
                                        <div className="dropdown-item-desc">Chính sách mã hóa dữ liệu và cam kết quyền riêng tư</div>
                                    </div>
                                </Link>
                            </div>
                        </div>
                    </nav>

                    {/* Right CTA Actions */}
                    <div className="hidden lg:flex items-center gap-4">
                        <Link href="/auth/login" className="text-sm font-semibold text-slate-700 hover:text-blue-600 transition-colors">
                            Đăng nhập
                        </Link>
                        <Link href="/auth/register" className="nk-btn-primary-v2">
                            <span>Bắt đầu miễn phí</span>
                            <ArrowRight size={16} />
                        </Link>
                    </div>

                    {/* Mobile Hamburger Toggle */}
                    <button
                        type="button"
                        className="lg:hidden p-2 text-slate-700 hover:text-blue-600 focus:outline-none"
                        onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                        aria-label="Mở menu"
                    >
                        {mobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
                    </button>
                </div>

                {/* Mobile Slide-down Menu */}
                {mobileMenuOpen && (
                    <div className="lg:hidden border-t border-slate-100 bg-white px-5 py-4 space-y-3 shadow-xl animate-fade-in">
                        <Link href="/workspace" className="block py-2 text-sm font-semibold text-slate-800">
                            Inbox Hợp Nhất
                        </Link>
                        <a href="#ai-automation" className="block py-2 text-sm font-semibold text-slate-800" onClick={() => setMobileMenuOpen(false)}>
                            AI & Tự động hóa
                        </a>
                        <a href="#solutions" className="block py-2 text-sm font-semibold text-slate-800" onClick={() => setMobileMenuOpen(false)}>
                            Giải pháp
                        </a>
                        <a href="#pricing" className="block py-2 text-sm font-semibold text-slate-800" onClick={() => setMobileMenuOpen(false)}>
                            Bảng giá
                        </a>
                        <Link href="/help" className="block py-2 text-sm font-semibold text-slate-800">
                            Tài nguyên & Hướng dẫn
                        </Link>
                        <div className="pt-3 border-t border-slate-100 flex flex-col gap-2">
                            <Link href="/auth/login" className="text-center py-2 text-sm font-semibold text-slate-700">
                                Đăng nhập
                            </Link>
                            <Link href="/auth/register" className="nk-btn-primary-v2 text-center justify-center">
                                <span>Bắt đầu miễn phí</span>
                                <ArrowRight size={16} />
                            </Link>
                        </div>
                    </div>
                )}
            </header>

            <main>
                {/* =========================================================================
                   SECTION 1 — HERO SECTION (IMAGE media_1789043342772.png)
                   ========================================================================= */}
                <section className="nk-hero-v2" id="hero">
                    <div className="nk-container">
                        <div className="nk-hero-grid-v2">
                            {/* Left Column: Hero Content */}
                            <div className="nk-hero-left-v2">
                                <div className="nk-badge-pill">
                                    <Sparkles size={14} className="text-blue-600" />
                                    <span>Nền tảng CSKH đa kênh cho doanh nghiệp Việt</span>
                                </div>

                                <h1 className="nk-hero-heading-v2">
                                    Chăm sóc
                                    <br />
                                    khách hàng đa kênh,
                                    <br />
                                    <span className="text-highlight">không còn bỏ sót một tin nhắn</span>
                                </h1>

                                <p className="nk-hero-sub-v2">
                                    Gom Website, Zalo, Facebook và Email vào một inbox. NemarkChat giúp bạn phản hồi nhanh hơn,
                                    tự động hóa thông minh với AI và nâng cao trải nghiệm khách hàng.
                                </p>

                                <div className="nk-hero-cta-group-v2">
                                    <Link href="/auth/register" className="nk-btn-primary-v2 shadow-lg shadow-blue-600/25">
                                        <span>Bắt đầu miễn phí</span>
                                        <ArrowRight size={16} />
                                    </Link>
                                    <button
                                        type="button"
                                        onClick={openAdminLiveChat}
                                        className="nk-btn-secondary-v2 group cursor-pointer hover:border-blue-300 hover:bg-blue-50/40 transition-all"
                                        title="Bấm để mở khung chat trực tiếp với Admin hoặc AI Hỗ trợ"
                                    >
                                        <MessageSquare size={16} className="text-blue-600 group-hover:scale-110 transition-transform" />
                                        <span>Chat với Admin & AI</span>
                                        <span className="relative flex h-2 w-2">
                                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                                            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                                        </span>
                                    </button>
                                </div>

                                <div className="nk-trust-row-v2">
                                    <span>
                                        <Check size={16} className="check-icon" /> Không cần thẻ thanh toán
                                    </span>
                                    <span>
                                        <Check size={16} className="check-icon" /> Cài đặt trong 2 phút
                                    </span>
                                    <button
                                        type="button"
                                        onClick={openAdminLiveChat}
                                        className="inline-flex items-center gap-1.5 text-blue-600 hover:text-blue-800 font-semibold cursor-pointer transition-colors"
                                    >
                                        <Headphones size={15} />
                                        <span>Hỗ trợ 1:1 trực tiếp</span>
                                    </button>
                                </div>
                            </div>

                            {/* Right Column: High-Fidelity Interactive NemarkChat Mockup */}
                            <div className="nk-mockup-wrapper relative">
                                {/* 3 Sketch Burst Lines Top-Left */}
                                <div className="nk-sketch-burst-lines hidden sm:flex">
                                    <div className="nk-sketch-burst-line" />
                                    <div className="nk-sketch-burst-line" />
                                    <div className="nk-sketch-burst-line" />
                                </div>

                                {/* Floating badge Top-Right: Response Rate */}
                                <div className="nk-floating-stat-card">
                                    <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
                                        <TrendingUp size={16} />
                                    </div>
                                    <div>
                                        <div className="text-[11px] text-slate-500 font-medium">Tỷ lệ phản hồi đúng hạn</div>
                                        <div className="text-xs font-bold text-slate-900 flex items-center gap-1">
                                            <span className="text-emerald-600 font-extrabold">↑ 98.4%</span>
                                            <span className="text-[10px] text-slate-400 font-normal">SLA cam kết</span>
                                        </div>
                                    </div>
                                </div>

                                {/* The App Window Mockup */}
                                <div className="nk-mock-window shadow-2xl">
                                    {/* Window Titlebar */}
                                    <div className="nk-mock-titlebar">
                                        <div className="flex items-center gap-2">
                                            <div className="w-6 h-6 rounded-md bg-blue-600 text-white flex items-center justify-center font-black text-xs shadow-sm">
                                                N
                                            </div>
                                            <span className="font-bold text-slate-800 text-xs tracking-tight">NemarkChat Workspace</span>
                                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold border border-emerald-200 hidden sm:inline-flex items-center gap-1">
                                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                                Live Sync
                                            </span>
                                        </div>

                                        <div className="nk-mock-searchbar">
                                            <Search size={12} className="text-slate-400" />
                                            <span>Tìm kiếm hội thoại, khách hàng...</span>
                                        </div>

                                        <div className="flex items-center gap-2">
                                            <div className="w-5 h-5 rounded-full bg-slate-100 flex items-center justify-center relative">
                                                <div className="w-1.5 h-1.5 rounded-full bg-rose-500 absolute top-0.5 right-0.5" />
                                                <span className="text-[10px]">🔔</span>
                                            </div>
                                            <div className="w-6 h-6 rounded-full bg-blue-600 text-white font-bold text-[10px] flex items-center justify-center">
                                                A
                                            </div>
                                        </div>
                                    </div>

                                    {/* App 3-column Layout */}
                                    <div className="nk-mock-window-grid">
                                        {/* Column 1: Left Mini Sidebar */}
                                        <div className="nk-mock-sidebar hidden md:flex flex-col justify-between">
                                            <div className="space-y-1">
                                                <div className="nk-mock-nav-item active">
                                                    <span className="flex items-center gap-1.5">
                                                        <MessageSquare size={13} />
                                                        Hội thoại
                                                    </span>
                                                    <span className="count">12</span>
                                                </div>
                                                <div className="nk-mock-nav-item">
                                                    <span className="flex items-center gap-1.5">
                                                        <Users size={13} />
                                                        Khách hàng
                                                    </span>
                                                </div>
                                                <div className="nk-mock-nav-item">
                                                    <span className="flex items-center gap-1.5">
                                                        <Bot size={13} />
                                                        AI Assistant
                                                    </span>
                                                </div>
                                                <div className="nk-mock-nav-item">
                                                    <span className="flex items-center gap-1.5">
                                                        <Send size={13} />
                                                        Chiến dịch
                                                    </span>
                                                </div>
                                                <div className="nk-mock-nav-item">
                                                    <span className="flex items-center gap-1.5">
                                                        <Radio size={13} />
                                                        Radar tín hiệu
                                                    </span>
                                                </div>
                                                <div className="nk-mock-nav-item">
                                                    <span className="flex items-center gap-1.5">
                                                        <BarChart3 size={13} />
                                                        Báo cáo
                                                    </span>
                                                </div>
                                            </div>

                                            <div className="space-y-1 pt-2 border-t border-slate-800">
                                                <div className="nk-mock-nav-item">
                                                    <span className="flex items-center gap-1.5">
                                                        <Puzzle size={13} />
                                                        Tích hợp
                                                    </span>
                                                </div>
                                                <div className="nk-mock-nav-item">
                                                    <span className="flex items-center gap-1.5">
                                                        <Lock size={13} />
                                                        Cài đặt
                                                    </span>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Column 2: Conversations List (Clickable Demo) */}
                                        <div className="nk-mock-conv-list">
                                            <div className="nk-mock-conv-tabs">
                                                <button
                                                    type="button"
                                                    className={`nk-mock-tab ${activeTab === 'all' ? 'active' : ''}`}
                                                    onClick={() => setActiveTab('all')}
                                                >
                                                    Tất cả 12
                                                </button>
                                                <button
                                                    type="button"
                                                    className={`nk-mock-tab ${activeTab === 'unhandled' ? 'active' : ''}`}
                                                    onClick={() => setActiveTab('unhandled')}
                                                >
                                                    Chưa đọc 5
                                                </button>
                                                <button
                                                    type="button"
                                                    className={`nk-mock-tab ${activeTab === 'handled' ? 'active' : ''}`}
                                                    onClick={() => setActiveTab('handled')}
                                                >
                                                    Đang xử lý 4
                                                </button>
                                            </div>

                                            <div className="nk-mock-conv-items">
                                                {/* Item 1: Zalo */}
                                                <div
                                                    className={`nk-mock-conv-row ${selectedConvId === 'zalo' ? 'active' : ''}`}
                                                    onClick={() => setSelectedConvId('zalo')}
                                                >
                                                    <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-600 font-bold text-xs flex items-center justify-center flex-shrink-0">
                                                        Z
                                                    </div>
                                                    <div className="flex-1 min-w-0">
                                                        <div className="flex items-center justify-between">
                                                            <span className="font-bold text-xs text-slate-900 truncate">Anh Hoàng (Zalo)</span>
                                                            <span className="text-[10px] text-slate-400 shrink-0 ml-1">2p</span>
                                                        </div>
                                                        <div className="text-[11px] text-slate-500 truncate mt-0.5">Shop ơi, mẫu áo vest này còn...</div>
                                                    </div>
                                                    {selectedConvId === 'zalo' && (
                                                        <div className="w-1.5 h-1.5 rounded-full bg-blue-600 shrink-0" />
                                                    )}
                                                </div>

                                                {/* Item 2: Facebook */}
                                                <div
                                                    className={`nk-mock-conv-row ${selectedConvId === 'facebook' ? 'active' : ''}`}
                                                    onClick={() => setSelectedConvId('facebook')}
                                                >
                                                    <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-600 font-bold text-xs flex items-center justify-center flex-shrink-0">
                                                        f
                                                    </div>
                                                    <div className="flex-1 min-w-0">
                                                        <div className="flex items-center justify-between">
                                                            <span className="font-bold text-xs text-slate-900 truncate">Nguyễn Thảo (FB)</span>
                                                            <span className="text-[10px] text-slate-400 shrink-0 ml-1">15p</span>
                                                        </div>
                                                        <div className="text-[11px] text-slate-500 truncate mt-0.5">Cảm ơn shop, mình nhận được...</div>
                                                    </div>
                                                    {selectedConvId === 'facebook' && (
                                                        <div className="w-1.5 h-1.5 rounded-full bg-blue-600 shrink-0" />
                                                    )}
                                                </div>

                                                {/* Item 3: Website Livechat */}
                                                <div
                                                    className={`nk-mock-conv-row ${selectedConvId === 'web' ? 'active' : ''}`}
                                                    onClick={() => setSelectedConvId('web')}
                                                >
                                                    <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-600 font-bold text-xs flex items-center justify-center flex-shrink-0">
                                                        W
                                                    </div>
                                                    <div className="flex-1 min-w-0">
                                                        <div className="flex items-center justify-between">
                                                            <span className="font-bold text-xs text-slate-900 truncate">Minh Khang (Web)</span>
                                                            <span className="text-[10px] text-slate-400 shrink-0 ml-1">32p</span>
                                                        </div>
                                                        <div className="text-[11px] text-slate-500 truncate mt-0.5">Bên mình có chuỗi 5 cửa hàng...</div>
                                                    </div>
                                                    {selectedConvId === 'web' && (
                                                        <div className="w-1.5 h-1.5 rounded-full bg-blue-600 shrink-0" />
                                                    )}
                                                </div>

                                                {/* Item 4: Email */}
                                                <div
                                                    className={`nk-mock-conv-row ${selectedConvId === 'email' ? 'active' : ''}`}
                                                    onClick={() => setSelectedConvId('email')}
                                                >
                                                    <div className="w-8 h-8 rounded-full bg-amber-100 text-amber-600 font-bold text-xs flex items-center justify-center flex-shrink-0">
                                                        E
                                                    </div>
                                                    <div className="flex-1 min-w-0">
                                                        <div className="flex items-center justify-between">
                                                            <span className="font-bold text-xs text-slate-900 truncate">Thùy Trang (Email)</span>
                                                            <span className="text-[10px] text-slate-400 shrink-0 ml-1">1h</span>
                                                        </div>
                                                        <div className="text-[11px] text-slate-500 truncate mt-0.5">Xin gửi bảng giá chiết khấu...</div>
                                                    </div>
                                                    {selectedConvId === 'email' && (
                                                        <div className="w-1.5 h-1.5 rounded-full bg-blue-600 shrink-0" />
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        {/* Column 3: Dynamic Active Chat Pane */}
                                        <div className="nk-mock-chat-pane">
                                            {/* Chat Pane Header */}
                                            <div className="nk-mock-chat-header">
                                                <div className="flex items-center gap-2.5 min-w-0">
                                                    <div className={`w-8 h-8 rounded-full ${currentConv.avatarBg} font-bold text-xs flex items-center justify-center shrink-0`}>
                                                        {currentConv.avatarText}
                                                    </div>
                                                    <div className="min-w-0">
                                                        <div className="text-xs font-bold text-slate-900 truncate flex items-center gap-1.5">
                                                            <span>{currentConv.name}</span>
                                                            <span className={`text-[9px] px-1.5 py-0.2 rounded border font-semibold ${currentConv.channelBadgeColor}`}>
                                                                {currentConv.channelBadge}
                                                            </span>
                                                        </div>
                                                        <div className="text-[10px] text-slate-400 truncate">{currentConv.status}</div>
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-2 shrink-0">
                                                    <span className="text-[10px] px-2 py-1 rounded-md bg-slate-100 text-slate-700 font-semibold cursor-pointer hover:bg-slate-200 transition-colors">
                                                        Gán cho ▾
                                                    </span>
                                                    <span className="text-slate-400 text-xs cursor-pointer hover:text-slate-600">•••</span>
                                                </div>
                                            </div>

                                            {/* Messages Scroll Area */}
                                            <div className="nk-mock-chat-scroll">
                                                {/* Customer Message */}
                                                <div className="nk-mock-msg-bubble customer">
                                                    <div>{currentConv.customerMsg}</div>
                                                    <div className="text-[9px] text-slate-400 text-right mt-1">{currentConv.customerMsgTime}</div>
                                                </div>

                                                {/* AI Suggestion Banner */}
                                                <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-blue-50/80 border border-blue-200/70 text-[11px] text-blue-700">
                                                    <Sparkles size={13} className="text-blue-600 shrink-0" />
                                                    <span className="truncate font-medium">
                                                        <strong className="font-bold">AI Gợi ý:</strong> {currentConv.aiSuggestion}
                                                    </span>
                                                </div>

                                                {/* Agent Response */}
                                                <div className="nk-mock-msg-bubble agent">
                                                    <div>{currentConv.agentMsg}</div>
                                                    <div className="text-[9px] text-blue-200 text-right mt-1">{currentConv.agentMsgTime}</div>
                                                </div>

                                                {/* Customer Follow-up */}
                                                <div className="nk-mock-msg-bubble customer">
                                                    <div>{currentConv.customerFollowUp}</div>
                                                    <div className="text-[9px] text-slate-400 text-right mt-1">{currentConv.customerFollowUpTime}</div>
                                                </div>

                                                {/* Product Card Attachment */}
                                                <div className="flex items-center gap-3 p-2.5 rounded-xl bg-white border border-slate-200/80 shadow-sm max-w-[260px]">
                                                    <div className="w-10 h-10 rounded-lg bg-amber-50 flex items-center justify-center text-xl shrink-0">
                                                        {currentConv.productEmoji}
                                                    </div>
                                                    <div className="min-w-0 flex-1">
                                                        <div className="text-[11px] font-bold text-slate-900 truncate">{currentConv.productTitle}</div>
                                                        <div className="text-[10px] text-blue-600 font-semibold">{currentConv.productPrice}</div>
                                                    </div>
                                                </div>
                                            </div>

                                            {/* Input Bar */}
                                            <div className="nk-mock-input-bar">
                                                <span className="text-slate-400 text-xs">Nhập tin nhắn hoặc gõ / để gọi mẫu câu...</span>
                                                <div className="flex items-center gap-2.5 text-slate-400">
                                                    <Paperclip size={14} className="cursor-pointer hover:text-slate-600" />
                                                    <Smile size={14} className="cursor-pointer hover:text-slate-600" />
                                                    <div className="w-6 h-6 rounded-md bg-blue-600 text-white flex items-center justify-center cursor-pointer hover:bg-blue-700 transition-colors shadow-sm">
                                                        <Send size={11} />
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* Floating card Bottom-Left: AI Assistant */}
                                <div className="nk-floating-ai-card">
                                    <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold shadow-sm">
                                        <Sparkles size={16} />
                                    </div>
                                    <div>
                                        <div className="text-xs font-bold text-slate-900">AI Assistant</div>
                                        <div className="text-[11px] text-slate-500">Trả lời tự động, soạn nháp thông minh</div>
                                    </div>
                                </div>

                                {/* Floating card Bottom-Right: Quản lý đội ngũ */}
                                <div className="nk-floating-team-card">
                                    <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center font-bold shadow-sm">
                                        <Users size={16} />
                                    </div>
                                    <div>
                                        <div className="text-xs font-bold text-slate-900">Quản lý đội ngũ</div>
                                        <div className="text-[11px] text-slate-500">Phân công ca trực, theo dõi SLA</div>
                                        <div className="flex items-center -space-x-1.5 mt-1">
                                            <div className="w-4 h-4 rounded-full bg-slate-300 border border-white text-[8px] flex items-center justify-center font-bold">A</div>
                                            <div className="w-4 h-4 rounded-full bg-blue-400 border border-white text-[8px] flex items-center justify-center font-bold text-white">B</div>
                                            <div className="w-4 h-4 rounded-full bg-emerald-400 border border-white text-[8px] flex items-center justify-center font-bold text-white">C</div>
                                            <span className="text-[9px] text-slate-400 pl-2 font-semibold">+3</span>
                                        </div>
                                    </div>
                                </div>

                                {/* Handwritten Note with Sketch Arrow */}
                                <div className="nk-sketch-arrow-note hidden xl:flex">
                                    <svg width="42" height="50" viewBox="0 0 42 50" fill="none" xmlns="http://www.w3.org/2000/svg">
                                        <path d="M28 46C34 32 30 18 10 6M10 6L12 16M10 6L20 8" stroke="#3b82f6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                                    </svg>
                                    <span className="nk-handwritten text-center mt-1" style={{ fontSize: '13px', lineHeight: 1.3, whiteSpace: 'nowrap' }}>
                                        Tập trung<br />vào điều quan trọng<br />hơn
                                    </span>
                                </div>
                            </div>
                        </div>

                        {/* Bottom Full-Width Hero Channel Strip (from media_1789043342772.png) */}
                        <div className="nk-hero-bottom-strip-v3">
                            <div className="nk-hero-strip-title">
                                TÍCH HỢP ĐA KÊNH, TẤT CẢ TRONG MỘT NƠI
                            </div>

                            <div className="nk-hero-strip-content">
                                {/* Left Note with Arrow */}
                                <div className="nk-hero-note-left">
                                    <span className="nk-handwritten">
                                        Từ nhiều kênh<br />về một inbox duy nhất
                                    </span>
                                    <svg width="36" height="24" viewBox="0 0 36 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                        <path d="M4 18C12 12 24 8 32 6M32 6L24 4M32 6L28 14" stroke="#3b82f6" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                                    </svg>
                                </div>

                                {/* 5 Channel Pills */}
                                <div className="nk-hero-channel-pills">
                                    <span className="nk-hero-channel-pill">
                                        <Globe2 size={15} className="text-blue-600" /> Website
                                    </span>
                                    <span className="nk-hero-channel-pill">
                                        <MessageCircle size={15} className="text-blue-500" /> Zalo
                                    </span>
                                    <span className="nk-hero-channel-pill">
                                        <span className="font-black text-blue-700">f</span> Facebook
                                    </span>
                                    <span className="nk-hero-channel-pill">
                                        <Mail size={15} className="text-amber-500" /> Email
                                    </span>
                                    <span className="nk-hero-channel-pill">
                                        <Zap size={15} className="text-rose-500" /> API / Webhook
                                    </span>
                                </div>

                                {/* Right Note with Arrow */}
                                <div className="nk-hero-note-right">
                                    <svg width="36" height="24" viewBox="0 0 36 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                        <path d="M32 18C24 12 12 8 4 6M4 6L12 4M4 6L8 14" stroke="#3b82f6" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                                    </svg>
                                    <span className="nk-handwritten">
                                        Kết nối mọi khách hàng<br />Tăng trưởng bền vững
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>
                </section>

                {/* =========================================================================
                   BRAND MARQUEE SOCIAL PROOF STRIP
                   ========================================================================= */}
                <section className="nk-marquee-section">
                    <div className="nk-marquee-title">
                        ĐƯỢC HƠN 2.500+ DOANH NGHIỆP BÁN LẺ, THƯƠNG MẠI & DỊCH VỤ TIN DÙNG
                    </div>
                    <div className="nk-marquee-wrapper">
                        <div className="nk-marquee-track">
                            <span className="nk-marquee-item">⭐ Coolmate</span>
                            <span className="nk-marquee-item">⭐ Juno Fashion</span>
                            <span className="nk-marquee-item">⭐ The Coffee House</span>
                            <span className="nk-marquee-item">⭐ Routine Studio</span>
                            <span className="nk-marquee-item">⭐ Aristino Luxury</span>
                            <span className="nk-marquee-item">⭐ Katinat Saigon</span>
                            <span className="nk-marquee-item">⭐ Vascara Store</span>
                            <span className="nk-marquee-item">⭐ Tokyolife</span>
                            <span className="nk-marquee-item">⭐ CellphoneS</span>
                            <span className="nk-marquee-item">⭐ Owen Fashion</span>
                        </div>
                        <div className="nk-marquee-track" aria-hidden="true">
                            <span className="nk-marquee-item">⭐ Coolmate</span>
                            <span className="nk-marquee-item">⭐ Juno Fashion</span>
                            <span className="nk-marquee-item">⭐ The Coffee House</span>
                            <span className="nk-marquee-item">⭐ Routine Studio</span>
                            <span className="nk-marquee-item">⭐ Aristino Luxury</span>
                            <span className="nk-marquee-item">⭐ Katinat Saigon</span>
                            <span className="nk-marquee-item">⭐ Vascara Store</span>
                            <span className="nk-marquee-item">⭐ Tokyolife</span>
                            <span className="nk-marquee-item">⭐ CellphoneS</span>
                            <span className="nk-marquee-item">⭐ Owen Fashion</span>
                        </div>
                    </div>
                </section>

                {/* =========================================================================
                   SECTION 2 — PROCESS: "QUY TRÌNH RÕ RÀNG" (IMAGE media_1789043359616.png)
                   ========================================================================= */}
                <section className="nk-process-section-v3" id="process">
                    <div className="nk-container relative">
                        {/* Handwritten Note Left - Cleanly placed on wide displays to prevent text overlap */}
                        <div className="absolute left-2 2xl:left-6 top-4 hidden 2xl:flex items-center gap-2 text-left pointer-events-none z-10 opacity-90">
                            <span className="nk-handwritten text-blue-600">
                                Từ tin nhắn<br />đến trải nghiệm tốt hơn!
                            </span>
                            <svg width="32" height="28" viewBox="0 0 32 28" fill="none" xmlns="http://www.w3.org/2000/svg">
                                <path d="M4 4C14 12 24 20 28 24M28 24L18 24M28 24L24 16" stroke="#3b82f6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                        </div>

                        {/* Handwritten Note Right with Lightning icon */}
                        <div className="absolute right-2 2xl:right-6 top-2 hidden 2xl:flex flex-col items-end text-right pointer-events-none z-10 opacity-90">
                            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center shadow-sm mb-2">
                                <Zap size={20} className="fill-blue-500 text-blue-600" />
                            </div>
                            <span className="nk-handwritten text-blue-600">
                                Quy trình chuẩn<br />Hiệu quả vượt trội!
                            </span>
                            <svg width="28" height="24" viewBox="0 0 28 24" fill="none" xmlns="http://www.w3.org/2000/svg" className="mt-1">
                                <path d="M24 4C16 10 10 18 6 22M6 22L16 22M6 22L10 14" stroke="#3b82f6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                        </div>

                        <div className="nk-header-center">
                            <div className="nk-badge-pill">
                                <Layers size={14} className="text-blue-600" />
                                <span>Quy trình rõ ràng</span>
                            </div>

                            <h2 className="text-3xl lg:text-4xl font-extrabold text-slate-900 tracking-tight leading-tight max-w-3xl mx-auto">
                                Một quy trình xử lý xuyên suốt từ lúc{' '}
                                <span className="text-highlight">khách nhắn đến khi hoàn tất</span>
                            </h2>

                            <p className="nk-section-sub-v2 max-w-2xl mx-auto mt-3 text-slate-600">
                                Không sót thông tin, không trả lời sai chính sách, mọi hội thoại đều được kiểm soát và ghi nhận.
                            </p>
                        </div>

                        {/* 6 Connected Steps */}
                        <div className="nk-process-steps-wrapper">
                            <div className="nk-process-steps-line" />
                            <div className="nk-process-steps-grid">
                                {/* Step 1 */}
                                <div className="nk-process-step-card">
                                    <div className="nk-process-step-num">1</div>
                                    <div className="nk-process-step-icon">
                                        <MessageSquare size={20} />
                                    </div>
                                    <div className="nk-process-step-title">Khách nhắn tin</div>
                                    <div className="nk-process-step-desc">
                                        Gửi từ Website, Zalo, Facebook hoặc Email.
                                    </div>
                                </div>

                                {/* Step 2 */}
                                <div className="nk-process-step-card">
                                    <div className="nk-process-step-num">2</div>
                                    <div className="nk-process-step-icon">
                                        <Layers size={20} />
                                    </div>
                                    <div className="nk-process-step-title">Inbox hợp nhất</div>
                                    <div className="nk-process-step-desc">
                                        Tự động đưa vào hàng đợi chung của workspace.
                                    </div>
                                </div>

                                {/* Step 3 */}
                                <div className="nk-process-step-card">
                                    <div className="nk-process-step-num">3</div>
                                    <div className="nk-process-step-icon">
                                        <Users size={20} />
                                    </div>
                                    <div className="nk-process-step-title">Phân công tự động</div>
                                    <div className="nk-process-step-desc">
                                        Routing theo ca trực, nhóm chuyên trách hoặc SLA.
                                    </div>
                                </div>

                                {/* Step 4 */}
                                <div className="nk-process-step-card">
                                    <div className="nk-process-step-num">4</div>
                                    <div className="nk-process-step-icon">
                                        <FileText size={20} />
                                    </div>
                                    <div className="nk-process-step-title">AI tra cứu KB</div>
                                    <div className="nk-process-step-desc">
                                        Đọc tri thức nội bộ và gợi ý câu trả lời chuẩn xác.
                                    </div>
                                </div>

                                {/* Step 5 */}
                                <div className="nk-process-step-card">
                                    <div className="nk-process-step-num">5</div>
                                    <div className="nk-process-step-icon">
                                        <Send size={20} />
                                    </div>
                                    <div className="nk-process-step-title">Agent kiểm tra & gửi</div>
                                    <div className="nk-process-step-desc">
                                        Agent duyệt nhanh câu trả lời trước khi gửi cho khách.
                                    </div>
                                </div>

                                {/* Step 6 */}
                                <div className="nk-process-step-card">
                                    <div className="nk-process-step-num">6</div>
                                    <div className="nk-process-step-icon">
                                        <BarChart3 size={20} />
                                    </div>
                                    <div className="nk-process-step-title">Lưu log & Báo cáo</div>
                                    <div className="nk-process-step-desc">
                                        Ghi nhận tốc độ phản hồi và theo dõi chỉ số SLA.
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </section>

                {/* =========================================================================
                   SECTION 3 — CORE FEATURES: "MỌI CÔNG CỤ CẦN THIẾT CHO ĐỘI NGŨ CSKH" (IMAGE media_1789043359616.png)
                   ========================================================================= */}
                <section className="nk-core-features-section-v3" id="core-features">
                    <div className="nk-container">
                        <div className="nk-header-center mb-8">
                            <div className="nk-badge-pill">
                                <Puzzle size={14} className="text-blue-600" />
                                <span>Tính năng cốt lõi</span>
                            </div>

                            <h2 className="text-3xl lg:text-4xl font-extrabold text-slate-900 tracking-tight leading-tight">
                                Mọi công cụ cần thiết cho đội ngũ CSKH
                            </h2>
                        </div>

                        <div className="nk-core-features-grid">
                            {/* Left Column: Text & Bullets */}
                            <div className="nk-core-features-left">
                                <h3 className="text-2xl lg:text-3xl font-bold text-slate-900 mb-4">
                                    Inbox hợp nhất
                                </h3>
                                <p className="text-slate-600 leading-relaxed text-base mb-6">
                                    Xem hội thoại, lịch sử khách hàng, file đính kèm, ghi chú nội bộ và người phụ trách trong một màn hình duy nhất. Không phải chuyển tab hay đăng nhập nhiều tài khoản riêng lẻ.
                                </p>

                                <div className="nk-core-features-list">
                                    <div className="nk-core-features-item">
                                        <div className="nk-core-check-icon">
                                            <Check size={14} />
                                        </div>
                                        <span>Gom Website, Zalo cá nhân, Fanpage và Email</span>
                                    </div>

                                    <div className="nk-core-features-item">
                                        <div className="nk-core-check-icon">
                                            <Check size={14} />
                                        </div>
                                        <span>Xem toàn bộ lịch sử tương tác của từng khách hàng</span>
                                    </div>

                                    <div className="nk-core-features-item">
                                        <div className="nk-core-check-icon">
                                            <Check size={14} />
                                        </div>
                                        <span>Ghi chú nội bộ giữa các agent mà khách không thấy</span>
                                    </div>
                                </div>
                            </div>

                            {/* Right Column: High-Fidelity Mockup with Note */}
                            <div className="relative">
                                {/* Handwritten Note Top-Right */}
                                <div className="absolute -top-10 right-4 hidden md:flex items-center gap-2">
                                    <span className="nk-handwritten">
                                        Tất cả hội thoại<br />trong một nơi!
                                    </span>
                                    <svg width="32" height="28" viewBox="0 0 32 28" fill="none" xmlns="http://www.w3.org/2000/svg">
                                        <path d="M4 4C14 12 24 20 28 24M28 24L18 24M28 24L24 16" stroke="#3b82f6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                                    </svg>
                                </div>

                                <div className="nk-core-inbox-mockup">
                                    <div className="nk-mock-window-grid">
                                        {/* Mini Sidebar */}
                                        <div className="nk-mock-sidebar bg-slate-900 text-white p-3 hidden sm:flex flex-col justify-between" style={{ width: '130px' }}>
                                            <div>
                                                <div className="flex items-center gap-2 mb-4 px-1">
                                                    <div className="w-6 h-6 rounded-md bg-blue-600 flex items-center justify-center font-bold text-xs text-white">N</div>
                                                    <span className="text-xs font-bold text-slate-100">NemarkChat</span>
                                                </div>
                                                <div className="space-y-1">
                                                    <div className="nk-mock-nav-item active text-[11px] py-1.5 px-2 rounded bg-blue-600/30 text-blue-400 font-semibold flex items-center justify-between">
                                                        <span className="flex items-center gap-1.5"><MessageCircle size={12} /> Hội thoại</span>
                                                        <span className="bg-blue-600 text-white rounded-full px-1 text-[9px]">12</span>
                                                    </div>
                                                    <div className="nk-mock-nav-item text-[11px] py-1.5 px-2 rounded text-slate-400 flex items-center gap-1.5">
                                                        <Users size={12} /> Khách hàng
                                                    </div>
                                                    <div className="nk-mock-nav-item text-[11px] py-1.5 px-2 rounded text-slate-400 flex items-center gap-1.5">
                                                        <FileText size={12} /> Tri thức
                                                    </div>
                                                    <div className="nk-mock-nav-item text-[11px] py-1.5 px-2 rounded text-slate-400 flex items-center gap-1.5">
                                                        <BarChart3 size={12} /> Báo cáo
                                                    </div>
                                                    <div className="nk-mock-nav-item text-[11px] py-1.5 px-2 rounded text-slate-400 flex items-center gap-1.5">
                                                        <Lock size={12} /> Cài đặt
                                                    </div>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Conversation List */}
                                        <div className="nk-mock-conv-list border-r border-slate-100 p-2.5 bg-slate-50/50" style={{ width: '220px' }}>
                                            <div className="text-xs font-bold text-slate-800 mb-2">Hội thoại</div>
                                            <div className="flex items-center gap-1 mb-2 border-b border-slate-200 pb-1.5 text-[10px]">
                                                <span className="font-bold text-blue-600 border-b-2 border-blue-600 pb-1">Tất cả (12)</span>
                                                <span className="text-slate-400">Chưa xử lý (3)</span>
                                                <span className="text-slate-400">Đang xử lý (6)</span>
                                            </div>
                                            <div className="relative mb-2">
                                                <Search size={11} className="absolute left-2 top-2 text-slate-400" />
                                                <input type="text" placeholder="Tìm kiếm khách hàng, tin nhắn..." className="w-full bg-white border border-slate-200 rounded text-[10px] pl-6 pr-2 py-1" readOnly />
                                            </div>
                                            <div className="space-y-1.5">
                                                <div className="p-2 rounded-lg bg-blue-50/80 border border-blue-100">
                                                    <div className="flex items-center justify-between mb-1">
                                                        <div className="flex items-center gap-1.5">
                                                            <div className="w-5 h-5 rounded-full bg-blue-600 text-white font-bold text-[9px] flex items-center justify-center">NA</div>
                                                            <span className="text-[11px] font-bold text-slate-900">Nguyễn Văn An</span>
                                                            <span className="text-[9px] bg-blue-100 text-blue-600 rounded px-1 font-semibold">Zalo</span>
                                                        </div>
                                                        <span className="text-[9px] text-slate-400">10:24</span>
                                                    </div>
                                                    <div className="text-[10px] text-slate-600 truncate">Cho mình hỏi sản phẩm này có sẵn kho chưa?</div>
                                                </div>

                                                <div className="p-2 rounded-lg bg-white border border-slate-100">
                                                    <div className="flex items-center justify-between mb-1">
                                                        <div className="flex items-center gap-1.5">
                                                            <div className="w-5 h-5 rounded-full bg-cyan-600 text-white font-bold text-[9px] flex items-center justify-center">TM</div>
                                                            <span className="text-[11px] font-semibold text-slate-800">Trần Thị Mai</span>
                                                            <span className="text-[9px] bg-indigo-100 text-indigo-600 rounded px-1 font-semibold">Facebook</span>
                                                        </div>
                                                        <span className="text-[9px] text-slate-400">09:15</span>
                                                    </div>
                                                    <div className="text-[10px] text-slate-500 truncate">Cảm ơn shop đã giao hàng nhanh...</div>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Active Chat Pane */}
                                        <div className="nk-mock-chat-pane flex-1 p-3 bg-white flex flex-col justify-between">
                                            <div className="border-b border-slate-100 pb-2.5 mb-3 flex items-center justify-between">
                                                <div className="flex items-center gap-2">
                                                    <div className="text-xs font-bold text-slate-900">Nguyễn Văn An</div>
                                                    <span className="text-[9px] bg-blue-100 text-blue-600 rounded px-1 font-semibold">Zalo</span>
                                                    <span className="text-[9px] bg-amber-50 text-amber-700 border border-amber-200 rounded px-1.5 py-0.5 font-semibold">Khách quen VIP</span>
                                                    <span className="text-[9px] text-slate-400 cursor-pointer">+ Thêm tag</span>
                                                </div>
                                                <div className="flex items-center gap-2">
                                                    <span className="text-[10px] bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded font-medium border border-emerald-200">Đang xử lý ▾</span>
                                                    <Info size={13} className="text-slate-400 cursor-pointer" />
                                                </div>
                                            </div>

                                            <div className="space-y-2.5 flex-1">
                                                <div className="nk-mock-msg-bubble customer text-[11px] bg-slate-100 text-slate-800 p-2.5 rounded-xl rounded-tl-none max-w-[80%]">
                                                    <div>Cho mình hỏi sản phẩm này có sẵn kho chưa?</div>
                                                    <div className="text-[9px] text-slate-400 text-right mt-1">10:24</div>
                                                </div>

                                                <div className="nk-mock-msg-bubble agent text-[11px] bg-blue-600 text-white p-2.5 rounded-xl rounded-tr-none max-w-[85%] ml-auto">
                                                    <div>Dạ, sản phẩm hiện vẫn còn hàng ạ. Anh/chị có thể đặt ngay, bên em sẽ giao trong hôm nay!</div>
                                                    <div className="text-[9px] text-blue-200 text-right mt-1 flex items-center justify-end gap-1">
                                                        10:25 <span>✓✓</span>
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between text-slate-400 text-xs">
                                                <span>Nhập tin nhắn...</span>
                                                <div className="flex items-center gap-2 text-slate-400">
                                                    <Paperclip size={13} />
                                                    <Smile size={13} />
                                                    <div className="w-5 h-5 rounded bg-blue-600 text-white flex items-center justify-center">
                                                        <Send size={10} />
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </section>

                {/* =========================================================================
                   SECTION 4 — GUIDED SETUP: "KHỞI TẠO CÓ HƯỚNG DẪN" (IMAGE media_1789043053143.png)
                   ========================================================================= */}
                <section className="nk-guided-setup-v3" id="guided-start">
                    <div className="nk-container">
                        <div className="nk-header-center relative">
                            <div className="nk-badge-pill">
                                <Sparkles size={14} className="text-blue-600" />
                                <span>Bắt đầu dễ dàng</span>
                            </div>

                            <h2 className="text-3xl lg:text-4xl font-extrabold text-slate-900 tracking-tight leading-tight">
                                Khởi tạo có hướng dẫn —{' '}
                                <span className="text-highlight">Không cần biết mọi thứ ngay từ đầu.</span>
                            </h2>

                            <p className="nk-section-sub-v2 max-w-2xl mx-auto mt-3 text-slate-600">
                                Hệ thống hỗ trợ từng bước từ kết nối kênh đến huấn luyện AI. Không kỹ thuật, không phức tạp.
                            </p>
                        </div>

                        <div className="nk-guided-grid-v3">
                            {/* Left Column: 3 Selectable Option Cards */}
                            <div className="nk-guided-options-list">
                                {/* Option 1 */}
                                <div
                                    className={`nk-guided-option-card ${selectedGuidedOption === 'controlled' ? 'active' : ''}`}
                                    onClick={() => setSelectedGuidedOption('controlled')}
                                >
                                    <div className="option-number-badge">01</div>
                                    <div className="option-info">
                                        <div className="option-title">AI có kiểm soát</div>
                                        <div className="option-desc">
                                            Huấn luyện AI theo tài liệu nội bộ của bạn. Chỉ trả lời trong phạm vi cho phép, tự động chuyển nhân viên khi gặp ca khó.
                                        </div>
                                    </div>
                                </div>

                                {/* Option 2 - Active by default */}
                                <div
                                    className={`nk-guided-option-card ${selectedGuidedOption === 'context' ? 'active' : ''}`}
                                    onClick={() => setSelectedGuidedOption('context')}
                                >
                                    <div className="option-number-badge">02</div>
                                    <div className="option-info">
                                        <div className="option-title">Một ngữ cảnh</div>
                                        <div className="option-desc">
                                            Khách nhắn từ Shopee hôm nay, mai nhắn qua Zalo — lịch sử vẫn liền mạch. Đội ngũ không phải hỏi lại từ đầu.
                                        </div>
                                    </div>
                                </div>

                                {/* Option 3 */}
                                <div
                                    className={`nk-guided-option-card ${selectedGuidedOption === 'ordered' ? 'active' : ''}`}
                                    onClick={() => setSelectedGuidedOption('ordered')}
                                >
                                    <div className="option-number-badge">03</div>
                                    <div className="option-info">
                                        <div className="option-title">Kết nối có thứ tự</div>
                                        <div className="option-desc">
                                            Bắt đầu từ kênh quan trọng nhất: Zalo, Fanpage hoặc Web chat. Mở rộng dần theo tốc độ phát triển của doanh nghiệp.
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Right Column: High-Fidelity Interactive Preview Card */}
                            <div className="relative">
                                {/* Handwritten Sketch Note */}
                                <div className="nk-guided-sketch-note">
                                    <span className="nk-handwritten">
                                        Bắt đầu đơn giản —<br />Vận hành hiệu quả!
                                    </span>
                                    <svg width="40" height="28" viewBox="0 0 40 28" fill="none" xmlns="http://www.w3.org/2000/svg">
                                        <path d="M4 4C14 12 28 20 36 24M36 24L26 24M36 24L32 16" stroke="#3b82f6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                                    </svg>
                                </div>

                                <div className="nk-setup-interactive-preview">
                                    <div className="preview-top-badge">
                                        <span className="step-tag">Bước 2/3</span>
                                        <span className="step-name">Một ngữ cảnh duy nhất</span>
                                    </div>

                                    <div className="preview-context-tag">
                                        <span className="text-xs text-blue-400 font-semibold">Khách hàng từ Shopee → Zalo</span>
                                        <span className="status-dot-green" />
                                    </div>

                                    {/* Timeline Messages Preview */}
                                    <div className="preview-chat-timeline">
                                        <div className="timeline-item">
                                            <div className="timeline-time">10:15 • Shopee</div>
                                            <div className="timeline-bubble customer">Shop còn áo polo màu be size L không ạ?</div>
                                        </div>

                                        <div className="timeline-item">
                                            <div className="timeline-time">10:16 • AI Nemark</div>
                                            <div className="timeline-bubble bot">Dạ còn 2 chiếc ạ! Em giữ cho mình nhé?</div>
                                        </div>

                                        <div className="timeline-item">
                                            <div className="timeline-time">Hôm sau 09:30 • Zalo</div>
                                            <div className="timeline-bubble customer">Mình vừa nhắn Zalo nè, ship giúp mình về Cầu Giấy nhé! SĐT: 0987.xxx.xxx</div>
                                        </div>

                                        <div className="timeline-item">
                                            <div className="timeline-time">09:31 • AI Nemark</div>
                                            <div className="timeline-bubble ai-highlight">
                                                ✦ Tự động nhận diện: Khách hỏi áo polo be size L trên Shopee hôm qua. Đã lưu địa chỉ & tạo đơn dự thảo cho nhân viên kiểm tra!
                                            </div>
                                        </div>
                                    </div>

                                    <div className="preview-action-row">
                                        <button type="button" className="preview-action-btn">
                                            <span>Xem cách AI đồng bộ ngữ cảnh</span>
                                            <ArrowRight size={14} />
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </section>

                {/* =========================================================================
                   SECTION 5 — AUTOMATION: "KHÔNG CHỈ TRẢ LỜI CHAT" (IMAGE media_1789043059154.png)
                   ========================================================================= */}
                <section className="nk-automation-section-v3" id="ai-automation">
                    <div className="nk-container">
                        <div className="nk-header-center">
                            <div className="nk-badge-pill">
                                <Zap size={14} className="text-blue-600" />
                                <span>Hành động thông minh</span>
                            </div>

                            <h2 className="text-3xl lg:text-4xl font-extrabold text-slate-900 tracking-tight leading-tight">
                                Không chỉ trả lời chat —{' '}
                                <span className="text-highlight">biến dữ liệu thành hành động</span>
                            </h2>

                            <p className="nk-section-sub-v2 max-w-2xl mx-auto mt-3 text-slate-600">
                                AI không dừng lại ở câu trả lời văn bản. Nó phân loại khách, kích hoạt chiến dịch, đồng bộ dữ liệu và cảnh báo theo thời gian thực.
                            </p>
                        </div>

                        {/* 4 Feature Action Cards Grid */}
                        <div className="nk-automation-grid-v3 mt-12">
                            {/* Card 1 */}
                            <div className="nk-automation-card-v3">
                                <div className="card-icon-wrap bg-blue-50 text-blue-600">
                                    <Bot size={22} />
                                </div>
                                <h3>AI CSKH có kiểm soát</h3>
                                <p>
                                    Tư vấn tự động, trả lời theo tài liệu nội bộ, tự phát hiện câu hỏi khó để chuyển giao nhân viên mượt mà.
                                </p>
                                <div className="card-badge-tag blue">
                                    Tỷ lệ trả lời chính xác 94%
                                </div>
                            </div>

                            {/* Card 2 */}
                            <div className="nk-automation-card-v3">
                                <div className="card-icon-wrap bg-purple-50 text-purple-600">
                                    <Mail size={22} />
                                </div>
                                <h3>Email Campaign tự động</h3>
                                <p>
                                    Gửi email tiếp nối sau cuộc chat, phân nhóm theo nhu cầu thực tế, cá nhân hóa từng nội dung gửi.
                                </p>
                                <div className="card-badge-tag purple">
                                    Tăng 35% tỷ lệ mở mail
                                </div>
                            </div>

                            {/* Card 3 */}
                            <div className="nk-automation-card-v3">
                                <div className="card-icon-wrap bg-emerald-50 text-emerald-600">
                                    <Globe2 size={22} />
                                </div>
                                <h3>Public AI API cho lập trình viên</h3>
                                <p>
                                    Tích hợp AI vào website, app, CRM nội bộ qua REST API và Webhook mở, sẵn sàng mở rộng không giới hạn.
                                </p>
                                <div className="card-badge-tag emerald">
                                    Tài liệu API đầy đủ
                                </div>
                            </div>

                            {/* Card 4 */}
                            <div className="nk-automation-card-v3">
                                <div className="card-icon-wrap bg-amber-50 text-amber-600">
                                    <Radio size={22} />
                                </div>
                                <h3>Radar tín hiệu khách hàng</h3>
                                <p>
                                    Phát hiện tín hiệu mua hàng, khiếu nại, khách tiềm năng rời bỏ để đội ngũ xử lý ngay lập tức.
                                </p>
                                <div className="card-badge-tag amber">
                                    Cảnh báo tức thì
                                </div>
                            </div>
                        </div>

                        {/* Bottom CTA Card Banner */}
                        <div className="nk-automation-bottom-banner mt-12">
                            <div className="banner-content">
                                <h3>Thử bằng dữ liệu doanh nghiệp của bạn</h3>
                                <p>Tải lên tài liệu mẫu hoặc kết nối fanpage để xem AI hoạt động ngay trong 3 phút.</p>
                            </div>
                            <div className="banner-actions">
                                <Link href="/auth/register" className="nk-btn-primary-v2">
                                    <span>Bắt đầu trải nghiệm</span>
                                    <ArrowRight size={16} />
                                </Link>
                                <a href="#core-features" className="nk-btn-secondary-v2">
                                    <Play size={14} className="fill-slate-700" />
                                    <span>Xem video demo 2 phút</span>
                                </a>
                            </div>
                        </div>
                    </div>
                </section>

                {/* =========================================================================
                   SECTION 6 — PAIN POINTS: "VẤN ĐỀ VẬN HÀNH THỰC TẾ" (IMAGE media_1789043065283.png)
                   ========================================================================= */}
                <section className="nk-pain-section-v3" id="solutions">
                    <div className="nk-container relative">
                        {/* Handwritten Note Right */}
                        <div className="absolute right-0 2xl:right-4 top-0 hidden xl:flex items-center gap-2 pointer-events-none z-10">
                            <svg width="36" height="28" viewBox="0 0 36 28" fill="none" xmlns="http://www.w3.org/2000/svg">
                                <path d="M32 4C24 12 14 20 4 24M4 24L14 24M4 24L8 16" stroke="#3b82f6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                            <span className="nk-handwritten text-left">
                                Đừng để mất đơn<br />vì phản hồi chậm!
                            </span>
                        </div>

                        <div className="nk-header-center">
                            <div className="nk-badge-pill">
                                <Info size={14} className="text-blue-600" />
                                <span>Thực trạng vận hành</span>
                            </div>

                            <h2 className="text-3xl lg:text-4xl font-extrabold text-slate-900 tracking-tight leading-tight">
                                Vấn đề vận hành thực tế —{' '}
                                <span className="text-highlight">Khách hàng đang nhắn ở quá nhiều nơi</span>
                            </h2>

                            <p className="nk-section-sub-v2 max-w-2xl mx-auto mt-3 text-slate-600">
                                Quá tải tin nhắn, sót đơn, thông tin rời rạc — những vấn đề khiến doanh nghiệp mất khách mỗi ngày.
                            </p>
                        </div>

                        {/* 3 Large Problem Cards Grid */}
                        <div className="nk-pain-grid-v3 mt-12">
                            {/* Problem Card 01 */}
                            <div className="nk-pain-card-v3">
                                <div className="pain-card-num">01</div>
                                <div className="pain-card-body">
                                    <h3>Khách hỏi giá xong im lặng, nhân viên quên chăm sóc lại</h3>
                                    <p>
                                        Không có hệ thống nhắc nhở tự động, nhân viên chỉ tập trung vào khách đang nhắn mà bỏ quên hàng trăm khách tiềm năng đã từng hỏi mua trước đó.
                                    </p>
                                    <div className="pain-stat-pill">
                                        Hơn 40% khách hàng mất đi vì thiếu follow-up
                                    </div>
                                </div>
                            </div>

                            {/* Problem Card 02 (Featured Active) */}
                            <div className="nk-pain-card-v3 active">
                                <div className="pain-featured-badge">Vấn đề lớn nhất</div>
                                <div className="pain-card-num">02</div>
                                <div className="pain-card-body">
                                    <h3>Tin nhắn đến cùng lúc trên Zalo, Facebook, Shopee — nhân viên trả lời không kịp</h3>
                                    <p>
                                        Mở hàng chục tab trình duyệt, chuyển qua lại liên tục khiến nhân viên quá tải, nhầm lẫn thông tin khách hàng và phản hồi chậm trễ trong giờ cao điểm.
                                    </p>
                                    <div className="pain-stat-pill active">
                                        Thời gian chờ đợi trung bình lên tới 45 phút
                                    </div>
                                </div>
                            </div>

                            {/* Problem Card 03 */}
                            <div className="nk-pain-card-v3">
                                <div className="pain-card-num">03</div>
                                <div className="pain-card-body">
                                    <h3>Nhân viên mới không thuộc chính sách, trả lời sai hoặc phải hỏi lại quản lý liên tục</h3>
                                    <p>
                                        Quy trình đào tạo mất nhiều tuần, thông tin sản phẩm và chính sách giá thay đổi liên tục khiến câu trả lời không đồng nhất giữa các nhân sự.
                                    </p>
                                    <div className="pain-stat-pill">
                                        Mất 15-20 giờ mỗi tuần chỉ để hỗ trợ nhân viên mới
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </section>

                {/* =========================================================================
                   SECTION 7 — REALTIME MONITORING & SLA
                   ========================================================================= */}
                <section className="nk-realtime-section-v2" id="manager">
                    <div className="nk-container">
                        <div className="nk-header-center">
                            <div className="nk-badge-pill">
                                <BarChart3 size={14} className="text-blue-600" />
                                <span>Giám sát thời gian thực</span>
                            </div>
                            <h2 className="text-3xl lg:text-4xl font-extrabold text-slate-900 tracking-tight">
                                Kiểm soát chất lượng dịch vụ với <span className="text-highlight">SLA Realtime</span>
                            </h2>
                            <p className="nk-section-sub-v2 max-w-2xl mx-auto mt-3 text-slate-600">
                                Phát hiện ngay tin nhắn chờ quá hạn, theo dõi hiệu suất của từng tư vấn viên và đảm bảo không khách hàng nào bị lãng quên.
                            </p>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-12">
                            <div className="p-6 rounded-2xl bg-white border border-slate-100 shadow-sm hover:shadow-md transition-shadow">
                                <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold text-lg mb-4">
                                    ⏱
                                </div>
                                <h3 className="font-bold text-slate-900 text-lg mb-2">Đếm giờ phản hồi tức thì</h3>
                                <p className="text-slate-600 text-sm leading-relaxed">
                                    Hệ thống tự động kích hoạt bộ đếm thời gian cho mỗi tin nhắn mới và cảnh báo đổi màu theo từng cấp độ khẩn cấp.
                                </p>
                            </div>

                            <div className="p-6 rounded-2xl bg-white border border-slate-100 shadow-sm hover:shadow-md transition-shadow">
                                <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold text-lg mb-4">
                                    👥
                                </div>
                                <h3 className="font-bold text-slate-900 text-lg mb-2">Điều phối tải tự động</h3>
                                <p className="text-slate-600 text-sm leading-relaxed">
                                    Cân bằng lượng hội thoại cho các nhân sự đang online, tránh tình trạng người quá tải người ngồi không.
                                </p>
                            </div>

                            <div className="p-6 rounded-2xl bg-white border border-slate-100 shadow-sm hover:shadow-md transition-shadow">
                                <div className="w-12 h-12 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center font-bold text-lg mb-4">
                                    📈
                                </div>
                                <h3 className="font-bold text-slate-900 text-lg mb-2">Báo cáo hiệu suất trực quan</h3>
                                <p className="text-slate-600 text-sm leading-relaxed">
                                    Xuất dữ liệu chi tiết về tỷ lệ giải quyết, thời gian phản hồi trung bình và đánh giá độ hài lòng CSAT.
                                </p>
                            </div>
                        </div>
                    </div>
                </section>

                {/* =========================================================================
                   SECTION 8 — ENTERPRISE SECURITY (DARK LUXURY HIGH-TECH)
                   ========================================================================= */}
                <section className="nk-security-section-v2" id="security">
                    <div className="nk-container relative z-10">
                        <div className="nk-header-center">
                            <div className="nk-security-badge-pill">
                                <ShieldCheck size={14} className="text-blue-400" />
                                <span>Bảo mật cấp doanh nghiệp</span>
                            </div>
                            <h2 className="text-3xl lg:text-4xl font-extrabold text-white tracking-tight">
                                An toàn dữ liệu là <span className="text-blue-400 bg-gradient-to-r from-blue-400 via-sky-300 to-cyan-400 bg-clip-text text-transparent">ưu tiên hàng đầu</span>
                            </h2>
                            <p className="max-w-2xl mx-auto mt-3 text-slate-300 text-sm md:text-base leading-relaxed">
                                Tuân thủ các tiêu chuẩn bảo mật dữ liệu nghiêm ngặt, mã hóa toàn bộ dữ liệu trao đổi giữa khách hàng và doanh nghiệp.
                            </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mt-12">
                            <div className="nk-security-card">
                                <div className="nk-security-card-icon bg-blue-500/10 text-blue-400 border border-blue-500/20">
                                    <Lock size={22} />
                                </div>
                                <div className="nk-security-card-title">Mã hóa TLS 1.3 & AES-256</div>
                                <div className="nk-security-card-desc">Bảo vệ mọi dữ liệu truyền tải và lưu trữ an toàn tuyệt đối, chống rò rỉ thông tin.</div>
                            </div>

                            <div className="nk-security-card">
                                <div className="nk-security-card-icon bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                                    <Database size={22} />
                                </div>
                                <div className="nk-security-card-title">Phân quyền RBAC đa cấp</div>
                                <div className="nk-security-card-desc">Kiểm soát truy cập nghiêm ngặt theo vai trò: Admin, Manager, Agent và Audit log chi tiết.</div>
                            </div>

                            <div className="nk-security-card">
                                <div className="nk-security-card-icon bg-purple-500/10 text-purple-400 border border-purple-500/20">
                                    <Radio size={22} />
                                </div>
                                <div className="nk-security-card-title">Uptime 99.9% Cam kết</div>
                                <div className="nk-security-card-desc">Kiến trúc đa vùng sẵn sàng cao với cơ chế fallback tự động và sao lưu dữ liệu liên tục.</div>
                            </div>

                            <div className="nk-security-card">
                                <div className="nk-security-card-icon bg-amber-500/10 text-amber-400 border border-amber-500/20">
                                    <Shield size={22} />
                                </div>
                                <div className="nk-security-card-title">Tuân thủ GDPR & Nghị định 13</div>
                                <div className="nk-security-card-desc">Bảo vệ dữ liệu cá nhân theo đúng luật pháp Việt Nam và tiêu chuẩn quốc tế.</div>
                            </div>
                        </div>

                        <div className="nk-security-metrics-bar">
                            <div className="nk-security-metric-item">
                                <span className="dot" />
                                <span>100% Mã hóa dữ liệu truyền tải</span>
                            </div>
                            <div className="nk-security-metric-item">
                                <span className="dot" />
                                <span>Sao lưu tự động mỗi 1 giờ</span>
                            </div>
                            <div className="nk-security-metric-item">
                                <span className="dot" />
                                <span>Kiến trúc cô lập Workspace độc lập</span>
                            </div>
                            <div className="nk-security-metric-item">
                                <span className="dot" />
                                <span>Hỗ trợ ký NDA & SLA cấp Enterprise</span>
                            </div>
                        </div>
                    </div>
                </section>

                {/* =========================================================================
                   SECTION 9 — PRICING SECTION (ORIGINAL LUXURY DESIGN RESTORED)
                   ========================================================================= */}
                <section className="nk-section py-20" id="pricing">
                    <div className="nk-container">
                        <div className="nk-header-center">
                            <span className="nk-eyebrow">
                                <Building2 size={14} />
                                Bảng giá linh hoạt
                            </span>
                            <h2 className="nk-title-lg">Bảng giá minh bạch, tối ưu theo quy mô đội ngũ</h2>
                            <p className="nk-subtitle">
                                Chọn gói phù hợp với số lượng kênh và nhu cầu kiểm soát của doanh nghiệp.
                            </p>
                        </div>

                        {/* Working Monthly / Yearly Toggle */}
                        <div className="nk-pricing-toggle">
                            <span
                                className={`text-sm font-semibold cursor-pointer ${!isYearly ? 'text-slate-900 font-bold' : 'text-slate-500'}`}
                                onClick={() => setIsYearly(false)}
                            >
                                Thanh toán hàng tháng
                            </span>
                            <button
                                type="button"
                                className="nk-toggle-btn"
                                onClick={() => setIsYearly(!isYearly)}
                                aria-label="Chuyển đổi chu kỳ thanh toán"
                                role="switch"
                                aria-checked={isYearly}
                            >
                                <span className={`nk-toggle-opt ${!isYearly ? 'active' : ''}`}>Tháng</span>
                                <span className={`nk-toggle-opt ${isYearly ? 'active' : ''}`}>Năm (Tặng 2 tháng)</span>
                            </button>
                            <span
                                className={`text-sm font-semibold cursor-pointer ${isYearly ? 'text-blue-600 font-bold' : 'text-slate-500'}`}
                                onClick={() => setIsYearly(true)}
                            >
                                Thanh toán hàng năm
                            </span>
                        </div>

                        <div className="nk-pricing-grid">
                            {plans.map((plan) => {
                                const price = isYearly ? plan.yearlyPrice : plan.monthlyPrice;
                                return (
                                    <div
                                        key={plan.name}
                                        className={`nk-price-card ${plan.highlighted ? 'featured' : ''}`}
                                    >
                                        {plan.highlighted && (
                                            <div className="nk-price-badge">Được khuyên dùng</div>
                                        )}
                                        <div className="nk-price-name">{plan.name}</div>
                                        <div className="text-sm text-slate-500 mt-2 min-h-[40px]">{plan.desc}</div>

                                        <div className="nk-price-amount">
                                            {price ? (
                                                <>
                                                    {formatCurrency(price)}
                                                    <span> /tháng{isYearly ? ', trả theo năm' : ''}</span>
                                                </>
                                            ) : (
                                                <span>Liên hệ báo giá</span>
                                            )}
                                        </div>

                                        <div className="my-6 border-t border-slate-100 pt-6 space-y-3 flex-1">
                                            {plan.features.map((feat) => (
                                                <div key={feat} className="flex items-center gap-2.5 text-sm text-slate-700">
                                                    <Check size={16} className="text-blue-600 flex-shrink-0" />
                                                    <span>{feat}</span>
                                                </div>
                                            ))}
                                        </div>

                                        <Link
                                            href={plan.monthlyPrice ? '/auth/register' : '/contact'}
                                            className={`nk-btn w-full text-center ${plan.highlighted ? 'nk-btn-primary' : 'nk-btn-secondary'}`}
                                        >
                                            {plan.monthlyPrice ? 'Bắt đầu dùng thử' : 'Liên hệ tư vấn'}
                                        </Link>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </section>

                {/* =========================================================================
                   SECTION 10 — FAQ: "CÂU HỎI THƯỜNG GẶP" (IMAGE media_1789043363965.png)
                   ========================================================================= */}
                <section className="nk-faq-section-v3" id="faq">
                    <div className="nk-container relative">
                        {/* Handwritten Note Left */}
                        <div className="absolute left-0 2xl:left-4 top-2 hidden xl:block text-left pointer-events-none z-10">
                            <span className="nk-handwritten">
                                Mọi thắc mắc<br />đều có câu trả lời!
                            </span>
                            <svg width="28" height="24" viewBox="0 0 28 24" fill="none" xmlns="http://www.w3.org/2000/svg" className="mt-1">
                                <path d="M4 4C12 8 18 16 22 20M22 20L14 20M22 20L18 12" stroke="#3b82f6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                        </div>

                        {/* Handwritten Note Right */}
                        <div className="absolute right-0 2xl:right-4 top-4 hidden xl:block text-right pointer-events-none z-10">
                            <span className="nk-handwritten">
                                Triển khai dễ dàng<br />Đồng hành dài lâu
                            </span>
                            <div className="text-blue-400 font-mono text-sm mt-0.5">\\ \\</div>
                        </div>

                        <div className="nk-header-center">
                            <div className="nk-badge-pill">
                                <HelpCircle size={14} className="text-blue-600" />
                                <span>Giải đáp thắc mắc</span>
                            </div>

                            <h2 className="text-3xl lg:text-4xl font-extrabold text-slate-900 tracking-tight leading-tight">
                                Câu hỏi <span className="text-highlight">thường gặp</span>
                            </h2>
                        </div>

                        {/* 7 Accordion Items List */}
                        <div className="nk-faq-list-v3 mt-10">
                            {faqItems.map((item, idx) => {
                                const isOpen = openFaqIndex === idx;
                                const ItemIcon = item.icon;
                                return (
                                    <div key={item.q} className={`nk-faq-card-v3 ${isOpen ? 'open' : ''}`}>
                                        <button
                                            type="button"
                                            className="nk-faq-trigger-v3"
                                            onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                                            aria-expanded={isOpen}
                                        >
                                            <div className="nk-faq-trigger-left">
                                                <div className="nk-faq-item-icon">
                                                    <ItemIcon size={18} />
                                                </div>
                                                <span className="nk-faq-item-title">{item.q}</span>
                                            </div>
                                            <div className="nk-faq-toggle-btn">
                                                {isOpen ? <ChevronUp size={16} /> : <Plus size={16} />}
                                            </div>
                                        </button>

                                        {isOpen && (
                                            <div className="nk-faq-answer-v3">
                                                {item.a}
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </section>

                {/* =========================================================================
                   SECTION 11 — LIGHT CTA BANNER (IMAGE media_1789042242162.png)
                   ========================================================================= */}
                <section className="nk-cta-light-banner-v3" id="demo">
                    <div className="nk-container">
                        <div className="nk-cta-light-card">
                            {/* Left: Text & Action Form */}
                            <div className="nk-cta-light-left">
                                <div className="nk-cta-badge">BẮT ĐẦU NGAY HÔM NAY</div>
                                <h2 className="nk-cta-heading">
                                    Trải nghiệm NemarkChat miễn phí
                                </h2>
                                <p className="nk-cta-sub">
                                    Tạo workspace, kết nối kênh và khám phá sức mạnh AI trong 15 phút.
                                </p>

                                <div className="nk-cta-perks">
                                    <span>
                                        <Check size={16} className="text-blue-600" /> Không cần thẻ thanh toán
                                    </span>
                                    <span>
                                        <Check size={16} className="text-blue-600" /> Có sẵn dữ liệu demo
                                    </span>
                                    <span>
                                        <Check size={16} className="text-blue-600" /> Hỗ trợ 1:1 trong quá trình triển khai
                                    </span>
                                </div>

                                <div className="nk-cta-buttons">
                                    <Link href="/auth/register" className="nk-btn-primary-v2">
                                        <span>Bắt đầu miễn phí</span>
                                        <ArrowRight size={16} />
                                    </Link>
                                    <a href="#core-features" className="nk-btn-secondary-v2">
                                        <Play size={14} className="fill-slate-700" />
                                        <span>Xem hướng dẫn 5 bước</span>
                                    </a>
                                </div>
                            </div>

                            {/* Right: Mockup with Channel Icons & Floating Pills */}
                            <div className="nk-cta-light-right">
                                <div className="nk-sketch-top-right">
                                    <span className="nk-handwritten">Biến hội thoại<br />thành doanh thu</span>
                                    <svg width="32" height="24" viewBox="0 0 32 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                        <path d="M28 4C20 8 10 16 4 20M4 20L12 20M4 20L8 12" stroke="#3b82f6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                                    </svg>
                                </div>

                                <div className="nk-cta-preview-box">
                                    {/* Mini Channels Strip */}
                                    <div className="nk-cta-channel-col">
                                        <div className="channel-icon-circle zalo" title="Zalo">💬</div>
                                        <div className="channel-icon-circle fb" title="Facebook">f</div>
                                        <div className="channel-icon-circle mail" title="Email">✉</div>
                                        <div className="channel-icon-circle web" title="Website">🌐</div>
                                    </div>

                                    {/* Center Chat Box */}
                                    <div className="nk-cta-center-chat">
                                        <div className="flex items-center gap-1.5 mb-2">
                                            <div className="w-5 h-5 rounded-full bg-blue-600 text-white font-bold text-[10px] flex items-center justify-center">N</div>
                                            <span className="text-[11px] font-bold text-slate-800">NemarkChat</span>
                                        </div>
                                        <div className="text-[11px] text-slate-700 bg-slate-100 p-2 rounded-lg rounded-tl-none leading-relaxed">
                                            Xin chào! 👋 Tôi có thể hỗ trợ gì cho bạn?
                                        </div>
                                        <div className="w-16 h-2 bg-slate-200 rounded mt-2 animate-pulse" />
                                        <div className="w-24 h-2 bg-slate-200 rounded mt-1 animate-pulse" />
                                    </div>

                                    {/* Right Floating Pills */}
                                    <div className="nk-cta-floating-pills">
                                        <div className="floating-pill-item">
                                            <span className="text-amber-500">⚡</span>
                                            <span>Trả lời tự động bằng AI</span>
                                        </div>
                                        <div className="floating-pill-item">
                                            <span className="text-blue-500">👥</span>
                                            <span>Quản lý đa kênh</span>
                                        </div>
                                        <div className="floating-pill-item">
                                            <span className="text-emerald-500">📊</span>
                                            <span>Theo dõi SLA realtime</span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </section>
            </main>

            {/* =========================================================================
               FOOTER: MODERN LIGHT 6-COLUMN FOOTER (IMAGE media_1789042242162.png)
               ========================================================================= */}
            <footer className="nk-light-footer-v3">
                <div className="nk-container">
                    <div className="nk-light-footer-grid">
                        {/* Column 1: Brand & Trust Card */}
                        <div className="nk-light-footer-brand">
                            <Link href="/" className="flex items-center gap-2">
                                <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center font-bold">
                                    <MessageCircle size={18} />
                                </div>
                                <span className="text-lg font-black tracking-tight text-slate-900">
                                    Nemark<span className="text-blue-600">Chat</span>
                                </span>
                            </Link>

                            <p className="text-xs text-slate-500 leading-relaxed max-w-xs mt-2">
                                Nền tảng CSKH đa kênh, AI và tự động hóa dành cho doanh nghiệp Việt Nam.
                            </p>

                            <div className="flex items-center gap-2 mt-4">
                                <a href="https://facebook.com" target="_blank" rel="noreferrer" className="w-7 h-7 rounded-full bg-slate-100 hover:bg-blue-600 text-slate-600 hover:text-white flex items-center justify-center text-xs transition-colors font-bold">f</a>
                                <a href="https://youtube.com" target="_blank" rel="noreferrer" className="w-7 h-7 rounded-full bg-slate-100 hover:bg-rose-600 text-slate-600 hover:text-white flex items-center justify-center text-xs transition-colors">▶</a>
                                <a href="https://linkedin.com" target="_blank" rel="noreferrer" className="w-7 h-7 rounded-full bg-slate-100 hover:bg-blue-500 text-slate-600 hover:text-white flex items-center justify-center text-xs transition-colors font-bold">in</a>
                                <a href="https://tiktok.com" target="_blank" rel="noreferrer" className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-900 text-slate-600 hover:text-white flex items-center justify-center text-xs transition-colors font-bold">d</a>
                                <a href="https://nemarkchat.com" target="_blank" rel="noreferrer" className="w-7 h-7 rounded-full bg-slate-100 hover:bg-cyan-600 text-slate-600 hover:text-white flex items-center justify-center text-xs transition-colors">🌐</a>
                            </div>

                            {/* Trust Stats Card */}
                            <div className="nk-trust-stats-card-v3">
                                <div className="trust-shield-icon">
                                    <ShieldCheck size={20} />
                                </div>
                                <div>
                                    <div className="text-[11px] text-slate-500 font-medium">Doanh nghiệp tin dùng</div>
                                    <strong>1.000+</strong>
                                    <div className="text-[11px] text-slate-400">Teams đang sử dụng NemarkChat</div>
                                </div>
                            </div>
                        </div>

                        {/* Column 2: Sản phẩm */}
                        <div className="nk-light-footer-col">
                            <h3>Sản phẩm</h3>
                            <ul>
                                <li><a href="#hero">Inbox hợp nhất</a></li>
                                <li><a href="#ai-automation">AI Knowledge Base</a></li>
                                <li><a href="#ai-automation">Email Campaign</a></li>
                                <li><a href="#ai-automation">Public AI API</a></li>
                                <li><a href="#ai-automation">Radar tín hiệu</a></li>
                                <li><a href="#core-features">Tích hợp</a></li>
                                <li><a href="#pricing">Bảng giá</a></li>
                                <li><Link href="/changelog">Cập nhật tính năng</Link></li>
                            </ul>
                        </div>

                        {/* Column 3: Tài nguyên */}
                        <div className="nk-light-footer-col">
                            <h3>Tài nguyên</h3>
                            <ul>
                                <li><Link href="/help">Trung tâm trợ giúp</Link></li>
                                <li><Link href="/help">Hướng dẫn sử dụng</Link></li>
                                <li><Link href="/help">Video hướng dẫn</Link></li>
                                <li><Link href="/blog">Blog / Kiến thức CSKH</Link></li>
                                <li><Link href="/blog">Case study</Link></li>
                                <li><Link href="/help">API Documentation</Link></li>
                                <li><Link href="/status">Trạng thái hệ thống</Link></li>
                            </ul>
                        </div>

                        {/* Column 4: Công ty */}
                        <div className="nk-light-footer-col">
                            <h3>Công ty</h3>
                            <ul>
                                <li><Link href="/about">Về chúng tôi</Link></li>
                                <li><Link href="/about">Tuyển dụng</Link></li>
                                <li><Link href="/blog">Tin tức</Link></li>
                                <li><Link href="/contact">Liên hệ</Link></li>
                                <li><Link href="/contact">Chương trình đối tác</Link></li>
                            </ul>
                        </div>

                        {/* Column 5: Pháp lý */}
                        <div className="nk-light-footer-col">
                            <h3>Pháp lý</h3>
                            <ul>
                                <li><Link href="/security">Trung tâm Bảo mật</Link></li>
                                <li><Link href="/privacy">Chính sách Quyền riêng tư</Link></li>
                                <li><Link href="/terms">Điều khoản sử dụng</Link></li>
                                <li><Link href="/data-processing">Thỏa thuận Xử lý Dữ liệu (DPA)</Link></li>
                            </ul>
                        </div>

                        {/* Column 6: Newsletter & Support Box */}
                        <div>
                            <div className="nk-newsletter-box-v3">
                                <h4>Nhận cập nhật mới nhất</h4>
                                <p>Tính năng, hướng dẫn và câu chuyện thực tế từ NemarkChat.</p>
                                <form onSubmit={(e) => { e.preventDefault(); alert('Cảm ơn bạn đã đăng ký nhận bản tin!'); }}>
                                    <div className="nk-newsletter-input-wrap">
                                        <input type="email" placeholder="Nhập email của bạn" required />
                                        <button type="submit" aria-label="Đăng ký nhận bản tin">
                                            <Send size={14} />
                                        </button>
                                    </div>
                                </form>
                                <div className="flex items-center gap-1 text-[11px] text-slate-500 mt-2 font-medium">
                                    <Check size={12} className="text-blue-600" />
                                    <span>Không spam. Chỉ những nội dung hữu ích.</span>
                                </div>
                            </div>

                            <div
                                className="nk-support-box-v3 cursor-pointer hover:border-blue-400 hover:shadow-md transition-all group"
                                onClick={openAdminLiveChat}
                                title="Bấm để mở khung chat trực tiếp với Admin hoặc AI Hỗ trợ"
                            >
                                <div className="support-icon group-hover:bg-blue-600 group-hover:text-white transition-colors">
                                    <Headphones size={20} />
                                </div>
                                <div>
                                    <div className="flex items-center gap-1.5">
                                        <span className="text-[11px] font-bold text-slate-900 uppercase tracking-wide">Cần hỗ trợ?</span>
                                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                                    </div>
                                    <button
                                        type="button"
                                        className="text-xs font-semibold text-blue-600 hover:underline block mt-0.5 text-left cursor-pointer"
                                    >
                                        Chat trực tuyến ngay ▾
                                    </button>
                                    <div className="text-[10px] text-slate-400 mt-0.5">support@nemarkchat.vn • 08:00 - 20:00</div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Partner Logos Strip & 3 Stat Pills */}
                    <div className="nk-partner-metrics-bar-v3">
                        <div className="nk-partner-logos-group">
                            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block w-full mb-1">
                                Được tin tưởng bởi nhiều doanh nghiệp Việt Nam
                            </span>
                            <span className="nk-partner-logo-item font-black tracking-tight text-lg text-slate-700">FPT</span>
                            <span className="nk-partner-logo-item font-black lowercase tracking-tighter text-lg text-slate-700">viettel</span>
                            <span className="nk-partner-logo-item font-bold tracking-widest text-base text-slate-700">MISA</span>
                            <span className="nk-partner-logo-item font-black tracking-tight text-base text-slate-700">TOPCV</span>
                            <span className="nk-partner-logo-item font-extrabold lowercase tracking-tight text-base text-slate-700">haravan</span>
                            <span className="nk-partner-logo-item font-black tracking-tight text-lg text-slate-700">Sapo</span>
                        </div>

                        <div className="nk-partner-stats-pills">
                            <div className="nk-partner-stat-pill">
                                <div className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                                <strong>99.9%</strong>
                                <span>Thời gian hoạt động</span>
                            </div>

                            <div className="nk-partner-stat-pill">
                                <div className="w-5 h-5 rounded-md bg-blue-50 text-blue-600 flex items-center justify-center font-bold text-[10px]">
                                    👥
                                </div>
                                <strong>1.000+</strong>
                                <span>Doanh nghiệp tin dùng</span>
                            </div>

                            <div className="nk-partner-stat-pill">
                                <div className="text-amber-400 text-sm leading-none">★</div>
                                <strong>4.9/5</strong>
                                <span>Đánh giá từ khách hàng</span>
                            </div>
                        </div>
                    </div>

                    {/* Sub-footer bottom bar */}
                    <div className="nk-bottom-bar-v3">
                        <div>© 2026 NemarkChat. Tất cả quyền được bảo lưu.</div>
                        <div className="nk-bottom-bar-links">
                            <Link href="/help">Sơ đồ trang web</Link>
                            <span className="text-slate-300">|</span>
                            <div className="flex items-center gap-1 cursor-pointer">
                                <span>Ngôn ngữ:</span>
                                <strong className="text-slate-700">Tiếng Việt ▾</strong>
                            </div>
                            <button
                                type="button"
                                className="nk-scroll-top-btn"
                                onClick={scrollToTop}
                                aria-label="Cuộn lên đầu trang"
                            >
                                <ArrowUp size={16} />
                            </button>
                        </div>
                    </div>
                </div>
            </footer>
        </div>
    );
}
