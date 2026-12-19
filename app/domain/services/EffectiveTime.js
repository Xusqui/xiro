'use strict';

function computeEffectiveElapsedMs({ questionStartTime, pauseState }, now = Date.now()) {
    const end = pauseState?.pausedAt ?? now;
    return Math.max(0, end - questionStartTime - (pauseState?.pausedMs || 0));
}

function scoringStart(game, start = game.questionStartTime) {
    if (!start || !game.pauseState) return start;
    const now = Date.now();
    return now - computeEffectiveElapsedMs({ questionStartTime: start, pauseState: game.pauseState }, now);
}

module.exports = { computeEffectiveElapsedMs, scoringStart };
