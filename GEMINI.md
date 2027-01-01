# PmPodhozy — Občanka a deník projektu (`GEMINI.md`)

Zásuvný modul pro **Forge Hammer** (Forge of Empires) pro výpočet 100% jistých podhozů mimo cech, rychlou kontrolu všech VB souseda/přítele, pojištění vlastních Velkolepých budov a bezpečné cechovní i spojenecké (★) plné náhozy včetně zlatých úrovní VB (7 pozic).

- **Autor a copyright:** `© 2026 Created by Pavel Mareš`
- **Režim ve Staviteli Aplikací:** `js_bundle` (`📜 JS Skript / Doplněk`)
- **Zdroj pravdy:** konfigurace `bundle.json` + dílčí moduly `src/*.js`
- **Spojený výstupní soubor:** `pm-podhozy.js` (automaticky obalený IIFE s pojistkou `globalThis.__PM_PODHOZY_LOADED__`)
- **Pravidlo prostředí:** Složka **`D:\ForgeHammer`** (`[JEN ČÍST] ForgeHammer`) je přísně jen pro čtení — nikdy do ní z VS Code ani AI skriptů nezapisovat napřímo; změny se publikují pouze přes tento repozitář na GitHub.

---

## 1. Hlavní funkce doplňku

1. **🎯 Podhozy mimo cech (`#pm-snipe-box` v okně VB):**
   - Aktivuje se výhradně u sousedů a přátel **mimo vlastní cech**, kteří **nemají** zapnutou hvězdičku oblíbeného hráče (`★`).
   - Počítá přesný minimální vklad / doplatek na 100% zámek pozic P1–P5 (měděná úroveň) nebo P1–P7 (zlatá úroveň nad 100), hrubý návrat podle vlastního bonusu (Arc / zlatý bonus) a čistý zisk.
   - Filtruje pozice podle nastaveného limitu (`min. čistý zisk v BV` a `min. zhodnocení v %`), upozorňuje na vklad zavírající úroveň (`⚠️`) a ukazuje, kolik BV chybí majiteli do dosažení limitu.
2. **🎯 Okno Kontrola VB — podhozy (`#pmSnipeOverviewBox`):**
   - Automaticky vyhodnocuje seznam všech VB souseda/přítele při otevření přehledu VB (`GreatBuildingsService.getOtherPlayerOverview`) nebo při návštěvě města (`OtherPlayerService.visitPlayer`).
   - Porovnává aktuální pokrok budov s uloženými snímky (`inspectedGbs`) a příspěvky z radnice (`knownSelfContribs`), hlídá vlastní nepojištěné či přehozené pozice a při novém úlovku přehraje zvukové cinknutí (Web Audio API).
   - U členů vlastního cechu, vlastních VB a oblíbených hráčů (`★`) se okno podhozů automaticky zavírá.
3. **🛡️ Pojištění vlastní VB (`#pm-own-box`):**
   - Živě počítá přesnou částku, kterou musí majitel vložit pro pojištění volných pozic (`Pojistit P1+P2`, `Další P3`, `Doplatit`), a nabízí tlačítka pro rychlé zkopírování výše náhozů bez vepsání do vkladového pole.
   - Podporuje přepínače násobků pro **Měď** (`2,0` / `Tab`) i **Zlato** (`Tab` / `1,2` / vlastní zlatý bonus / `1,5`) se čtením `%` přímo z tabulky `#OwnPartTable` nebo `#costFactor`.
4. **🛡️ Cechovní nához & ⭐ Plný nához (`#pm-guild-box`):**
   - Pro členy vlastního cechu a hráče označené hvězdičkou (`★`) zobrazuje bezpečné plné náhozy a kontroluje jejich 100% jištění.
   - **V režimu `🛡️ Cechovní nához` (`boxMode === 'guild'`)** zobrazuje ve výchozím stavu vždy **standardní plný nához** (s ochranou proti nechtěnému zavření budovy nebo přeskočení vyšší pozice). Pokud je budova přehozená, vyskočí nad tabulkou výrazná varovná lišta **`⚠️ Bacha, přehozená VB!`** s tlačítkem **`📉 Spočítat krácený nához`**, kterým lze pro aktuálně otevřenou VB jedním klikem zapnout/vypnout krácené náhozy (při přechodu na jinou VB se přepínač automaticky vrací zpět na plný nához).
   - **Integrace cechovních vláken (výhradně pro vlákna z kategorie `Cech` a pouze pro `🛡️ Cechovní nához`):**
     - Živě sleduje vypsané a zamluvené pozice v otevřeném cechovním vlákně (včetně real-time WebSocket zpráv `ConversationService.getNewMessage` i po zavření okna zpráv tlačítkem *Otevřít*): upozorní na pozici zapsanou jiným členem cechu, který ještě nevložil BV (`⚠️ V chatu: <Jméno>`), zvýrazní vlastní zapsanou pozici (`🎯 Tvoje z chatu`) a označí nevypsané pozice (`🔒 Nevypsáno`).
     - Automaticky rozpozná sazbu z názvu cechovního vlákna (např. `1.99x`, `1.9`, `Zlaté 1.5x` vs. `Zlaté 1.2x`) v režimu `Tab`.

