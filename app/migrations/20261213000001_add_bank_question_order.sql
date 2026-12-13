-- =====================================================
-- Migración: 20261213000001_add_bank_question_order
-- Descripción: Orden de reproducción de los bancos (aleatorio o secuencial)
-- Autor: Sistema
-- Fecha: 2026-12-13
-- =====================================================
-- El orden secuencial es el de la lista del editor. Hasta ahora las preguntas se leían por id, así
-- que moverlas o añadirlas al principio no se guardaba: bank_position conserva ese orden. Los bancos
-- que no se han vuelto a guardar la tienen a NULL y siguen por id.

ALTER TABLE question_banks
    ADD COLUMN IF NOT EXISTS shuffle_questions BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE questions
    ADD COLUMN IF NOT EXISTS bank_position INTEGER;

-- El editor, la partida y la mezcla leen las preguntas de un banco en este orden
CREATE INDEX IF NOT EXISTS idx_questions_bank_position
    ON questions (bank_id, bank_position, id);

COMMENT ON COLUMN question_banks.shuffle_questions IS
    'true: las preguntas se barajan en cada partida. false: salen en el orden del banco (bank_position).';
COMMENT ON COLUMN questions.bank_position IS
    'Posición en su banco, desde 0. NULL (banco sin volver a guardar o pregunta fuera de un banco) = por id.';
