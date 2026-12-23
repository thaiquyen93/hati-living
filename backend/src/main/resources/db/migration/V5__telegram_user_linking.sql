-- Telegram user verification (1-click web join link) & inbound reaction/claim sync

alter table hati.users
  add column if not exists telegram_user_id bigint unique,
  add column if not exists telegram_username text,
  add column if not exists telegram_linked_at timestamptz;

alter table hati_ops.telegram_settings
  add column if not exists last_update_id bigint;

create table if not exists hati_ops.telegram_invite_links (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null references hati.users(id) on delete cascade,
  chat_id               text not null references hati_ops.bot_chats(chat_id) on delete cascade,
  invite_link           text not null unique,
  state                 text not null default 'pending' check (state in ('pending','used','revoked','expired')),
  expires_at            timestamptz not null,
  used_telegram_user_id bigint,
  used_at               timestamptz,
  created_at            timestamptz not null default now()
);

create index if not exists telegram_invite_links_user_idx
  on hati_ops.telegram_invite_links (user_id, state);

create index if not exists telegram_outbox_chat_msg_idx
  on hati_ops.telegram_outbox (chat_id, message_id)
  where message_id is not null;