---

## 2. Architektura a struktura souborů

| Soubor | Popis a odpovědnost |
| :--- | :--- |
| `bundle.json` | Konfigurace spojování (`project: "PmPodhozy"`, `output: "pm-podhozy.js"`, `sourceDir: "src"`, `wrapIife: true`, `guardFlag: "__PM_PODHOZY_LOADED__"`, `banner`). |
| `src/01-head-styles.js` | Sdílené konstanty, stavové proměnné, CSS styly (`#pm-podhozy-css`), nastavení limitů zisku a Web Audio cinknutí (`playSnipeChime`). |
| `src/02-storage-social.js` | Práce s `FH.Storage` podle herního světa (`getWorldCode`), cache členů cechu, sousedů a přátel, ověření vztahu k majiteli VB (`evaluateOwnerRelation`) a síťové handlery `FH.proxy`. |
| `src/02b-radar-tier.js` | Detekce oblíbených hráčů (`isFavoritePlayer`), synchronizace radnice (`syncTownHallContributions`), zjištění měděné/zlaté úrovně (`isGoldTierForLevel`), počtu slotů (5/7) a základních odměn VB. |
| `src/03-snipe-box.js` | Výpočet 100% zámků pro podhozy (`computeSnipeDataForGb`), ukládání snímků zkontrolovaných VB (`saveSnapshotFromSnipeResult`) a vykreslení HTML boxu `#pm-snipe-box`. |
| `src/04-overview-box.js` | Binární vyhledávání nejlepšího možného zámku (`solveBestCaseLockTotal`) a vyhodnocení seznamu budov hráče pro přehledové okno (`evaluateOverviewRows`). |
| `src/04b-overview-ui.js` | Normalizace dat ze seznamu VB i návštěvy města, vykreslení a aktualizace plovoucího okna `#pmSnipeOverviewBox`. |
| `src/05-own-guild-calc.js` | Konfigurace a přepínače násobků (Měď/Zlato), živé čtení `%` ze sloupců `#OwnPartTable` a výpočet pojištění vlastní VB (`computeOwnGbInsuranceState`). |
| `src/05a-guild-chat-state.js` | Sledování cechovních konverzací (`ConversationService` HTTP + WebSocket), přísné filtrování výhradně na kategorii `Cech` a detekce sazby z názvu vlákna (`detectGuildThreadRate`). |
| `src/05a1b-guild-chat-batch.js` | České názvy, zkratky a pořadová označení VB v dávce (`obs`, `kk`/`kat`, `hvl`/`vl`/`lod`, `sro`/`sr`/`sif`, `peg`, `hyd`, `ken`, `alc`, `první`/`horní`, `druhá`/`spodní` aj.) a rozdělování klauzulí pro cílovou VB. |
| `src/05a1c-guild-chat-batch.js` | Seskupování skutečných dávek více VB najednou (`findOwnerAttachmentBatch`) a párování dávkových zápisů pozic s kontrolou aktuálního levelu (`resolvePoolClaimsForTargetBatchGb`). |
| `src/05a2-guild-chat-parser.js` | Parsování vypsaných a zamluvených pozic v cechovním chatu (včetně násobků počtu budov `2x`, `6x`, `všude`, pořadových seznamů i řetězců `analyzeGuildConvForGb`). |
| `src/05a3-guild-chat-resolver.js` | Vyhodnocení stavu otevřené VB vůči cechovnímu vláknu (`resolveGuildChatDetails`, `peekGuildThreadRateForGb`, `peekGuildClaimedPlacesByPlayer`). |
| `src/05b-guild-ally-solver.js` | Výpočet cechovních a hvězdičkových náhozů, detekce přehozené VB a přepínatelný režim plného vs. kráceného náhozu v cechu (`computeGuildOrAllyState`, `saveAllySnapshot`). |
| `src/05c-guild-entry.js` | Sestavení vstupních dat otevřené VB (vlastní / cechovní / hvězdičková `★`), odečet žebříčku investorů, tabulky `%` a sazby vlákna (`computeOwnOrGuildData`). |
| `src/06-own-guild-ui.js` | HTML šablony pro `#pm-own-box` a `#pm-guild-box` (včetně varovné lišty `⚠️ Bacha, přehozená VB!` a tlačítka `📉 Spočítat krácený nához`) a vykreslení do `#OwnPartBoxBody`. |
| `src/06b-hooks-boot.js` | Napojení na `Parts.CalcBody` a `Calculator.BuildTable`, obsluha jQuery událostí a export `globalThis.PMPodhozy`. |
| `pm-podhozy.js` | Výsledný spojený skript v kořeni repozitáře připravený k okamžitému načtení ve Forge Hammeru (generovaný ze `src/*.js` a `bundle.json`). |
| `.github/workflows/build.yml` | CI/CD workflow Stavitele Aplikací (`PLATFORM_TARGET: "js_bundle"`, kontrola `node --check` na Node 24, publikace `.js`, `.txt`, `version.json` a `SHA256SUMS.txt` do `js-latest` a auditu do `diag-latest`). |

