import React from 'react';
import Link from 'next/link';
import {
    BarChart3,
    Bot,
    CheckCircle2,
    ChevronRight,
    Layers,
    LockKeyhole,
    MessageCircle,
    MessageSquare,
    Smartphone,
    Users,
} from 'lucide-react';

interface AuthLayoutProps {
    children: React.ReactNode;
}

const proofCards = [
    {
        icon: MessageSquare,
        label: 'Inbox hợp nhất',
        desc: 'Web chat, Facebook, Email, Zalo',
        iconBg: 'rgba(37, 99, 235, 0.16)',
        iconBorder: 'rgba(59, 130, 246, 0.3)',
        iconColor: '#60a5fa',
    },
    {
        icon: Bot,
        label: 'AI hỗ trợ agent',
        desc: 'Gợi ý trả lời và tự động hóa CSKH',
        iconBg: 'rgba(168, 85, 247, 0.16)',
        iconBorder: 'rgba(168, 85, 247, 0.3)',
        iconColor: '#c084fc',
    },
    {
        icon: Smartphone,
        label: 'Zalo vận hành',
        desc: 'Kết nối phiên chăm sóc khách hàng',
        iconBg: 'rgba(6, 182, 212, 0.16)',
        iconBorder: 'rgba(6, 182, 212, 0.3)',
        iconColor: '#38bdf8',
    },
];

const statCards = [
    { icon: Layers, value: '4+ kênh', label: 'trong một inbox', color: '#60a5fa' },
    { icon: BarChart3, value: 'SLA live', label: 'ưu tiên đúng việc', color: '#818cf8' },
    { icon: Users, value: 'AI + người', label: 'tiếp quản liền mạch', color: '#38bdf8' },
];

