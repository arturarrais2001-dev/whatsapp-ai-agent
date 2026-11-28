const readline = require('node:readline');
const path = require('node:path');
const fs = require('node:fs');
const { initDb, getAppointments } = require('./db');
const { processMessage } = require('./ai_engine');

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

const PROFILE_NAME = process.env.PROFILE || 'clinica_odontologica';
const profilePath = path.join(__dirname, '..', 'config', 'business_profiles', `${PROFILE_NAME}.json`);
const profileData = JSON.parse(fs.readFileSync(profilePath, 'utf-8'));
const businessProfile = profileData.business;

// Banco em memória ou arquivo de teste para o simulador
const db = initDb(path.join(__dirname, '..', 'data', 'simulator.sqlite'));

const mockClient = {
  phone: '5511999998888',
  name: 'Artur (Cliente Teste)'
};

console.log('\n=============================================================');
console.log(`📱 SIMULADOR DE ATENDIMENTO WHATSAPP COM IA`);
console.log(`🏢 Empresa: ${businessProfile.name}`);
console.log(`📍 Nicho: ${businessProfile.niche}`);
console.log(`👤 Simulando cliente: ${mockClient.name} (${mockClient.phone})`);
console.log('-------------------------------------------------------------');
console.log('💡 Dicas de teste:');
console.log('  1. "Olá, quanto custa a limpeza?"');
console.log('  2. "Quais horários vocês têm para 2026-11-30?"');
console.log('  3. "Quero agendar uma limpeza para 2026-11-30 às 10:00"');
console.log('  4. "Onde fica a clínica?"');
console.log('  5. Digite "agenda" para ver os horários marcados');
console.log('  6. Digite "sair" para encerrar o simulador');
console.log('=============================================================\n');

function promptUser() {
  rl.question('👤 Você (Cliente): ', async (input) => {
    const text = input.trim();

    if (text.toLowerCase() === 'sair') {
      console.log('\n👋 Encerrando o simulador. Até logo!\n');
      rl.close();
      process.exit(0);
    }

    if (text.toLowerCase() === 'agenda') {
      const today = new Date().toISOString().split('T')[0];
      const targetDate = '2026-11-30';
      const apps = getAppointments(db, targetDate);
      console.log(`\n📅 Agendamentos para ${targetDate} (${apps.length} agendados):`);
      if (apps.length === 0) {
        console.log('   (Nenhum agendamento marcado ainda)\n');
      } else {
        apps.forEach(a => {
          console.log(`   ⏰ [${a.time_slot}] ${a.client_name} - ${a.service}`);
        });
        console.log('');
      }
      return promptUser();
    }

    if (!text) {
      return promptUser();
    }

    try {
      const reply = await processMessage({
        db,
        businessProfile,
        clientPhone: mockClient.phone,
        clientName: mockClient.name,
        messageText: text
      });

      console.log(`\n🤖 ${businessProfile.name} (Bot):`);
      console.log(reply);
      console.log('\n-------------------------------------------------------------');
    } catch (err) {
      console.error('\n❌ Erro no processamento:', err.message);
    }

    promptUser();
  });
}

promptUser();