---

## 3. Ukládaná data (`FH.Storage`) a veřejné API

- **Globální nastavení:**
  - `PM_SnipeShowAll` — přepínač zobrazení všech pozic vs. jen pozic nad limitem v `#pm-snipe-box`.
  - `PM_SnipeMinProfitFp`, `PM_SnipeMinProfitPct` — minimální čistý zisk v BV (výchozí `20`) a v `%` (výchozí `3`).
  - `PM_SnipeSoundEnabled` — zapnutí/vypnutí zvukového upozornění.
  - `PM_PodhozyMyGoldMult` — uložený vlastní zlatý násobek ze hry (výchozí záloha `1.45`).
  - `PM_PodhozyOwnGoldMode`, `PM_PodhozyOwnCopperMode`, `PM_PodhozyGoldMode`, `PM_PodhozyGuildCopperMode` — zvolené režimy přepínačů násobků pro vlastní a cechovní/spojenecké VB.
- **Data oddělená podle herního světa (`<world>`):**
  - `PM_Podhozy_Guild_<world>` — cache ID a názvu vlastního cechu a seznamu členů.
  - `PM_Podhozy_Social_<world>` — cache vztahů hráčů (soused / přítel / člen cechu / klan).
  - `PM_Podhozy_Inspected_<world>` — snímky otevřených VB (max. `2500` záznamů podle `MAX_SAVED_INSPECTED`).
  - `PM_Podhozy_SelfContribs_<world>` — aktivní vlastní příspěvky načtené z radnice.
- **Veřejné rozhraní `globalThis.PMPodhozy`:**
  - `render()`, `openOverview()`, `closeOverview()`, `evaluateOwnerRelation(ownerId)`, `isFavoritePlayer(playerId)`, `playChime()`.

---

## 4. Pravidla pro úpravy ve VS Code a Staviteli Aplikací

1. Každý modul ve složce `src/*.js` musí začínat dvouřádkovou hlavičkou:
   ```javascript
   // STAVITEL_JS_APP: PmPodhozy
   // STAVITEL_JS_OUT: pm-podhozy.js
   ```
2. Každý jednotlivý soubor `src/*.js` musí být samostatně syntakticky platný (`node --check`) a neměl by přesáhnout **~450 řádků**.
3. Při jakékoliv úpravě souborů v `src/` ve VS Code **vždy rovnou přegeneruj i kořenový `pm-podhozy.js`** podle `bundle.json` a ověř všechny moduly i výsledek přes `node --check`.

---

## 5. Deník změn a náměty do budoucna (TODO)

