window.TVApp = window.TVApp || {};
window.TVApp.RenderQuestion = (function () {
    'use strict';

    var getEl = window.TVApp.Utils.getEl;
    var clearCache = window.TVApp.Utils.clearCache;
    var escapeHtml = window.TVApp.Utils.escapeHtml;
    var playQuestionAudio = window.TVApp.Audio.playQuestionAudio;
    var playTick = window.TVApp.Audio.playTick;

    function countdownLoop() {
        var state = window.TVApp.State;
        if (state.timerPaused) {
            state.rafHandle = requestAnimationFrame(countdownLoop);
            return;
        }

        var now = Date.now();
        var elapsed = now - state.lastTimerUpdate;

        // Solo actualizar cada 1000ms
        if (elapsed >= 1000) {
            state.currentSeconds--;
            state.lastTimerUpdate = now;
            state.isDirty = true;

            var timerEl = getEl('timer');
            if (timerEl) timerEl.textContent = _t(state.currentSeconds);

            var overlay = getEl('countdown-overlay');
            var bigNumber = getEl('countdown-number');

            if (state.currentSeconds <= 5 && state.currentSeconds > 0 && overlay && bigNumber) {
                overlay.classList.remove('hidden');
                bigNumber.textContent = _t(state.currentSeconds);
                playTick();
            }

            if (state.currentSeconds <= 0) {
                if (overlay) overlay.classList.add('hidden');
                cancelAnimationFrame(state.rafHandle);
                state.rafHandle = null;
                return;
            }
        }

        state.rafHandle = requestAnimationFrame(countdownLoop);
    }

    var OPTION_COLORS = [
        'option-red',
        'option-blue',
        'option-yellow',
        'option-green',
        'option-purple',
        'option-pink'
    ];

    function optionsHtml(q) {
        var html = '';
        for (var i = 0; i < q.options.length; i++) {
            var opt = q.options[i];
            html +=
                '<div id="opt-' +
                i +
                '" class="option ' +
                OPTION_COLORS[i] +
                '"><span class="option-number">' +
                (i + 1) +
                '</span><span>' +
                escapeHtml(opt.optionText) +
                '</span></div>';
        }
        return html;
    }

    function imageHtml(urlRecurso) {
        return (
            '<div style="display:flex;align-items:center;justify-content:center;margin:20px 0;max-height:500px"><img src="' +
            urlRecurso +
            '" alt="Pregunta" style="max-width:100%;max-height:500px;object-fit:contain;border-radius:15px"></div>'
        );
    }

    function audioHtml(urlRecurso) {
        return (
            '<div style="background-color:rgba(8,145,178,0.2);padding:20px;border-radius:15px;margin:20px 0;border:2px solid #0891b2"><div style="text-align:center;margin-bottom:15px"><span style="font-size:48px">🔊</span><p style="font-size:20px;font-weight:bold;margin:10px 0">AUDIO EN REPRODUCCIÓN</p><p style="font-size:14px;color:#a5f3fc">Escucha atentamente</p></div><audio id="question-audio-player" controls style="width:100%;max-width:500px;margin:0 auto;display:block"><source src="' +
            urlRecurso +
            '" type="audio/mpeg"><source src="' +
            urlRecurso +
            '" type="audio/wav"><source src="' +
            urlRecurso +
            '" type="audio/ogg">Tu navegador no soporta audio.</audio></div>'
        );
    }

    function numericAreaHtml(q) {
        var hintText = q.hint_text || q.hint || q.hintText || '';
        var hintHTML = '';
        if (hintText && String(hintText).trim() !== '') {
            hintHTML =
                '<div style="margin-top:14px;padding:12px 14px;background:rgba(15,23,42,0.45);border:1px solid rgba(16,185,129,0.35);border-radius:10px;text-align:left;max-width:800px;margin-left:auto;margin-right:auto"><div style="font-size:12px;color:#a7f3d0;font-weight:bold;margin-bottom:6px">💡 Pista</div><div style="font-size:14px;color:#e2e8f0;line-height:1.35">' +
                escapeHtml(hintText) +
                '</div></div>';
        }
        return (
            '<div id="numeric-placeholder" style="text-align:center;padding:40px 20px;background:rgba(16,185,129,0.1);border-radius:15px;margin:20px 0;border:2px solid #10b981"><div style="font-size:18px;color:#a5f3fc;font-weight:bold;margin-bottom:10px">📝 RESPUESTA NUMÉRICA</div><div style="font-size:14px;color:rgba(255,255,255,0.7);margin-bottom:15px">Los jugadores escriben un número entero</div><div style="font-size:20px;font-weight:bold;color:#10b981">La respuesta correcta se mostrará al revelar</div><div style="font-size:12px;color:rgba(255,255,255,0.6);margin-top:10px">Puntos máximos: ' +
            (q.max_points || 0) +
            '</div>' +
            hintHTML +
            '</div>'
        );
    }

    function wordScrambleAreaHtml(q) {
        var wordLength = Number(q.word_length) || (q.correct_word ? String(q.correct_word).length : 7);
        var emptyBoxes = '';
        for (var b = 0; b < wordLength; b++) {
            emptyBoxes +=
                '<div style="display:inline-flex;align-items:center;justify-content:center;width:2.5rem;height:2.5rem;border:2px solid #fbbf24;border-radius:0.5rem;font-size:1.2rem;font-weight:900;color:#fde68a;background:rgba(30,41,59,0.7);margin:2px"></div>';
        }
        var letters = Array.isArray(q.scrambled_letters) ? q.scrambled_letters : [];
        var letterTiles = '';
        for (var l = 0; l < letters.length; l++) {
            letterTiles +=
                '<div style="display:inline-flex;align-items:center;justify-content:center;width:2.5rem;height:2.5rem;border:2px solid #cd81c6;border-radius:0.5rem;font-size:1.2rem;font-weight:900;color:#f2ceed;background:rgba(121,52,117,0.4);margin:2px">' +
                escapeHtml(letters[l]) +
                '</div>';
        }
        var lettersHTML = letterTiles
            ? '<div style="border-top:1px solid rgba(251,191,36,0.3);padding-top:12px;margin-top:5px"><div style="font-size:12px;color:rgba(255,255,255,0.5);margin-bottom:8px;text-transform:uppercase;letter-spacing:0.1em">' +
            _t('presenter.wordscramble.available_letters', null, 'Letras disponibles') +
            '</div><div style="display:flex;flex-wrap:wrap;justify-content:center">' +
            letterTiles +
            '</div></div>'
            : '';
        return (
            '<div id="word-scramble-placeholder" style="text-align:center;padding:30px 20px;background:rgba(245,158,11,0.1);border-radius:15px;margin:20px 0;border:2px solid #f59e0b"><div style="font-size:18px;color:#fbbf24;font-weight:bold;margin-bottom:10px">🔤 ANAGRAMA</div><div style="font-size:14px;color:rgba(255,255,255,0.7);margin-bottom:15px">Palabra de <strong style="color:#fde68a">' +
            Number(wordLength) +
            '</strong> letras</div><div style="display:flex;flex-wrap:wrap;justify-content:center;margin:15px 0" id="ws-tv-boxes">' +
            emptyBoxes +
            '</div>' +
            lettersHTML +
            '<div style="font-size:12px;color:rgba(255,255,255,0.6);margin-top:10px">La respuesta correcta se mostrará al revelar</div></div>'
        );
    }

    /** Sopa de letras: la misma rejilla que los móviles y la lista de palabras (ES5). */
    function wordSearchAreaHtml(q) {
        var grid = Array.isArray(q.ws_grid) ? q.ws_grid : [];
        var words = Array.isArray(q.ws_words) ? q.ws_words : [];
        var WS = window.XiroWordSearch;
        if (grid.length === 0 || !WS) return '';
        return (
            '<div id="ws-stage" style="display:-webkit-box;display:-webkit-flex;display:flex;-webkit-align-items:center;align-items:center;-webkit-justify-content:center;justify-content:center;margin:20px 0">' +
            WS.gridHtml(grid, 'wsg--tv', _t('tv.wordsearch.grid_label', null, 'Sopa de letras')) +
            '<div class="ws-words ws-words--tv" role="list" style="-webkit-flex-direction:column;flex-direction:column;-webkit-align-items:flex-start;align-items:flex-start;margin-left:30px">' +
            WS.chipsHtml(words) +
            '</div></div>'
        );
    }

    /** Enunciado: en Completa la frase, la frase con una casilla por letra (core/fill-blanks-text.js). */
    function questionTextHtml(q) {
        var FB = window.XiroFillBlanks;
        if (q.question_type === 'fill_blanks' && FB) {
            return (
                '<div class="question-text" id="fb-tv-stage">' +
                FB.sanitizeSentenceHtml(q.question_text, q.fb_lengths || [], { sizeClass: 'fb-sentence--tv' }) +
                '</div>'
            );
        }
        return '<div class="question-text">' + escapeHtml(q.question_text) + '</div>';
    }

    /** Zona de respuesta: numérica (salvo con imagen), anagrama, opciones o aviso de que se ven en el móvil. */
    function answerAreaHtml(q, tieneImagen) {
        if (q.question_type === 'numeric_approximation') return tieneImagen ? '' : numericAreaHtml(q);
        // Completa la frase: la frase con casillas ya es el enunciado (questionTextHtml)
        if (q.question_type === 'fill_blanks') return '';
        // El anagrama se muestra también con imagen (como en el presentador): no son opciones
        if (q.question_type === 'word_scramble') return wordScrambleAreaHtml(q);
        if (q.question_type === 'word_search') return wordSearchAreaHtml(q);
        if (q.question_type === 'word_cloud') return window.TVApp.WordCloud.stageHtml();
        if (q.question_type === 'hotspot') return window.TVApp.Hotspot.devicesNoteHtml();
        if (q.question_type === 'triangle') return window.TVApp.Triangle.devicesNoteHtml();
        if (tieneImagen)
            return '<div style="text-align:center;padding:20px;color:rgba(255,255,255,0.6);font-style:italic;font-size:18px">📱 Los jugadores ven las opciones en sus dispositivos</div>';
        return '<div class="options-grid" id="options-grid">' + optionsHtml(q) + '</div>';
    }

    function nextButtonText(state) {
        var isLast = state.totalQuestions > 0 && state.currentQuestionIndex >= state.totalQuestions - 1;
        return isLast && !window.isTrivialGame ? 'Ver Ránking ★' : 'Siguiente →';
    }

    function renderPregunta(q) {
        var state = window.TVApp.State;
        state.currentQuestion = q;
        var tipoContenido = q.tipo_contenido || 'texto';
        var urlRecurso = q.url_recurso || null;
        var tieneImagen = tipoContenido === 'imagen' && urlRecurso;
        var tieneAudio = tipoContenido === 'audio' && urlRecurso;

        var multimediaHTML = '';
        if (tieneImagen && q.question_type === 'hotspot') {
            // Toca la imagen: escenario donde se dibujan el área y los toques al revelar
            multimediaHTML = window.TVApp.Hotspot.questionImageHtml(q);
        } else if (q.question_type === 'triangle') {
            // El Triángulo: su hueco siempre está; la imagen lo ocupa mientras se responde
            multimediaHTML = window.TVApp.Triangle.questionHtml(q, tieneImagen ? urlRecurso : null);
        } else if (tieneImagen) {
            multimediaHTML = imageHtml(urlRecurso);
        }
        if (tieneAudio) {
            multimediaHTML += audioHtml(urlRecurso);
            setTimeout(function () {
                playQuestionAudio(urlRecurso);
            }, 200);
        }

        var questionTimeLimit = q.time_limit || 30;
        var answerAreaHTML = answerAreaHtml(q, tieneImagen);
        var nxtText = nextButtonText(state);
        var mainHtml =
            '<div class="question-container"><div class="question-header"><table><tr><td style="width:150px"><img src="/images/logo.svg" alt="XiRo!" style="max-width:100px"></td><td style="text-align:center"><div class="timer" id="timer" data-tv-action="toggle-pause-timer" style="cursor:pointer" title="Clic para pausar/reanudar">' +
            questionTimeLimit +
            '</div></td><td style="text-align:right;font-size:18px;font-weight:bold">RESPUESTAS: <span id="ans-count">0</span> / <span id="ans-total">' +
            state.totalPlayers +
            '</span></td></tr></table></div>' +
            questionTextHtml(q) +
            multimediaHTML +
            answerAreaHTML +
            '<button id="btn-next" data-tv-action="next-question" class="btn btn-secondary btn-next hidden">' +
            nxtText +
            '</button></div>';

        getEl('main-container').innerHTML = _tHtml(mainHtml);
        clearCache();

        state.currentSeconds = questionTimeLimit;
        state.timerPaused = false;

        window.TVApp.RenderSlides.resetTimers(); // Detiene cualquier timer previo

        state.lastTimerUpdate = Date.now();
        state.isDirty = true;
        state.rafHandle = requestAnimationFrame(countdownLoop);
    }

    return {
        renderPregunta: renderPregunta
    };
})();
