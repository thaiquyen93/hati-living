import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { partnerCatalogEnabled } from '../src/app/partner/catalog-enabled.ts';

test('HATI CTV catalog is active on Spring Boot backend unless explicitly disabled', () => {
  const original = process.env;
  try {
    process.env = {};
    assert.equal(partnerCatalogEnabled(), true);
    process.env.LIVO_PARTNER_CATALOG_DISABLED = '1';
    assert.equal(partnerCatalogEnabled(), false);
  } finally {
    process.env = original;
  }
});

test('Telegram Outbox Worker runs inside Spring Boot backend with webhook secret validation', () => {
  const webhook = readFileSync(new URL('../backend/src/main/java/com/hatiliving/backend/controller/TelegramWebhookController.java', import.meta.url), 'utf8');
  const worker = readFileSync(new URL('../backend/src/main/java/com/hatiliving/backend/service/TelegramOutboxWorker.java', import.meta.url), 'utf8');
  assert.match(webhook, /x-telegram-bot-api-secret-token/i);
  assert.match(worker, /@Scheduled/);
});
