const { processMessage } = require('./ai_engine');
const { logMessage, saveLead } = require('./db');

/**
 * Normaliza payloads de diferentes provedores de WhatsApp (Evolution API, Z-API, Meta Cloud API)
 */
function extractMessageFromPayload(body) {
  // 1. Formato Evolution API
  if (body.data && body.data.message) {
    const data = body.data;
    const phone = (data.key?.remoteJid || '').replace('@s.whatsapp.net', '');
    const name = data.pushName || 'Cliente';
    const text = data.message?.conversation || data.message?.extendedTextMessage?.text || '';
    return { phone, name, text, fromMe: data.key?.fromMe || false };
  }

  // 2. Formato Z-API
  if (body.phone && (body.text || body.message)) {
    return {
      phone: body.phone.replace('@c.us', ''),
      name: body.senderName || 'Cliente',
      text: body.text?.message || body.text || body.message || '',
      fromMe: body.fromMe || false
    };
  }

  // 3. Formato Oficial Meta Cloud API
  if (body.entry && body.entry[0]?.changes && body.entry[0].changes[0]?.value?.messages) {
    const val = body.entry[0].changes[0].value;
    const msg = val.messages[0];
    const contact = val.contacts ? val.contacts[0] : null;
    return {
      phone: msg.from,
      name: contact?.profile?.name || 'Cliente',
      text: msg.text?.body || '',
      fromMe: false
    };
  }

  // 4. Formato Direto / Simplificado (Para testes e simuladores)
  if (body.phone && body.messageText) {
    return {
      phone: String(body.phone),
      name: body.name || 'Cliente',
      text: body.messageText,
      fromMe: false
    };
  }

  return null;
}

/**
 * Processa a requisição do Webhook e gera a resposta
 */
async function handleWebhookRequest({ db, businessProfile, body }) {
  const extracted = extractMessageFromPayload(body);

  if (!extracted) {
    return { status: 'ignored', reason: 'Payload de mensagem não reconhecido ou inválido' };
  }

  // Ignorar mensagens enviadas pelo próprio bot
  if (extracted.fromMe) {
    return { status: 'ignored', reason: 'Mensagem enviada pelo próprio número' };
  }

  const { phone, name, text } = extracted;

  if (!text) {
    return { status: 'ignored', reason: 'Mensagem sem conteúdo de texto' };
  }

  // Registrar lead e log de entrada
  saveLead(db, phone, name, businessProfile.niche);
  logMessage(db, phone, 'user', text);

  // Processar com a IA
  const replyText = await processMessage({
    db,
    businessProfile,
    clientPhone: phone,
    clientName: name,
    messageText: text
  });

  // Registrar log da resposta do bot
  logMessage(db, phone, 'bot', replyText);

  return {
    status: 'success',
    recipientPhone: phone,
    replyText,
    timestamp: new Date().toISOString()
  };
}

module.exports = {
  extractMessageFromPayload,
  handleWebhookRequest
};