export default function AuthLayout({ children }: AuthLayoutProps) {
    return (
        <div
            className="auth-shell"
            style={{
                minHeight: '100vh',
                display: 'grid',
                gridTemplateColumns: 'minmax(460px, 1fr) minmax(500px, 1.08fr)',
                background: '#f8fafc',
                fontFamily: 'var(--font-sans)',
            }}
        >
            {/* =========================================================================
               LEFT PANEL — DARK PRODUCT & BRAND SHOWCASE (IMAGE media_1789047649138.png)
               ========================================================================= */}
            <section
                className="auth-product-panel"
                style={{
                    minHeight: '100vh',
                    padding: '44px 48px 36px',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    background:
                        'radial-gradient(circle at 100% 15%, rgba(37, 99, 235, 0.28) 0%, transparent 45%), radial-gradient(circle at 95% 70%, rgba(99, 102, 241, 0.14) 0%, transparent 40%), #070d1e',
                    color: '#fff',
                    position: 'relative',
                    overflow: 'hidden',
                }}
            >
                {/* Decorative glowing curved line / aura on the right border */}
                <div
                    style={{
                        position: 'absolute',
                        right: -100,
                        top: 40,
                        width: 320,
                        height: 320,
                        borderRadius: '50%',
                        border: '1px solid rgba(59, 130, 246, 0.22)',
                        boxShadow: '0 0 60px rgba(59, 130, 246, 0.18) inset',
                        pointerEvents: 'none',
                    }}
                />

                {/* Top Row: Brand & Handwritten Note */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', zIndex: 2 }}>
                    <Link href="/" style={{ display: 'flex', alignItems: 'center', gap: 12, textDecoration: 'none' }}>
                        <div
                            style={{
                                width: 42,
                                height: 42,
                                borderRadius: 12,
                                background: 'linear-gradient(135deg, #3b82f6, #6366f1)',
                                display: 'grid',
                                placeItems: 'center',
                                boxShadow: '0 4px 14px rgba(37, 99, 235, 0.35)',
                                flexShrink: 0,
                            }}
                        >
                            <MessageCircle size={22} color="#ffffff" style={{ fill: '#ffffff' }} />
                        </div>
                        <div>
                            <div style={{ fontSize: 20, fontWeight: 900, lineHeight: 1.1, color: '#ffffff', letterSpacing: '-0.02em' }}>
                                NemarkChat
                            </div>
                            <div style={{ color: '#94a3b8', fontSize: 11.5, fontWeight: 600, marginTop: 2 }}>
                                Omnichannel Customer Operations
                            </div>
                        </div>
                    </Link>

                    {/* Handwritten Note Top-Right */}
                    <div
                        className="nk-handwritten hidden sm:block"
                        style={{
                            color: '#60a5fa',
                            fontSize: 14.5,
                            transform: 'rotate(-7deg)',
                            textAlign: 'right',
                            lineHeight: 1.25,
                        }}
                    >
                        Từ hội thoại<br />đến tăng trưởng
                    </div>
                </div>

                {/* Center Block: Main Pitch & 3 Action Cards */}
                <div style={{ margin: 'auto 0', maxWidth: 580, zIndex: 2 }}>
                    <h1
                        style={{
                            margin: 0,
                            fontSize: 44,
                            lineHeight: 1.15,
                            fontWeight: 900,
                            letterSpacing: '-0.03em',
                            color: '#ffffff',
                        }}
                    >
                        Mỗi cuộc trò chuyện<br />đều có người phụ trách.
                    </h1>
                    <p
                        style={{
                            margin: '18px 0 0',
                            color: '#94a3b8',
                            fontSize: 15,
                            lineHeight: 1.7,
                            maxWidth: 520,
                        }}
                    >
                        Gom Zalo, Facebook, website và email vào một nơi. Phân phối cho đúng team,
                        theo dõi SLA và để AI xử lý phần lặp lại mà không làm mất ngữ cảnh khách hàng.
                    </p>

                    {/* 3 Action Cards */}
                    <div className="auth-proof-list" style={{ display: 'grid', gap: 12, marginTop: 32 }}>
                        {proofCards.map((item) => {
                            const Icon = item.icon;
                            return (
                                <div
                                    className="auth-proof-item"
                                    key={item.label}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        padding: '13px 18px',
                                        borderRadius: 16,
                                        border: '1px solid rgba(255, 255, 255, 0.08)',
                                        background: 'rgba(255, 255, 255, 0.035)',
                                        backdropFilter: 'blur(10px)',
                                        transition: 'all 0.2s ease',
                                    }}
                                >
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                                        <div
                                            style={{
                                                width: 42,
                                                height: 42,
                                                borderRadius: 12,
                                                background: item.iconBg,
                                                border: `1px solid ${item.iconBorder}`,
                                                display: 'grid',
                                                placeItems: 'center',
                                                color: item.iconColor,
                                                flexShrink: 0,
                                            }}
                                        >
                                            <Icon size={20} />
                                        </div>
                                        <div>
                                            <div style={{ fontSize: 14.5, fontWeight: 800, color: '#ffffff' }}>{item.label}</div>
                                            <div style={{ color: '#94a3b8', fontSize: 12, marginTop: 2 }}>{item.desc}</div>
                                        </div>
                                    </div>
                                    <ChevronRight size={18} color="#64748b" />
                                </div>
                            );
                        })}
                    </div>

                    {/* 3 Value Stats (Bottom Row) */}
                    <div
                        className="auth-stat-list"
                        style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(3, 1fr)',
                            gap: 12,
                            marginTop: 20,
                        }}
                    >
                        {statCards.map((st) => {
                            const Icon = st.icon;
                            return (
                                <div
                                    className="auth-stat-item"
                                    key={st.label}
                                    style={{
                                        padding: '12px 14px',
                                        borderRadius: 14,
                                        background: 'rgba(255, 255, 255, 0.035)',
                                        border: '1px solid rgba(255, 255, 255, 0.08)',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 10,
                                    }}
                                >
                                    <Icon size={18} color={st.color} style={{ flexShrink: 0 }} />
                                    <div>
                                        <div style={{ fontSize: 14, fontWeight: 850, color: '#ffffff' }}>{st.value}</div>
                                        <div style={{ color: '#94a3b8', fontSize: 11, marginTop: 1 }}>{st.label}</div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>

                {/* Bottom Footer Tagline */}
                <div
                    style={{
                        textAlign: 'center',
                        fontSize: 10.5,
                        fontWeight: 700,
                        letterSpacing: '0.16em',
                        color: '#475569',
                        textTransform: 'uppercase',
                        zIndex: 2,
                        marginTop: 20,
                    }}
                >
                    NEMARKCHAT &nbsp; • &nbsp; KHÁCH HÀNG LÀ TRUNG TÂM &nbsp; • &nbsp; AI LÀ ĐỒNG ĐỘI
                </div>
            </section>

            {/* =========================================================================
               RIGHT PANEL — CLEAN AUTH CARD & HANDWRITTEN NOTE (IMAGE media_1789047649138.png)
               ========================================================================= */}
            <section
                className="auth-form-panel"
                style={{
                    minHeight: '100vh',
                    display: 'flex',
                    flexDirection: 'column',
                    background: '#f8fafc',
                    position: 'relative',
                }}
            >
                {/* Header: Back link & Security Badge */}
                <header
                    className="auth-header"
                    style={{
                        height: 72,
                        padding: '0 40px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                    }}
                >
                    <Link
                        className="auth-back-link"
                        href="/"
                        style={{
                            color: '#475569',
                            textDecoration: 'none',
                            fontSize: 13.5,
                            fontWeight: 700,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 6,
                            transition: 'color 0.15s ease',
                        }}
                    >
                        <span>←</span> Về trang giới thiệu
                    </Link>

                    <span
                        className="auth-security-note"
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 6,
                            color: '#64748b',
                            fontSize: 12.5,
                            fontWeight: 650,
                        }}
                    >
                        <LockKeyhole size={14} color="#64748b" />
                        Phiên đăng nhập bảo mật
                    </span>
                </header>

                {/* Main Form Center */}
                <main
                    className="auth-main"
                    style={{
                        flex: 1,
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'center',
                        alignItems: 'center',
                        padding: '24px 28px 48px',
                        position: 'relative',
                    }}
                >
                    <div className="auth-content" style={{ width: '100%', maxWidth: 460 }}>
                        {children}

                        {/* Trust info note */}
                        <div
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: 8,
                                marginTop: 22,
                                color: '#64748b',
                                fontSize: 12,
                                fontWeight: 550,
                            }}
                        >
                            <CheckCircle2 size={15} color="#10b981" style={{ flexShrink: 0 }} />
                            <span>Dành cho khách thuê workspace và đội vận hành CSKH</span>
                        </div>
                    </div>

                    {/* Bottom Right Handwritten Note with Underline */}
                    <div
                        className="auth-handwritten-bottom hidden sm:block"
                        style={{
                            position: 'absolute',
                            right: 40,
                            bottom: 24,
                            textAlign: 'right',
                        }}
                    >
                        <div
                            className="nk-handwritten"
                            style={{
                                color: '#60a5fa',
                                fontSize: 14.5,
                                transform: 'rotate(-5deg)',
                                lineHeight: 1.25,
                            }}
                        >
                            Trải nghiệm<br />tốt hơn mỗi ngày
                        </div>
                        <svg
                            width="42"
                            height="8"
                            viewBox="0 0 42 8"
                            fill="none"
                            style={{ marginTop: 2, marginLeft: 'auto', display: 'block' }}
                        >
                            <path d="M2 5C12 2 30 2 40 6" stroke="#60a5fa" strokeWidth="2" strokeLinecap="round" />
                        </svg>
                    </div>
                </main>
            </section>

            <style jsx global>{`
                .auth-proof-item:hover {
                    background: rgba(255, 255, 255, 0.06) !important;
                    border-color: rgba(59, 130, 246, 0.3) !important;
                }
                .auth-back-link:hover {
                    color: #2563eb !important;
                }
                @media (max-width: 960px) {
                    .auth-product-panel { display: none !important; }
                    .auth-shell { grid-template-columns: 1fr !important; }
                    .auth-handwritten-bottom { display: none !important; }
                    .auth-form-panel { min-height: 100dvh !important; }
                }
                @media (max-width: 560px) {
                    .auth-header { height: 60px !important; padding: 0 20px !important; }
                    .auth-security-note { display: none !important; }
                    .auth-main { padding: 20px 16px 32px !important; }
                    .auth-content { max-width: 100% !important; }
                    .auth-content .enterprise-card { padding: 28px 20px !important; border-radius: 18px !important; }
                }
            `}</style>
        </div>
    );
}
