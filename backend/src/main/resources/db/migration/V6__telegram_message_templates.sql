-- Customizable Telegram bot message templates stored in hati_ops.telegram_settings

alter table hati_ops.telegram_settings
  add column if not exists templates_json text;
