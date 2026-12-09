# Návrh 15 úrovní (tilt-maze)

Logický prostor **360×640**, kulička poloměr **11** (viz `src/constants.ts`). Úrovně jsou v `src/levels.ts`. Pole `walls` úrovně obsahuje jen vnitřní zdi. Obvodový rám (`PERIMETER_WALLS` v `src/constants.ts`) k nim přidává `boardWalls` pro fyziku i pro BFS.

## Pravidla úrovní

Každá úroveň nese v poli `rules` svá návrhová pravidla (typ `LevelRule` v `src/levels.ts`). Funkce `validateLevel` v `src/levelGeometry.ts` na úroveň použije obecné kontroly a k nim její pravidla. Volá ji jen unit test `tests/levelRules.test.ts`. Hra úrovně při spuštění nekontroluje.

Obecné kontroly platí pro každou úroveň:

- `solvable`: BFS v `src/levelSolvability.ts` najde cestu k cíli pro kuličku s poloměrem 11. Dokládá průchodnost, **ne subjektivní obtížnost** na reálném telefonu.
- `clearStartAndGoal`: start a cíl nekolidují se zdí ani s pastí.
- `trapsClearOfWalls`: žádná past neprotíná zeď.
- `wallsOnBoard`: všechny zdi leží uvnitř desky 360×640.
- `noWallOverlap`: zdi se nepřekrývají víc než čistým T-spojem.
- `noNarrowGaps`: mezi zdmi nezůstane štěrbina užší než kulička.
- `maxSlopeGradient`: sklon podlahy nikde nepřekročí `MAX_FLOOR_HEIGHT_GRAD`.

Pravidla, která si úroveň volí v `rules`:

| `kind` | Význam |
|--------|--------|
| `goalAcrossBoard` | Start v dolní polovině, cíl v horní, cíl mimo rohy i střed desky. |
| `noTraps` | Úroveň nemá pasti. |
| `noInteriorWalls` | Úroveň nemá vnitřní zdi, jen obvodový rám. |
| `minTraps` | Aspoň `n` pastí. |
| `minSlopes` | Aspoň `n` sklonů podlahy. |
| `noStraightShot` | Úsečka start → cíl narazí na zeď nebo past. |
| `minPathRatio` | Nejkratší BFS cesta je aspoň `ratio` × přímá vzdálenost. |
| `noCenterShaft` | Svislá osa desky nenabízí volnou šachtu. |
| `noFreeEdgeRun` | Na svislicích `xs` mezi `yMin` a `yMax` kulička nikde neprojede. |
| `routeClearance` | Cesta existuje i pro kuličku větší o `px`, tedy s odstupem `px` od zdí i pastí. |
| `routeThrough` | Nejkratší cesta prochází zadaným obdélníkem. |

Nové pravidlo přidáte ve třech krocích:

1. Přidejte variantu do `LevelRule`.
2. Přidejte větev do `ruleProblem` v `src/levelGeometry.ts`.
3. Přidejte do `tests/levelRules.test.ts` rozbitou úroveň, kterou pravidlo odhalí.

## Progrese

| # | Název | Zaměření |
|---|--------|----------|
| 1 | Otevřená deska | Jen obvod; cíl v horní polovině, mimo roh a střed — naučí míření přes celou desku. |
| 2 | Obchvat | Jedna vnitřní zeď; objíždění překážky. |
| 3 | Serpentína | Tři svislé zdi, trasa tam a zpět. |
| 4 | Spirála | Prstenec se vstupem vlevo dole, cíl uprostřed. |
| 5 | Komory | Mřížka komor s dveřmi; maximální složitost **bez pastí**. |
| 6 | Opatrně kolem děr | První pasti + jednoduché zdi. |
| 7 | Zkouška rovnováhy | Více děr v průchodu mezi zdmi. |
| 8 | Past na úzké lince | Pasti u úzkých chodeb (střed startu). |
| 9 | Mistrovská kombinace | Hustší pasti + plné párové zdi; trasa s odstupem 6 px. |
| 10 | Slalom bez vodítek | **Jen obvod a pasti** — slalom bez vnitřních zdí. |
| 11 | Jamka na cestě | Mělká jamka, kterou trasa musí přejet. |
| 12 | Výstup po rampě | Rampa na vyšší nástupnici s cílem. |
| 13 | Přes kopec | Široký kopec; pasti po stranách nutí jet přes vrchol. |
| 14 | Koridor pastí | Jediná trasa vede koridorem mezi dvěma pastmi. |
| 15 | Nástupní plošina | Plochá plošina uprostřed; cíl na vrcholu. |

## Omezení a neověřené

- BFS používá vzorkování segmentů a mřížku 6 px; extrémně těsné průchody v reálné fyzice Matter.js mohou být náročnější než v modelu.
- Obtížnost naklánění na konkrétním telefonu (kalibrace, citlivost) **nebyla** v této větvi testována — pouze geometrická průchodnost a E2E layout.
- Od startu do cíle projede E2E test jen úroveň 1, a to simulovaným náklonem přes CDP (`tests/e2e/cdpTiltLevel1.spec.ts`). Další E2E testy zkoušejí pasti a cíl na úrovni 6 (`tests/e2e/holes.spec.ts`) a sklon podlahy na úrovni 11 (`tests/e2e/slopes.spec.ts`).

## Postup mezi úrovněmi

Po výhře přejde tlačítko **Další úroveň** (`#btn-next` v `GameScene`) na další úroveň. Po výhře na úrovni 15 nese tlačítko text **Hrát znovu od začátku**. Libovolnou úroveň vyberete v menu.
