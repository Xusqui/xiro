-- =====================================================
-- Migración: 20261226000002_session_game_ref
-- Descripción: Juego jugado en cada partida, buscado por su ID de sesión
-- Autor: Sistema
-- Fecha: 2026-12-26
-- =====================================================
-- game_sessions.pin guarda el ID de sesión (KYOTO-8017, 337609-3769), no el PIN del juego: la
-- migración 20261226000001 lo buscaba entero en game_pin_refs y no encontraba ninguno, así que
-- «Más jugados» salía vacío. session_game_ref quita el sufijo de 4 cifras antes de buscar.
-- Un Trivial se guarda como TRIVIA-NNNN, que no dice qué tablero era: no se adivina (el guardado
-- de la partida lo apunta con el id del tablero; las partidas de Trivial anteriores no cuentan).
-- Ver docs/FEATURED_GAMES.md.

CREATE OR REPLACE FUNCTION session_game_ref(session_pin VARCHAR)
RETURNS TABLE (game_kind VARCHAR, game_id INTEGER)
LANGUAGE sql
STABLE
AS $$
    SELECT ref.game_kind::VARCHAR, ref.game_id
    FROM game_pin_refs ref
    WHERE session_pin !~* '^TRIVIA-[0-9]+$'
      AND ref.pin_key = regexp_replace(UPPER(session_pin), '-[0-9]{4}$', '')
    LIMIT 1
$$;

UPDATE game_sessions gs
SET (game_kind, game_id) = (SELECT found.game_kind, found.game_id FROM session_game_ref(gs.pin) found)
WHERE gs.game_id IS NULL
  AND EXISTS (SELECT 1 FROM session_game_ref(gs.pin));
