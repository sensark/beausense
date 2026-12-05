export function normalizeWhatsAppRecipient(value) {
  const recipient = String(value || '').replace(/\D/g, '');
  return recipient.length >= 8 && recipient.length <= 15 ? recipient : '';
}

export function buildWhatsAppTemplatePayload({ recipient, templateName, languageCode, parameters }) {
  const to = normalizeWhatsAppRecipient(recipient);
  if (!to) throw new Error('The customer WhatsApp number must include its country code.');
  if (!/^[a-z0-9_]{1,512}$/.test(String(templateName || ''))) {
    throw new Error('Configure a valid approved WhatsApp template name.');
  }
  if (!/^[a-z]{2,3}(?:_[A-Z]{2})?$/.test(String(languageCode || ''))) {
    throw new Error('Configure a valid WhatsApp template language code.');
  }
  if (!Array.isArray(parameters) || parameters.some((value) => typeof value !== 'string')) {
    throw new Error('WhatsApp template parameters must be text values.');
  }
  return {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to,
    type: 'template',
    template: {
      name: templateName,
      language: { code: languageCode },
      ...(parameters.length ? {
        components: [{
          type: 'body',
          parameters: parameters.map((text) => ({ type: 'text', text }))
        }]
      } : {})
    }
  };
}

export async function sendWhatsAppTemplate({
  phoneNumberId,
  accessToken,
  graphApiVersion,
  recipient,
  templateName,
  languageCode,
  parameters,
  fetchImpl = fetch
}) {
  if (!/^\d{5,32}$/.test(String(phoneNumberId || ''))) {
    throw new Error('Configure a valid WhatsApp phone number ID.');
  }
  if (typeof accessToken !== 'string' || !accessToken.trim()) {
    throw new Error('Configure a WhatsApp Cloud API access token.');
  }
  if (!/^v\d+\.\d+$/.test(String(graphApiVersion || ''))) {
    throw new Error('Configure a valid Meta Graph API version.');
  }
  const payload = buildWhatsAppTemplatePayload({ recipient, templateName, languageCode, parameters });
  const response = await fetchImpl(`https://graph.facebook.com/${graphApiVersion}/${phoneNumberId}/messages`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15_000)
  });
  let result = {};
  try {
    result = await response.json();
  } catch {
    if (response.ok) throw new Error('Meta returned an invalid WhatsApp API response.');
  }
  if (!response.ok) {
    const message = typeof result?.error?.message === 'string' ? result.error.message.slice(0, 500) : `Meta WhatsApp API returned HTTP ${response.status}.`;
    throw new Error(message);
  }
  const messageId = result?.messages?.[0]?.id;
  if (typeof messageId !== 'string' || !messageId) {
    throw new Error('Meta accepted no WhatsApp message ID in its response.');
  }
  return { messageId };
}

function dateTimeParts(date, timeZone) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(date);
  return Object.fromEntries(parts.filter((part) => part.type !== 'literal').map((part) => [part.type, Number(part.value)]));
}

export function localDateTimeToUtc(date, time, timeZone) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || '')) || !/^\d{2}:\d{2}$/.test(String(time || ''))) return null;
  const [year, month, day] = date.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59) return null;
  const target = Date.UTC(year, month - 1, day, hour, minute);
  let guess = target;
  try {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const actual = dateTimeParts(new Date(guess), timeZone);
      const actualAsUtc = Date.UTC(actual.year, actual.month - 1, actual.day, actual.hour, actual.minute);
      const difference = target - actualAsUtc;
      if (!difference) return new Date(guess);
      guess += difference;
    }
  } catch {
    return null;
  }
  try {
    const result = new Date(guess);
    const actual = dateTimeParts(result, timeZone);
    return actual.year === year && actual.month === month && actual.day === day && actual.hour === hour && actual.minute === minute ? result : null;
  } catch {
    return null;
  }
}

export function localDateParts(date, timeZone) {
  const parts = dateTimeParts(date, timeZone);
  return {
    date: `${String(parts.year).padStart(4, '0')}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`,
    time: `${String(parts.hour).padStart(2, '0')}:${String(parts.minute).padStart(2, '0')}`
  };
}
