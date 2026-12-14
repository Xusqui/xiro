/* eslint-disable no-var -- ES5 a propósito, como el resto de js/core/ que comparten servidor y páginas */
/**
 * @fileoverview Catálogo de ediciones del logo de XiRo!. Cada edición cambia el dibujo que el
 * servidor devuelve para /images/logo.svg y /images/minilogo.svg (middlewares/logoEdition.js).
 * Los dibujos están en public/images/logo-editions/<id>/.
 * Para añadir una: sus dos SVG y su ficha en CATALOG. Nada más; el panel, el servidor y los
 * tests la recogen de aquí. Ver docs/LOGO_EDITIONS.md.
 *
 * Ficha: id (nombre de la carpeta), names (en los 10 idiomas) y, si la edición anima el fondo,
 * animation (una de js/core/ambient-presets.js).
 *
 * Lo comparten el servidor y el panel del admin.
 * Export dual: require en Node/Jest; self.XiroLogoEditions en el navegador.
 */
(function (root, factory) {
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = factory();
    } else {
        root.XiroLogoEditions = factory();
    }
})(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    var CATALOG = [
        {
            id: 'classic',
            names: {
                ca: 'Clàssic', de: 'Klassisch', en: 'Classic', es: 'Clásico', eu: 'Klasikoa',
                fr: 'Classique', gl: 'Clásico', ja: 'クラシック', pt: 'Clássico', zh: '经典'
            }
        },
        {
            id: 'christmas',
            animation: 'snow',
            names: {
                ca: 'Nadal', de: 'Weihnachten', en: 'Christmas', es: 'Navidad', eu: 'Gabonak',
                fr: 'Noël', gl: 'Nadal', ja: 'クリスマス', pt: 'Natal', zh: '圣诞'
            }
        }
    ];
    var DEFAULT_ID = 'classic';
    var IDS = CATALOG.map(function (edition) {
        return edition.id;
    });

    function find(id) {
        for (var i = 0; i < CATALOG.length; i++) {
            if (CATALOG[i].id === id) return CATALOG[i];
        }
        return null;
    }

    function isKnown(id) {
        return find(id) !== null;
    }

    /** Animación de fondo de la edición, o null si no tiene. */
    function animationOf(id) {
        var entry = find(id);
        return (entry && entry.animation) || null;
    }

    /** Nombres de una edición conocida: { es: 'Navidad', … }. */
    function namesOf(id) {
        return find(id).names;
    }

    function normalize(id) {
        return isKnown(id) ? id : DEFAULT_ID;
    }

    /** Ruta propia, sin ?parámetros: una caché que los ignore enseñaría el mismo dibujo en todas. */
    function previewUrl(id) {
        return ['/images/logo-editions', id, 'logo.svg'].join('/');
    }

    return {
        IDS: IDS,
        DEFAULT_ID: DEFAULT_ID,
        isKnown: isKnown,
        animationOf: animationOf,
        namesOf: namesOf,
        normalize: normalize,
        previewUrl: previewUrl
    };
});