### Poslední stav (2027-01-01)
- **Sjednocení chování `🛡️ Cechovní nához` u 2 a více budov ve vlákně s 1 budovou (`src/05a-guild-chat-state.js`, `src/05a1b-guild-chat-batch.js`, `src/05a1c-guild-chat-batch.js`, `src/05a2-guild-chat-parser.js`, `src/05a3-guild-chat-resolver.js`):**
  - Zpřesněno seskupování dávky `findOwnerAttachmentBatch`: dvě samostatné budovy téhož hráče (např. ve vlákně `(1/1)`), mezi nimiž už psali jiní spoluhráči nebo měla první budova vlastní uzavřený výpis pozic (`1-5`), se už falešně nespojují do `📦 Dávka 1/2`, ale každá se vyhodnotí samostatně jako 1 budova.
  - V `didSelfAlreadyHoldInOtherBatchGb` doplněna kontrola shody aktuálního levelu (`rec.level === batchItem.level`), aby staré příspěvky z minulých levelů téže budovy v `knownSelfContribs` / `inspectedGbs` nikdy nesmazaly vlastní zapsanou pozici (`🎯 StrongBow: P4` / `🎯 V chatu: StrongBow`) v dávce 2+ budov.
  - U dávky 2+ budov sjednocena podpora odmazávacího řetízku pozic (`1 2 3 4 5` → `2 3 4 5` → … → `5`), více pozic jednoho hráče bez vzájemného přepisování (`claimsList`), prodloužena paměť zavřeného cechovního vlákna na `45 min` a doplněny české zkratky i pořadová označení budov (`obs`, `kk`/`kat`, `hvl`/`lod`, `sro`/`sr`/`sif`, `peg`, `hyd`, `ken`, `alc`/`alk`, `bab`, `krak`, `iv`, `první`/`horní`, `druhá`/`spodní`).

### Předchozí stav (2026-12-29)
- **Přepínatelný krácený nához a varování `⚠️ Bacha, přehozená VB!` v režimu Cech (`src/01-head-styles.js`, `src/05b-guild-ally-solver.js`, `src/05c-guild-entry.js`, `src/06-own-guild-ui.js`, `src/06b-hooks-boot.js`):**
  - V režimu `🛡️ Cechovní nához` (`boxMode === 'guild'`) se u přehozené VB nához už nekrátí automaticky potichu: ve výchozím stavu se vždy zobrazí **standardní plný cechovní nához** (s pojistkou `⛔ Nelze (zavře VB)` / `⛔ Přeskočí P_k`, pokud by samotný plný vklad budovu zavřel nebo přeskočil už obsazenou vyšší pozici).
  - Jakmile v budově chybí BV pro plné vypsané pozice (s respektováním omezeného výpisu v cechovním chatu, např. `Vypsáno: 1–2`), zobrazí se nad tabulkou výrazná oranžová lišta **`⚠️ Bacha, přehozená VB! (chybí X BV pro plné pozice)`** s tlačítkem **`📉 Spočítat krácený nához`** (a zpětným přepnutím **`🔄 Zpět na plný nához`**). Přepínač je vázán pouze na aktuálně otevřenou VB a úroveň (`ownerId_entityId_level`), takže se u další otevřené budovy automaticky vrátí na výchozí plný nához.

### Předchozí stav (2026-12-28)
- **Kompletní revize a oprava pojištění vlastních VB, podhozů a rozdělení hráčů/úrovní proti Forge Hammeru 1.15.0 (`src/01-head-styles.js`, `src/02-storage-social.js`, `src/02b-radar-tier.js`, `src/03-snipe-box.js`, `src/04-overview-box.js`, `src/04b-overview-ui.js`, `src/05-own-guild-calc.js`, `src/05a-guild-chat-state.js`, `src/05b-guild-ally-solver.js`, `src/06-own-guild-ui.js`):**
  - **Pojištění vlastních VB (`#pm-own-box`):** nahrazen chybný vzorec `Math.max(targetD, maxR)` přesnou postupnou simulací 1:1 s `#OwnPartTable` (vždy dojistí vyšší obsazené/zamknuté pozice, rozpozná už nepřehoditelný cizí podhoz `zbývá <= vklad`, u přehozené/těsné VB zobrazí `⚠️ P_k plný zavře VB` + `max bez zavření` místo falešného `✅ P4+P5`); doplněn přepínač mědi `Tab | 1,9 | 1,99 | 2,0`, přesná sazba pro zlaté `1,5` i `Tab`, čtení `Parts.Exts` jako cizího příhozu (ne přičtení k náhozu), respektování `Zajistit` / `Důvěřovat`, `P4/P5` za `1 BV` na nízkých úrovních, vizuální odlišení čekajícího doplatku `⏳ Po P1+P2 → P3:` a živé odemykání úrovně (`CityMapData` + `BlueprintService.unlockLevel`).
  - **Rozdělení hráčů a zlatých úrovní:** opravena detekce zlatých VB (`> 100`, `GreatBuildings.IsGoldTier` + `bonuses`) v přehledu podhozů při návštěvě města i seznamu VB a 7 slotů u přechodové úrovně `100 → 101`; opraveno zaseknutí `Parts.IsNextLevel` při přechodu z náhledu `►` do `#gbCalc`; doplněno rozpoznání nového člena cechu z potvrzeného cechovního vlákna i bezpečné zobrazení podhozů u otevřené cizí VB před načtením záložek Sousedi/Přátelé.
  - **Podhozy (`#pm-snipe-box` + `#pmSnipeOverviewBox`):** rozlišen částečný dělený zámek (`P1 · jištěno min. P2`) od plného zámku `P1`, odstraněn umělý ořez třetinových zámků `P2+` v přehledu neotevřených VB a doplněno varování `⚠️ zavře VB` i v přehledovém okně.
