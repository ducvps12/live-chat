# NemarkChat Zalo Bot Rental — kế hoạch pilot Shopee Affiliate

## 1. Quyết định sản phẩm

Xây sản phẩm cho thuê trên **Zalo Official Account (OA) + OpenAPI**. Connector Zalo cá nhân hiện tại chỉ duy trì ở chế độ legacy/pilot có cảnh báo, không quảng bá như kênh bot chính thức và không dùng cho auto-friend, quét nhóm hoặc nhắn chủ động hàng loạt.

Lý do:

- Zalo OA hỗ trợ chatbot, webhook, Dynamic API, biểu mẫu thu thập thông tin và tích hợp chatbot bên thứ ba.
- Zalo cá nhân trong NemarkChat hiện dùng `zca-js`, không phải connector OA chính thức; tài khoản có thể bị giới hạn khi gửi quá nhiều lời mời hoặc bị nhận diện là spam.
- Mô hình Shopee Affiliate có rủi ro khóa/giữ hoa hồng nếu tự động hóa tạo hành vi giả, giành link, tự đặt đơn hoặc gây nhầm lẫn về hoàn tiền.

## 2. Những gì NemarkChat đã có

- Đăng nhập QR, khôi phục session và nhiều tài khoản Zalo cá nhân.
- Nhận/gửi tin, đồng bộ lịch sử, contact, avatar, nhóm và Inbox đa agent.
- Chatbot theo channel `zalo`, kịch bản từ khóa/contains/regex, AI + kho tri thức.
- Human takeover: agent nhắn thủ công thì AI dừng ở hội thoại đó.
- Quota AI theo workspace và kiến trúc workspace phù hợp mô hình thuê bao.

Khoảng trống cần xây:

- Connector Zalo OA OAuth/OpenAPI + webhook chính thức.
- Registry template có version, clone template vào workspace và migrate cấu hình.
- Action engine động; hiện scenario chỉ trả text tĩnh, `action/actionData` chưa được thực thi.
- Action tạo link affiliate, kiểm tra domain, audit và chống lạm dụng.
- Gói thuê bot, quota theo OA/tin nhắn/action và health monitor theo tenant.

## 3. Template pilot: “Trợ lý link Shopee Affiliate trên Zalo OA”

### Mục tiêu hợp lệ

Khách **chủ động nhắn OA** và gửi một URL sản phẩm/shop Shopee. Bot xác minh URL, tạo link affiliate đúng cấu trúc được Shopee hướng dẫn, công khai đây là link tiếp thị, sau đó trả lại khách. Bot không hứa hoàn tiền và không tự xác nhận hoa hồng/đơn hàng khi chưa có dữ liệu đối soát.

### Cấu hình mẫu

```json
{
  "templateKey": "zalo-oa-shopee-affiliate-v1",
  "name": "Trợ lý link Shopee",
  "channel": "zalo_oa",
  "mode": "draft",
  "brand": {
    "roleTitle": "trợ lý hỗ trợ link mua hàng",
    "selfReference": "mình",
    "customerReference": "bạn",
    "tone": "ngắn gọn, rõ ràng, không hứa hoa hồng hoặc hoàn tiền"
  },
  "affiliate": {
    "affiliateId": "__TENANT_SECRET__",
    "allowedHosts": ["shopee.vn", "www.shopee.vn", "s.shopee.vn"],
    "subIdPattern": "nm-{workspace}-{campaign}-{conversation}",
    "disclosure": "Đây là link tiếp thị liên kết; bên giới thiệu có thể nhận hoa hồng từ đơn hợp lệ.",
    "cashbackEnabled": false
  },
  "guardrails": {
    "inboundOnly": true,
    "noGroupInterception": true,
    "noAutoFriend": true,
    "noUnsolicitedBroadcast": true,
    "rateLimitPerUserPerMinute": 5,
    "handoffOnPayoutDispute": true
  },
  "flows": [
    "welcome_and_disclosure",
    "accept_shopee_url",
    "validate_and_normalize_url",
    "generate_official_affiliate_redirect",
    "reply_with_disclosure",
    "invalid_link_help",
    "human_handoff"
  ]
}
```

