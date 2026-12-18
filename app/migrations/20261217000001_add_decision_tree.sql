-- =====================================================
-- Migración: 20261217000001_add_decision_tree
-- Descripción: Juegos con decisiones (árbol según la opción más votada)
-- Autor: Sistema
-- Fecha: 2026-12-17
-- =====================================================
-- Un juego personalizado puede llevar un árbol: al cerrar una encuesta, la opción más votada decide el
-- paso siguiente. decision_tree NULL = juego lineal, como hasta ahora. Al guardar un juego se borran y
-- reinsertan sus filas, así que cada elemento se identifica con node_key ('n1', 'n2'...), no con su id.
-- Formato y reglas: public/js/core/decision-tree.js.

BEGIN;

ALTER TABLE custom_games
    ADD COLUMN IF NOT EXISTS decision_tree JSONB;

ALTER TABLE custom_game_questions
    ADD COLUMN IF NOT EXISTS node_key VARCHAR(8);

-- [TAG:CONSTRAINT] Idempotente: se borran antes de volver a crearlas
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_custom_games_decision_tree_object') THEN
        ALTER TABLE custom_games DROP CONSTRAINT chk_custom_games_decision_tree_object;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_custom_game_questions_node_key') THEN
        ALTER TABLE custom_game_questions DROP CONSTRAINT chk_custom_game_questions_node_key;
    END IF;
END $$;

ALTER TABLE custom_games
    ADD CONSTRAINT chk_custom_games_decision_tree_object
    CHECK (decision_tree IS NULL OR jsonb_typeof(decision_tree) = 'object');

ALTER TABLE custom_game_questions
    ADD CONSTRAINT chk_custom_game_questions_node_key
    CHECK (node_key IS NULL OR node_key ~ '^n[0-9]{1,5}$');

-- Un nodo, un elemento: dos filas del mismo juego no pueden compartir clave
CREATE UNIQUE INDEX IF NOT EXISTS uq_custom_game_questions_node_key
    ON custom_game_questions (custom_game_id, node_key)
    WHERE node_key IS NOT NULL;

COMMENT ON COLUMN custom_games.decision_tree IS
    'Árbol del juego con decisiones ({version, start, nodes}). NULL = juego lineal.';
COMMENT ON COLUMN custom_game_questions.node_key IS
    'Clave del nodo del árbol que ocupa este elemento (n1, n2...). NULL en juegos lineales.';

COMMIT;
