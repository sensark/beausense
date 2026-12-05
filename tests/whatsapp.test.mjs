import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWhatsAppTemplatePayload,
  localDateParts,
  localDateTimeToUtc,
  normalizeWhatsAppRecipient,
  sendWhatsAppTemplate
} from '../whatsapp.mjs';

test('normalizes international recipients and rejects numbers without a country-code length', () => {
  assert.equal(normalizeWhatsAppRecipient('+91 98765-43210'), '919876543210');
  assert.equal(normalizeWhatsAppRecipient('12345'), '');
});

test('builds a Meta template payload with body parameters in order', () => {
  assert.deepEqual(buildWhatsAppTemplatePayload({
    recipient: '+91 98765 43210',
    templateName: 'appointment_reminder',
    languageCode: 'en_US',
    parameters: ['Asha', 'Beau Sense', 'Haircut']
  }), {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to: '919876543210',
    type: 'template',
    template: {
      name: 'appointment_reminder',
      language: { code: 'en_US' },
      components: [{
        type: 'body',
        parameters: [
          { type: 'text', text: 'Asha' },
          { type: 'text', text: 'Beau Sense' },
          { type: 'text', text: 'Haircut' }
        ]
      }]
    }
  });
  assert.throws(() => buildWhatsAppTemplatePayload({
    recipient: '12345',
    templateName: 'appointment_reminder',
    languageCode: 'en_US',
    parameters: []
  }), /country code/);
});

test('sends through the Graph API and returns Meta message ID', async () => {
  let requestUrl = '';
  let requestOptions;
  const result = await sendWhatsAppTemplate({
    phoneNumberId: '123456789012345',
    accessToken: 'test-secret',
    graphApiVersion: 'v23.0',
    recipient: '919876543210',
    templateName: 'hello_world',
    languageCode: 'en_US',
    parameters: [],
    fetchImpl: async (url, options) => {
      requestUrl = url;
      requestOptions = options;
      return { ok: true, json: async () => ({ messages: [{ id: 'wamid.test' }] }) };
    }
  });
  assert.equal(requestUrl, 'https://graph.facebook.com/v23.0/123456789012345/messages');
  assert.equal(requestOptions.headers.Authorization, 'Bearer test-secret');
  assert.equal(JSON.parse(requestOptions.body).template.name, 'hello_world');
  assert.deepEqual(result, { messageId: 'wamid.test' });
});

test('reports Graph API errors without disguising a failed send as success', async () => {
  await assert.rejects(sendWhatsAppTemplate({
    phoneNumberId: '123456789012345',
    accessToken: 'test-secret',
    graphApiVersion: 'v23.0',
    recipient: '919876543210',
    templateName: 'hello_world',
    languageCode: 'en_US',
    parameters: [],
    fetchImpl: async () => ({ ok: false, status: 400, json: async () => ({ error: { message: 'Template is not approved.' } }) })
  }), /Template is not approved/);
});

test('resolves appointment and greeting times in the configured time zone', () => {
  const appointment = localDateTimeToUtc('2026-12-04', '09:30', 'Asia/Kolkata');
  assert.equal(appointment.toISOString(), '2026-12-04T04:00:00.000Z');
  assert.deepEqual(localDateParts(appointment, 'Asia/Kolkata'), { date: '2026-12-04', time: '09:30' });
  assert.equal(localDateTimeToUtc('not-a-date', '09:30', 'Asia/Kolkata'), null);
});
