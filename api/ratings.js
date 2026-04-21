// POST /api/ratings
// Nhận phiếu đánh giá từ FE, khóa token, gửi email cho BGĐ
//
// Body:
// {
//   "token": "...",
//   "visitCode": "KB...",
//   "ratings": [
//     { staffId, staffName, role, dept, label, stars, tags, comment }
//   ],
//   "skippedCount": 0,
//   "at": "2026-04-21T..."
// }

const tokenStore = global._tokenStore || (global._tokenStore = new Map());
const ratingStore = global._ratingStore || (global._ratingStore = []);

// Email config — dùng Resend (miễn phí 100 email/ngày, không cần verify domain)
// Đăng ký tại https://resend.com → API Keys → copy vào Vercel env vars
const RESEND_API_KEY = process.env.RESEND_API_KEY;
const NOTIFY_EMAIL = process.env.NOTIFY_EMAIL || 'thtd.dumtp@gmail.com';
const FROM_EMAIL = process.env.FROM_EMAIL || 'TTYT Liên Chiểu <onboarding@resend.dev>';

function renderStars(n) {
  return '★'.repeat(n) + '☆'.repeat(5 - n);
}

function buildEmailHTML(payload) {
  const { visitCode, ratings, skippedCount, at } = payload;
  const avg = ratings.length
    ? (ratings.reduce((s, r) => s + r.stars, 0) / ratings.length).toFixed(2)
    : '—';
  const hasLowScore = ratings.some(r => r.stars <= 2);

  const rows = ratings.map(r => `
    <tr style="border-top: 1px solid #eee;">
      <td style="padding: 10px 8px; font-size: 13px;">${r.label || '—'}</td>
      <td style="padding: 10px 8px; font-size: 13px;"><strong>${r.staffName}</strong><br><span style="color: #888; font-size: 11px;">${r.dept}</span></td>
      <td style="padding: 10px 8px; font-size: 14px; color: ${r.stars >= 4 ? '#0B6E55' : r.stars === 3 ? '#8A5A1A' : '#A33E2A'}; text-align: center; white-space: nowrap;">
        <strong>${r.stars} ★</strong>
      </td>
      <td style="padding: 10px 8px; font-size: 12px; color: #555;">
        ${(r.tags && r.tags.length) ? r.tags.join(', ') : '—'}
        ${r.comment ? `<br><em style="color: #666;">"${r.comment.replace(/"/g, '&quot;')}"</em>` : ''}
      </td>
    </tr>
  `).join('');

  return `
<!DOCTYPE html>
<html>
<body style="font-family: -apple-system, 'Segoe UI', sans-serif; max-width: 640px; margin: 0 auto; background: #FAF7F0; padding: 24px;">
  <div style="background: white; border-radius: 12px; overflow: hidden; box-shadow: 0 2px 8px rgba(0,0,0,0.05);">
    <div style="background: #0B6E55; color: white; padding: 20px 24px;">
      <div style="font-size: 13px; opacity: 0.85; letter-spacing: 0.04em; text-transform: uppercase;">TTYT Khu vực Liên Chiểu</div>
      <div style="font-size: 22px; font-weight: 600; margin-top: 4px;">${hasLowScore ? '⚠️ Có phản hồi điểm thấp' : 'Phiếu đánh giá mới'}</div>
    </div>

    <div style="padding: 20px 24px;">
      <div style="display: flex; gap: 24px; margin-bottom: 16px; flex-wrap: wrap;">
        <div>
          <div style="color: #888; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em;">Mã ca khám</div>
          <div style="font-family: monospace; font-size: 14px; margin-top: 4px;">${visitCode}</div>
        </div>
        <div>
          <div style="color: #888; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em;">Thời điểm</div>
          <div style="font-size: 14px; margin-top: 4px;">${new Date(at).toLocaleString('vi-VN')}</div>
        </div>
        <div>
          <div style="color: #888; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em;">Điểm TB ca khám</div>
          <div style="font-size: 14px; margin-top: 4px; color: #0B6E55;"><strong>${avg} ★</strong></div>
        </div>
      </div>

      <table style="width: 100%; border-collapse: collapse; margin-top: 8px;">
        <thead>
          <tr style="background: #F5F2E8;">
            <th style="padding: 10px 8px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; color: #888; text-align: left;">Bước</th>
            <th style="padding: 10px 8px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; color: #888; text-align: left;">Nhân viên</th>
            <th style="padding: 10px 8px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; color: #888; text-align: center;">Điểm</th>
            <th style="padding: 10px 8px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; color: #888; text-align: left;">Góp ý</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>

      ${skippedCount > 0 ? `<div style="margin-top: 12px; font-size: 12px; color: #888;">BN bỏ qua ${skippedCount} NV.</div>` : ''}

      ${hasLowScore ? `
      <div style="margin-top: 20px; padding: 14px 16px; background: #FBEBE9; border-radius: 8px; border-left: 3px solid #A33E2A;">
        <div style="font-size: 12px; font-weight: 600; color: #A33E2A; text-transform: uppercase; letter-spacing: 0.04em;">Cần chú ý</div>
        <div style="font-size: 13px; color: #3a1a15; margin-top: 4px;">
          Phiếu có đánh giá ≤ 2 sao. Đề nghị xem xét và làm việc với cá nhân liên quan.
        </div>
      </div>
      ` : ''}
    </div>

    <div style="background: #F5F2E8; padding: 14px 24px; font-size: 11px; color: #888; text-align: center;">
      Email tự động từ hệ thống đánh giá · TTYT Liên Chiểu · Vui lòng không trả lời email này
    </div>
  </div>
