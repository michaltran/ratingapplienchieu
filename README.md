# TTYT Liên Chiểu — Hệ thống chấm điểm NV y tế (v3)

Demo ở mức production-ready thấp: **token 1-lần, webhook HIS, đánh giá nhiều NV trong ca khám, email alert tự động cho BGĐ.**

---

## 🆕 Những điểm mới so với v2

| Tính năng | v2 | v3 |
|---|---|---|
| Cách BN truy cập | Tự quét QR, tự chọn khoa và NV | Nhận link cá nhân hóa qua Zalo/SMS sau khi ra viện |
| Chống chấm bừa | Không có | Token 1-lần, TTL 72h, gắn với mã bệnh án |
| Danh sách NV trong phiếu | Toàn bộ 429 NV | Chỉ các NV thực sự đã tiếp xúc (từ HIS) |
| Phạm vi đánh giá | Mọi khoa | 14 khoa lâm sàng + dược (265 NV) |
| BN chấm nhiều NV | Phải mở nhiều link | 1 link → chấm tuần tự nhiều NV |
| Thông báo BGĐ | Không | Email tự động khi có phiếu mới, highlight phiếu ≤ 2★ |

---

## 📂 Cấu trúc

```
├── public/
│   ├── index.html         # Giao diện BN — đọc token từ URL
│   ├── dashboard.html     # Dashboard lãnh đạo
│   └── staff.json         # 429 NV, 32 khoa, flag isEvaluable
├── api/
│   ├── his-visit-closed.js  # POST — Webhook từ HIS
│   ├── visits.js            # GET  — Lấy ca khám theo token
│   └── ratings.js           # POST — Nhận đánh giá, gửi email
├── vercel.json
├── package.json
├── .env.example
└── README.md
```

---

## 🔌 Tích hợp HIS — Webhook

Khi BS nhấn **"Kết thúc khám"** trên HIS, HIS cần POST request này:

### Endpoint
```
POST https://<your-app>.vercel.app/api/his-visit-closed
Content-Type: application/json
X-HIS-Signature: <HMAC-SHA256 của body với HIS_WEBHOOK_SECRET>
```

### Request body
```json
{
  "visitId": "KB202604210001",
  "patientName": "Nguyễn Văn A",
  "patientPhone": "0901234567",
  "closedAt": "2026-04-21T10:30:00+07:00",
  "staff": [
    { "staffId": "BS042", "role": "doctor", "step": "Khám Nội", "time": "08:30" },
    { "staffId": "DD108", "role": "nurse", "step": "Xét nghiệm", "time": "09:15" },
    { "staffId": "DD089", "role": "nurse", "step": "Chụp X-quang", "time": "09:40" },
    { "staffId": "BS053", "role": "doctor", "step": "Đọc kết quả", "time": "10:10" },
    { "staffId": "DS015", "role": "pharmacist", "step": "Nhà thuốc", "time": "10:30" }
  ]
}
```

### Response
```json
{
  "ok": true,
  "token": "abc123...",
  "evaluationUrl": "https://<your-app>.vercel.app/?t=abc123...",
  "expiresInHours": 72,
  "channels": [
    { "type": "zalo", "status": "queued (demo)" },
    { "type": "sms",  "status": "queued (demo)" }
  ]
}
```

### Điểm cần lưu ý cho team HIS
1. **Chỉ gửi NV thuộc khoa lâm sàng/cận lâm sàng/dược** — không gửi hành chính, BGĐ, trạm y tế
2. **`staffId` phải khớp với ID trong `staff.json`** (format: BS001, DD001, DS001, HC001...)
3. **Mỗi visit chỉ POST 1 lần** (tại thời điểm đóng bệnh án, không gửi lại khi sửa)
4. **Sign body với HMAC-SHA256** dùng secret chia sẻ với backend (env `HIS_WEBHOOK_SECRET`)

Ví dụ code ký webhook (Node.js):
```js
const crypto = require('crypto');
const body = JSON.stringify(payload);
const signature = crypto.createHmac('sha256', SECRET).update(body).digest('hex');
fetch(WEBHOOK_URL, {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'X-HIS-Signature': signature
  },
  body
});
```

Hoặc PHP:
```php
$body = json_encode($payload);
$signature = hash_hmac('sha256', $body, $secret);
// curl: -H "X-HIS-Signature: $signature"
```

---

## 📧 Email notification

Mỗi khi có phiếu đánh giá được gửi, hệ thống tự động email tới `thtd.dumtp@gmail.com` (có thể đổi trong env var).

**Email chứa:**
- Mã ca khám, thời điểm, điểm trung bình
- Bảng từng NV: khoa, số sao, tags, bình luận
- **Highlight đỏ** nếu có bất kỳ NV nào bị ≤ 2★

