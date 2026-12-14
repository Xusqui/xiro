# Logo editions

The admin chooses the XiRo! logo in Configuración → Interfaz → «Logo de XiRo!». Today: `classic` (default) and `christmas`. Settings in `config/ui-settings.js`: `logoEdition` and `logoAnimationEnabled` (default `true`).

## Adding an edition

Two steps. Server, admin panel and tests pick it up from the catalog; no language file, page, route or style needs a change.

1. **Drawings:** `public/images/logo-editions/<id>/logo.svg` and `minilogo.svg`, with the `viewBox` of the classic ones. In `logo.svg`, keep the groups `x`, `i`, `r`, `o`, `excl` in that order, each ornament inside the group of its letter and the white sticker border before `x`: `game-intro-overlay.js` animates them separately. No gradients or other ids: the intro inlines the SVG in the page.
2. **Catalog entry** in `CATALOG`, `public/js/core/logo-editions.js`:

```js
{
    id: 'halloween', // name of the folder
    animation: 'leaves', // optional: one of ambient-presets.js
    names: {
        ca: 'Halloween', de: 'Halloween', en: 'Halloween', es: 'Halloween', eu: 'Halloween',
        fr: 'Halloween', gl: 'Halloween', ja: 'ハロウィン', pt: 'Halloween', zh: '万圣节'
    }
}
```

Then run `npx jest logo-edition logoEdition ambient-particles`: it fails if a drawing, a letter group, one of the 10 names or the animation is missing. Restart the backend (the catalog is loaded at start).

### Adding a background animation

Only if the edition needs a new one. One entry in `PRESETS`, `public/js/core/ambient-presets.js` (ES5, the home page loads it):

```js
leaves: {
    names: { /* text of its checkbox in the panel, 10 languages */ },
    areaPerParticle: 30000, maxCount: 70,
    radius: { far: 5, near: 14 },
    fallSpeed: { far: 22, near: 70 }, // negative: they rise (bubbles, balloons)
    sway: 2.5, wind: 1.5, spin: 1.4, spriteScale: 2,
    opacityAt: function () { return 0.9; },
    paint: function (context, size, random) { /* draws one particle in a size × size canvas */ }
}
```

`paint` runs six times at the start, with different random numbers, and the engine reuses those drawings: it may be detailed. The header of the file explains each field.

## How it works

- **Catalog** (`public/js/core/logo-editions.js`, UMD ES5, server and admin panel): `IDS`, `DEFAULT_ID`, `isKnown`, `animationOf`, `namesOf`, `normalize`, `previewUrl`. An unknown saved edition (one that was removed) falls back to the classic.
- **Server** (`middlewares/logoEdition.js`): pages, modules, e-mails and the Trivial board always ask for `/images/logo.svg` or `/images/minilogo.svg`, and the server answers with the drawing of the saved edition. Never reference a file of `logo-editions/` from a page.
  - `assetVersioning.js` hashes the drawing really served (`editionFileFor`), so changing the edition changes every `?v=` that depends on the logo, presenter and player bundles included. Nothing to purge.
  - A year of cache only when the `?v=` asked for is that of the drawing served; otherwise `no-cache`. Without that check, a page from before the change could store one edition under the URL of the other for a year.
  - `/images/logo-editions/<id>/logo.svg` is the admin preview: that edition, whatever is saved. The classic drawings are in `logo-editions/classic/` and, identical, in `images/` (a test compares them): change both. A path and not a `?parameter`: a cache or an old server that ignores the parameter would show the same drawing for every edition.
  - The setting is read from disk at most once per second and worker. Saving it clears that copy in every worker (`logoEditionCache.invalidate()`, channel `cache-invalidate`); the second is only the fallback without Redis. The module versions of `assetVersioning.js` remember the edition they were computed with, so logo and `?v=` change together.
  - Not covered: the favicon and the plain-HTTP warning page (`insecureAccessPage.js`), always classic.
- **Admin panel** (`js/admin/modules/config-logo-edition.js`): one card per edition. The chosen one, if it has an animation, shows a checkbox with its name («Nieve») that turns the animation off and keeps the logo. One setting for every edition.
- **Background animation:** `GET /api/ui-settings` adds `logoAnimation`, the id of the animation to show or `null`.
  - `js/core/logo-edition-animation.js` decides when: home page always; presenter only before the game (game selection, mode and team setup, lobby), following `#lobby-main` with a `MutationObserver`. Never on phones, TV or standalone.
  - `js/core/ambient-particles.js` draws it on a fixed canvas behind the content (`z-index: -1`, like the leaves): particles with depth, shared wind and individual sway. A window resize rebuilds the canvas once, in the next frame.
  - Nothing is shown when `animarFondo` is off, with `prefers-reduced-motion`, or on browsers without CSS grid (webOS 3.5).
