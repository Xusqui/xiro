-- =====================================================
-- Migración: 20261207000001_add_triangle_question
-- Descripción: Agregar el tipo triangle («El Triángulo»)
-- Autor: Sistema
-- Fecha: 2026-12-07
-- =====================================================
-- El jugador divide el 100 % entre tres ingredientes. La receta es un JSONB con {labels:[3], parts:[3], source}
-- (reglas en public/js/core/triangle-recipe.js). Los puntos máximos reutilizan max_points, como la numérica;
-- triangle_tolerance es el desvío a partir del cual da 0 puntos (NULL = 30).

BEGIN;

ALTER TABLE questions
    ADD COLUMN IF NOT EXISTS triangle_recipe JSONB DEFAULT NULL,
    ADD COLUMN IF NOT EXISTS triangle_tolerance SMALLINT DEFAULT NULL;

COMMENT ON COLUMN questions.triangle_recipe IS
    'triangle: receta con ingredientes y porcentajes {labels:[3], parts:[3], source}';
COMMENT ON COLUMN questions.triangle_tolerance IS
    'triangle: desvío (en %) a partir del cual da 0 puntos. NULL = 30.';

-- [TAG:CONSTRAINT] Borrar las restricciones anteriores solo si existen (idempotente)
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_question_type_valid') THEN
        ALTER TABLE questions DROP CONSTRAINT chk_question_type_valid;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_triangle_fields') THEN
        ALTER TABLE questions DROP CONSTRAINT chk_triangle_fields;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_triangle_tolerance_range') THEN
        ALTER TABLE questions DROP CONSTRAINT chk_triangle_tolerance_range;
    END IF;
END $$;

ALTER TABLE questions
    ADD CONSTRAINT chk_question_type_valid
    CHECK (question_type IN (
        'quiz', 'survey', 'order', 'numeric_approximation',
        'word_scramble', 'multiple_choice', 'matching', 'word_search', 'fill_blanks',
        'survey_multiple', 'hotspot', 'word_cloud', 'triangle'
    ));

ALTER TABLE questions
    ADD CONSTRAINT chk_triangle_fields
    CHECK (question_type <> 'triangle' OR triangle_recipe IS NOT NULL);

ALTER TABLE questions
    ADD CONSTRAINT chk_triangle_tolerance_range
    CHECK (triangle_tolerance IS NULL OR triangle_tolerance BETWEEN 1 AND 100);

COMMIT;
