-- =====================================================
-- Migración: 20261206000001_add_launch_protection
-- Descripción: Contraseña de lanzamiento con fecha de liberación
-- Autor: Sistema
-- Fecha: 2026-12-06
-- =====================================================
-- Bancos, mezclas (games), juegos personalizados y Trivial pueden pedir una contraseña al
-- lanzarlos. Solo se guarda el hash scrypt. Desde launch_released_at deja de pedirse, pero la
-- contraseña se conserva. La fecha solo vale con contraseña (CHECK). Las filas existentes quedan
-- sin contraseña (NULL).

BEGIN;

ALTER TABLE question_banks
    ADD COLUMN IF NOT EXISTS launch_password_hash TEXT,
    ADD COLUMN IF NOT EXISTS launch_released_at TIMESTAMPTZ;

ALTER TABLE games
    ADD COLUMN IF NOT EXISTS launch_password_hash TEXT,
    ADD COLUMN IF NOT EXISTS launch_released_at TIMESTAMPTZ;

ALTER TABLE custom_games
    ADD COLUMN IF NOT EXISTS launch_password_hash TEXT,
    ADD COLUMN IF NOT EXISTS launch_released_at TIMESTAMPTZ;

ALTER TABLE trivial_games
    ADD COLUMN IF NOT EXISTS launch_password_hash TEXT,
    ADD COLUMN IF NOT EXISTS launch_released_at TIMESTAMPTZ;

COMMENT ON COLUMN question_banks.launch_password_hash IS
    'Hash scrypt de la contraseña para lanzar el banco; NULL = sin contraseña.';
COMMENT ON COLUMN question_banks.launch_released_at IS
    'Desde esta fecha ya no se pide la contraseña de lanzamiento; NULL = se pide siempre.';

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_question_banks_launch_release_needs_password') THEN
        ALTER TABLE question_banks ADD CONSTRAINT chk_question_banks_launch_release_needs_password
            CHECK (launch_released_at IS NULL OR launch_password_hash IS NOT NULL);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_games_launch_release_needs_password') THEN
        ALTER TABLE games ADD CONSTRAINT chk_games_launch_release_needs_password
            CHECK (launch_released_at IS NULL OR launch_password_hash IS NOT NULL);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_custom_games_launch_release_needs_password') THEN
        ALTER TABLE custom_games ADD CONSTRAINT chk_custom_games_launch_release_needs_password
            CHECK (launch_released_at IS NULL OR launch_password_hash IS NOT NULL);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_trivial_games_launch_release_needs_password') THEN
        ALTER TABLE trivial_games ADD CONSTRAINT chk_trivial_games_launch_release_needs_password
            CHECK (launch_released_at IS NULL OR launch_password_hash IS NOT NULL);
    END IF;
END $$;

COMMIT;
