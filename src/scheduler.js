const { isSlotAvailable, getAppointments } = require('./db');

/**
 * Converte string 'HH:MM' em minutos do dia
 */
function timeToMinutes(timeStr) {
  const [h, m] = timeStr.split(':').map(Number);
  return h * 60 + m;
}

/**
 * Converte minutos do dia em 'HH:MM'
 */
function minutesToTime(minutes) {
  const h = String(Math.floor(minutes / 60)).padStart(2, '0');
  const m = String(minutes % 60).padStart(2, '0');
  return `${h}:${m}`;
}

/**
 * Obtém as regras de funcionamento para um dia da semana (0=Dom, 1=Seg, ... 6=Sab)
 */
function getWorkingHoursForDate(businessProfile, dateStr) {
  const [year, month, day] = dateStr.split('-').map(Number);
  const dateObj = new Date(year, month - 1, day);
  const dayOfWeek = dateObj.getDay();

  if (dayOfWeek === 0) {
    return businessProfile.workingHours.sunday;
  } else if (dayOfWeek === 6) {
    return businessProfile.workingHours.saturday;
  } else {
    return businessProfile.workingHours.weekdays;
  }
}

/**
 * Retorna todos os slots teóricos de atendimento para a data
 */
function generatePotentialSlots(workingHours, durationMinutes) {
  if (!workingHours) return [];

  const startMin = timeToMinutes(workingHours.start);
  const endMin = timeToMinutes(workingHours.end);
  const slots = [];

  for (let current = startMin; current + durationMinutes <= endMin; current += durationMinutes) {
    slots.push(minutesToTime(current));
  }

  return slots;
}

/**
 * Retorna a lista de horários livres para uma data específica
 */
function getAvailableSlotsForDate(db, businessProfile, dateStr) {
  const hours = getWorkingHoursForDate(businessProfile, dateStr);
  if (!hours) {
    return {
      isOpen: false,
      date: dateStr,
      availableSlots: [],
      reason: 'Estabelecimento fechado nesta data.'
    };
  }

  const duration = businessProfile.slotDurationMinutes || 60;
  const potentialSlots = generatePotentialSlots(hours, duration);
  const existingAppointments = getAppointments(db, dateStr);
  const bookedSlots = new Set(existingAppointments.map(a => a.time_slot));

  const availableSlots = potentialSlots.filter(slot => !bookedSlots.has(slot));

  return {
    isOpen: true,
    date: dateStr,
    availableSlots,
    totalSlots: potentialSlots.length,
    bookedSlots: bookedSlots.size
  };
}

/**
 * Valida se uma data e horário são válidos dentro das regras do negócio
 */
function validateAppointmentRequest(db, businessProfile, dateStr, timeSlot) {
  const availability = getAvailableSlotsForDate(db, businessProfile, dateStr);
  if (!availability.isOpen) {
    return { valid: false, error: 'O estabelecimento não abre nesta data.' };
  }

  if (!availability.availableSlots.includes(timeSlot)) {
    return {
      valid: false,
      error: `O horário ${timeSlot} não está disponível para o dia ${dateStr}. Horários livres: ${availability.availableSlots.join(', ') || 'Nenhum horário livre'}`
    };
  }

  return { valid: true };
}

module.exports = {
  timeToMinutes,
  minutesToTime,
  getWorkingHoursForDate,
  generatePotentialSlots,
  getAvailableSlotsForDate,
  validateAppointmentRequest
};
