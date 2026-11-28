const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA = path.join(__dirname, '..', 'data');
const SEED = path.join(DATA, 'seed.json');
const STATE = path.resolve(process.env.DATA_DIR || DATA);
const DB_FILE = path.join(STATE, 'db.json');
fs.mkdirSync(path.join(STATE, 'uploads'), { recursive: true });

const load = () => JSON.parse(fs.readFileSync(fs.existsSync(DB_FILE) ? DB_FILE : SEED, 'utf8'));
const db = load();

const writeNow = () => {
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db));
  fs.renameSync(tmp, DB_FILE);
};

let saveTimer = null;
const save = () => {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(writeNow, 50);
};
const flush = () => {
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; writeNow(); }
};

const nextId = (table) => db[table].reduce((m, r) => Math.max(m, r.id), 0) + 1;

const insert = (table, row) => {
  const rec = { id: nextId(table), ...row };
  db[table].push(rec);
  save();
  return rec;
};

const now = () => new Date().toISOString().slice(0, 19).replace('T', ' ');
const addHours = (h) => new Date(Date.now() + h * 3600e3).toISOString().slice(0, 19).replace('T', ' ');
const addDays = (d) => addHours(d * 24);
const parseTs = (s) => new Date(s.includes('T') ? s : s.replace(' ', 'T') + 'Z').getTime();

const hashPassword = (pw) => {
  const salt = crypto.randomBytes(8).toString('hex');
  return salt + ':' + crypto.scryptSync(pw, salt, 32).toString('hex');
};
const checkPassword = (pw, stored) => {
  const [salt, h] = stored.split(':');
  const test = crypto.scryptSync(pw, salt, 32).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(h, 'hex'), Buffer.from(test, 'hex'));
};

const reset = () => {
  if (fs.existsSync(DB_FILE)) fs.unlinkSync(DB_FILE);
};

module.exports = { db, save, flush, STATE, insert, nextId, now, addHours, addDays, parseTs, hashPassword, checkPassword, reset, DATA };