### Luồng hội thoại mẫu

1. Khách nhắn “lấy link” hoặc dán URL Shopee.
2. Bot chỉ nhận `https`, từ chối URL rút gọn/redirect không xác định và không truy cập domain ngoài allowlist.
3. Action service chuẩn hóa `origin_link`, gắn `affiliate_id` và `sub_id` của tenant theo hướng dẫn link rút gọn chính thức của Shopee.
4. Bot trả link kèm disclosure, không nói “đã ghi nhận đơn” hay “chắc chắn hoàn tiền”.
5. Câu hỏi về khóa tài khoản, tranh chấp đơn, rút tiền hoặc hoa hồng không khớp được chuyển agent.

## 4. Trang cấu hình chuyên sâu đề xuất

Route: `/workspace/:workspaceId/zalo-bot-studio/templates/shopee-affiliate`

Các khối giao diện:

1. **Kênh & trạng thái** — chọn Zalo OA, Draft/Pilot/Active, health webhook.
2. **Tài khoản affiliate** — Affiliate ID lưu dạng secret, campaign/sub-id, domain allowlist.
3. **Nội dung & disclosure** — lời chào, giọng điệu, câu công khai affiliate, mẫu trả link.
4. **Luồng xử lý** — link hợp lệ, link lỗi, hỏi đơn, hỏi hoa hồng, chuyển agent.
5. **An toàn** — inbound-only, rate limit, chặn group interception, chặn auto-friend, kill switch.
6. **Phòng thử** — chạy test case nhưng không gửi ra Zalo và không tạo click thật.
7. **Quan sát vận hành** — success/error rate, latency, số lần handoff, domain bị chặn, webhook health.

## 5. Kiến trúc kỹ thuật

```text
Zalo OA webhook
  -> OA signature verification + idempotency
  -> Conversation/Inbox
  -> Bot policy (tenant, OA, opt-in, takeover, rate limit)
  -> Template router
  -> Shopee affiliate action
       -> URL allowlist + normalization
       -> affiliate link builder
       -> audit event
  -> Zalo OA send API
  -> agent handoff when needed
```

Các entity mới:

- `BotTemplate`: key, version, schema, risk level, supported connectors.
- `TemplateDeployment`: workspace, bot, connector/OA, version, overrides, status.
- `AffiliateProfile`: encrypted affiliate ID, sub-id format, disclosure, allowed hosts.
- `BotActionRun`: input hash, result, policy decision, latency, error; không lưu secret.
- `ConnectorHealth`: webhook/API status, token expiry, last inbound/outbound.

## 6. Lộ trình

### P0 — đóng khung an toàn (2–3 ngày)

- Gắn nhãn connector cá nhân là legacy/pilot.
- Tắt mặc định auto-friend, group automation và outbound hàng loạt cho template thương mại.
- Chốt disclosure và điều khoản khách thuê chịu trách nhiệm tài khoản affiliate.

### P1 — nền Zalo OA (7–10 ngày)

- OA OAuth/token vault, webhook verify/signature, inbound/outbound text.
- Map OA vào workspace, Inbox và filter theo OA.
- Health check, refresh token, idempotency, retry/backoff.

### P2 — template/action engine (7–10 ngày)

- Registry/version template và trang cấu hình chuyên sâu.
- Thực thi `action/actionData` thay vì chỉ trả response tĩnh.
- `shopee_affiliate_link` action, allowlist, disclosure, audit, preview sandbox.

### P3 — pilot kín (14 ngày)

- 1 OA, 1 affiliate account, tối đa 50 người dùng thử đã opt-in.
- Chỉ inbound; không nhóm, không auto-friend, không broadcast.
- Theo dõi tỷ lệ tạo link thành công, handoff, lỗi webhook và khiếu nại.
- Kill switch theo OA và theo workspace.

### P4 — cho thuê (sau pilot)

- Gói theo số OA + lượt action + quota AI, không bán theo “số nick Zalo cá nhân”.
- Onboarding có xác minh quyền quản trị OA và chấp nhận chính sách.
- Template marketplace, clone/version/migrate, SLA và trang trạng thái connector.

