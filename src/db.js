const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');
const fs = require('node:fs');

/**
 * Inicializa a conexão SQLite e garante a criação das tabelas necessárias
 */
function initDb(dbPath = null) {
  const finalPath = dbPath || path.join(__dirname, '..', 'data', 'agent_database.sqlite');
  const dir = path.dirname(finalPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(finalPath);

  db.exec(`
    CREATE TABLE IF NOT EXISTS appointments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      client_name TEXT NOT NULL,
      client_phone TEXT NOT NULL,
      service TEXT NOT NULL,
      date TEXT NOT NULL,
      time_slot TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'CONFIRMADO',
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_active_appointment 
    ON appointments (date, time_slot) 
    WHERE status = 'CONFIRMADO';

    CREATE TABLE IF NOT EXISTS leads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      phone TEXT UNIQUE NOT NULL,
      name TEXT,
      profile_niche TEXT,
      last_interaction DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS message_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      phone TEXT NOT NULL,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  return db;
}

/**
 * Verifica se um horário está livre na data informada
 */
function isSlotAvailable(db, date, timeSlot) {
  const stmt = db.prepare(`
    SELECT COUNT(*) as count 
    FROM appointments 
    WHERE date = ? AND time_slot = ? AND status = 'CONFIRMADO'
  `);
  const result = stmt.get(date, timeSlot);
  return result.count === 0;
}

/**
 * Registra um novo agendamento com validação atômica de concorrência
 */
function saveAppointment(db, { client_name, client_phone, service, date, time_slot, notes = '' }) {
  if (!isSlotAvailable(db, date, time_slot)) {
    throw new Error(`O horário ${time_slot} do dia ${date} já está reservado.`);
  }

  const stmt = db.prepare(`
    INSERT INTO appointments (client_name, client_phone, service, date, time_slot, notes, status)
    VALUES (?, ?, ?, ?, ?, ?, 'CONFIRMADO')
  `);
  const info = stmt.run(client_name, client_phone, service, date, time_slot, notes);
  return { id: info.lastInsertRowid, client_name, date, time_slot, service, status: 'CONFIRMADO' };
}

/**
 * Cancela um agendamento existente pelo telefone do cliente
 */
function cancelAppointment(db, { phone, date = null }) {
  let query = `UPDATE appointments SET status = 'CANCELADO' WHERE client_phone = ? AND status = 'CONFIRMADO'`;
  const params = [phone];

  if (date) {
    query += ` AND date = ?`;
    params.push(date);
  }

  const stmt = db.prepare(query);
  const info = stmt.run(...params);
  return info.changes > 0;
}

/**
 * Lista todos os agendamentos confirmados para uma data
 */
function getAppointments(db, date) {
  const stmt = db.prepare(`
    SELECT id, client_name, client_phone, service, date, time_slot, status 
    FROM appointments 
    WHERE date = ? AND status = 'CONFIRMADO'
    ORDER BY time_slot ASC
  `);
  return stmt.all(date);
}

/**
 * Atualiza ou cadastra o lead
 */
function saveLead(db, phone, name = null, profileNiche = null) {
  const stmt = db.prepare(`
    INSERT INTO leads (phone, name, profile_niche, last_interaction)
    VALUES (?, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(phone) DO UPDATE SET
      name = COALESCE(excluded.name, leads.name),
      profile_niche = COALESCE(excluded.profile_niche, leads.profile_niche),
      last_interaction = CURRENT_TIMESTAMP
  `);
  stmt.run(phone, name, profileNiche);
}

/**
 * Registra histórico de conversa para manter contexto com IA
 */
function logMessage(db, phone, role, content) {
  const stmt = db.prepare(`
    INSERT INTO message_history (phone, role, content)
    VALUES (?, ?, ?)
  `);
  stmt.run(phone, role, content);
}

/**
 * Recupera as últimas mensagens de um cliente
 */
function getRecentHistory(db, phone, limit = 6) {
  const stmt = db.prepare(`
    SELECT role, content 
    FROM message_history 
    WHERE phone = ? 
    ORDER BY id DESC 
    LIMIT ?
  `);
  const rows = stmt.all(phone, limit);
  return rows.reverse();
}

module.exports = {
  initDb,
  isSlotAvailable,
  saveAppointment,
  cancelAppointment,
  getAppointments,
  saveLead,
  logMessage,
  getRecentHistory
};
