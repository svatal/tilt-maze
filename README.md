# Sklopený labyrint (tilt-maze)

Hra **kulička v labyrintu** pro telefon: ovládání **nakloněním** (DeviceOrientation). Na počítači **analogová myš** od středu herní plochy (režimy myš ↔ senzor jsou vzájemně výlučné). Postaveno na **TypeScript**, **Phaser 3** s **Matter.js**, bundler **Vite**, nasazení jako **PWA** (manifest, service worker, offline, celá obrazovka, portrét).

## Požadavky

- Node.js 22+ (`engines` v `package.json`, verze pro `nvm use` je v `.nvmrc`). Na Node 20 padají unit testy, protože chybí globální `navigator`.
- npm

## Vývoj

```bash
npm install
npm run dev
```

Typy aplikace, testů i skriptů zkontroluje `npm run typecheck` (`tsc -b`). ESLint s typovými pravidly spustí `npm run lint`:

```bash
npm run typecheck
npm run lint
```

Unit testy (Vitest) mimo jiné kontrolují, že každá z 15 úrovní projde obecnými kontrolami včetně BFS průchodnosti a splní svá pravidla z [návrhu úrovní](docs/LEVEL_DESIGN.md):

```bash
npm run test:unit
```

Poměr nejkratší BFS cesty k přímé vzdálenosti start → cíl pro každou úroveň vypíše skript `scripts/print-ratios.mts`:

```bash
npm run levels:ratios
```

Sloupce výstupu jsou id, název, poměr, `straight` nebo `blocked` podle toho, zda je úsečka start → cíl volná, a délka BFS cesty v pixelech.

Ikony PWA v `public/icons/` jsou v repozitáři. Po změně `scripts/generate-icons.mjs` je přegenerujte příkazem `npm run icons`.

Otevřete v prohlížeči URL z Vite (např. `http://localhost:5173/tilt-maze/`). Pro test naklonění na Androidu je potřeba **HTTPS** (např. tunel přes `ngrok` / Cloudflare Tunnel) nebo připojení z `https://localhost` podle prostředí.

Herní plocha má **pevné rozlišení 360×640** logických pixelů; Phaser používá **Scale.FIT** — na širokém monitoru tedy uvidíte **letterbox** (tmavé okraje), ale celá deska i zdi zůstávají uvnitř hnědého rámu. V pravém dolním rohu je **řádek sestavení** (větev, hash, čas Europe/Prague): sestaví ho `scripts/buildInfo.ts` při startu Vite (`dev` i `build`) a `vite.config.ts` ho vloží do kódu přes `define` jako `__BUILD_INFO_LABEL__`. U náhledů PR workflow nastaví `BUILD_INFO_SHA` na head commit PR (ne merge ref).

## Sestavení

```bash
npm run build
```

Výstup je ve složce `dist/`. `base` je nastaven na `/tilt-maze/`, aby šla stránka nasadit pod **GitHub Pages** na projektové cestě.

## Náhled produkční sestavy

```bash
npm run preview
```

## Test v headless Chromium (Playwright)

Nejdřív sestavte projekt, pak:

```bash
npx playwright install chromium
npm run test:e2e
```

Scénáře v `tests/e2e/` pokrývají menu a návrat z hry, ovládání **myší**, náklon přes CDP (`deviceorientation` i `devicemotion`) včetně dojetí úrovně 1 do cíle, banner senzorů, pasti, cíl a sklony podlahy. S `?e2e=1&matterDebug=1` je vidět overlay Matter.js. Regresní test volá `__debugCompleteLevel()`, který existuje jen při `?e2e=1`. BFS průchodnost úrovní ověřuje `npm run test:unit`, ne E2E testy.

## Ladění fyziky v prohlížeči

Přidejte do URL **`?matterDebug=1`** — zobrazí se kontury Matter těles (měly by přesně sedět na vykreslené zdi).

## Test na telefonu (Android Chrome)

1. Nahrajte `dist/` na HTTPS hosting nebo použijte GitHub Pages po zapnutí workflow (viz níže).
2. V Chrome na telefonu otevřete nasazenou adresu.
3. Přihlaste se přes **„Přidat na plochu“** / PWA (volitelné).
4. Klepněte na úroveň a hra začne — aplikace může vyžádat celoobrazovkový režim a zámek na výšku. Nápověda je v menu (**H** nebo tlačítko).

**Brave (Android):** pokud se po startu hry do ~1,8 s neobjeví žádná data ze senzorů, zobrazí se česká nápověda — zkontrolujte oprávnění **Motion sensors** u stránky a vypněte **Shields** pro tento web; Chrome vyžaduje HTTPS. (Některé buildy Brave události de/facto blokují nebo vracejí nuly.)

**Poznámka:** skutečné naklonění se na stolním Chromium netestuje; vyžaduje fyzické zařízení s gyroskopem.

## GitHub Pages (větev `gh-pages`)

Nasazení běží přes workflow **`.github/workflows/gh-pages.yml`**: kontrola typů (`npm run typecheck`), ESLint (`npm run lint`), **Vitest**, sestavení (`npm run build`) a **Playwright**, poté push do větve **`gh-pages`** ([peaceiris/actions-gh-pages](https://github.com/peaceiris/actions-gh-pages)).

- **Produkce (main):** obsah `dist/` se zapisuje do **kořene** větve `gh-pages` → stránka je na **`https://svatal.github.io/tilt-maze/`** (GitHub stránky projektů vždy mají kořen `/repo-name/`).
- **Náhled z PR (stejný fork):** pro události `opened` / `synchronize` / `reopened` se build s `VITE_BASE_PATH=/tilt-maze/pr-<číslo>/` uloží do složky **`pr-<číslo>/`** na `gh-pages` → **`https://svatal.github.io/tilt-maze/pr-<číslo>/`**. Pod PR se automaticky přidá nebo aktualizuje komentář s odkazem.
- **Zavření PR:** job smaže **`pr-<číslo>/`** z `gh-pages` a upraví komentář.

Forky od cizích účtů se **nenasazují** (nemá smysl pouštět cizí kód s `GITHUB_TOKEN`).

**Jednorázové nastavení v GitHubu (vlastník repozitáře):**

1. Otevřete **Settings → Pages**.
2. U **Build and deployment** zvolte **Deploy from a branch**.
3. **Branch:** `gh-pages`, složka **`/ (root)`**, uložte.

Dřívější režim „GitHub Actions“ u deploy-pages už není potřeba — publikuje se přímo commit na `gh-pages`.

### Lokální simulace cesty jako u PR

```bash
VITE_BASE_PATH=/tilt-maze/pr-2/ VITE_IS_PR_PREVIEW=true VITE_DISABLE_PWA=true E2E_BASE_PATH=/tilt-maze/pr-2/ npm run build
VITE_BASE_PATH=/tilt-maze/pr-2/ E2E_BASE_PATH=/tilt-maze/pr-2/ npm run preview
```

### PWA u náhledů

U buildů z PR je **`VITE_DISABLE_PWA=true`** (žádný service worker ani manifest v balíčku), aby starý SW z produkce **nezasahoval** do `/tilt-maze/pr-…/`. Plnohodnotná PWA zůstává jen u produkčního nasazení z `main`; scope SW je vždy vázaný na `VITE_BASE_PATH`.

## Capacitor (budoucí APK)

Struktura je připravená na doplnění nativního obalu — viz soubor `capacitor-setup.md`.

## Licence

MIT
