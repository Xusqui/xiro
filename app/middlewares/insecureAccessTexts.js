/**
 * @fileoverview Textos del aviso de conexión no segura en los 10 idiomas. Van aquí y no en los JSON de i18n porque la
 * página no puede cargar scripts: se envía con todos los idiomas ya escritos.
 */

'use strict';

/** @type {Array<{lang: string, name: string, title: string, body: string}>} */
module.exports = [
    {
        lang: 'es',
        name: 'Español',
        title: 'Hace falta una conexión segura',
        body: 'XiRo! necesita un dominio válido con HTTPS. Desde esta dirección no se puede iniciar sesión ni jugar.'
    },
    {
        lang: 'ca',
        name: 'Català',
        title: 'Cal una connexió segura',
        body: 'XiRo! necessita un domini vàlid amb HTTPS. Des d’aquesta adreça no es pot iniciar sessió ni jugar.'
    },
    {
        lang: 'gl',
        name: 'Galego',
        title: 'Fai falta unha conexión segura',
        body: 'XiRo! necesita un dominio válido con HTTPS. Desde este enderezo non se pode iniciar sesión nin xogar.'
    },
    {
        lang: 'eu',
        name: 'Euskara',
        title: 'Konexio segurua behar da',
        body: 'XiRo!-k HTTPS duen baliozko domeinu bat behar du. Helbide honetatik ezin da saioa hasi, ezta jokatu ere.'
    },
    {
        lang: 'en',
        name: 'English',
        title: 'A secure connection is required',
        body: 'XiRo! needs a valid domain with HTTPS. You can’t sign in or play from this address.'
    },
    {
        lang: 'fr',
        name: 'Français',
        title: 'Une connexion sécurisée est nécessaire',
        body: 'XiRo! a besoin d’un domaine valide avec HTTPS. Cette adresse ne permet ni de se connecter ni de jouer.'
    },
    {
        lang: 'de',
        name: 'Deutsch',
        title: 'Eine sichere Verbindung ist nötig',
        body: 'XiRo! braucht eine gültige Domain mit HTTPS. Über diese Adresse kannst du dich weder anmelden noch spielen.'
    },
    {
        lang: 'pt',
        name: 'Português',
        title: 'É necessária uma conexão segura',
        body: 'O XiRo! precisa de um domínio válido com HTTPS. Por este endereço não é possível entrar nem jogar.'
    },
    {
        lang: 'ja',
        name: '日本語',
        title: '安全な接続が必要です',
        body: 'XiRo! には、HTTPS に対応した有効なドメインが必要です。このアドレスからはログインもプレイもできません。'
    },
    {
        lang: 'zh',
        name: '中文',
        title: '需要安全连接',
        body: 'XiRo! 需要支持 HTTPS 的有效域名。通过此地址无法登录，也无法参与游戏。'
    }
];
