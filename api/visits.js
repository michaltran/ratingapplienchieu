// GET /api/visits?t=<token>
// Trả về thông tin ca khám để frontend hiển thị danh sách NV cần đánh giá.
// Token hết hạn hoặc đã dùng → 410 Gone

import fs from 'fs';
import path from 'path';

const tokenStore = global._tokenStore || (global._tokenStore = new Map());
let staffCache = null;

function loadStaff() {
  if (staffCache) return staffCache;
  try {
    const file = path.join(process.cwd(), 'public', 'staff.json');
    const raw = fs.readFileSync(file, 'utf8');
    staffCache = JSON.parse(raw);
    return staffCache;
  } catch(e) {
    console.error('Cannot load staff.json', e);
    return { staff: [] };
  }
}

export default function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });

  const token = req.query.t;
  if (!token) return res.status(400).json({ error: 'Missing token' });

  const entry = tokenStore.get(token);
  if (!entry) return res.status(404).json({ error: 'Token not found' });
  if (entry.used) return res.status(410).json({ error: 'Token đã được sử dụng', code: 'USED' });
  if (Date.now() > entry.expiresAt) return res.status(410).json({ error: 'Token đã hết hạn', code: 'EXPIRED' });

  // Hydrate staff info
  const staffDb = loadStaff();
  const lookup = new Map(staffDb.staff.map(s => [s.id, s]));

  const steps = entry.staff.map(s => {
    const staffInfo = lookup.get(s.staffId);
    if (!staffInfo) return null;
    return {
      label: s.step,
      time: s.time,
      staff: {
        id: staffInfo.id,
        name: staffInfo.name,
        role: staffInfo.role,
        roleLabel: staffInfo.roleLabel,
        dept: staffInfo.dept,
        deptId: staffInfo.deptId
      }
    };
  }).filter(Boolean);

  return res.status(200).json({
    token,
    visitCode: entry.visitId,
    patientName: entry.patientName,
    visitDate: new Date(entry.closedAt).toLocaleString('vi-VN', {
      dateStyle: 'long', timeStyle: 'short'
    }),
    steps,
    expiresAt: entry.expiresAt
  });
}
