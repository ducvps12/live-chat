# NemarkChat V3 - Kien truc va ke hoach phat hanh

## 1. Muc tieu V3

NemarkChat V3 la mot SaaS CSKH da tenant, gom bon be mat san pham duoc van hanh trong cung mot he thong:

1. **Public site**: landing, noi dung san pham, bang gia, lien he va tai lieu phap ly.
2. **Client workspace**: inbox da kenh, CRM, san pham, don hang, AI, bao cao va thanh toan.
3. **Admin control plane**: quan tri user, workspace, doanh thu, ha tang, secret va cau hinh he thong.
4. **AI control plane**: OpenAI-compatible gateway, RAG tu Kho tri thuc, quota theo goi va auto-reply da kenh.

Tieu chi hoan thanh V3:

- Cung mot build phuc vu `nemarkchat.com` va `api.nemarkchat.com` qua Nginx.
- Moi man hinh dung duoc o desktop, tablet va mobile, khong tran ngang ngoai y muon.
- Cau hinh van hanh thay doi tu Admin Panel, khong sua truc tiep database.
- AI co health check, provider fallback ro rang, quota, audit va co che agent tiep quan.
- Tat ca route nhay cam co authentication, authorization, validation va rate limit phu hop.
- Co policy phat hanh: Dieu khoan, Quyen rieng tu, Bao mat, Xu ly du lieu, Su dung chap nhan duoc va Hoan tien.

## 2. Stack va topology

| Lop | Cong nghe | Trach nhiem |
| --- | --- | --- |
| Edge | Cloudflare + Nginx | TLS, domain routing, WebSocket, cache static, security headers |
| Web | Next.js Pages Router + React 19 | SSR/CSR public site, workspace va Admin UI |
| API | Express 5 | REST API, auth, webhook va OpenAI-compatible gateway |
| Realtime | Socket.IO | Cap nhat inbox, trang thai agent va thong bao |
| Data | MariaDB + Prisma | Du lieu tenant, billing, message, AI config va audit |
| AI local | Ollama + `qwen2.5:7b` | Provider mac dinh tren may chu hien tai |
| AI cloud | OpenAI Chat Completions | Provider tuy chon khi Admin cung cap API key |

Topology production:

```text
Browser / Channel webhook
        |
        v
Cloudflare (nemarkchat.com, api.nemarkchat.com)
        |
        v
Nginx :80/:443
        |
        v
Next.js + Express + Socket.IO :4001
        |                 |
        v                 v
MariaDB :3306       AI provider adapter
                          |
                 +--------+--------+
                 |                 |
             Ollama :11434     OpenAI API
```

## 3. Cau truc source muc tieu

Giai doan V3 giu Pages Router de han che rui ro release. File page chi lam composition; logic duoc dua dan vao feature va module.

```text
src/
  bootstrap/                 # Khoi dong web/API/realtime, lifecycle, graceful shutdown
  config/                    # Doc env va cau hinh typed, khong chua secret hard-code
  infra/                     # Prisma, Socket.IO, logger, cache va provider clients
  middlewares/               # Auth, RBAC, tenant scope, validation, rate limit, error
  modules/                   # Backend theo bounded context
    ai/                      # Provider adapter + OpenAI-compatible gateway
    auth/                    # Session, OAuth, password reset
    chatbot/                 # Bot, scenario, RAG orchestration, response policy
    conversation/            # Inbox, message, routing va auto-reply trigger
    knowledge/               # Knowledge Base ingestion va retrieval
    subscription/            # Plan, quota, invoice va payment
    workspace/               # Tenant, member, settings va channel config
    admin/                   # Control-plane APIs va SystemSetting
    ...                      # Zalo, Facebook, email, lead, order, product
  features/                  # Frontend theo workflow
    landing/
    auth/
    workspace-shell/
    inbox/
    ai-agent/
    knowledge/
    billing/
    admin/
  components/
    ui/                      # Primitive dung chung: button, field, table, dialog
    layout/                  # Public, auth, workspace va admin shell
    feedback/                # Empty, error, loading, toast, status
  services/                  # Typed browser API clients, khong chua business logic
  lib/                       # HTTP base, hooks, formatter va pure utilities
  pages/                     # Route entry mong; khong goi Prisma/provider truc tiep
  styles/
    tokens.css               # Color, spacing, type, radius, shadow, z-index
    globals.css
    responsive.css
  types/                     # Shared DTO va view model
prisma/
  schema.prisma
  migrations/
public/
  images/
  widget/
docs/
  ARCHITECTURE_V3.md
  RUNBOOK_PRODUCTION.md
  API_CONTRACT.md
```

### Quy tac phu thuoc

```text
pages -> features -> services -> HTTP API
components/ui -> khong import feature hay page

routes -> controller -> service -> repository -> Prisma
service -> provider adapter / domain service
repository -> khong chua business rule
module A -> khong truy cap repo cua module B; goi public service cua B
```

