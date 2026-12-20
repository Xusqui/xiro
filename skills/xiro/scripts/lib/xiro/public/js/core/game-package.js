/**
 * @fileoverview Formato de intercambio de un juego personalizado completo entre instalaciones de
 * XiRo! (fichero .xirogame): ajustes, preguntas en un banco, diapositivas en orden y una tabla
 * `media` con cada imagen o audio una sola vez, referenciado como «media:<clave>».
 * Lo comparten el servidor (exportar, validar, importar) y la skill /xiro.
 * Expone window.XiroGamePackage y module.exports (Node/Jest). No lo carga tv.html.
 */
(function (root) {
    'use strict';

    const FORMAT = 'xiro-game';
    // Una instalación anterior responde GAME_PACKAGE_TOO_NEW en vez de perder datos. Los juegos lineales
    // se escriben en la 1 (la leen todas las instalaciones); solo los juegos con decisiones, en la 2,
    // que añade `decisionTree`, `decisionEndTone` (tono del final, opcional) y la clave de nodo (`node_key`)
    // de cada elemento.
    const LINEAR_FORMAT_VERSION = 1;
    const DECISION_FORMAT_VERSION = 2;
    const FORMAT_VERSION = DECISION_FORMAT_VERSION;
    const FILE_EXTENSION = '.xirogame';
    const MAX_PACKAGE_BYTES = 100 * 1024 * 1024;
    const MAX_ITEMS = 1000;
    const MAX_FILE_NAME = 60;
    const QUESTION_LABEL_MAX = 60;
    const MEDIA_PREFIX = 'media:';
    const MEDIA_KEY_RE = /^m\d{1,5}$/;
    const MEDIA_MIMES = [
        'image/png',
        'image/jpeg',
        'image/gif',
        'image/webp',
        'image/svg+xml',
        'audio/mpeg',
        'audio/wav',
        'audio/ogg',
        'audio/webm'
    ];
    const ITEM_KINDS = ['question', 'slide'];
    const SLIDE_TYPES = ['canvas', 'howto', 'video', 'text', 'image', 'text-image', 'comment', 'info'];
    // Diapositivas antiguas con imagen propia; en las demás slide_image no se guarda
    const IMAGE_SLIDE_TYPES = ['image', 'text-image'];
    const QUESTION_MEDIA_FIELDS = ['url_recurso', 'question_image_url'];

    /**
     * @param {string} key - Clave de la tabla media
     * @returns {string} Referencia «media:<clave>»
     */
    function mediaRef(key) {
        return MEDIA_PREFIX + key;
    }

    /**
     * @param {*} value - Valor de un sitio con recurso
     * @returns {string|null} Clave si es una referencia válida, o null
     */
    function mediaKeyOf(value) {
        if (typeof value !== 'string' || value.indexOf(MEDIA_PREFIX) !== 0) return null;
        const key = value.slice(MEDIA_PREFIX.length);
        return MEDIA_KEY_RE.test(key) ? key : null;
    }

    const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
    const listOf = value => (Array.isArray(value) ? value : []);

    /** Llama a visit(holder, key, where) solo si holder[key] es un texto no vacío. */
    function visitIfSet(holder, key, where, visit) {
        if (isObject(holder) && typeof holder[key] === 'string' && holder[key] !== '') visit(holder, key, where);
    }

    function visitQuestion(question, number, visit) {
        QUESTION_MEDIA_FIELDS.forEach(field =>
            visitIfSet(question, field, { bank_question: number, field: field }, visit)
        );
        listOf(question && question.options).forEach((option, i) => {
            const where = { bank_question: number, field: 'option_image_url', option: i + 1 };
            visitIfSet(option, 'option_image_url', where, visit);
        });
    }

    function visitCanvas(canvas, item, visit) {
        if (!isObject(canvas)) return;
        visitIfSet(canvas.background, 'image', { item: item, slide_type: 'canvas', field: 'background' }, visit);
        listOf(canvas.elements).forEach((element, i) => {
            if (!isObject(element) || element.type !== 'image') return;
            visitIfSet(element.props, 'src', { item: item, slide_type: 'canvas', field: 'src', element: i + 1 }, visit);
        });
    }

    function visitItem(entry, number, visit) {
        if (!isObject(entry) || entry.kind !== 'slide') return;
        if (entry.slide_type === 'canvas') return visitCanvas(entry.slide_canvas, number, visit);
        if (IMAGE_SLIDE_TYPES.indexOf(entry.slide_type) === -1) return;
        visitIfSet(entry, 'slide_image', { item: number, slide_type: entry.slide_type, field: 'slide_image' }, visit);
    }

    /**
     * Recorre cada sitio con imagen o audio (no los vídeos, que viajan como URL), en orden:
     * portada, preguntas del banco y elementos. Las posiciones de `where` empiezan en 1.
     * @param {Object} pkg - Paquete
     * @param {function(Object, string, Object): void} visit - Recibe (objeto, clave, ubicación)
     */
    function forEachMediaSite(pkg, visit) {
        if (!isObject(pkg)) return;
        visitIfSet(pkg.game, 'image_url', { section: 'game', field: 'image_url' }, visit);
        listOf(pkg.bank && pkg.bank.questions).forEach((q, i) => visitQuestion(q, i + 1, visit));
        listOf(pkg.items).forEach((entry, i) => visitItem(entry, i + 1, visit));
    }

    /**
     * @param {Object} pkg - Paquete
     * @returns {Array<{value: string, where: Object}>} Cada recurso con su ubicación
     */
    function listMediaSites(pkg) {
        const sites = [];
        forEachMediaSite(pkg, (holder, key, where) => sites.push({ value: holder[key], where: where }));
        return sites;
    }

    /**
     * Copia del paquete con cada recurso pasado por mapper(valor, ubicación). La tabla `media` no se
     * copia (puede pesar decenas de MB): la copia comparte la del original.
     * @param {Object} pkg - Paquete
     * @param {function(string, Object): *} mapper - Devuelve el valor nuevo del sitio
     * @returns {Object} Paquete nuevo
     */
    function mapMedia(pkg, mapper) {
        const rest = Object.assign({}, pkg);
        delete rest.media;
        const copy = JSON.parse(JSON.stringify(rest));
        if (isObject(pkg) && pkg.media !== undefined) copy.media = pkg.media;
        forEachMediaSite(copy, (holder, key, where) => {
            holder[key] = mapper(holder[key], where);
        });
        return copy;
    }

    /**
     * Completa la ubicación de una pregunta del banco con el primer elemento que la usa y su
     * enunciado recortado, para que quien corrige el archivo la encuentre. Las demás, igual.
     * @param {Object} pkg - Paquete
     * @param {Object} where - Ubicación de forEachMediaSite o de un error
     * @returns {Object} Copia de la ubicación
     */
    function locate(pkg, where) {
        const copy = Object.assign({}, where);
        if (!where || !Number.isInteger(where.bank_question)) return copy;
        const index = where.bank_question - 1;
        const question = listOf(pkg && pkg.bank && pkg.bank.questions)[index];
        const text = isObject(question) && typeof question.questionText === 'string' ? question.questionText : '';
        copy.question = text.trim().slice(0, QUESTION_LABEL_MAX);
        const first = listOf(pkg && pkg.items).findIndex(
            entry => isObject(entry) && entry.kind === 'question' && entry.index === index
        );
        if (first !== -1) copy.item = first + 1;
        return copy;
    }

    /**
     * Nombre de archivo a partir del nombre del juego: minúsculas ASCII y guiones (cabe en
     * Content-Disposition sin codificar).
     * @param {*} name - Nombre del juego
     * @returns {string} p. ej. «repaso-de-historia.xirogame»
     */
    function fileNameFor(name) {
        const base = String(name || '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '')
            .slice(0, MAX_FILE_NAME)
            .replace(/-+$/, '');
        return (base || 'juego') + FILE_EXTENSION;
    }

    const api = {
        FORMAT: FORMAT,
        FORMAT_VERSION: FORMAT_VERSION,
        LINEAR_FORMAT_VERSION: LINEAR_FORMAT_VERSION,
        DECISION_FORMAT_VERSION: DECISION_FORMAT_VERSION,
        FILE_EXTENSION: FILE_EXTENSION,
        MAX_PACKAGE_BYTES: MAX_PACKAGE_BYTES,
        MAX_ITEMS: MAX_ITEMS,
        MEDIA_KEY_RE: MEDIA_KEY_RE,
        MEDIA_MIMES: MEDIA_MIMES,
        ITEM_KINDS: ITEM_KINDS,
        SLIDE_TYPES: SLIDE_TYPES,
        mediaRef: mediaRef,
        mediaKeyOf: mediaKeyOf,
        forEachMediaSite: forEachMediaSite,
        listMediaSites: listMediaSites,
        mapMedia: mapMedia,
        locate: locate,
        fileNameFor: fileNameFor
    };

    root.XiroGamePackage = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);
