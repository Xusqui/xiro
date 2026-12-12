/**
 * @fileoverview Cache helper para datos de bancos de preguntas
 * Evita múltiples llamadas API innecesarias al servidor
 */

// Cache global para bancos con conteo de preguntas
let banksCache = null;
let banksCacheTimestamp = null;
const CACHE_DURATION = 60000; // 60 segundos
let banksRequest = null; // Petición en curso: quien llegue mientras tanto espera la misma

async function _requestBanks() {
    const res = await fetchWithAuth('/api/banks?includeCount=true');
    const banks = await res.json();
    banksCache = banks;
    banksCacheTimestamp = Date.now();
    return banks;
}

/**
 * Obtiene todos los bancos con conteo de preguntas (con caché)
 * @param {boolean} forceRefresh - Forzar recarga desde servidor
 * @returns {Promise<Array>} Array de bancos con question_count
 */
async function getAllBanksWithCounts(forceRefresh = false) {
    const now = Date.now();

    // Usar caché si existe y es válido
    if (!forceRefresh && banksCache && banksCacheTimestamp && now - banksCacheTimestamp < CACHE_DURATION) {
        return banksCache;
    }

    if (!forceRefresh && banksRequest) return await banksRequest;

    const request = _requestBanks().finally(() => {
        if (banksRequest === request) banksRequest = null;
    });
    banksRequest = request;
    return await request;
}

/**
 * Obtiene un banco específico con conteo de preguntas desde el caché
 * @param {number} bankId - ID del banco
 * @returns {Promise<Object|null>} Banco con question_count o null si no existe
 */
async function getBankFromCache(bankId) {
    const banks = await getAllBanksWithCounts();
    return banks.find(b => b.id === bankId) || null;
}

