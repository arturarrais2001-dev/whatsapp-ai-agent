const { getAvailableSlotsForDate, validateAppointmentRequest } = require('./scheduler');
const { saveAppointment, cancelAppointment, getAppointments } = require('./db');

/**
 * Cria o prompt de sistema especializado para o perfil do negócio
 */
function buildSystemPrompt(businessProfile) {
  const b = businessProfile;
  const servicesList = b.services
    .map(s => `- ${s.name}: ${s.price} (${s.duration} min)`)
    .join('\n');

  const faqList = Object.entries(b.faq || {})
    .map(([topic, answer]) => `- ${topic.toUpperCase()}: ${answer}`)
    .join('\n');

  return `Você é a atendente virtual e especialista de agendamento oficial da empresa "${b.name}".
Seu objetivo é atender clientes no WhatsApp de forma ágil, educada, acolhedora e focar em agendar o atendimento.

Informações da Empresa:
- Nome: ${b.name}
- Endereço: ${b.address}
- Telefone: ${b.phone}

Serviços e Preços:
${servicesList}

Perguntas Frequentes:
${faqList}

Diretrizes de Atendimento:
1. Responda em Português do Brasil com cordialidade, objetividade e clareza.
2. Não invente serviços, preços ou regras que não estejam acima.
3. Ao tirar dúvidas de preços, pergunte gentilmente se o cliente gostaria de agendar um horário.
4. Para agendar, você precisa de: Nome do cliente, Serviço desejado, Data (formato YYYY-MM-DD) e Horário (HH:MM).
5. Se o cliente pedir para falar com um atendente humano, informe com presteza que um membro da equipe entrará em contato em instantes.`;
}

/**
 * Processador de intenções e respostas inteligentes (com suporte a API Gemini ou Smart Fallback)
 */
async function processMessage({ db, businessProfile, clientPhone, clientName, messageText }) {
  const text = messageText.trim().toLowerCase();
  const b = businessProfile;

  // 1. Intenção: Cancelamento
  if (text.includes('cancelar') || text.includes('desmarcar')) {
    const cancelled = cancelAppointment(db, { phone: clientPhone });
    if (cancelled) {
      return `Seu agendamento foi cancelado com sucesso. Caso queira reagendar para outro dia ou horário, é só me avisar por aqui!`;
    } else {
      return `Não encontrei nenhum agendamento ativo vinculado ao seu número para cancelamento. Deseja agendar um novo horário?`;
    }
  }

  // 2. Intenção: Dúvida de Preços e Catálogo de Serviços
  if (text.includes('preço') || text.includes('precos') || text.includes('quanto custa') || text.includes('valor') || text.includes('serviços') || text.includes('servicos') || text.includes('tabela')) {
    const list = b.services.map(s => `• *${s.name}*: ${s.price}`).join('\n');
    return `Olá! Na *${b.name}*, temos os seguintes serviços disponíveis:\n\n${list}\n\n📍 *Endereço:* ${b.address}\n\nGostaria de agendar um horário para algum desses procedimentos? Me diga qual serviço você tem interesse!`;
  }

  // 3. Intenção: Dúvidas de Localização / Endereço
  if (text.includes('onde fica') || text.includes('endereço') || text.includes('endereco') || text.includes('localização') || text.includes('localizacao')) {
    return `A *${b.name}* fica localizada em:\n📍 ${b.address}\n\n${b.faq.estacionamento ? `🚗 ${b.faq.estacionamento}\n\n` : ''}Deseja agendar uma visita ou horário?`;
  }

  // 4. Intenção: Falar com Humano
  if (text.includes('humano') || text.includes('atendente') || text.includes('pessoa') || text.includes('falar com alguém')) {
    return `Com certeza! Já notifiquei nossa equipe humana da *${b.name}*. Um de nossos atendentes entrará em contato por aqui nos próximos minutos. Se quiser adiantar sua dúvida ou o serviço desejado, fique à vontade!`;
  }

  // 5. Intenção: Consulta de Horários / Agendamento Direto
  // Detecção de data simples (ex.: 2026-11-30 ou 'amanha' ou 'hoje')
  const dateMatch = text.match(/\b(202\d-\d{2}-\d{2})\b/);
  const timeMatch = text.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);

  let targetDate = null;
  if (dateMatch) {
    targetDate = dateMatch[1];
  } else if (text.includes('amanhã') || text.includes('amanha')) {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    targetDate = tomorrow.toISOString().split('T')[0];
  } else if (text.includes('segunda') || text.includes('terça') || text.includes('quarta') || text.includes('quinta') || text.includes('sexta') || text.includes('sábado') || text.includes('sabado')) {
    // Próximo dia útil padrão para demonstração
    const nextDate = new Date();
    nextDate.setDate(nextDate.getDate() + 2);
    targetDate = nextDate.toISOString().split('T')[0];
  }

  // Se o cliente informou data E horário, tenta realizar o agendamento
  if (targetDate && timeMatch) {
    const targetTime = timeMatch[0];
    const validation = validateAppointmentRequest(db, b, targetDate, targetTime);

    if (!validation.valid) {
      return `Poxa, infelizmente ${validation.error}`;
    }

    // Identificar serviço mencionado ou padrão
    let chosenService = b.services[0].name;
    for (const s of b.services) {
      if (text.includes(s.name.toLowerCase()) || text.includes(s.id.toLowerCase())) {
        chosenService = s.name;
        break;
      }
    }

    const appointment = saveAppointment(db, {
      client_name: clientName || 'Cliente WhatsApp',
      client_phone: clientPhone,
      service: chosenService,
      date: targetDate,
      time_slot: targetTime
    });

    return `🎉 *Agendamento Confirmado com Sucesso!*\n\n• *Cliente:* ${appointment.client_name}\n• *Serviço:* ${appointment.service}\n• *Data:* ${appointment.date}\n• *Horário:* ${appointment.time_slot}\n• *Local:* ${b.address}\n\nEnviaremos um lembrete no seu WhatsApp algumas horas antes. Até lá! Caso precise reagendar ou cancelar, basta me avisar.`;
  }

  // Se o cliente informou somente a data, exibe os horários livres
  if (targetDate) {
    const slotsInfo = getAvailableSlotsForDate(db, b, targetDate);
    if (!slotsInfo.isOpen) {
      return `Na data de *${targetDate}*, o estabelecimento estará fechado. Nossos atendimentos ocorrem de Segunda a Sábado. Poderia ser em outra data?`;
    }

    if (slotsInfo.availableSlots.length === 0) {
      return `Para a data de *${targetDate}*, todos os nossos horários já estão preenchidos! Poderia ser no dia seguinte?`;
    }

    const slotsFormatted = slotsInfo.availableSlots.slice(0, 8).join(', ');
    return `Para o dia *${targetDate}*, temos os seguintes horários livres disponíveis:\n⏰ *${slotsFormatted}*\n\nQual desses horários fica melhor para você e qual procedimento gostaria de agendar?`;
  }

  // 6. Mensagem Inicial / Saudação padrão
  return `Olá, tudo bem? Seja muito bem-vindo(a) à *${b.name}*! 😊\n\nEu sou o assistente virtual e posso te ajudar a:\n1. 📋 Consultar serviços e valores\n2. 📅 Agendar um horário de atendimento\n3. 📍 Ver nosso endereço e formas de pagamento\n4. 👤 Falar diretamente com um atendente\n\nComo posso te ajudar hoje?`;
}

module.exports = {
  buildSystemPrompt,
  processMessage
};
