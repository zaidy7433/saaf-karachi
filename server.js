import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import Database from 'better-sqlite3';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import multer from 'multer';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(ROOT, 'data'));
const PHOTO_DIR = path.join(DATA_DIR, 'photos');
const DB_PATH = path.join(DATA_DIR, 'saaf-karachi.sqlite');
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const SESSION_SECONDS = 60 * 60 * 24 * 30;
const ADMIN_EMAIL = String(process.env.ADMIN_EMAIL || 'zaidy7433@gmail.com').trim().toLowerCase();
const EMAIL_TO = String(process.env.REPORT_TO_EMAIL || 'zaidy7433@gmail.com').trim();
const scrypt = promisify(crypto.scrypt);

const allowedDistricts = new Set(['Central', 'East', 'South', 'West', 'Korangi', 'Malir', 'Keamari']);
const allowedProblems = new Set([
  'Garbage heap',
  'Blocked drain',
  'Overflowing bin',
  'Burning trash',
  'Construction debris'
]);
const photoTypes = new Map([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
  ['image/heic', 'heic'],
  ['image/heif', 'heif']
]);

fs.mkdirSync(PHOTO_DIR, { recursive: true });
const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.exec(`
  create table if not exists users (
    id text primary key,
    email text not null unique collate nocase,
    password_salt text not null,
    password_hash text not null,
    role text not null check (role in ('user', 'admin')),
    created_at text not null
  );

  create table if not exists sessions (
    token_hash text primary key,
    user_id text not null references users(id) on delete cascade,
    expires_at integer not null
  );

  create index if not exists sessions_expiry_idx on sessions(expires_at);

  create table if not exists complaints (
    id text primary key,
    user_id text not null references users(id) on delete cascade,
    name text not null,
    phone text not null,
    type text not null,
    district text not null,
    place text not null,
    details text not null default '',
    gps text not null default '',
    photo_path text,
    status text not null default 'Waiting' check (status in ('Waiting', 'Cleaned')),
    created_at text not null
  );

  create index if not exists complaints_user_created_idx on complaints(user_id, created_at desc);
`);

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', process.env.TRUST_PROXY === '1' ? 1 : false);
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com'],
      imgSrc: ["'self'", 'data:', 'blob:'],
      connectSrc: ["'self'"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      frameAncestors: ["'none'"]
    }
  }
}));
app.use(express.json({ limit: '32kb' }));

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  standardHeaders: 'draft-8',
  legacyHeaders: false
});
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 12,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many sign-in attempts. Wait a few minutes and try again.' }
});
const reportLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many reports were submitted from this connection. Try again later.' }
});

const hashToken = token => crypto.createHash('sha256').update(token).digest('hex');
const safeEqual = (left, right) => {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

async function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const key = await scrypt(password, salt, 64);
  return { salt, hash: Buffer.from(key).toString('hex') };
}

function createSession(user, response) {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = Date.now() + SESSION_SECONDS * 1000;
  db.prepare('insert into sessions (token_hash, user_id, expires_at) values (?, ?, ?)')
    .run(hashToken(token), user.id, expiresAt);
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  response.setHeader(
    'Set-Cookie',
    `saaf_session=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_SECONDS}${secure}`
  );
}

function clearSessionCookie(response) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  response.setHeader('Set-Cookie', `saaf_session=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure}`);
}

function readSessionToken(request) {
  const cookie = request.headers.cookie || '';
  const item = cookie.split(';').map(value => value.trim()).find(value => value.startsWith('saaf_session='));
  const token = item?.slice('saaf_session='.length) || '';
  return /^[a-f0-9]{64}$/.test(token) ? token : '';
}

function loadUser(request, _response, next) {
  const token = readSessionToken(request);
  if (!token) return next();
  const tokenHash = hashToken(token);
  const session = db.prepare(`
    select users.id, users.email, users.role, sessions.expires_at
    from sessions join users on users.id = sessions.user_id
    where sessions.token_hash = ?
  `).get(tokenHash);
  if (!session) return next();
  if (session.expires_at <= Date.now()) {
    db.prepare('delete from sessions where token_hash = ?').run(tokenHash);
    return next();
  }
  request.user = { id: session.id, email: session.email, role: session.role };
  next();
}

function requireAuth(request, response, next) {
  if (!request.user) return response.status(401).json({ error: 'Sign in to continue.' });
  next();
}

function requireAdmin(request, response, next) {
  if (!request.user) return response.status(401).json({ error: 'Sign in to continue.' });
  if (request.user.role !== 'admin') return response.status(403).json({ error: 'Admin access is required.' });
  next();
}