## 7. Tiêu chí go/no-go

Chỉ mở bán khi:

- Connector Zalo OA chạy ổn định 14 ngày, không mất webhook và có retry/idempotency.
- 100% link tạo ra qua allowlist và kèm disclosure.
- Không có luồng tự động giành link trong nhóm, tự kết bạn hoặc nhắn không có tương tác trước.
- Có human takeover, audit log và kill switch đã test.
- Mô hình “hoàn tiền/chia hoa hồng” chỉ bật khi có ý kiến/chấp thuận bằng văn bản phù hợp từ Shopee và quy trình đối soát minh bạch.

## 8. Network Profile cho connector Zalo cá nhân (legacy/pilot)

Có thể cho mỗi tài khoản cấu hình một proxy để cô lập tenant và giữ đường ra ổn định, nhưng không quảng bá là “anti-ban” và không dùng để né challenge/khóa tài khoản.

Nguyên tắc bắt buộc:

- Một tài khoản gắn một IP Việt Nam tĩnh; ưu tiên private/dedicated, không dùng pool share hoặc residential xoay IP.
- QR login, restore session, API request và realtime listener phải đi qua cùng một proxy.
- Proxy lỗi thì pause session và cảnh báo; không tự fallback về IP VPS vì sẽ tạo thay đổi IP đột ngột.
- Đổi proxy là thao tác thủ công có audit, cảnh báo rủi ro và yêu cầu đăng nhập QR lại khi cần.
- Không tự xoay IP sau khi Zalo yêu cầu xác minh, giới hạn tính năng hoặc khóa tài khoản.
- User/password proxy mã hóa khi lưu; không ghi credentials hoặc URL đầy đủ vào log.
- Chặn localhost, private network, metadata endpoint và DNS rebinding để tránh SSRF.
- Health check chỉ kiểm tra kết nối ra endpoint an toàn đã định trước; không cung cấp general-purpose proxy tunnel.
- Tính năng auto-friend, group interception và outbound hàng loạt vẫn tắt độc lập với proxy.

UI đề xuất:

- `Cài đặt → Zalo → Tài khoản → Network Profile`.
- Trường: protocol, host, port, username, password, expected country, sticky/static flag.
- Trạng thái: chưa cấu hình / đang kiểm tra / ổn định / proxy lỗi / IP thay đổi.
- Nút: Kiểm tra kết nối, Lưu, Gỡ proxy; không có nút Rotate/Đổi IP tự động.
- Có thể đặt liên kết giới thiệu nhà cung cấp proxy bên ngoài với disclosure rõ ràng; không tự mua hoặc tự nhập proxy vào tài khoản khách ở giai đoạn đầu.

Các thay đổi kỹ thuật dự kiến:

- Thêm cấu hình proxy mã hóa theo `ZaloAccount` hoặc secret vault riêng.
- Tạo `ZaloNetworkProfileService` để validate, resolve agent và health check.
- Truyền cùng `agent` vào cả hai chỗ khởi tạo `new Zalo(...)` trong QR login và restore.
- Redact proxy credentials trong error/log, thêm audit khi create/update/delete/test.
- Migration đặt mọi tài khoản hiện tại ở chế độ `direct`; không tự chuyển tài khoản đang chạy sang proxy.

## 9. Tài liệu chính thức tham khảo

- Zalo for Developers: https://developers.zalo.me/
- Zalo OA Menu/Chatbot: https://oa.zalo.me/home/function/interaction?type=menu-chatbot
- Zalo OA chatbot best practice: https://oa.zalo.me/home/resources/library/tu-dong-hoa-cham-soc-khach-hang-voi-zalo-chatbot_6352033339970702125
- Shopee hướng dẫn link affiliate rút gọn: https://help.shopee.vn/portal/10/article/172955
- Shopee chính sách chống gian lận affiliate: https://help.shopee.vn/portal/10/article/199468
- Shopee Affiliate cơ bản: https://help.shopee.vn/portal/10/article/123035
