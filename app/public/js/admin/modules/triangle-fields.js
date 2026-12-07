// Campos de «Triángulo» (triangle) en el admin: API ↔ editor (bank-question-mapping.js) y
// JSON de exportación/importación (question-format.js). En el JSON van con los nombres de la BD.

/** API → editor: receta, tolerancia y puntos máximos (en triangle). */
function triangleFieldsFromApi(q, questionType) {
    if (questionType !== 'triangle') return {};
    const parsed = window.XiroTriangle ? window.XiroTriangle.parseRecipe(q.triangle_recipe) : null;
    return {
        triangleRecipe: parsed,
        triangleTolerance: q.triangle_tolerance ?? null,
        maxPoints: q.max_points ?? null
    };
}

/** Editor → guardado. Fuera de triangle, receta y tolerancia van a null. */
function triangleFieldsForSave(q) {
    if (q.type !== 'triangle') return { triangleRecipe: null, triangleTolerance: null };
    return {
        triangleRecipe: q.triangleRecipe || null,
        triangleTolerance: Number(q.triangleTolerance) || null,
        maxPoints: Number(q.maxPoints) || null
    };
}

/** Exportación: campos del tipo con los nombres de la BD. */
function triangleFieldsForExport(q) {
    return {
        max_points: q.maxPoints ?? q.max_points ?? null,
        triangle_recipe: window.XiroTriangle ? window.XiroTriangle.parseRecipe(q.triangleRecipe ?? q.triangle_recipe) : null,
        triangle_tolerance: q.triangleTolerance ?? q.triangle_tolerance ?? null
    };
}

/** Importación (JSON exportado o resultado de la IA) → campos del editor. */
function triangleFieldsForImport(q) {
    const parsed = window.XiroTriangle ? window.XiroTriangle.parseRecipe(q.triangleRecipe ?? q.triangle_recipe) : null;
    return {
        maxPoints: q.maxPoints ?? q.max_points ?? null,
        triangleRecipe: parsed,
        triangleTolerance: q.triangleTolerance ?? q.triangle_tolerance ?? null,
        options: []
    };
}