app.use('/api', apiLimiter, (request, response, next) => {
  if (['POST', 'PATCH', 'DELETE'].includes(request.method)) {
    const origin = request.get('origin');
    if (origin) {
      try {
        const expectedOrigin = `${request.protocol}://${request.get('host')}`;
        if (new URL(origin).origin !== expectedOrigin) {
          return response.status(403).json({ error: 'Cross-site requests are not allowed.' });
        }
      } catch {
        return response.status(403).json({ error: 'Invalid request origin.' });
      }
    }
  }
  next();
}, loadUser);

app.get('/api/health', (_request, response) => response.json({ ok: true }));
app.get('/api/auth/session', (request, response) => response.json({
  user: request.user ? { email: request.user.email, role: request.user.role } : null
}));

app.post('/api/auth/signup', authLimiter, async (request, response, next) => {
  try {
    const email = String(request.body?.email || '').trim().toLowerCase();
    const password = String(request.body?.password || '');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      return response.status(400).json({ error: 'Enter a valid email address.' });
    }
    if (password.length < 8 || password.length > 128) {
      return response.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
    }
    if (email === ADMIN_EMAIL) {
      return response.status(409).json({ error: 'This email is reserved for the site administrator. Configure the admin account in the server environment first.' });
    }
    if (db.prepare('select 1 from users where email = ?').get(email)) {
      return response.status(409).json({ error: 'An account with this email already exists. Sign in instead.' });
    }

    const credentials = await hashPassword(password);
    const user = { id: crypto.randomUUID(), email, role: 'user' };
    db.prepare(`
      insert into users (id, email, password_salt, password_hash, role, created_at)
      values (?, ?, ?, ?, ?, ?)
    `).run(user.id, email, credentials.salt, credentials.hash, user.role, new Date().toISOString());
    createSession(user, response);
    response.status(201).json({ user: { email: user.email, role: user.role } });
  } catch (error) {
    if (String(error.code || '').startsWith('SQLITE_CONSTRAINT')) {
      return response.status(409).json({ error: 'An account with this email already exists. Sign in instead.' });
    }
    next(error);
  }
});

app.post('/api/auth/signin', authLimiter, async (request, response, next) => {
  try {
    const email = String(request.body?.email || '').trim().toLowerCase();
    const password = String(request.body?.password || '');
    if (!email || !password || password.length > 128) {
      return response.status(400).json({ error: 'Enter your email and password.' });
    }

    const user = db.prepare('select id, email, password_salt, password_hash, role from users where email = ?')
      .get(email);
    const salt = user?.password_salt || 'saaf-karachi-login-check';
    const { hash } = await hashPassword(password, salt);
    const valid = user && safeEqual(hash, user.password_hash);
    if (!valid) return response.status(401).json({ error: 'Invalid email or password.' });

    createSession(user, response);
    response.json({ user: { email: user.email, role: user.role } });
  } catch (error) {
    next(error);
  }
});

app.post('/api/auth/signout', (request, response) => {
  const token = readSessionToken(request);
  if (token) db.prepare('delete from sessions where token_hash = ?').run(hashToken(token));
  clearSessionCookie(response);
  response.json({ signedOut: true });
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024, files: 1, fields: 10 },
  fileFilter: (_request, file, callback) => {
    if (!photoTypes.has(file.mimetype)) return callback(new Error('Choose a supported image smaller than 8 MB.'));
    callback(null, true);
  }
});

function validateComplaint(body) {
  const fields = {
    name: String(body.name || '').trim(),
    phone: String(body.phone || '').trim(),
    district: String(body.district || '').trim(),
    place: String(body.place || '').trim(),
    type: String(body.type || '').trim(),
    details: String(body.details || '').trim(),
    gps: String(body.gps || '').trim()
  };
  if (!fields.name || fields.name.length > 100) return 'Enter a name of up to 100 characters.';
  if (!/^[0-9+ -]{7,15}$/.test(fields.phone)) return 'Enter a valid phone number.';
  if (!allowedDistricts.has(fields.district)) return 'Choose a valid district.';
  if (!fields.place || fields.place.length > 300) return 'Enter a location of up to 300 characters.';
  if (!allowedProblems.has(fields.type)) return 'Choose a valid problem type.';
  if (fields.details.length > 2000) return 'Details must be 2,000 characters or fewer.';
  if (fields.gps && !/^https:\/\/maps\.google\.com\/\?q=-?\d+(\.\d+)?,-?\d+(\.\d+)?$/.test(fields.gps)) {
    return 'The location link is invalid. Use the optional location button again.';
  }
  return fields;
}