**Setup email bằng Resend (khuyến nghị — miễn phí 100 email/ngày):**
1. Đăng ký tại [resend.com](https://resend.com)
2. **API Keys** → Create API Key → copy
3. Vào Vercel project → **Settings** → **Environment Variables** → thêm:
   - `RESEND_API_KEY` = key vừa copy
   - `NOTIFY_EMAIL` = `thtd.dumtp@gmail.com`
4. Redeploy

Nếu chưa set `RESEND_API_KEY`, hệ thống vẫn chạy bình thường, chỉ log email vào Vercel Logs thay vì gửi thật.

---

## 🚀 Deploy lên Vercel (giữ nguyên từ v2)

```bash
cd ttyt-lien-chieu-rating
git init && git add . && git commit -m "v3: webhook + token + email"
git branch -M main
git remote add origin https://github.com/<user>/ttyt-lien-chieu-rating.git
git push -u origin main
```

Trên [vercel.com](https://vercel.com) → **Add New → Project** → import repo → Deploy.

### Env vars cần thiết trên Vercel

Settings → Environment Variables:

| Tên | Giá trị | Bắt buộc |
|---|---|---|
| `HIS_WEBHOOK_SECRET` | Chuỗi ngẫu nhiên ≥32 ký tự — chia sẻ với team HIS | ✅ (production) |
| `APP_BASE_URL` | `https://<tên-app>.vercel.app` | ✅ |
| `RESEND_API_KEY` | API key Resend | ⚠️ (nếu không có, không gửi email thật) |
| `NOTIFY_EMAIL` | `thtd.dumtp@gmail.com` | — (default có sẵn) |
| `FROM_EMAIL` | `TTYT Liên Chiểu <onboarding@resend.dev>` | — |

---

## 🧪 Test luồng đầy đủ trên bản QA

### Test 1: Truy cập không có token
Mở `https://<your-app>.vercel.app/` — sẽ thấy màn hình "Liên kết không hợp lệ" kèm nút "Mở phiên demo mẫu".

### Test 2: Phiên demo mẫu
Click nút "Mở phiên demo mẫu" — app sẽ tự sinh ca khám ngẫu nhiên với 4-5 NV lâm sàng. BN chấm sao từng người, có thể bỏ qua, rồi gửi.

### Test 3: Gửi webhook thật từ dòng lệnh
```bash
curl -X POST https://<your-app>.vercel.app/api/his-visit-closed \
  -H "Content-Type: application/json" \
  -d '{
    "visitId": "KB-TEST-001",
    "patientName": "Test BN",
    "patientPhone": "0900000000",
    "closedAt": "2026-04-21T10:30:00+07:00",
    "staff": [
      { "staffId": "BS100", "role": "doctor", "step": "Khám Nội", "time": "08:30" },
      { "staffId": "DD200", "role": "nurse", "step": "Xét nghiệm", "time": "09:15" }
    ]
  }'
```

Response sẽ trả về `evaluationUrl` — mở URL đó trên trình duyệt → màn hình chấm sao.

> **Lưu ý demo:** Token được lưu in-memory nên sau khi Vercel function cold-start lại sẽ mất. Sang production **bắt buộc** dùng database (xem phần tiếp theo).

### Test 4: Kiểm tra email
Sau khi gửi phiếu đánh giá thành công, kiểm tra inbox `thtd.dumtp@gmail.com`. Nếu không thấy:
- Kiểm tra Vercel Logs tại Dashboard → Deployments → Logs
- Tìm dòng `[email]` để xem status

---

## 🛠️ Bước cần làm cho bản Production

Bản hiện tại chạy ổn cho demo/QA, nhưng cần các bước sau để đi vào vận hành thật:

### 1. Thay token in-memory bằng database
Token đang lưu trong biến `global._tokenStore` — mất khi function cold-start. Thay bằng:
- **Supabase** (miễn phí 500MB, Postgres): tạo bảng `visit_tokens`, `ratings`
- Hoặc **Vercel Postgres** / **Neon** / **PlanetScale**

### 2. Kết nối Zalo OA thật
Hiện tại `api/his-visit-closed.js` chỉ log placeholder. Cần:
- Đăng ký Zalo OA → tạo ZNS template → chờ duyệt
- Lấy `access_token`, thay phần `// TODO khi có Zalo OA` bằng call `openapi.zalo.me`

### 3. Kết nối SMS brandname
Nhà cung cấp Việt Nam: eSMS, Stringee, Viettel SMS Gateway, VNPT. Giá ~250-500đ/tin.

### 4. Rate limit webhook
Đang không có rate limit trên `/api/his-visit-closed`. Thêm Upstash Redis để chặn spam từ IP lạ.

### 5. Xác thực IP của HIS
Thêm whitelist IP của HIS server vào webhook handler (ngoài HMAC signature).

### 6. Audit log
Mọi truy cập token, mọi phiếu đánh giá, mọi email gửi đi → log vào bảng riêng để truy vết khi cần.

### 7. Quản trị
- Panel cho trưởng khoa: duyệt bình luận, ẩn phiếu không hợp lệ
- Panel cho NV tự xem phản hồi cá nhân mình
- Xuất Excel/PDF báo cáo thi đua tháng/quý/năm

---

## 📞 Hỗ trợ

Mọi câu hỏi về deploy hoặc tích hợp, liên hệ team kỹ thuật TTYT.
