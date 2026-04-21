// POST /api/his/visit-closed
// HIS gọi endpoint này khi BS nhấn "Kết thúc khám" và bệnh án được đóng.
//
// Request body expected:
// {
//   "visitId": "KB202604210001",
//   "patientName": "Nguyễn Văn A",
//   "patientPhone": "0901234567",
//   "closedAt": "2026-04-21T10:30:00+07:00",
//   "staff": [
//     { "staffId": "BS042", "role": "doctor", "step": "Khám Nội", "time": "08:30" },
//     { "staffId": "DD108", "role": "nurse", "step": "Xét nghiệm", "time": "09:15" },
//     { "staffId": "DD089", "role": "nurse", "step": "Chụp X-quang", "time": "09:40" },
//     { "staffId": "BS053", "role": "doctor", "step": "Đọc kết quả", "time": "10:10" },
//     { "staffId": "DS015", "role": "pharmacist", "step": "Nhà thuốc", "time": "10:30" }
//   ]
// }
//
// Response: { ok, token, evaluationUrl, channels: [sent via Zalo/SMS] }

import crypto from 'crypto';

// === Config ===
const HIS_WEBHOOK_SECRET = process.env.HIS_WEBHOOK_SECRET || 'dev-secret-change-me';
const TOKEN_TTL_HOURS = 72;
const APP_BASE_URL = process.env.APP_BASE_URL || 'https://example.vercel.app';

// In-memory token store — PRODUCTION: thay bằng Supabase/Postgres
// Vercel serverless không giữ state giữa các invocation → đây chỉ là demo
const tokenStore = global._tokenStore || (global._tokenStore = new Map());

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-HIS-Signature');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  // Verify webhook signature (HIS sends HMAC-SHA256 of body)
  const signature = req.headers['x-his-signature'];
  const rawBody = JSON.stringify(req.body);
  const expected = crypto.createHmac('sha256', HIS_WEBHOOK_SECRET).update(rawBody).digest('hex');
  const isDev = process.env.NODE_ENV !== 'production';
  if (!isDev && signature !== expected) {
    console.warn('[webhook] Invalid signature');
    return res.status(401).json({ error: 'Invalid signature' });
  }

  const { visitId, patientName, patientPhone, closedAt, staff } = req.body || {};

  if (!visitId || !Array.isArray(staff) || staff.length === 0) {
    return res.status(400).json({ error: 'Missing visitId or staff array' });
  }

  // FILTER: chỉ giữ NV thuộc khoa lâm sàng/cận lâm sàng/dược
  // Trong production, kiểm tra với DB staff master
  // Ở đây ta tin payload từ HIS (HIS nên lọc trước khi gửi)
  const evaluableStaff = staff.filter(s => s.staffId);
  if (evaluableStaff.length === 0) {
    return res.status(200).json({
      ok: true,
      message: 'Không có NV thuộc nhóm đánh giá trong ca khám này.',
      skipped: true
    });
  }

  // Sinh token duy nhất
  const token = crypto.randomBytes(18).toString('base64url');
  const expiresAt = Date.now() + TOKEN_TTL_HOURS * 3600 * 1000;

  tokenStore.set(token, {
    visitId,
    patientName: patientName || 'Quý khách',
    patientPhone,
    closedAt: closedAt || new Date().toISOString(),
    staff: evaluableStaff,
    expiresAt,
    used: false,
    createdAt: Date.now()
  });

  const evaluationUrl = `${APP_BASE_URL}/?t=${token}`;

  // Send link qua Zalo OA + SMS (placeholder)
  const channels = [];
  if (patientPhone) {
    // TODO khi có Zalo OA:
    //   await fetch('https://openapi.zalo.me/v3.0/oa/message', { ... ZNS template ... })
    channels.push({ type: 'zalo', status: 'queued (demo)' });

    // TODO khi có SMS brandname (eSMS, Stringee, Viettel SMS gateway):
    //   await smsClient.send(patientPhone, `TTYT LienChieu moi ban danh gia ca kham: ${evaluationUrl}`)
    channels.push({ type: 'sms', status: 'queued (demo)' });
  }
  // QR always available via URL

  console.log('[visit-closed]', {
    visitId,
    staffCount: evaluableStaff.length,
    tokenPrefix: token.slice(0, 8),
    channels: channels.map(c => c.type)
  });

  return res.status(200).json({
    ok: true,
    token,
    evaluationUrl,
    channels,
    expiresInHours: TOKEN_TTL_HOURS,
    message: `Đã sinh link đánh giá cho ${evaluableStaff.length} NV.`
  });
}