function publicReport(report) {
  return {
    id: report.id,
    type: report.type,
    district: report.district,
    place: report.place,
    details: report.details,
    gps: report.gps,
    photo_path: report.photo_path ? 'available' : null,
    status: report.status,
    created_at: report.created_at
  };
}

async function sendReportEmail(report) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  if (!apiKey || !from) {
    return { sent: false, configured: false, error: 'Automatic email alerts are not configured on the server.' };
  }

  const message = [
    'A new Saaf Karachi report was submitted.',
    `Report: ${report.id}`,
    `Problem: ${report.type}`,
    `District: ${report.district}`,
    `Location: ${report.place}`,
    `Details: ${report.details || 'None provided'}`,
    `Map: ${report.gps || 'Not provided'}`,
    `Reported by: ${report.name}`,
    `Phone: ${report.phone}`,
    `Submitted: ${report.created_at}`
  ].join('\n');

  const attachments = [];
  if (report.photo_path) {
    try {
      const photoPath = path.resolve(PHOTO_DIR, report.photo_path);
      if (!photoPath.startsWith(`${PHOTO_DIR}${path.sep}`)) {
        return { sent: false, configured: true, error: 'The report photo path is invalid.' };
      }
      const photo = await fs.promises.readFile(photoPath);
      attachments.push({
        filename: path.basename(photoPath),
        content: photo.toString('base64')
      });
    } catch (error) {
      console.error(`Could not read the photo for report ${report.id}:`, error.message);
      return { sent: false, configured: true, error: 'Could not attach the report photo to the email alert.' };
    }
  }

  const email = {
    from,
    to: [EMAIL_TO],
    subject: `New Saaf Karachi report ${report.id}`,
    text: message
  };
  if (attachments.length) email.attachments = attachments;

  try {
    const result = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': `saaf-karachi-${report.id}`
      },
      signal: AbortSignal.timeout(10000),
      body: JSON.stringify(email)
    });
    if (!result.ok) {
      console.error(`Resend rejected report ${report.id} with HTTP ${result.status}.`);
      return { sent: false, configured: true, error: 'The email provider rejected the alert.' };
    }
    return { sent: true, configured: true };
  } catch (error) {
    console.error(`Could not reach Resend for report ${report.id}:`, error.message);
    return { sent: false, configured: true, error: 'Could not reach the email provider.' };
  }
}