</body>
</html>`;
}

async function sendEmail(subject, html) {
  if (!RESEND_API_KEY) {
    console.log('[email] RESEND_API_KEY not set — skipping email. Subject:', subject);
    return { skipped: true };
  }
  try {
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${RESEND_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: FROM_EMAIL,
        to: [NOTIFY_EMAIL],
        subject,
        html
      })
    });
    const data = await resp.json();
    if (!resp.ok) {
      console.error('[email] send failed:', data);
      return { error: data };
    }
    return { ok: true, id: data.id };
  } catch(e) {
    console.error('[email] exception:', e);
    return { error: e.message };
  }
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { token, visitCode, ratings, skippedCount, at } = req.body || {};

  if (!Array.isArray(ratings) || ratings.length === 0) {
    return res.status(400).json({ error: 'No ratings provided' });
  }

  // Validate token (nếu có — demo token bỏ qua check)
  if (token && !token.startsWith('demo')) {
    const entry = tokenStore.get(token);
    if (!entry) return res.status(404).json({ error: 'Token không tồn tại' });
    if (entry.used) return res.status(410).json({ error: 'Token đã được sử dụng' });
    if (Date.now() > entry.expiresAt) return res.status(410).json({ error: 'Token đã hết hạn' });
    // Đánh dấu đã dùng
    entry.used = true;
    entry.usedAt = Date.now();
  }

  // Validate từng phiếu đánh giá
  for (const r of ratings) {
    if (!r.staffId || typeof r.stars !== 'number' || r.stars < 1 || r.stars > 5) {
      return res.status(400).json({ error: `Invalid rating for ${r.staffId}` });
    }
  }

  const ticket = 'VP' + Date.now().toString().slice(-7);

  // Lưu vào DB (demo: in-memory)
  const record = {
    ticket,
    token: token || null,
    visitCode: visitCode || null,
    ratings,
    skippedCount: skippedCount || 0,
    at: at || new Date().toISOString(),
    ip: req.headers['x-forwarded-for'] || 'unknown'
  };
  ratingStore.push(record);

  console.log('[rating]', {
    ticket,
    visitCode,
    count: ratings.length,
    avgStars: (ratings.reduce((s, r) => s + r.stars, 0) / ratings.length).toFixed(2)
  });

  // Gửi email thông báo BGĐ (async, không chờ)
  const avgStars = ratings.reduce((s, r) => s + r.stars, 0) / ratings.length;
  const hasLowScore = ratings.some(r => r.stars <= 2);
  const subject = hasLowScore
    ? `⚠️ TTYT Liên Chiểu — Phiếu đánh giá có điểm thấp (${avgStars.toFixed(1)}★) — ${visitCode || ticket}`
    : `TTYT Liên Chiểu — Phiếu đánh giá mới (${avgStars.toFixed(1)}★) — ${visitCode || ticket}`;

  // Không await — fire & forget để FE không phải chờ SMTP
  sendEmail(subject, buildEmailHTML(record))
    .then(r => console.log('[email]', r))
    .catch(e => console.error('[email]', e));

  return res.status(200).json({
    ok: true,
    ticket,
    message: 'Đã ghi nhận đánh giá. Cảm ơn bạn!'
  });
}
