
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, '../../data');
const DATA_FILE = path.join(DATA_DIR, 'honeypot.json');

const DEFAULT_CONFIG = {
  enabled: false,
  channelId: null,
  logChannelId: null,
  softBans: [],
};

function ensureData() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify({}, null, 2));
  }
}

function readData() {
  ensureData();

  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  } catch {
    return {};
  }
}

function writeData(data) {
  ensureData();
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

export function getHoneypot(guildId) {
  const data = readData();

  return {
    ...DEFAULT_CONFIG,
    ...(data[guildId] || {}),
  };
}

export function saveHoneypot(guildId, config) {
  const data = readData();
  data[guildId] = config;
  writeData(data);
  return true;
}

export function addSoftBan(guildId, userId) {
  const config = getHoneypot(guildId);

  if (!config.softBans.includes(userId)) {
    config.softBans.push(userId);
    saveHoneypot(guildId, config);
  }

  return config.softBans.length;
}

export function removeSoftBan(guildId, userId) {
  const config = getHoneypot(guildId);
  config.softBans = config.softBans.filter(id => id !== userId);
  saveHoneypot(guildId, config);

  return config.softBans.length;
}
