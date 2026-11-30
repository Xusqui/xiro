/**
 * @fileoverview Lua script for atomic answer counter registration and counts query.
 */

const ANSWER_COUNTER_SCRIPT = `
    local expectedKey = KEYS[1]
    local answeredKey = KEYS[2]
    local nickname = ARGV[1]
    local ttlSeconds = tonumber(ARGV[2])

    local currentSlot = redis.call('GET', KEYS[3])
    if currentSlot and ARGV[3] ~= '' and currentSlot ~= ARGV[3] then
        return {-2, -2}
    end

    if redis.call('EXISTS', expectedKey) == 0 then
        return {-1, -1}
    end

    -- Quien entró después de abrir la pregunta no cuenta para cerrarla
    if redis.call('SISMEMBER', expectedKey, nickname) == 1 then
        redis.call('SADD', answeredKey, nickname)
    end
    redis.call('EXPIRE', expectedKey, ttlSeconds)
    redis.call('EXPIRE', answeredKey, ttlSeconds)

    local expectedCount = redis.call('SCARD', expectedKey)
    local answeredCount = redis.call('SCARD', answeredKey)

    return { expectedCount, answeredCount }
`;

let scriptSha = null;

/**
 * Executes the Lua script to atomically register the answer and get progress.
 * If expectedKey doesn't exist returns [-1, -1]; if the answer belongs to another question, [-2, -2].
 * @param {object} redis Redis client
 * @param {{keys: string[], arguments: string[]}} scriptInput - Claves [esperados, respondidos, pregunta] y argumentos [apodo, ttl, pregunta]
 * @returns {Promise<number[]>} [expectedCount, answeredCount]
 */
async function executeAnswerCounterScript(redis, scriptInput) {
    if (scriptSha) {
        try {
            return await redis.evalSha(scriptSha, scriptInput);
        } catch (err) {
            if (err.message && err.message.includes('NOSCRIPT')) {
                scriptSha = null;
            } else {
                throw err;
            }
        }
    }

    try {
        scriptSha = await redis.scriptLoad(ANSWER_COUNTER_SCRIPT);
        return await redis.evalSha(scriptSha, scriptInput);
    } catch (err) {
        // Fallback directly to eval if scriptLoad or evalSha fails
        return await redis.eval(ANSWER_COUNTER_SCRIPT, scriptInput);
    }
}

module.exports = {
    executeAnswerCounterScript
};