- **Propojení ručního zamykání pozic v Kalkulačce VB (`Parts.LockedMaezens` z Forge Hammeru 1.14+/1.15+) s Pojištěním i Cechovním náhozem (`src/05-own-guild-calc.js`, `src/05b-guild-ally-solver.js`, `src/06-own-guild-ui.js`):**
  - Přidáno živé čtení `Parts.LockedMaezens[Parts.GetLockKey()]` i `td.lockedPlace` v `#OwnPartTable` při kliknutí na číslo pozice `1–7` v tabulce Kalkulačky VB.
  - U pojištění vlastní VB (`#pm-own-box`) bere uzamčený nižší vklad (např. `1,9×`) jako obsazenou pozici, pojistí jeho skutečnou výši proti přehození a plynule přejde na pojištění další volné pozice (`P2+`).
  - U cechovního a spojeneckého náhozu (`#pm-guild-box`) označí ručně uzamčenou pozici jako obsazenou a zastropuje nižší pozice pod jejím vkladem.

### Předchozí stav (2026-12-24)
- **Zobrazení vlastního jména u pozice v dávce i po nahození a podpora `2x1` bez mezery (`src/05a-guild-chat-state.js`, `src/05a1b-guild-chat-batch.js`, `src/05a2-guild-chat-parser.js`, `src/05a3-guild-chat-resolver.js`, `src/05b-guild-ally-solver.js`, `src/06-own-guild-ui.js`):**
  - Opraveno čtení násobků bez mezery za `x` (`2x1`, `2x2`, `2xp1`, `2*1`, `6x1`, `6x1-4`, `2xvše`) a deduplikace čerstvě odeslané zprávy (`ConversationService.sendMessage` + `getNewMessage` bez číselného `id`).
  - V horní liště chatu i přímo v řádku pozice se nyní vypisuje skutečné jméno hráče (`🎯 StrongBow: P1`, `🎯 V chatu: StrongBow`) a zůstává viditelné i po vložení bodů (`Držíš`).
  - Při více jednotlivých zápisech (`1`, `1`) pod dávkou více budov se vlastní nevyčerpaný zápis zobrazuje na každé dosud volné budově dávky (bez schování za dřívější zápis hráče, který začal nahazovat od spodní budovy `2/2`) a okamžitě po nahození 1. budovy se uloží do `knownSelfContribs`, aby se nepřenášel na 2. budovu.
  - Všech 13 modulů `src/*.js` (každý pod 445 řádky) i spojený `pm-podhozy.js` (4 184 řádků) ověřeny přes `node --check` a 42 simulačních testů na Node 24.
- **Podpora dávkového vkládání více VB najednou (2 až 12 budov pod sebou) v cechovních vláknech (`src/05a1b-guild-chat-batch.js`, `src/05a2-guild-chat-parser.js`, `src/05a3-guild-chat-resolver.js`):**
  - Sousední přílohy VB od téhož majitele se spojují do jedné dávky (`📦 Dávka 1/2` … `📦 Dávka 6/6` v `.pm-guild-chat-bar`), takže nabídka majitele napsaná pod poslední budovou (např. `2x vše`, `6x 1-4`, `vše`, `1-5`) platí pro všechny budovy v dávce a není odříznuta následující přílohou.
  - Bezpečné odfiltrování celých násobků počtu budov (`2x`, `3x`, `6x`, `2×`) od čísel pozic, podpora hromadných zápisů (`2x 1`, `6x 1`, `všude 1`, `oboje 2`), zápisů podle českých názvů a zkratek budov (`ck 1, lo 2`, `ao`, `cdm`, `ta`, `hh`, `arc`, `diovka`, `alca` aj.), pořadových seznamů i postupných jednotlivých zápisů více hráčů (`1`, `1`…) s párováním proti skutečně drženým/uloženým pozicím v budovách dávky.
  - Všech 13 modulů `src/*.js` (každý pod 420 řádky) i spojený `pm-podhozy.js` (4 067 řádků) ověřeny přes `node --check` a 32 simulačních testů na Node 24.
