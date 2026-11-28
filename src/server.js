const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs');
const { initDb, getAppointments } = require('./db');
const { handleWebhookRequest } = require('./webhook_handler');

const PORT = process.env.PORT || 3000;
const PROFILE_NAME = process.env.PROFILE || 'clinica_odontologica';

// Carregar o perfil do negócio
const profilePath = path.join(__dirname, '..', 'config', 'business_profiles', `${PROFILE_NAME}.json`);
if (!fs.existsSync(profilePath)) {
  console.error(`[ERRO] Perfil não encontrado: ${profilePath}`);
  process.exit(1);
}

const profileData = JSON.parse(fs.readFileSync(profilePath, 'utf-8'));
const businessProfile = profileData.business;

// Inicializar banco de dados
const db = initDb();

console.log(`[INIT] Perfil Carregado: ${businessProfile.name} (${businessProfile.niche})`);
console.log(`[INIT] Banco de dados SQLite pronto.`);

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const method = req.method;

  // Headers CORS e JSON
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  // 1. Healthcheck
  if (method === 'GET' && url.pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      status: 'online',
      business: businessProfile.name,
      niche: businessProfile.niche,
      timestamp: new Date().toISOString()
    }));
    return;
  }

  // 2. Consulta de Agendamentos
  if (method === 'GET' && url.pathname === '/appointments') {
    const date = url.searchParams.get('date') || new Date().toISOString().split('T')[0];
    const appointments = getAppointments(db, date);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ date, total: appointments.length, appointments }, null, 2));
    return;
  }

  // 3. Webhook do WhatsApp (POST /webhook ou POST /simulate)
  if (method === 'POST' && (url.pathname === '/webhook' || url.pathname === '/simulate')) {
    let bodyData = '';
    req.on('data', chunk => { bodyData += chunk; });
    req.on('end', async () => {
      try {
        const body = JSON.parse(bodyData || '{}');
        const result = await handleWebhookRequest({ db, businessProfile, body });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(result, null, 2));
      } catch (err) {
        console.error('[ERRO WEBHOOK]', err);
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ status: 'error', message: err.message }));
      }
    });
    return;
  }

  // 404
  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'Rota não encontrada' }));
});

if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`====================================================`);
    console.log(`🤖 WhatsApp AI Agent Ativo`);
    console.log(`🏢 Negócio: ${businessProfile.name}`);
    console.log(`🌐 Servidor rodando em: http://localhost:${PORT}`);
    console.log(`📩 Webhook pronto em: http://localhost:${PORT}/webhook`);
    console.log(`📊 Agendamentos em:   http://localhost:${PORT}/appointments`);
    console.log(`====================================================`);
  });
}

module.exports = { server, db, businessProfile };