app.post('/api/reports', reportLimiter, requireAuth, upload.single('photo'), async (request, response, next) => {
  let storedPhoto = '';
  try {
    const fields = validateComplaint(request.body);
    if (typeof fields === 'string') return response.status(400).json({ error: fields });

    const id = `SK-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const createdAt = new Date().toISOString();
    let photoPath = '';
    if (request.file) {
      const extension = photoTypes.get(request.file.mimetype);
      const relativePath = `${request.user.id}/${id}.${extension}`;
      const absolutePath = path.join(PHOTO_DIR, request.user.id, `${id}.${extension}`);
      await fs.promises.mkdir(path.dirname(absolutePath), { recursive: true });
      await fs.promises.writeFile(absolutePath, request.file.buffer, { flag: 'wx' });
      photoPath = relativePath;
      storedPhoto = absolutePath;
    }

    const report = {
      id,
      user_id: request.user.id,
      ...fields,
      photo_path: photoPath,
      status: 'Waiting',
      created_at: createdAt
    };
    try {
      db.prepare(`
        insert into complaints (id, user_id, name, phone, type, district, place, details, gps, photo_path, status, created_at)
        values (@id, @user_id, @name, @phone, @type, @district, @place, @details, @gps, @photo_path, @status, @created_at)
      `).run(report);
    } catch (error) {
      if (storedPhoto) {
        try {
          await fs.promises.unlink(storedPhoto);
        } catch (cleanupError) {
          console.error(`Could not remove an unlinked photo for report ${id}:`, cleanupError.message);
        }
      }
      throw error;
    }

    const notification = await sendReportEmail(report);
    response.status(201).json({
      report: publicReport(report),
      notification
    });
  } catch (error) {
    next(error);
  }
});

app.get('/api/reports', requireAuth, (request, response) => {
  const reports = db.prepare(`
    select id, type, district, place, details, gps, photo_path, status, created_at
    from complaints where user_id = ? order by created_at desc
  `).all(request.user.id);
  response.json(reports.map(publicReport));
});

app.patch('/api/reports/:id', requireAuth, (request, response) => {
  const status = request.body?.status;
  if (!['Waiting', 'Cleaned'].includes(status)) {
    return response.status(400).json({ error: 'Choose a valid report status.' });
  }
  const result = db.prepare('update complaints set status = ? where id = ? and user_id = ?')
    .run(status, request.params.id, request.user.id);
  if (!result.changes) return response.status(404).json({ error: 'Report not found in your account.' });
  response.json({ updated: true, status });
});

app.get('/api/reports/:id/photo', requireAuth, (request, response, next) => {
  const report = db.prepare('select user_id, photo_path from complaints where id = ?')
    .get(request.params.id);
  if (!report || !report.photo_path) return response.status(404).json({ error: 'Report photo not found.' });
  if (request.user.role !== 'admin' && report.user_id !== request.user.id) {
    return response.status(404).json({ error: 'Report photo not found.' });
  }

  const photoPath = path.resolve(PHOTO_DIR, report.photo_path);
  if (!photoPath.startsWith(`${PHOTO_DIR}${path.sep}`)) {
    return response.status(404).json({ error: 'Report photo not found.' });
  }
  response.setHeader('Cache-Control', 'private, no-store');
  response.sendFile(photoPath, error => {
    if (error) next(error);
  });
});

app.get('/api/admin/reports', requireAdmin, (request, response) => {
  const reports = db.prepare(`
    select id, name, phone, type, district, place, details, gps, photo_path, status, created_at
    from complaints order by created_at desc
  `).all();
  response.json(reports.map(report => ({ ...publicReport(report), name: report.name, phone: report.phone })));
});

app.patch('/api/admin/reports/:id', requireAdmin, (request, response) => {
  const status = request.body?.status;
  if (!['Waiting', 'Cleaned'].includes(status)) {
    return response.status(400).json({ error: 'Choose a valid report status.' });
  }
  const result = db.prepare('update complaints set status = ? where id = ?').run(status, request.params.id);
  if (!result.changes) return response.status(404).json({ error: 'Report not found.' });
  response.json({ updated: true, status });
});

const publicFiles = new Set([
  ...fs.readdirSync(ROOT).filter(file => file.endsWith('.html')),
  'style.css',
  'config.js',
  'app-client.js',
  'account.js',
  'admin.js',
  'script.js'
]);
const servePublicFile = (request, response, next) => {
  const requested = request.path === '/' ? 'index.html' : path.basename(request.path);
  if (!publicFiles.has(requested) || requested !== (request.path === '/' ? 'index.html' : request.path.slice(1))) {
    return response.status(404).send('Not found.');
  }
  response.sendFile(path.join(ROOT, requested), error => {
    if (error) next(error);
  });
};
app.get('/', servePublicFile);
app.get('/:filename', servePublicFile);

app.use('/api', (_request, response) => response.status(404).json({ error: 'API route not found.' }));
app.use((error, _request, response, _next) => {
  if (error instanceof multer.MulterError) {
    const message = error.code === 'LIMIT_FILE_SIZE'
      ? 'Choose a photo smaller than 8 MB.'
      : 'Only one photo can be attached to a report.';
    return response.status(400).json({ error: message });
  }
  if (error.message?.startsWith('Choose a supported image')) {
    return response.status(400).json({ error: error.message });
  }
  console.error('Request failed:', error.message);
  response.status(500).json({ error: 'The server could not complete this request.' });
});

async function seedAdmin() {
  const password = process.env.ADMIN_PASSWORD || '';
  if (!password) {
    console.warn('Admin account not created: set ADMIN_PASSWORD in .env before using the admin dashboard.');
    return;
  }
  if (password.length < 16 || password.length > 128) {
    throw new Error('ADMIN_PASSWORD must be between 16 and 128 characters.');
  }

  const existing = db.prepare('select id, role from users where email = ?').get(ADMIN_EMAIL);
  if (existing) {
    if (existing.role !== 'admin') db.prepare("update users set role = 'admin' where id = ?").run(existing.id);
    return;
  }
  const credentials = await hashPassword(password);
  db.prepare(`
    insert into users (id, email, password_salt, password_hash, role, created_at)
    values (?, ?, ?, ?, 'admin', ?)
  `).run(crypto.randomUUID(), ADMIN_EMAIL, credentials.salt, credentials.hash, new Date().toISOString());
}

try {
  await seedAdmin();
  db.prepare('delete from sessions where expires_at <= ?').run(Date.now());
  app.listen(PORT, HOST, () => console.log(`Saaf Karachi server listening on http://${HOST}:${PORT}`));
} catch (error) {
  console.error('Could not start Saaf Karachi:', error.message);
  process.exitCode = 1;
}