- **Napojení cechovních vláken na Cechovní nához (`src/05a-guild-chat-state.js`, `src/05a2-guild-chat-parser.js`):**
  - Aktivní **výhradně u vláken z kategorie `Cech`** (nikdy u společenských, oficiálních ani soukromých 1-na-1 zpráv) a **pouze v režimu `🛡️ Cechovní nához`** (`boxMode === 'guild'`, nikdy u vlastního pojištění, hvězdičkových `★` hráčů mimo cech ani podhozů).
  - V záhlaví `#pm-guild-box` přibyl kompaktní řádek `.pm-guild-chat-bar` s názvem cechovního vlákna, rozsahem vypsaných pozic majitele (`Vypsáno: 1–5`), vlastní zapsanou pozicí (`🎯 Ty: P1`) a varováním na pozice zamluvené v chatu jiným spoluhráčem, který ještě nedokončil vklad (`⚠️ P2: Behemontus`), včetně živého příjmu WebSocket zpráv `ConversationService.getNewMessage` i po zavření okna zpráv.
  - Přímo u řádků pozic `P1–P5` / `P1–P7` se zobrazuje `🎯 Tvoje z chatu`, `⚠️ V chatu: <Jméno>` (s oranžovým varováním na tlačítku vkladu, dokud hráč BV skutečně nevloží) a `🔒 Nevypsáno` u pozic, které majitel v chatu nevypsal.
  - V režimu `Tab` se automaticky detekuje sazba z názvu cechovního vlákna (např. u zlatých úrovní `1,5×` ve vlákně `1.5` vs. vlastní zlatý bonus s ochranou `1,2×` ve vlákně `1.2`, u mědi ochrana `1,99×` / `1,9×` podle názvu vlákna) i poté, co FoE při kliknutí na *Otevřít* zavře okno zpráv (`markMessageRead`).
  - Doplněno odchytávání úvodního `ConversationService.getOverview` i kategorie `'clan'` (`conv.type === 2` v záložce Cech) a ochrana proti falešnému obsazení nižší pozice (`P4`) částečným vkladem hráče, který si v chatu zamluvil vyšší pozici (`P2`).
  - Všech 11 modulů `src/*.js` (každý pod 425 řádky) i spojený `pm-podhozy.js` (3 603 řádků) ověřeny přes `node --check` a sadu 16 simulačních testů na Node 24.

### Předchozí stav (2026-12-20)
- Provedena kompletní kontrola projektu: všech 9 modulů `src/*.js` i spojený `pm-podhozy.js` jsou 100% synchronní a bez syntaktických chyb (`node --check` na Node 24).
- Založen projektový deník `GEMINI.md`.
- **Vyčištění kódu (hotovo):** spojený `pm-podhozy.js` má nyní 2 724 řádků a všechny moduly i celek prošly `node --check` i zkušebním načtením v Node (s atrapou `FH` i bez ní).
  - Odstraněna nepoužívaná funkce `evaluateFavoriteOverviewRows` a její větev v `evaluateOverviewRows` (`src/04-overview-box.js`, nyní 253 řádků).
  - Druhý síťový handler `GreatBuildingsService` z `src/06-own-guild-ui.js` sloučen do hlavního handleru v `src/02-storage-social.js` (zavírání okna podhozů u oblíbených hráčů `★` je součástí jeho podmínky).
  - Odstraněn přebytečný argument `false` u `openOrUpdateOverviewWindow()`.
  - Kontroly `Parts?.IsPreviousLevel` / `Parts?.IsNextLevel` nahrazeny bezpečným `typeof Parts !== 'undefined' && ...` (`src/03-snipe-box.js`, `src/05b-guild-ally-solver.js`).
  - Inicializace na konci `src/06-own-guild-ui.js` je chráněná kontrolou existence `FH` (`FH.proxy`, `FH.Storage`); při předčasném načtení se skript nespustí, vypíše varování a vynuluje pojistku `__PM_PODHOZY_LOADED__`.

### Náměty do budoucna (TODO)
- [ ] Zatím žádné otevřené úpravy.
