'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT_DIR = path.resolve(__dirname, '../..');

function parseEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

parseEnvFile(path.join(ROOT_DIR, '.env.local'));
parseEnvFile(path.join(ROOT_DIR, '.env'));

const DATA_DIR = path.join(ROOT_DIR, 'data');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const SECRET_FILE = path.join(DATA_DIR, '.session_secret');

function resolveSessionSecret() {
  const configured = process.env.SESSION_SECRET;
  const isPlaceholder = !configured || configured.includes('change-me');
  if (!isPlaceholder && configured.length >= 32) {
    return configured;
  }
  if (process.env.NODE_ENV === 'production' && isPlaceholder) {
    throw new Error('SESSION_SECRET must be set to a random >=32-character secret in production.');
  }
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (fs.existsSync(SECRET_FILE)) {
    const saved = fs.readFileSync(SECRET_FILE, 'utf8').trim();
    if (saved.length >= 32) return saved;
  }
  const generated = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(SECRET_FILE, generated, { mode: 0o600 });
  return generated;
}

const supabaseUrl = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || '';
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const hasSupabase = Boolean(supabaseUrl && supabaseAnonKey && supabaseServiceKey);

const port = Number(process.env.PORT || 5004);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error(`Invalid PORT value: ${process.env.PORT}`);
}

const config = {
  rootDir: ROOT_DIR,
  publicDir: path.join(ROOT_DIR, 'public'),
  dataDir: DATA_DIR,
  uploadDir: UPLOAD_DIR,
  sqlitePath: path.join(DATA_DIR, 'kurostream.db'),
  port,
  host: process.env.HOST || '0.0.0.0',
  nodeEnv: process.env.NODE_ENV || 'development',
  publicSiteUrl: (process.env.PUBLIC_SITE_URL || `http://localhost:${port}`).replace(/\/+$/, ''),
  siteName: process.env.SITE_NAME || 'KuroStream',
  demoMode: process.env.DEMO_MODE !== 'false',
  sessionSecret: resolveSessionSecret(),
  supabase: {
    enabled: hasSupabase,
    url: supabaseUrl,
    anonKey: supabaseAnonKey,
    serviceRoleKey: supabaseServiceKey,
    bucket: process.env.SUPABASE_STORAGE_BUCKET || 'anime-media',
  },
  demoAccounts: {
    adminEmail: process.env.DEMO_ADMIN_EMAIL || 'admin@kurostream.local',
    adminPassword: process.env.DEMO_ADMIN_PASSWORD || 'KuroAdmin!2026',
    userEmail: process.env.DEMO_USER_EMAIL || 'viewer@kurostream.local',
    userPassword: process.env.DEMO_USER_PASSWORD || 'ViewerPass!2026',
  },
};

module.exports = config;
