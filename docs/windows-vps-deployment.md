# Deploy NemarkChat lên Windows VPS

CI/CD dùng GitHub Actions tại `.github/workflows/deploy.yml` và chỉ deploy code đã được commit/push vào nhánh `main`.

## GitHub Actions secrets bắt buộc

- `SERVER_HOST`
- `SERVER_USER`
- `SERVER_PASSWORD`

Workflow build tại `C:\Users\Administrator\Desktop\live-chat\live-chat`, sau đó restart Scheduled Task `NemarkChatApp` và kiểm tra `http://127.0.0.1:4001/auth/login`.

## Facebook production

Không đưa Facebook App Secret vào mã nguồn hoặc log CI. Sau khi tạo/đặt lại secret tại Meta, lưu trực tiếp trên VPS trong `.env.production`:

```env
FB_APP_ID=your_meta_app_id
FB_APP_SECRET=your_new_rotated_secret
FB_REDIRECT_URI=https://nemarkchat.com/api/facebook/callback
FB_VERIFY_TOKEN=generate_a_long_random_value
FB_OAUTH_STATE_SECRET=generate_a_second_long_random_value
```

Trong Meta App, dùng chính Redirect URI ở trên và webhook:

```text
https://nemarkchat.com/api/facebook/webhook
```

Sau khi thay đổi biến môi trường, restart `NemarkChatApp`. Màn hình Facebook trong workspace sẽ hiển thị trạng thái thiếu cấu hình mà không tiết lộ secret.
