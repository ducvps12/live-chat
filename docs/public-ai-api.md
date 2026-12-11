# Nemark AI API (Phase 1)

Nemark AI API cho phép từng workspace dùng AI của NemarkChat từ ứng dụng bên ngoài mà không lộ token gateway nội bộ hay quyền truy cập dữ liệu workspace.

## Nguyên tắc an toàn

- Mỗi API key thuộc về một API project của một workspace.
- Key chỉ hiển thị đúng một lần khi tạo; hệ thống chỉ lưu SHA-256 hash.
- Key mặc định chỉ có scope `chat:generate`. Nó không thể đọc hội thoại, khách hàng, cấu hình kênh hay thực hiện hành động quản trị.
- Quota được đếm theo tháng, có giới hạn request/phút và số request chạy đồng thời.
- Chỉ model nằm trong `allowedModels` của project mới được gọi.

## API quản trị (đăng nhập workspace)

Các endpoint sau dùng cookie/JWT phiên đăng nhập và yêu cầu quyền cập nhật workspace:

| Method | Endpoint | Mục đích |
| --- | --- | --- |
| `GET` | `/api/ai-api/:workspaceId/projects` | Xem project, key đã che secret và usage tháng này |
| `POST` | `/api/ai-api/:workspaceId/projects` | Tạo project API |
| `POST` | `/api/ai-api/:workspaceId/projects/:projectId/keys` | Tạo key (secret chỉ trả về tại đây) |
| `DELETE` | `/api/ai-api/:workspaceId/projects/:projectId/keys/:keyId` | Thu hồi key |
| `GET` | `/api/ai-api/:workspaceId/projects/:projectId/usage` | Xem mức sử dụng |
| `GET` | `/api/workspaces/:workspaceId/subscription/public-api-entitlements` | Xem quota theo gói hiện tại |

## Endpoint public tương thích OpenAI

`POST /v1/public/chat/completions`

```bash
curl https://api.nemarkchat.com/v1/public/chat/completions \
  -H "Authorization: Bearer nmk_live_your_key" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "qwen2.5:14b",
    "messages": [
      {"role": "system", "content": "Bạn là trợ lý CSKH ngắn gọn."},
      {"role": "user", "content": "Shop còn hàng không?"}
    ],
    "temperature": 0.55,
    "max_tokens": 500
  }'
```

`GET /v1/public/models` trả danh sách model cho key đó.

## Quota Public API theo gói

| Gói | API projects | Lượt/tháng | Rate limit | Đồng thời |
| --- | ---: | ---: | ---: | ---: |
| Dùng thử | 1 | 100 | 5/phút | 1 |
| Khởi đầu (299.000đ) | 1 | 1.000 | 12/phút | 1 |
| Chuyên nghiệp (799.000đ) | 3 | 5.000 | 30/phút | 2 |
| Doanh nghiệp | 10 | 25.000 | 60/phút | 3 |

Quota được kiểm tra ở mỗi request, nên khi gói hết hạn hoặc hạ cấp, key không còn sử dụng được vượt quyền. Đây là API public có xác thực bằng API key — không bao giờ mở gateway nội bộ hoặc token quản trị ra Internet.

## Mã lỗi cần xử lý ở client

| Mã | Ý nghĩa | Hành động client |
| --- | --- | --- |
| `401` | Key thiếu, sai hoặc đã thu hồi | Dừng request, kiểm tra key |
| `403` | Key thiếu scope hoặc model không được phép | Dùng model/scope đã cấp |
| `429` | Vượt quota, rate limit hoặc concurrency | Backoff theo cấp số nhân, không retry dồn dập |
| `503` | Provider/model tạm unavailable | Thử lại có giới hạn hoặc chọn fallback được cấp |

## Định hướng Automation Agent (Phase 2)

API chat không tự động trở thành agent. Agent cần workflow giới hạn rõ ràng:

1. Trigger an toàn: tin nhắn mới, form mới, lịch hẹn hoặc webhook đã ký.
2. Context tối thiểu theo workspace: hồ sơ khách, lịch sử có giới hạn và knowledge base đã duyệt.
3. Tool allowlist: tạo lead, gắn tag, tạo nháp, gửi thông báo Telegram hoặc tạo ticket.
4. Chính sách duyệt: các hành động gửi ra ngoài, đổi giá, hoàn tiền và xóa dữ liệu phải cần người duyệt.
5. Audit log, idempotency key, retry/backoff và công tắc dừng khẩn cấp theo workspace.

Không cấp shell, truy cập file hệ thống hoặc quyền quản trị VPS cho API key khách hàng.
