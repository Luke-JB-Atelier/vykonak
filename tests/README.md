# Ověření počítadla

## Rozdělení výroby od verze 9.39

`node --test tests/allocation-engine.test.cjs` ověřuje přesné cíle a součty,
jediný druh pro co nejvíce lidí, pevný výrobek, různé hodiny, pružné cíle,
dokončení bedny a zachování původního postupu u nepřípustných zadání.
Nezávislý úplný výčet malých celočíselných úloh kontroluje optimalitu.

Přesné hledání platí pro nejvýše čtyři lidi a tři jednoznačně pojmenované druhy.
Dodržuje nastavené minimum, nejvýš dva druhy u běžného člověka a tři u „Beru
zbytky“. Nejprve maximalizuje počet lidí s jediným druhem, pak minimalizuje
počet řádků. Další varianty mají stejnou kvalitu; pokud je optimum jediné,
mohou se opakovat. Pokud prakticky přípustné řešení neexistuje, zůstává
původní postup včetně upozornění. Původní uložené výsledky se nepřepisují.

Od verze 9.40 se nabídka neomezuje na první tři výsledky. Obsahuje všechna
různá optimální přidělení druhů nalezená přesným hledáním, po jednom
celočíselném rozpisu pro každou kombinaci obsazených řádků. Nejde o výčet
všech možných přesunů jednotlivých kusů uvnitř stejné kombinace.
První volby střídají lidi, kteří mohou mít jediný druh. Označení
„Varianta X / N“ ukazuje skutečný počet možností; po poslední se vrací první.
Pro původní příklad se samostatně ověřuje i Jana s C 290 ks.
Přepínač `--all-variants` u přehrání korpusu ověří všechny nabízené varianty
a jejich jedinečnost. `--every=100` vybere každé sté zadání pro kratší kontrolu.

Uložený auditní korpus lze přehrát příkazem
`node tests/allocation-corpus.cjs /cesta/vsechny_pripady.jsonl`.
Korpus pochází z předchozí nezávislé simulace a není součástí repozitáře.

Přejezd: `node --test tests/counter-sweep.test.cjs`. Test ověřuje
potvrzení pozice z více pohledů, dočasně chybějící detekci, opakovanou značku,
simulovaný přepal, stín u spodku i v jeho dutině a zachování počtu při výpadku
zarovnání. Pomalý přejezd se ověřuje při dvou rychlostech zpracování.

