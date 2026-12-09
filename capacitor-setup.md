# Capacitor (později)

Projekt je připravený jako čistá webová aplikace (Vite + Phaser). Pro budoucí nativní obal:

1. `npm run build`
2. `npm i -D @capacitor/core @capacitor/cli @capacitor/android`
3. `npx cap add android` a v Android Studiu otevřít `android/`

Krok `npx cap init` vynechte. Soubor `capacitor.config.json` už existuje a nastavuje `appId` `io.github.svatal.tiltmaze`, `appName` „Sklopený labyrint“ a `webDir` `dist`.

**Base URL:** `vite.config.ts` bere `base` z proměnné `VITE_BASE_PATH`. Bez ní je `base` `/tilt-maze/` kvůli GitHub Pages. Pro APK zvažte `VITE_BASE_PATH=./` nebo konfiguraci Capacitor, aby kořen odpovídal `index.html`.

**HTTPS:** tilt vyžaduje zabezpečený origin (Android Chrome). Capacitor to splňuje.
