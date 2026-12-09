# Pravidla pro Claude Code v tomto repozitáři

## Postup práce

- Důkladnou práci spouštěj přes `/pstack:poteto-mode`. Plugin pstack je zapnutý v `.claude/settings.json`.
- Hlavní session plánuje, kontroluje diffy a podává zprávy. Sama kód needituje.
- Každou změnu v repozitáři, i tu nejmenší, deleguj na subagenta `pstack:poteto-agent`.
- Model a effort subagenta nastav podle jeho role v `~/.claude/rules/pstack-models.md`. Ten soubor zapisuje `/pstack:setup-pstack`.
- Rutinní mechanické úpravy používají roli `swarm workers`.

## Paralelní práce

- Práci děl podle výsledku, ne podle míst v kódu. Jeden agent řeší jeden nález a otevírá jeden PR.
- Zadání agenta popisuje cíl a kdy je hotovo. Rozsah změn plyne z cíle. Agent upraví, co cíl vyžaduje, a nic navíc.
- Co agent najde mimo svůj cíl, nahlásí jako nový nález a neopravuje to. Příkladem je agent, který píše testy a narazí na chybu v implementaci.
- Paralelně spouštěj jen práci, kterou půjde rozumně sloučit. Úkol, který by se střetl s většinou rozpracovaných PR, počká, až budou sloučené.
- Měj rozpracované nejvýš dvě feature najednou. Do limitu se počítá i feature, která čeká, až ji operátor otestuje nebo sloučí. Nepočítá se feature, kterou operátor výslovně pozastavil. Pozastavená feature je PR, který operátor záměrně nechává otevřený, aby sbíral informace.
- Po každém merge aktualizuj otevřené PR, kterých se změna týká, na nový `main`. U každého z nich znovu ověř testy, CI a náhled.
- Stav nálezů a PR veď na stránce https://claude.ai/artifact/YbuWF59zhQezvpb1p5BctW. U položek čekajících na merge uveď odkaz na náhled a krátké shrnutí konverzace.

## Komunikace a PR

- S operátorem komunikuj česky. Popisy PR piš česky.
- Ve zprávě o výsledku PR vždy uveď odkaz na náhledové nasazení. GitHub Actions ho vloží do komentáře k PR se značkou `<!-- pr-preview-bot -->`.
- Náhled má adresu `https://svatal.github.io/tilt-maze/pr-<číslo>/`. Produkce běží na https://svatal.github.io/tilt-maze/.

## Ověření

Spusť příkazy v tomto pořadí:

```sh
npm ci
npm run typecheck
npm run lint
npm run test:unit
npm run build
npm run test:e2e
```

- `test:e2e` servíruje `dist/` přes `vite preview`, proto před ním spusť `npm run build`.
- V cloudových kontejnerech Claude Code se Chromium v `/opt/pw-browsers` může lišit od revize, kterou čeká připnutý Playwright. `test:e2e` pak selže s `Executable doesn't exist`.
- V tom případě se podívej do `/opt/pw-browsers` a vytvoř necommitovaný `playwright.local.config.ts`. Ten převezme `playwright.config.ts` a nastaví `use.launchOptions.executablePath` na nainstalovaný `chromium_headless_shell-<revize>/chrome-headless-shell-linux64/chrome-headless-shell`.
- E2E testy pak spusť přes `npm run test:e2e -- -c playwright.local.config.ts`.