Přejezd používá oficiální sestavení [OpenCV.js 4.13.0](https://docs.opencv.org/4.13.0/opencv.js)
z adresáře `vendor`. Worker je načítá při otevření počítadla.

Pro test kamery spusť místní HTTP server, zpřístupni balíček Playwright v Node
a nastav `COUNTER_BASE_URL` na adresu aplikace. Případně nastav `EDGE_PATH` na
prohlížeč Chromium/Edge. Potom spusť `node --test tests/counter-camera.test.cjs`.
Bez `COUNTER_BASE_URL` se test kamery přeskočí. Používá generovaný kamerový tok,
včetně uměle pomalého workeru. Ověřuje spuštění jediným tlačítkem, živý vstup
kamery, jediný rozpracovaný snímek, průběžné značky a přepnutí rozlišení.

## Výsledky dřívějšího počítadla z verze 9.23

Pro jeho samostatné jádro je k dispozici `node --test tests/counter-engine.test.cjs`.

- Výsledek a značky patří ke stejnému obrazu. Měření se neřadí do fronty.
- Změna počtu nečeká na medián sedmi starších výsledků.
- Kalibrace zastaví zobrazený obraz; volí se střed a okraj plastu, bez kontaktů.
- Barevná kalibrace pracuje s poměry RGB a okolním podkladem. Jasová hranice se
  přepočítává pro každý obraz při výrazném kontrastu vůči podkladu.
- Filtr odlišné velikosti používá skupinu podobných těl v aktuálním záběru.
  Při shodném počtu kandidátů pomůže zvolený vzor. Pevný rozměr v pixelech se
  nevynucuje, aby fungovala změna vzdálenosti i jediný izolovaný kus.
- Jednoduché modelové scény ověřují drobný kovový úlomek, dotýkající se těla,
  velkou světlou plochu, menší měřítko a ztmavení.
- Zavření panelu zastaví i kameru, jejíž inicializace skončila až po zavření.

## Praktické meze

Modelové testy neprokazují spolehlivé rozpoznání skutečných rotorků. Stále jde
o barevnou a geometrickou heuristiku, nikoli naučený model plastového dílu.
V tehdejší verzi byla volitelná barevná kalibrace a ruční režim.

Místní kontrola šesti uživatelem dodaných ukázek (v každé 18 skutečných kusů),
jedna předem vybraná kalibrace pro každou scénu, posuvníky 55/35:

| Scéna | Správně nalezené | Falešné značky | Chybějící |
| --- | ---: | ---: | ---: |
| Světlá látka | 15 | 1 | 3 |
| Tmavé čalounění, dekorace | 18 | 0 | 0 |
| Tmavé čalounění, díly | 18 | 0 | 0 |
| Tmavé čalounění, další bílé předměty | 18 | 6 | 0 |
| Dřevo, dotýkající se dvojice | 17 | 0 | 1 |
| Dřevo, řady a odlesk | 14 | 0 | 4 |

Nejde o reprezentativní datovou sadu ani test na telefonu. Pouhá shoda součtu
18 nestačí: hodnotí se i polohy značek. Původní zkušební režim bez kalibrace
zůstává beze změny; na ukázce s řadami měl lepší výsledek než kalibrace.
Soukromé podklady nejsou součástí repozitáře a neposílají se na žádnou službu.

Zatím nelze slíbit odmítnutí každého odlesku nebo cizího bílého předmětu.
Pro další zvyšování spolehlivosti je vhodné otestovat model naučený rozpoznávat
konkrétní plastová těla. Pouhé navyšování frekvence ani sytosti to nenahradí.



## Zkušební režim světlých dílů podle vzoru (9.41)

Původní přejezd zůstává dostupný a při chybějícím vzoru výchozí. Nový režim počítá pouze rozpoznané kusy v aktuálním záběru; nepřičítá dříve viděné kusy mimo obraz. Uživatel v Nastavení počítadla vybere vzor: obraz se zastaví, první klepnutí určí střed jednoho celého dílu, druhé vnější okraj stejného dílu bez kontaktů. Rušení výběru zachovává předchozí vzor. Ukládají se jen číselné charakteristiky materiálu a relativní velikosti, nikoli fotografie.

Metoda používá poměry barevných kanálů ze vzoru, lokální kontrast vůči odhadnutému pozadí, souvislé plochy a jejich vnitřní maxima vzdálenosti od obrysu. Dvě blízká maxima se rozdělí, pokud mezi nimi existuje dostatečné zúžení. Větší přepal není automaticky považován za díl. Jasová spodní mez dovoluje zastínění stejného materiálu. Objekty uříznuté rámem a skupiny s neodpovídajícím tvarem/velikostí jsou nejisté a nezapočítají se. Očekávaný celkový počet není vstupem algoritmu.

Nejde o natrénovaný sémantický neuronový model. Podobně barevný a tvarovaný cizí předmět se může splést; skryté kusy nelze spolehlivě dopočítat z jediného obrazu. Po změně vzdálenosti, kamery nebo typu dílu vyber vzor znovu. Výsledek proto ověřuj podle jednotlivých značek.

`node --test tests/counter-instances.test.cjs` ověřuje dotýkající se díly, světlou plochu, ruku (modelovou barvu), malé cizí značky, zastínění, prázdný obraz i předmět na okraji. Testy záměrně nedodávají skutečný počet k dosažení výsledku. `tests/counter-calibration-ui.test.cjs` s generovanou kamerou ověřuje zastavení snímku, správné souřadnice dvou klepnutí, volbu workeru, uložení číselného vzoru, návrat po restartu a zrušení nové volby. Pro prohlížečové testy platí stejné proměnné prostředí jako výše.

Kontrola 22. 12. 2026: 32 relevantních testů PASS při sériovém běhu. Skutečný Samsung A13/Android14: soukromý HTTPS náhled 9.41, kalibrace provedená přes ovládání podle jednoho kusu, jiné uspořádání 11 fyzických dílů včetně dvojic u sebe. Posledních 30 odečtů mělo počet11; zpracování přibližně196–228ms při vstupu1280×960 a analýze960×720. Jednotlivé značky byly vizuálně zkontrolovány. Dřívější místní vzorky se zastíněním a dotýkajícími se díly sloužily k vývoji, nejsou nezávislou reprezentativní validační sadou. Skutečné snímky zůstávají mimo repozitář. Následuje zkouška změny počtu; obecná spolehlivost na libovolném podkladu ani sémantická klasifikace tímto prokázána není.
## Paměť jednotlivých kusů a A13 (9.42, soukromý náhled)

Nový režim potvrzuje díl nejméně dvěma pozorováními. Sleduje jednotlivé polohy pomocí geometrie kamery na obrazu dlouhém nejvýše320px (120 bodů, obousměrný optický tok a homografie); nejde o pouhý klouzavý průměr součtu. Potvrzený kus při krátkém výpadku zůstane se stejnou značkou. Žlutá přerušovaná značka značí předpokládanou přítomnost. Po1500ms bez nového rozpoznání je počet označen přibližně (`≈`) a jako nejistý. To není statisticky kalibrovaná pravděpodobnost.

Odebrání vyžaduje opakované negativní pozorování alespoň1200ms a3snímky: vnitřek dílu už neodpovídá materiálu a převážně odpovídá barevnosti okolního podkladu zapamatované u dílu. Samotné ztmavnutí nestačí. Při pravděpodobném přesunu na nové místo se potvrzení nové polohy pozdrží do vyřešení staré, aby se díl krátce nezapočítal dvakrát. Kus mimo záběr se do aktuálního počtu nezahrnuje. Ztracená geometrie zastaví aktualizaci a ukáže poslední počet jako nejistý; před prvním potvrzením lze referenci založit znovu.

Analýza lehkého a vyváženého režimu je v tomto režimu omezena na800px, podrobný režim zůstává dostupný. Mezi výpočty má worker krátkou pauzu, kamera běží nezávisle. Značky přecházejí mezi odečty110ms animací; nejde o měření nové polohy v každém video snímku.

QA: finální sériová sada40testů PASS, bez přeskočených testů. Zahrnuje přesun bez dvojího počtu a UI pro přibližný počet i ztracenou geometrii. Integrační CV test potvrzuje3kusy, udrží extrémně ztmavený kus při rawpočtu2 a následně přijme skutečné odebrání. Místní přehrání6skutečných snímků: první snímek čeká na potvrzení, dalších5počítá11, bez nejistých značek. Tato malá vývojová sada není reprezentativní validační soubor.

Samsung A13: nativní spuštění soukromého náhledu9.42 a skutečný worker; běžné odečty při prvním stacionárním testu asi180–230ms, při následném přerovnávání233–270ms, jednotlivé špičky vyšší. Držení značky při rawvýpadku ověřeno. Při úplném přerovnání se objevila zapamatovaná značka nad prázdným místem, zatímco část skutečných dílů byla na boku nebo uříznutá obrazem. Součet9 sám tedy není důkaz správnosti. Následuje přesná zkouška od čistého resetu; neoznačovat obecnou kalibraci za dokončenou.

Limity: barevně podobné pozadí, cizí předmět nebo silná změna scény mohou zanechat nejistou starou polohu. Zakrytý díl, který nikdy nebyl potvrzen, nelze touto pamětí dopočítat. Při přerovnání celé skupiny spusť nové počítání. Pro libovolné polohy dílů včetně pohledu na bok a překrytí bude potřeba další detekce tvaru / trénovaný model. Aktuální veřejná aplikace9.40 tímto soukromým testem nebyla aktualizována.

Závěr aktuální relace: při dalším přerovnání / změně orientace telefonu se geometrie ztratila a správně zastavila aktualizaci s upozorněním. Plná přesnost na všech fyzických dílech není ověřená; část dílů v následném záběru byla na boku či u okraje. Kamera na telefonu byla po testu zavřená a soukromá stránka obnovena na aktuální9.42. Kalibrační profil zachován.
## Jedna vybraná hromádka a orientační cíl (9.43, soukromý náhled)

Požadavek: díly jsou těsně u sebe, obvykle84/168ks, UL90/180ks, někdy libovolný počet jako50. Cíl je pouze porovnání s naměřeným součtem a nikdy nevstupuje do detektoru, profilu ani zprávy workeru.

V režimu světlých dílů přibylo **Vybrat hromádku**. Zastaví obraz a tažením označíš obdélník kolem celé skupiny s rezervou u okrajů. Při zahájení výpočtu se workeru jednou předá surový referenční snímek a normalizovaný rámeček. Geometrie podle stolu převádí oblast do nových snímků; nejde o nepohyblivý výřez displeje. Materiál mimo oblast se před prahováním potlačí a kandidáti se mimo oblast nepotvrzují. Obraz mimo rámeček se ztmaví. **Celý záběr** oblast zruší. Při ztrátě polohy, uříznuté oblasti či nevyřešeném tvaru se výsledek označí nejistě. Rámeček protínající tělo dílu nesmí potichu potvrdit jeho fragment.

Výběr i referenční snímek žijí pouze v paměti aktuální relace. Zavření nebo restart kamery je smaže; nepřenášejí se do jiné scény. Zrušení rozpracovaného výběru zachová předchozí oblast. Výběr vzoru a hromádky se nemohou překrývat. Ukládá se pouze uživatelův číselný cíl (Bez cíle,84,168,90,180,Vlastní), nikoli obraz oblasti. Cíl podporuje zbývající i nadbytečné množství; při nejistotě neoznamuje dokončení. V režimu původního přejezdu zůstává k dispozici cíl, výběr oblasti je popsán jako funkce nového režimu.

Dvě zjištěné chyby velkých skupin: byl tam limit60referenčních ploch na jednu komponentu a vyplňování všech uzavřených děr ničilo mezery mezi dotýkajícími se díly. Limit podle60dílů odstraněn. U velkých spojených skupin se nyní zachovávají významné vnitřní mezery; malé otvory ve světlejším těle se stále doplňují. Rozměrové a tvarové ověření proti vzoru zůstává, takže velká bílá plocha sama nesmí vytvořit mnoho kusů. To není náhrada natrénované sémantické segmentace.

Geometrické QA také odhalilo, že samotný optický tok může po velkém skoku nabídnout nesprávnou homografii. Nový režim proto ověřuje shodu přepočteného obrazu podkladu; známé díly v této kontrole vynechá, aby jejich zastínění nebylo vydáváno za pohyb kamery. Při neshodě drží poslední počet jako nejistý a neukotví oblast na jinou hromádku. Ověřen postupný posun kamery, cizí díl vstupující do původního obdélníku displeje, i velký skok s požadavkem buď na správnou geometrii, nebo explicitní nejistotu.

QA: husté generované skupiny50/84/90/168/180 se ověřují podle každé skutečné polohy značky, bez vstupu očekávaného součtu. Zahrnut velký neuseknutý odlesk jako negativní případ. Šest původních reálných snímků nadále dává11dílů (první snímek čeká na potvrzení). UI na390px ověřuje tažení přes skutečný výpočet contain-souřadnic, referenční pixels bez namalovaného rámečku, změnu cíle bez restartu detektoru, zrušení výběru, uvolnění oblasti i zachování cíle po restartu. Dřívější prohlížečový test kamer měl závod mezi připraveným videem a asynchronním doplněním názvu kamery; nyní čeká na skutečně hotový popisek.

**Samsung A13 – skutečný worker, bez zapnutí kamery:** přehrání6dřívějších snímků11kusů s oblastí vymezující8kusů. Výsledek po prvním potvrzovacím snímku5×8, bez nejistých značek; zbývající3kusy ignorované. Časy364ms při prvním spuštění,211/152/153/148/139ms poté. Zvlášť generovaný shluk168kusů na800×600: raw168 ve všech4snímcích, potvrzený počet0/168/168/168, časy462/413/299/293ms. Generovaná scéna je výkonnostní a funkční zkouška, **není důkaz přesnosti na fyzické hromádce168plastových dílů**. Telefon zůstal bez běžící kamery, referenční obrazy z pracovního přehrávání se nikam veřejně neposílaly.

Zbývá fyzické QA velké namačkané hromádky, obecných náklonů, překrytí a světel. Zcela schovaný dosud nerozpoznaný díl se z jednoho pohledu nedá ověřit. Veřejná aplikace9.40 nebyla aktualizována touto zkušební verzí.

Finální kontrola9.43: celá relevantní sériová sada49PASS,0FAIL,0SKIP (cca36s). Následně cíleně ověřen i nepoznamenaný pixel přesně na hraně vybíraného rámečku. Stav telefonu potvrzuje9.43, přítomné ovládání hromádky a všech cílů, cameraStopped=true.
## Běžná aplikace a vratné aktualizace (9.44)

Na výslovný požadavek uživatele přechází další kalibrace do stejné nainstalované aplikace na veřejném původním originu. Bez dalšího QR a bez oddělené pracovní stránky. Nasazení vyžaduje kontrolu skutečného mobilního okna, nejen serverové verze.

Nový aktualizátor odkládá přepnutí při aktivní kameře nebo editaci vstupu. Po zavření počítadla se použije připravené vydání. Kompletní precache a oddělená čísla verzí drží konzistentní aplikaci; předchozí cache zůstává pro návrat / starší otevřený klient. Zachovaná identita manifestu odpovídá původní veřejné9.40 (`start_url index.html?v=938`). I stará ikona s URLv920 funguje při navigaci a offline. OpenCV je nyní součástí úplné offline instalace.

`scripts/prepare-release.py` umí vytvořit nové vydání i obnovit starší logiku pod vyšším číslem. Návrat na9.40 byl skutečně připraven z Gitu a ověřen v prohlížeči jako9.45, včetně zachování localStorage a offline spuštění detekčního workeru. Nedokončené nasazení s chybějícím app.js nesmí nahradit fungující9.44. Znovupoužití čísla buildu je odmítnuté. Rehearsal nepublikuje ani neresetuje veřejnou historii.
