'use strict';

/**
 * @fileoverview Trivial die. The server rolls it: the value a phone sends is ignored, so nobody can pick their number.
 */

const { randomInt } = require('node:crypto');

/**
 * @returns {number} Whole number from 1 to 6, every face equally likely
 */
function rollDie() {
    return randomInt(1, 7);
}

module.exports = { rollDie };
