const express = require('express');
const path = require('path');
const cron = require('node-cron');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const OWNER_KEY = process.env.OWNER_API_KEY || '';

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// MOCKED — in-memory database (replaces native better-sqlite3; data resets on container sleep)
const store = {
  bookings: [],
  inquiries: [],
  dailySyncLogs: new Map(),
};

const VALID_STATUSES = new Set(['Pending', 'Confirmed', 'Checked-In', 'Checked-Out', 'Cancelled']);

// Helper: YYYY-MM-DD in Asia/Dhaka (+06:00)
function getDhakaDateISO() {
  const now = new Date(Date.now() + 6 * 60 * 60 * 1000);
  return now.toISOString().slice(0, 10);
}

// Auto-Daily Sync Function (runs at startup + every day at 00:05 Asia/Dhaka)
function runDailySync(reason = 'Scheduled daily auto-sync') {
  const today = getDhakaDateISO();
  let checkedOut = 0;
  let checkedIn = 0;

  for (const booking of store.bookings) {
    if ((booking.status === 'Confirmed' || booking.status === 'Checked-In') && booking.check_out < today) {
      booking.status = 'Checked-Out';
      checkedOut += 1;
    } else if (booking.status === 'Confirmed' && booking.check_in === today) {
      booking.status = 'Checked-In';
      checkedIn += 1;
    }
  }

  const total_bookings = store.bookings.length;
  const active_stays = store.bookings.filter(
    (b) => b.status !== 'Checked-Out' && b.status !== 'Cancelled'
  ).length;
  const total_revenue_bdt = store.bookings.reduce(
    (sum, b) => (b.status !== 'Cancelled' ? sum + (Number(b.total_bdt) || 0) : sum),
    0
  );

  const notes = (checkedOut + checkedIn) > 0
    ? `${reason}: auto-updated ${checkedIn} check-in(s) and ${checkedOut} check-out(s)`
    : `${reason}: all stay dates up to date`;

  const logEntry = {
    sync_date: today,
    total_bookings,
    active_stays,
    total_revenue_bdt,
    notes,
    synced_at: new Date().toISOString(),
  };

  store.dailySyncLogs.set(today, logEntry);

  return { sync_date: today, total_bookings, active_stays, total_revenue_bdt, notes };
}

// Schedule automatic daily update at 00:05 Bangladesh Standard Time (Asia/Dhaka)
cron.schedule('5 0 * * *', () => {
  console.log('[Daily SQL Sync]', runDailySync('Midnight automatic daily sync'));
}, { timezone: 'Asia/Dhaka' });

// Run once on server boot
runDailySync('Server startup sync');

// Simple owner auth middleware
function requireOwner(req, res, next) {
  if (!OWNER_KEY) {
    return res.status(503).json({ error: 'OWNER_API_KEY is not configured on the server' });
  }
  const key = req.headers['x-owner-key'] || req.query.key;
  if (key !== OWNER_KEY) return res.status(401).json({ error: 'Unauthorized owner key' });
  next();
}

// Public API: Submit a guest booking
app.post('/api/bookings', (req, res) => {
  const b = req.body || {};
  if (!b.guest_name || !b.guest_phone || !b.room_id || !b.room_name || !b.check_in || !b.check_out) {
    return res.status(400).json({ error: 'Missing required booking fields' });
  }

  const count = store.bookings.length;
  const bookingId = `SR-${new Date().getFullYear()}-${101 + count}`;

  store.bookings.push({
    booking_id: bookingId,
    guest_name: String(b.guest_name),
    guest_phone: String(b.guest_phone),
    room_id: String(b.room_id),
    room_name: String(b.room_name),
    check_in: String(b.check_in),
    check_out: String(b.check_out),
    nights: Number(b.nights) || 1,
    guests: Number(b.guests) || 1,
    regular_bdt: Number(b.regular_bdt) || 0,
    total_bdt: Number(b.total_bdt) || 0,
    status: 'Pending',
    special_requests: b.special_requests ? String(b.special_requests) : '',
    created_at: new Date().toISOString(),
  });

  runDailySync('New booking sync');
  res.status(201).json({ booking_id: bookingId, status: 'Pending' });
});

// Public API: Submit a quick inquiry
app.post('/api/inquiries', (req, res) => {
  const q = req.body || {};
  if (!q.guest_name || !q.contact || !q.message) {
    return res.status(400).json({ error: 'Missing required inquiry fields' });
  }

  const count = store.inquiries.length;
  const inquiryId = `INQ-${new Date().getFullYear()}-${String(count + 1).padStart(2, '0')}`;

  store.inquiries.push({
    inquiry_id: inquiryId,
    guest_name: String(q.guest_name),
    contact: String(q.contact),
    topic: q.topic ? String(q.topic) : 'General',
    message: String(q.message),
    created_at: new Date().toISOString(),
  });

  res.status(201).json({ inquiry_id: inquiryId });
});

// Owner API: View all bookings separately per user
app.get('/api/owner/bookings', requireOwner, (req, res) => {
  const rows = [...store.bookings].sort((a, b) => b.created_at.localeCompare(a.created_at));
  res.json(rows);
});

// Owner API: Update booking status
app.patch('/api/owner/bookings/:id', requireOwner, (req, res) => {
  const status = req.body && req.body.status;
  if (!VALID_STATUSES.has(status)) {
    return res.status(400).json({ error: 'Invalid booking status' });
  }

  const booking = store.bookings.find((b) => b.booking_id === req.params.id);
  if (!booking) {
    return res.status(404).json({ error: 'Booking not found' });
  }

  booking.status = status;
  const summary = runDailySync('Owner status update');
  res.json({ updated: req.params.id, summary });
});

// Owner API: View daily auto-sync history & inquiries
app.get('/api/owner/daily-logs', requireOwner, (req, res) => {
  const logs = [...store.dailySyncLogs.values()].sort((a, b) => b.sync_date.localeCompare(a.sync_date));
  const inquiries = [...store.inquiries].sort((a, b) => b.created_at.localeCompare(a.created_at));
  res.json({ logs, inquiries });
});

app.listen(PORT, HOST, () => {
  console.log(`Shororitu Resort Server running at http://${HOST}:${PORT}`);
});
