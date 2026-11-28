const { test, describe, beforeEach } = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const fs = require('node:fs');

const { initDb, saveAppointment, isSlotAvailable, getAppointments, cancelAppointment } = require('../src/db');
const { getAvailableSlotsForDate, validateAppointmentRequest } = require('../src/scheduler');
const { processMessage } = require('../src/ai_engine');
const { handleWebhookRequest, extractMessageFromPayload } = require('../src/webhook_handler');

// Carregar perfil odontológico para testes
const profilePath = path.join(__dirname, '..', 'config', 'business_profiles', 'clinica_odontologica.json');
const businessProfile = JSON.parse(fs.readFileSync(profilePath, 'utf-8')).business;

describe('Suite de Testes do WhatsApp AI Agent', () => {
  let testDb;
  const testDbPath = path.join(__dirname, '..', 'data', 'test_database.sqlite');

  beforeEach(() => {
    if (fs.existsSync(testDbPath)) {
      fs.unlinkSync(testDbPath);
    }
    testDb = initDb(testDbPath);
  });

  test('1. Banco de Dados: deve inicializar tabelas e permitir inserção de agendamento', () => {
    const appointment = saveAppointment(testDb, {
      client_name: 'Carlos Silva',
      client_phone: '5511999991111',
      service: 'Limpeza & Profilaxia Completa',
      date: '2026-12-01',
      time_slot: '10:00'
    });

    assert.strictEqual(appointment.status, 'CONFIRMADO');
    assert.strictEqual(appointment.time_slot, '10:00');
    assert.strictEqual(appointment.client_name, 'Carlos Silva');

    const list = getAppointments(testDb, '2026-12-01');
    assert.strictEqual(list.length, 1);
  });

  test('2. Scheduler: deve calcular horários disponíveis e bloquear horários já reservados', () => {
    const date = '2026-12-01'; // Segunda-feira (08:00 às 18:00)
    const initialSlots = getAvailableSlotsForDate(testDb, businessProfile, date);
    assert.strictEqual(initialSlots.isOpen, true);
    assert.ok(initialSlots.availableSlots.includes('14:00'));

    // Agendar às 14:00
    saveAppointment(testDb, {
      client_name: 'Mariana Costa',
      client_phone: '5511999992222',
      service: 'Avaliação Inicial & Checkup',
      date,
      time_slot: '14:00'
    });

    const updatedSlots = getAvailableSlotsForDate(testDb, businessProfile, date);
    assert.ok(!updatedSlots.availableSlots.includes('14:00'), 'O horário 14:00 não deve mais aparecer como livre');
  });

  test('3. Prevenção de Conflito: não deve permitir dois agendamentos no mesmo horário', () => {
    const date = '2026-12-02';
    const time = '11:00';

    saveAppointment(testDb, {
      client_name: 'Cliente A',
      client_phone: '5511999993333',
      service: 'Clareamento Dental a Laser',
      date,
      time_slot: time
    });

    assert.throws(() => {
      saveAppointment(testDb, {
        client_name: 'Cliente B (Conflito)',
        client_phone: '5511999994444',
        service: 'Limpeza',
        date,
        time_slot: time
      });
    }, /já está reservado/);
  });

  test('4. Cancelamento: deve liberar o horário após o cancelamento', () => {
    const date = '2026-12-03';
    const time = '15:00';
    const phone = '5511999995555';

    saveAppointment(testDb, {
      client_name: 'João Pedro',
      client_phone: phone,
      service: 'Restauração em Resina',
      date,
      time_slot: time
    });

    assert.strictEqual(isSlotAvailable(testDb, date, time), false);

    const cancelled = cancelAppointment(testDb, { phone, date });
    assert.strictEqual(cancelled, true);

    assert.strictEqual(isSlotAvailable(testDb, date, time), true);
  });

  test('5. Motor de IA: deve responder dúvidas de preço e cardápio de serviços', async () => {
    const response = await processMessage({
      db: testDb,
      businessProfile,
      clientPhone: '5511999996666',
      clientName: 'Lucas Lima',
      messageText: 'Olá, quanto custa a limpeza dental e o clareamento?'
    });

    assert.ok(response.includes('Limpeza & Profilaxia Completa'));
    assert.ok(response.includes('R$ 180,00'));
    assert.ok(response.includes('Clareamento Dental a Laser'));
  });

  test('6. Motor de IA: deve responder endereço e localização', async () => {
    const response = await processMessage({
      db: testDb,
      businessProfile,
      clientPhone: '5511999996666',
      clientName: 'Lucas Lima',
      messageText: 'Onde fica a clínica de vocês?'
    });

    assert.ok(response.includes('Rua das Flores, 123'));
  });

  test('7. Motor de IA: deve realizar o agendamento completo quando fornecido data e hora', async () => {
    const response = await processMessage({
      db: testDb,
      businessProfile,
      clientPhone: '5511999997777',
      clientName: 'Fernanda Souza',
      messageText: 'Quero agendar uma limpeza para 2026-12-04 às 09:00'
    });

    assert.ok(response.includes('Agendamento Confirmado com Sucesso!'));
    assert.ok(response.includes('Fernanda Souza'));
    assert.ok(response.includes('09:00'));

    // Verificar se persistiu no SQLite
    const appointments = getAppointments(testDb, '2026-12-04');
    assert.strictEqual(appointments.length, 1);
    assert.strictEqual(appointments[0].time_slot, '09:00');
  });

  test('8. Webhook Handler: deve processar payload padrão do WhatsApp e retornar resposta', async () => {
    const mockWebhookBody = {
      data: {
        key: {
          remoteJid: '5511988889999@s.whatsapp.net',
          fromMe: false
        },
        pushName: 'Beatriz Ramos',
        message: {
          conversation: 'Quais os horários disponíveis para 2026-12-05?'
        }
      }
    };

    const result = await handleWebhookRequest({
      db: testDb,
      businessProfile,
      body: mockWebhookBody
    });

    assert.strictEqual(result.status, 'success');
    assert.strictEqual(result.recipientPhone, '5511988889999');
    assert.ok(result.replyText.includes('2026-12-05'));
    assert.ok(result.replyText.includes('horários livres'));
  });
});