Moi backend module nen co:

```text
<module>/
  <module>.routes.ts
  <module>.controller.ts
  <module>.service.ts
  <module>.validation.ts
  <module>.types.ts
  repos/
  __tests__/
```

## 4. So huu du lieu va tenant isolation

| Nhom | Bang chinh | Owner | Dieu kien bat buoc |
| --- | --- | --- | --- |
| Identity | User, Session | auth | Session revocation, role check |
| Tenant | Workspace, WorkspaceMember | workspace | Moi query theo `workspaceId` va membership |
| Inbox | Conversation, Message, Visitor | conversation | Channel idempotency, audit sender |
| Channels | ZaloAccount, ZaloMessage, FBPage, EmailAccount | channel module | Encrypt token, verify webhook |
| AI | AIBot, KnowledgeEntry, Workspace.settings | chatbot/knowledge | Scope theo workspace, quota truoc generate |
| Commerce | Lead, Product, Order | commerce module | Scope workspace va role |
| Billing | Subscription, Invoice | subscription | Idempotent payment reconciliation |
| Platform config | SystemSetting | admin | Admin only, mask/encrypt secret |

Khong chap nhan endpoint workspace chi dua vao id tu client. Moi route phai xac minh:

1. User da dang nhap.
2. Workspace dang active.
3. User la member cua workspace.
4. Role co quyen voi hanh dong.
5. Tat ca query con deu kem `workspaceId`.

## 5. Ma tran route san pham

### Public va phap ly

| Route | Muc dich | Breakpoint bat buoc |
| --- | --- | --- |
| `/` | Landing va CTA | 360, 430, 768, 1024, 1440, 1920 |
| `/about`, `/blog`, `/changelog` | Cong ty/noi dung | Mobile + desktop |
| `/help`, `/contact`, `/status` | Ho tro | Mobile + desktop |
| `/terms`, `/privacy` | Dieu khoan va quyen rieng tu | Mobile + desktop |
| `/security`, `/data-processing` | Bao mat va xu ly du lieu | Mobile + desktop |
| `/acceptable-use`, `/refund` | Su dung va hoan tien | Mobile + desktop |

### Auth va client

| Route | Quyen | Chuc nang |
| --- | --- | --- |
| `/auth/*` | Public | Login, register, reset password, OAuth |
| `/workspace` | Auth | Chon/tao workspace |
| `/workspace/:id` | Member | Dashboard van hanh |
| `/workspace/:id/inbox` | Agent | Inbox da kenh, tiep quan AI |
| `/workspace/:id/chatbot` | Admin/owner | Bot, AI runtime, quota, test |
| `/workspace/:id/knowledge` | Admin/agent | Kho tri thuc va RAG |
| `/workspace/:id/billing` | Owner | Plan, invoice, payment |
| `/workspace/:id/settings` | Owner/admin | Team, channel, workspace config |

### Admin control plane

| Khu vuc | Data/hanh dong |
| --- | --- |
| Dashboard | Tenant, user, message, revenue, uptime, AI health |
| Users | Profile, role, workspace, session, khoa/mo tai khoan |
| Workspaces | Plan, quota, member, channel, active state |
| Revenue/Invoice | Tong hop giao dich, hoa don, doi soat |
| Auto Bank | Tai khoan nhan tien, API token masked, reconciliation |
| System | CPU/RAM/process/database/socket/provider health |
| Traffic/Cron | Request metric, uptime check va job status |
| Settings | Branding, domain, OAuth, reCAPTCHA, payment, AI provider |

## 6. Luong AI auto-response

```text
Tin nhan den
  -> channel adapter xac thuc webhook va chong trung
  -> conversation service luu message
  -> kiem tra bot active cho channel
  -> kiem tra human takeover/cooldown/business rule
  -> kiem tra subscription + AI quota
  -> scenario deterministic
  -> Knowledge Base retrieval (RAG)
  -> tao system prompt + lich su hoi thoai gioi han
  -> AI provider adapter (Ollama hoac OpenAI)
  -> output guard: rong, do dai, ngon ngu, fallback
  -> luu bot message + usage + provider/model/latency
  -> channel adapter gui tra loi
  -> Socket.IO cap nhat inbox
```

### Provider strategy

- `AI_PROVIDER=auto`: dung OpenAI khi co key, neu khong dung Ollama.
- `AI_PROVIDER=ollama`: local `qwen2.5:7b`, khong dua key cho workspace.
- `AI_PROVIDER=openai`: goi `https://api.openai.com/v1` voi key do Admin quan ly.
- Workspace chi tro toi `https://api.nemarkchat.com/v1`; gateway tu chon provider that.
- External gateway can Bearer token; internal service khong goi vong qua public domain.

### “Training” trong V3

V3 khong fine-tune `gpt-5`; kien thuc doanh nghiep duoc cap nhat bang RAG:

