-- V3: Admin user CRUD (soft delete + granular permissions), Staff Banners, and analytics indexes.
-- Note: Plain PostgreSQL + H2 compatible DDL. Never modify V1 or V2.

ALTER TABLE hati.users ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE hati.users ADD COLUMN IF NOT EXISTS permissions_json text NOT NULL DEFAULT '[]';

CREATE INDEX IF NOT EXISTS idx_users_active_not_deleted
    ON hati.users(role, is_active);

CREATE TABLE IF NOT EXISTS hati.staff_banners (
    id uuid PRIMARY KEY,
    title text NOT NULL,
    subtitle text,
    badge text,
    cta_label text,
    cta_href text,
    image_path text,
    image_mime text,
    bg_theme text NOT NULL DEFAULT 'navy',
    sort_order int NOT NULL DEFAULT 0,
    is_active boolean NOT NULL DEFAULT true,
    created_by uuid REFERENCES hati.users(id),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_staff_banners_active_order
    ON hati.staff_banners(is_active, sort_order, created_at DESC);
