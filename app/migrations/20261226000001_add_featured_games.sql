-- =====================================================
-- Migración: 20261226000001_add_featured_games
-- Descripción: Juegos destacados por el administrador y juego jugado en cada partida guardada
-- Autor: Sistema
-- Fecha: 2026-12-26
-- =====================================================
-- El selector del presentador (y el de standalone) empieza por hasta 4 juegos que elige el admin,
-- sigue con los 8 más jugados y acaba con el catálogo. Ver docs/FEATURED_GAMES.md.
--
-- featured_games: un hueco por posición (1-4). Un juego que se borra, deja de ser visible para el
-- presentador o se queda sin PIN pierde el destacado solo (triggers): así lo cubren también los
-- borrados en cascada de un usuario, sin depender de cada ruta.
--
-- game_sessions.game_kind / game_id: qué juego se jugó. El ránking cuenta por juego y no por PIN, para
-- que cambiar el PIN no le borre el historial. Las partidas antiguas se rellenan una vez por su PIN.
-- La ejecuta migration-runner dentro de su propia transacción.

CREATE TABLE IF NOT EXISTS featured_games (
    position    SMALLINT    PRIMARY KEY CHECK (position BETWEEN 1 AND 4),
    game_kind   VARCHAR(16) NOT NULL CHECK (game_kind IN ('bank', 'game', 'custom', 'trivial')),
    game_id     INTEGER     NOT NULL,
    featured_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_featured_games_game UNIQUE (game_kind, game_id)
);

COMMENT ON TABLE featured_games IS
    'Juegos destacados por el administrador al inicio del selector del presentador (hasta 4, en orden).';

CREATE OR REPLACE FUNCTION unfeature_unlisted_game() RETURNS trigger AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        DELETE FROM featured_games WHERE game_kind = TG_ARGV[0] AND game_id = OLD.id;
        RETURN NULL;
    END IF;
    IF NEW.visible_to_presenter IS NOT TRUE OR NEW.pin IS NULL THEN
        DELETE FROM featured_games WHERE game_kind = TG_ARGV[0] AND game_id = NEW.id;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_question_banks_unfeature ON question_banks;
CREATE TRIGGER trg_question_banks_unfeature
    AFTER UPDATE OF visible_to_presenter, pin OR DELETE ON question_banks
    FOR EACH ROW EXECUTE FUNCTION unfeature_unlisted_game('bank');

DROP TRIGGER IF EXISTS trg_games_unfeature ON games;
CREATE TRIGGER trg_games_unfeature
    AFTER UPDATE OF visible_to_presenter, pin OR DELETE ON games
    FOR EACH ROW EXECUTE FUNCTION unfeature_unlisted_game('game');

DROP TRIGGER IF EXISTS trg_custom_games_unfeature ON custom_games;
CREATE TRIGGER trg_custom_games_unfeature
    AFTER UPDATE OF visible_to_presenter, pin OR DELETE ON custom_games
    FOR EACH ROW EXECUTE FUNCTION unfeature_unlisted_game('custom');

DROP TRIGGER IF EXISTS trg_trivial_games_unfeature ON trivial_games;
CREATE TRIGGER trg_trivial_games_unfeature
    AFTER UPDATE OF visible_to_presenter, pin OR DELETE ON trivial_games
    FOR EACH ROW EXECUTE FUNCTION unfeature_unlisted_game('trivial');

-- PIN (en mayúsculas, como lo guarda game_sessions) → juego. Los PIN son únicos entre las cuatro tablas.
CREATE OR REPLACE VIEW game_pin_refs AS
    SELECT 'bank'::VARCHAR(16) AS game_kind, id AS game_id, UPPER(pin) AS pin_key FROM question_banks WHERE pin IS NOT NULL
    UNION ALL
    SELECT 'game', id, UPPER(pin) FROM games WHERE pin IS NOT NULL
    UNION ALL
    SELECT 'custom', id, UPPER(pin) FROM custom_games WHERE pin IS NOT NULL
    UNION ALL
    SELECT 'trivial', id, UPPER(pin) FROM trivial_games WHERE pin IS NOT NULL;

-- Juegos que pueden salir en el selector del presentador (con PIN y visibles): destacables
CREATE OR REPLACE VIEW presenter_listed_games AS
    SELECT 'bank'::VARCHAR(16) AS game_kind, id AS game_id, name, pin FROM question_banks
        WHERE pin IS NOT NULL AND visible_to_presenter = true
    UNION ALL
    SELECT 'game', id, name, pin FROM games WHERE pin IS NOT NULL AND visible_to_presenter = true
    UNION ALL
    SELECT 'custom', id, name, pin FROM custom_games WHERE pin IS NOT NULL AND visible_to_presenter = true
    UNION ALL
    SELECT 'trivial', id, name, pin FROM trivial_games WHERE pin IS NOT NULL AND visible_to_presenter = true;

ALTER TABLE game_sessions
    ADD COLUMN IF NOT EXISTS game_kind VARCHAR(16),
    ADD COLUMN IF NOT EXISTS game_id INTEGER;

-- [TAG:CONSTRAINT] Idempotente: se borra antes de volver a crearla
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_game_sessions_game_kind_valid') THEN
        ALTER TABLE game_sessions DROP CONSTRAINT chk_game_sessions_game_kind_valid;
    END IF;
END $$;

ALTER TABLE game_sessions
    ADD CONSTRAINT chk_game_sessions_game_kind_valid
    CHECK (game_kind IS NULL OR game_kind IN ('bank', 'game', 'custom', 'trivial'));

-- Relleno único de las partidas antiguas por su PIN actual
UPDATE game_sessions gs
SET game_kind = ref.game_kind, game_id = ref.game_id
FROM game_pin_refs ref
WHERE gs.game_id IS NULL AND ref.pin_key = UPPER(gs.pin);

-- Partidas que cuentan para «Más jugados»: terminadas (Trivial cerrado con «Terminar» = manual), sin pruebas
CREATE INDEX IF NOT EXISTS idx_game_sessions_ranking
    ON game_sessions (game_kind, game_id)
    WHERE game_id IS NOT NULL AND is_test = FALSE AND reason IN ('completed', 'manual');

COMMENT ON COLUMN game_sessions.game_kind IS 'Tipo del juego jugado: bank, game, custom o trivial (NULL si no se pudo saber).';
COMMENT ON COLUMN game_sessions.game_id IS 'Id del juego jugado en su tabla (según game_kind).';