1. Nguoi dung nhap FAQ/chinh sach/san pham vao Kho tri thuc.
2. He thong chuan hoa va lap chi muc theo workspace.
3. Moi tin nhan truy xuat doan lien quan va dua vao context.
4. Scenario xu ly cau hoi co quy tac; AI xu ly ngon ngu tu nhien.
5. Cau tra loi bi danh dau sai duoc dua vao hang doi cai thien tri thuc.

### Guardrail release

- Khong auto-reply khi agent vua tra loi trong 60 giay.
- Cooldown theo conversation va idempotency theo incoming message id.
- Gioi han context, token, timeout va so lan retry.
- Fallback an toan khi provider offline hoac quota het.
- Khong tu suy dien gia, ton kho, bao hanh hay thong tin thanh toan khi RAG khong co nguon.
- Co nut tat bot theo workspace/channel va takeover tai Inbox.
- Log metadata, khong log API key hay toan bo du lieu nhay cam.

## 7. Responsive va design system

Breakpoint chuan:

| Token | Width | Cach dung |
| --- | --- | --- |
| `mobile-sm` | 360px | May nho, mot cot |
| `mobile` | 430px | Drawer navigation, sticky action |
| `tablet` | 768px | 1-2 cot, panel side chuyen drawer |
| `laptop` | 1024px | Sidebar compact, content 2 cot |
| `desktop` | 1440px | Sidebar day du, dashboard 4 cot |
| `wide` | 1920px | Gioi han content 1280-1440px |

Quy tac UI:

- Khong co horizontal overflow o page root.
- Sidebar desktop thanh drawer co nut dong tren `< 900px`.
- Inbox mobile dung ba view doc lap: conversation list, chat, customer profile.
- Bang admin co card/list fallback tren mobile, khong co cot 80px khong doc duoc.
- Moi control co label, loading, empty, error, disabled va success state.
- Button icon dung Lucide; icon la hanh dong quen thuoc phai co tooltip.
- Card radius toi da 8px, section khong long card trong card.
- Text khong scale theo viewport; dung cap chu co dinh va responsive spacing.
- Touch target toi thieu 40x40px, focus visible va contrast WCAG AA.

## 8. Security va privacy baseline

- Khong hard-code JWT secret, bank token, OAuth secret hoac AI key trong source.
- Startup production fail fast neu thieu JWT secret/database URL.
- CORS allowlist `nemarkchat.com` va cac origin dev ro rang.
- Secret trong Admin API luon masked; gui rong/masked thi giu secret cu.
- Rate limit auth, public widget, webhook va AI gateway.
- Verify signature webhook; de-duplicate message theo provider id.
- Security headers tai Nginx: HSTS, CSP phu hop, X-Content-Type-Options, Referrer-Policy.
- Cookie `HttpOnly`, `Secure`, `SameSite`; session co revoke va rotation.
- Audit thay doi role, plan, provider, secret, billing va takeover AI.
- Backup MariaDB ma hoa; dinh ky test restore.

## 9. Thu tu trien khai

### P0 - Release blocker

- [x] Domain web/API qua Nginx va TLS.
- [x] Ollama + `qwen2.5:7b` hoat dong tren may chu.
- [x] Tao AI provider adapter va route `/v1`.
- [ ] Admin AI Settings + secret masking.
- [ ] Runtime test va generation test qua production domain.
- [ ] Responsive chatbot/workspace/mobile drawer.
- [ ] Build production va smoke test route chinh.

### P1 - Release candidate

- [ ] Hoan thien policy pages va footer links.
- [ ] Gioi han/rate limit public chatbot endpoint.
- [ ] Bo secret mac dinh va them startup validation.
- [ ] Kiem thu auto-reply bang conversation test khong gui khach that.
- [ ] Kiem thu thanh toan idempotent va plan quota.
- [ ] Auto-start Nginx, Node, MariaDB va Ollama sau reboot.

### P2 - Sau release

- [ ] Tach `pages/index.tsx` va `pages/panel/index.tsx` thanh feature slices.
- [ ] Them queue/background worker cho channel va AI.
- [ ] Embedding/vector retrieval va feedback evaluation set.
- [ ] Alerting, structured log, dashboard latency/error/SLA.
- [ ] CI: lint, typecheck, unit, API integration va visual regression.

## 10. Release gates

Chi release khi tat ca gate sau dat:

1. `next build` thanh cong va khong co secret trong bundle/log.
2. `/api/health` va `/v1/health` tra 200 qua origin va domain.
3. Login, workspace dashboard, inbox, chatbot, billing va Admin load thanh cong.
4. AI test tra provider/model/latency; provider offline co fallback ro rang.
5. Khong co request `5xx` trong smoke test; webhook khong tao message trung.
6. Viewport 360/430/768/1024/1440 khong overflow va navigation dung duoc.
7. Policy/footer/auth link dung; title, metadata va favicon hop le.
8. Service tu khoi dong lai sau reboot; co runbook rollback va backup gan nhat.
