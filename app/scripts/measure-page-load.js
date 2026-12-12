#!/usr/bin/env node
/**
 * @fileoverview Mide lo que tarda en cargar cada página con un móvil medio y 4G lento, y avisa de las que
 * se pasan de su presupuesto (scripts/page-load-budgets.js). Solo lee páginas públicas. Ver docs/PERFORMANCE.md.
 *
 * Uso: CHROME_PATH=/ruta/a/chrome node scripts/measure-page-load.js https://mi-servidor [cargas por página]
 * Sale con código 1 si alguna página se pasa.
 */

'use strict';

/* eslint-disable no-console -- herramienta de terminal */

const puppeteer = require('puppeteer-core');
const { PAGE_BUDGETS, findOverruns, median } = require('./page-load-budgets');

const DEFAULT_RUNS = 3;
const PAGE_TIMEOUT_MS = 120000;
const PHONE = { width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true };
// Los valores «Slow 4G» y CPU ×4 de Lighthouse: comparables con los de cualquier otra herramienta
const SLOW_4G = { offline: false, latency: 562.5, downloadThroughput: 188744, uploadThroughput: 86400 };
const CPU_SLOWDOWN = 4;

async function openSlowPhone(context) {
    const page = await context.newPage();
    await page.setViewport(PHONE);
    const devtools = await page.createCDPSession();
    await devtools.send('Network.enable');
    await devtools.send('Network.emulateNetworkConditions', SLOW_4G);
    await devtools.send('Emulation.setCPUThrottlingRate', { rate: CPU_SLOWDOWN });
    // El navegador solo apunta 250 recursos si no se le pide más
    await page.evaluateOnNewDocument(() => performance.setResourceTimingBufferSize(3000));
    return page;
}

function readTimings() {
    const resources = performance.getEntriesByType('resource');
    const [navigation] = performance.getEntriesByType('navigation');
    const [firstContent] = performance.getEntriesByName('first-contentful-paint');
    const bytes = resources.reduce((total, entry) => total + entry.transferSize, navigation.transferSize);
    return {
        requests: resources.length + 1,
        transferKb: Math.round(bytes / 1024),
        firstContentMs: Math.round(firstContent ? firstContent.startTime : 0),
        readyMs: Math.round(navigation.domContentLoadedEventEnd)
    };
}

/** Cada carga en un contexto nuevo: sin caché ni cookies de la anterior. */
async function measureOnce(browser, url) {
    const context = await browser.createBrowserContext();
    try {
        const page = await openSlowPhone(context);
        const response = await page.goto(url, { waitUntil: 'load', timeout: PAGE_TIMEOUT_MS });
        if (!response.ok()) throw new Error(`${url} respondió HTTP ${response.status()}`);
        return await page.evaluate(readTimings);
    } finally {
        await context.close();
    }
}

async function measurePage(browser, url, runs) {
    const samples = [];
    for (let i = 0; i < runs; i++) samples.push(await measureOnce(browser, url));
    return Object.fromEntries(Object.keys(samples[0]).map(key => [key, median(samples.map(sample => sample[key]))]));
}

async function main([origin, runsArgument]) {
    const executablePath = process.env.CHROME_PATH;
    const runs = Number(runsArgument) || DEFAULT_RUNS;
    if (!origin || !executablePath) {
        throw new Error('Uso: CHROME_PATH=/ruta/a/chrome node scripts/measure-page-load.js https://mi-servidor [cargas]');
    }
    const browser = await puppeteer.launch({ executablePath, headless: true });
    try {
        for (const [pageName, budget] of Object.entries(PAGE_BUDGETS)) {
            const measured = await measurePage(browser, new URL(pageName, origin).href, runs);
            const overruns = findOverruns(measured, budget);
            console.log(`${overruns.length ? 'SE PASA' : 'bien   '} ${pageName}`, measured);
            overruns.forEach(({ metric, measured: value, limit }) => console.log(`        ${metric}: ${value} (límite ${limit})`));
            if (overruns.length) process.exitCode = 1;
        }
    } finally {
        await browser.close();
    }
}

main(process.argv.slice(2)).catch(error => {
    console.error(error.message);
    process.exitCode = 1;
});
