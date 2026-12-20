-- =====================================================
-- Migración: 20261220000001_add_decision_end_tone
-- Descripción: Tono del final de los juegos con decisiones (sobrio o celebración)
-- Autor: Sistema
-- Fecha: 2026-12-20
-- =====================================================
-- Al terminar un juego con decisiones se muestra el camino recorrido. El juego elige cómo se cierra:
-- 'calm' (sobrio: aparición tranquila y la música de fondo sigue) o 'celebrate' (la parada final llega
-- con un golpe y suena el cierre del podio). Los juegos lineales no lo usan.

BEGIN;

ALTER TABLE custom_games
    ADD COLUMN IF NOT EXISTS decision_end_tone VARCHAR(16) NOT NULL DEFAULT 'calm';

-- [TAG:CONSTRAINT] Idempotente: se borra antes de volver a crearla
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_custom_games_decision_end_tone_valid') THEN
        ALTER TABLE custom_games DROP CONSTRAINT chk_custom_games_decision_end_tone_valid;
    END IF;
END $$;

ALTER TABLE custom_games
    ADD CONSTRAINT chk_custom_games_decision_end_tone_valid
    CHECK (decision_end_tone IN ('calm', 'celebrate'));

COMMENT ON COLUMN custom_games.decision_end_tone IS
    'Tono del final del camino en juegos con decisiones: calm (sobrio) o celebrate (celebración).';

COMMIT;
