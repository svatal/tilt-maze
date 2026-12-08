# Pravidla pro Claude Code v tomto repozitáři

## Postup práce

- Důkladnou práci spouštěj přes `/pstack:poteto-mode`. Plugin pstack je zapnutý v `.claude/settings.json`.
- Hlavní session plánuje, kontroluje diffy a podává zprávy. Sama kód needituje.
- Každou změnu v repozitáři, i tu nejmenší, deleguj na subagenta `pstack:poteto-agent`.
- Model a effort subagenta nastav podle jeho role v `~/.claude/rules/pstack-models.md`. Ten soubor zapisuje `/pstack:setup-pstack`.
- Rutinní mechanické úpravy používají roli `swarm workers`.

## Komunikace a PR

- S operátorem komunikuj česky. Popisy PR piš česky.
- Ve zprávě o výsledku PR vždy uveď odkaz na náhledové nasazení. GitHub Actions ho vloží do komentáře k PR se značkou `<!-- pr-preview-bot -->`.
- Náhled má adresu `https://svatal.github.io/tilt-maze/pr-<číslo>/`. Produkce běží na https://svatal.github.io/tilt-maze/.

## Ověření

Spusť příkazy v tomto pořadí:

```sh
npm ci
node scripts/inject-build-info.mjs
npx tsc --noEmit -p tsconfig.app.json
npm run test:unit
npm run build
npm run test:e2e
```

- `inject-build-info.mjs` vygeneruje `src/buildInfo.generated.ts`. Soubor je v `.gitignore` a bez něj `tsc` selže.
- `test:e2e` servíruje `dist/` přes `vite preview`, proto před ním spusť `npm run build`.
- V cloudových kontejnerech Claude Code se Chromium v `/opt/pw-browsers` může lišit od revize, kterou čeká připnutý Playwright. `test:e2e` pak selže s `Executable doesn't exist`.
- V tom případě se podívej do `/opt/pw-browsers` a vytvoř necommitovaný `playwright.local.config.ts`. Ten převezme `playwright.config.ts` a nastaví `use.launchOptions.executablePath` na nainstalovaný `chromium_headless_shell-<revize>/chrome-headless-shell-linux64/chrome-headless-shell`.
- E2E testy pak spusť přes `npm run test:e2e -- -c playwright.local.config.ts`.
