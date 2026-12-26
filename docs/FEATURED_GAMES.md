# Featured games, most played and catalog

The game selector of the presenter (`presentador.html`), of solo mode (`standalone.html`) and of the TV (`tv.html`) has three sections, always in this order:

1. **Destacados**: up to 4 games chosen by the admin, in the admin's order.
2. **Más jugados**: the top 8 games by finished sessions, with the badge «n.º N · X partidas».
3. **Catálogo**: everything else, with the filter buttons (Trivial, Personalizados, Juegos, Bancos, Todos). It is sorted by type (Trivial, then custom games, then mixes, then banks) and newest first within a type.

Each game appears only once. Featured beats ranking, and ranking beats catalog: the ranking skips featured games and takes the next one. Filters act only on the Catálogo. Search keeps the same three sections and shows only the games that match.

Solo mode never lists Trivial. A featured Trivial leaves its slot empty there, and the ranking takes the next game.

## Data

- `featured_games` (migration `20261226000001_add_featured_games.sql`) holds `position` 1–4 as the primary key and `game_kind` (`bank` | `game` | `custom` | `trivial`) with `game_id`, unique together.
- Triggers on `question_banks`, `games`, `custom_games` and `trivial_games` delete the row when the game is deleted, hidden from the presenter (`visible_to_presenter`) or loses its PIN. The admin never has to clean the list up.
- `game_sessions.game_kind` / `game_id` record which game was played, so the ranking survives a PIN change. `game_sessions.pin` holds the **session id** (`KYOTO-8017`, `337609-3769`), not the game PIN: the SQL function `session_game_ref(pin)` (migration `20261226000002_session_game_ref.sql`) drops the 4-digit suffix and looks the game up in the view `game_pin_refs`. The INSERT uses it, and the final UPDATE fills the game in when an auto-saved row still lacks it. A Trivial session id (`TRIVIA-2068`) does not say which board it was, so the Trivial savers pass `trivialGameId` (`state.trivialId`). The migration backfills old bank, mix and custom rows; Trivial sessions saved before it cannot be matched and do not count.
- The ranking counts sessions with `is_test = FALSE` and `reason = 'completed'`, plus Trivial sessions closed with «Terminar» (`reason = 'manual' AND game_kind = 'trivial'`: a Trivial has no fixed end), over all time. A bank, mix or custom game ended with «Terminar» was cut short and does not count. Standalone plays count too: they run a normal socket session. Partial index: `idx_game_sessions_ranking`.
- The view `presenter_listed_games` lists the games the presenter can see (`pin IS NOT NULL AND visible_to_presenter`). The service uses it to reject featuring a game that is not listed (`FEATURED_GAME_NOT_ELIGIBLE`), with no SQL interpolation.

## Server

- `domain/services/PresenterGameSections.js`: pure rules. `composePresenterSections({ pins, featuredRefs, playCounts, excludedTypes })` returns the list in order, each entry with `section` (`featured` | `popular` | `catalog`) and `featuredRank` or `popularRank` + `playCount`. It strips the internal `gameKind`/`gameId`.
- `services/presenter-game-list.service.js`: reads the pins, featured refs and play counts in parallel. If the featured or ranking queries fail, the selector still shows the whole catalog.
- `services/db/featured-games.service.js`: list, counts, names, and `replaceFeaturedGames(refs)` (one transaction with a table lock, so two admins saving at once cannot break positions).
- `GET /api/admin/featured-games` (admin or editor session) returns `{ items, maxFeatured, contactEmail }`. `PUT` is admin only, takes the whole list `{ items: [{ gameKind, gameId }] }` (max 4, no repeats), and is validated with Joi.
- `/api/presenter-pins` and `/api/ui-settings/standalone-games` send the composed list. There is no per-worker cache, so every request reads the DB and stays in step across PM2 workers.

## Clients

- Presenter: `js/presenter/presenter-game-sections.js` renders the sections (filters inside Catálogo). `presenter-pin-card.js` adds the badge.
- Solo mode: `js/standalone/standalone-game-sections.js` (`#games-ranked` above the Catálogo heading), the badge in `standalone-game-card.js`, and card clicks listened to on both containers.
- TV: `js/tv/tv-game-sections.js` builds the three sections inside `#tv-pin-grid` (filters inside the Catálogo section), the badge in `tv-pin-card.js`, styles at the end of the selector block of `css/tv.css`, texts `tv.lobby.section.*`, `tv.lobby.badge.*` and `tv.lobby.catalog.*`. Pure ES5 and old CSS (webOS 3.5): no `gap`, variables or `fit-content`; run `__tests__/tv-webos-compat.contract.test.js` after touching it.
- Styles: `css/game-sections.css`, linked by both pages.

## Admin panel

- **Destacar** row in the Presenter section of every editor's «Ajustes» (`js/admin/modules/featured-games-editor-row.js`, through `editor-header-settings.js`):
  - Admin: a checkbox that saves at once. With 4 already featured, `featured-games-dialog.js` asks which one leaves; the new game goes last. On an unsaved game the checkbox is disabled with «Guarda el juego para destacarlo.»
  - Editor: no checkbox. A mailto to the contact email, with «Destacar juego: <name> (<PIN>)» as subject. «Contacta con el administrador» when the email is empty. «Este juego está destacado por el administrador.» when it already is featured.
- **Juegos destacados** block in Configuración → Interfaz (`featured-games-config.js`): reorder with arrows and remove. It saves at once, not through the tab's save bar. Every change sends the whole list, so the buttons stay disabled until the previous save comes back (two quick removals must not restore each other).
- Shared rules and API calls: `featured-games-api.js` (`XiroFeaturedGames`). Styles: `css/admin-featured-games.css`.

## Contact email

`CONTACT_EMAIL` (runtime config, Configuración → Correo / Contacto, default `info@xiro.pro`) is both the contact form destination and the address shown to editors. An empty value is kept as «disabled»:

- `GET /api/contact/token` and `POST /api/contact` answer 503 `CONTACT_DISABLED`.
- The contact page shows «El formulario de contacto no está disponible» in place of the form.
- Editors see «contacta con el administrador».

Only a single address is accepted, with no commas, semicolons or spaces, so the mailto cannot carry extra recipients.
