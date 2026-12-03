# NA KOLE — etalon administrace

Závazný grafický a ergonomický mustr administrace NA KOLE z etapy 3A.1. Značka tohoto bodu je `na-kole-etalon-administrace`. Větev `na-kole-etapa-1` není součástí `main` ani produkce.

## Rozsah ověření

Notebook: etalon 3A.1 je ověřený graficky i funkčně.

Honor 70: etalon 3A.1 je ověřený graficky a z hlediska ovladatelnosti. Ukládání a editace byly funkčně ověřeny už v etapě 3A. Kompletní funkční test 3A.1 na mobilu nebyl opakován.

Pro další části administrace se používají existující společné styly v `src/app/na-kole/admin/na-kole-admin.css`. Nové grafické řešení se nezavádí bez výslovného schválení.

## Praktické ověření 3B.2

Sezony a mimořádné výjimky prošly praktickou zkouškou na notebooku i na Honor 70.

Testovací místo bylo odstraněno. Seznam míst je prázdný.

## Praktické ověření 3B.3

Platnost běžného týdne a termíny kontrol prošly praktickou zkouškou na notebooku i na Honor 70. Grafika a ergonomie byly na obou schváleny.

Testovací místo bylo odstraněno. Seznam míst je prázdný.

## Praktické ověření 3B.4

Učení je dokončené. Grafika sekce v záložce Záloha prošla na notebooku i na Honor 70. Stažení, ochrana novějších záznamů, vyprázdnění a nový sběr od nuly prošly. Závěrečný stav je Místa 0 a Učení 0.

## Praktické ověření 3C

Vyhodnocování provozu a veřejné zobrazení skutečných dat prošly na notebooku i na Honor 70, včetně čtyř časových pohledů a zachování pohledu a hledaného výrazu.

Zachování pozice při návratu z Mapy.com a zobrazení špendlíku pouze u místa s platným odkazem jsou ověřené v etapě 4C.

## Praktické ověření 3D

Záchranné zálohy v záložce Záloha prošly na notebooku i na Honor 70. Grafika a ergonomie byly na obou schváleny. Vytvoření prázdné i naplněné zálohy, řazení, stažení, obnova z online zálohy i ze souboru, bezpečnostní zálohy a zachování Učení prošly. Všechny čtyři zálohy byly odstraněny na Honor 70.

Závěrečný stav je Místa 0, Záchranné zálohy 0 a Učení 0.

## Praktické ověření 4A

Interní lokalita v části Místo prošla na notebooku i na Honor 70. Grafika byla na obou schválena. Uložení, načtení, úprava na Honor 70, shoda dat, vyhledávání podle lokality i bez diakritiky, skrytí na veřejné stránce, nezměněné veřejné řazení, záloha, obnova, úplné záznamy Učení a kontrola staženého JSON prošly.

Při prvním hledání výrazu stankov se místo nenašlo. Po Ctrl + F5 se stejné hledání zopakovalo a místo se našlo. Přesná příčina nebyla prokázána. Kód se kvůli tomu neměnil.

Závěrečný stav je Místa 0, Záchranné zálohy 0 a Učení 0.

## Praktické ověření 4B

Výběr prošel na notebooku i na Honor 70. Grafika byla na obou schválena a obsluha na mobilu byla pohodlná. Zařazování, odebírání, změna redakčního pořadí, okamžité ukládání, shoda zařízení, stejné pořadí ve čtyřech pohledech, nepřítomnost duplicit, zachování viditelnosti a návrat do abecedy prošly. Učení mělo 11 záznamů a po kontrole bylo vyprázdněno.

Závěrečný stav je Místa 0, Záchranné zálohy 0 a Učení 0.

## Praktické ověření 4C

Špendlík Mapy.com prošel na notebooku i na Honor 70. Zobrazuje se jen u místa s odkazem a schválená grafika zůstala. Otevření konkrétního místa, ručně zvolený geografický bod, všechny čtyři pohledy, gesta, návrat do původního pohledu a přesná pozice scrollu prošly. Vlastní mechanismus ukládání pozice scrollu není potřeba.

Redakčně se preferuje odkaz na ručně zvolený bod vhodný pro příjezd cyklisty, například stojan na kola nebo vstup do občerstvení. Není to technické omezení administrace. Otevření z nainstalované BRÁNY se ověří při závěrečné integraci PWA.

Závěrečný stav je Místa 0, Záchranné zálohy 0 a Učení 0.

## Praktické ověření 4D.1

Seznam Místa prošel na notebooku i na Honor 70. Šířka je nejvýš 600 px, seznam je vlevo a na mobilu využívá dostupnou šířku. Skrytý řádek má opacitu 45 % a dotyková plocha zůstává.

Čtyři stavy plovoucího předělu jsou ověřené. Testovací místa Alfa, Beta a Žába zůstávají pro další testy.

## Praktické ověření 4D.2

Společné údaje prošly na notebooku i na Honor 70. Provizorní počet srdcí a ukázkový text prolnutí jsou pryč. Bez dostupného údaje se počet neukáže a řádek prolnutí se nevykreslí. Schválená grafika zůstala. Izolace testovacího prostředí zůstala.

Živý počet srdcí a skutečný text prolnutí se ověří při závěrečné integraci s kulturní BRÁNOU. Testovací místa Alfa, Beta a Žába zůstávají pro další testy.

## Praktické ověření 4E.1

Pata a Aktualizováno prošly na notebooku i na Honor 70, ve dne i v noci a ve všech čtyřech pohledech. Grafika paty je schválená a velikost i výraznost obálky zůstávají. Pata je součástí scrollovaného obsahu. Hlavička i pata mají stejné Aktualizováno. Provizorní čas 9:40 je pryč.

Automatické testy přechodů v 6:00, 15:30 a o půlnoci prošly. Skutečné časové přechody během dne zatím nebyly prakticky ověřeny. Testovací místa Alfa, Beta a Žába zůstávají pro další testy.

## Praktické ověření 4E.2

Vzkaz BRÁNĚ prošel na Honor 70. Obálka v hlavičce i celá redakční výzva v patě otevírají stávající formulář, a to ve všech čtyřech pohledech. Návrat systémovým Zpět vede do původního pohledu. Původní grafika formuláře je schválená a beze změny. Společná schránka BRÁNY zůstává. Samostatná schránka ani notifikace pro NA KOLE se nezavádějí.

Praktický test křížku na mobilu nebylo možné dokončit kvůli překrývajícímu ovládacímu prvku testovacího prostředí. Křížek, skutečné odeslání, doručení do stávající schránky, stávající notifikace a návrat po úspěšném odeslání se ověří při závěrečné integraci. Testovací místa Alfa, Beta a Žába zůstávají pro další testy.

## Zásady

Maximální prostorová úspornost. Mobil a notebook jsou rovnocenné. Související prvky patří k sobě. Redaktor má mít minimum kliknutí a posouvání. Složitost nese systém, nikoliv redaktor.

Vizuální velikost prvku a jeho dotyková plocha jsou dvě věci. Malá ikona může mít velkou dotykovou plochu. Dotykové plochy se nepřekrývají.

## Písmo

Pozadí administrace je krémové `#FAF8F5`. Text je `#2F2F2F`, jemnější text `#6B6B6B`, nejjemnější `#9A9A9A`.

- Nadpis administrace: 16 px, váha 500, barva `#6B6B6B`. Text je „administrace brány · na kole“.
- Nadpis stránky, například Místa: 18 px, váha 500.
- Navigace: 14 px. Aktivní položka má váhu 500 a barvu `#2F2F2F`. Neaktivní má váhu 300 a barvu `#6B6B6B`.
- Nadpisy sbalovacích částí: 14 px, váha 600. Velikost se nezvětšuje, zvýraznění je jen váhou.
- Popisky polí: 14 px, váha 400, řádkování 1,25.
- Text ve vstupních polích a poznámkách: 16 px, řádkování 1,25.
- Tlačítka: 14 px, barva `#6B6B6B`.
- Kompaktní ovládací prvky Výběru: písmo 12 px, viditelný rámeček 25 px, vnitřní odsazení 4 px, dotyková plocha 44 px, mezera mezi tlačítky 8 px. Na úzkém displeji se přirozeně zalamují. Tento styl platí jen pro ně. Ostatní tlačítka administrace zůstávají u společného tlačítka.
- Řádky seznamu a názvy zdrojů: 14 px.

## Společné styly

| Třída | Účel | Míra |
| --- | --- | --- |
| `nk-pole` | jednořádkové pole | výška 36 px, nejvýš 600 px, vlevo, na mobilu celá šířka |
| `nk-poznamka` | víceřádková poznámka | výchozí výška 52 px, lze zvětšit tažením, nejvýš 600 px |
| `nk-pole-obal` | popisek a pole | mezera 4 px |
| `nk-skupina` | související prvky | svislá mezera 8 px |
| `nk-akce` | řada tlačítek | mezera 8 px, zalamuje se |
| `nk-nadpis-radek` | nadpis a přilehlé tlačítko | mezera 12 px |
| `nk-tlacitko` | tlačítko | dotyková výška 44 px, vodorovné odsazení 12 px |
| `nk-tlacitko-vyber` | kompaktní akce Výběru | písmo 12 px, rámeček 25 px, odsazení 4 px, dotyk 44 px, mezera 8 px |
| `nk-cast` | řádek sbalovací části | výška 44 px, nadpis a šipka 4 px od sebe |
| `nk-ikonka` | ikona odkazu a tužka | plocha 44 × 44 px, kresba 16 px |
| `nk-zdroj-radek` | řádek zdroje | název a ikony vlevo u sebe |
| `nk-volby` | řada voleb | mezera 8 px, zalamuje se |
| `nk-volba` | jedna volba včetně textu | výška 44 px, vnitřní mezera 6 px |
| `nk-bod` | barevný bod náročnosti | 8 × 8 px |
| `nk-misto-skryte` | skrytý řádek seznamu Místa | opacita 45 %, dotyková plocha zůstává |

Pole mají průhledné pozadí a jemný rámeček. Při zaměření se rámeček zesílí do `#6B6B6B`. Tlačítko má průhledné pozadí, jemný rámeček a zaoblení 2 px. Vypnuté tlačítko je zeslabené.

## Navigace

Dvě úrovně, bez hamburgeru. Položky se zalamují. Každá má dotykovou výšku 44 px a vodorovnou mezeru 12 px.

Hlavní úroveň: Správa, Analytika.

Pod Správou, v tomto pořadí: Pozornost, Místa, Výběr, Upozornění, Záloha, Facebook.

Než bude hotová Pozornost, vstupní stránka vede do Míst. Nedokončené záložky říkají, že se připravují, a neukazují vymyšlené provozní údaje.

Hlavička je přilepená, má vodorovné odsazení 16 px a svislé 8 px. Obsah pod ní má vodorovné odsazení 16 px.

## Seznamy

Seznam je hustý, ne karty. Tlačítko Přidat místo stojí hned za nadpisem a počtem míst, mezera je 12 px, na notebooku i na mobilu.

Seznam míst je široký nejvýš 600 px a zarovnaný vlevo. Na mobilu využívá dostupnou šířku.

Řádek místa je celý klikací a vysoký nejméně 44 px. Vlevo je bod náročnosti 8 px, potom název a případný místopis v jednom řádku. Vpravo je nenápadná šipka. Hvězdička je jen u místa zařazeného do Výběru. Text „mimo Výběr“ se nezobrazuje. Skryté místo má označení „Skryté“ a celý obsah řádku má opacitu 45 %. Dotyková plocha zůstává. Viditelný řádek se nezeslabuje. Otevírací doba se nevymýšlí.

Náročnost správy:

- 1, spolehlivý zdroj, zelená `#3F7D4E`
- 2, nepravidelný zdroj, jantarová `#C4922A`
- 3, vlastní zjišťování, terakotová `#CF9168`

Volba náročnosti je jeden celek: barevný bod, číslo a slovní označení. Celý celek je klikací. Volby jsou 8 px od sebe a na úzkém displeji se zalomí. Písmo ani body se nezmenšují.

## Sbalovací části

Části jsou Místo, Provoz, Zdroje a kontrola a Veřejné zobrazení. Nadpis má váhu 600 a šipka je hned za ním. Klikací je celý řádek. Části jsou nezávislé a může jich být otevřených víc najednou.

U nového místa je otevřená část Místo. U existujícího místa jsou části zavřené, aby šla otevřít kterákoli bez procházení ostatních.

Údaje formuláře žijí mimo sbalení. Zavření části je nesmaže. Po opětovném otevření jsou na místě.

Část Provoz obsahuje běžný týden, jeho platnost, sezony a mimořádné výjimky. Platnost stojí pod běžným týdnem a nad sezonami. Veřejné zobrazení ukazuje stejné čtyři časové pohledy jako seznam míst.

## Zdroje

Uložený zdroj je jeden řádek: název, hned za ním ikona externího odkazu a tužka. Ikony nejsou na pravém okraji. Dlouhá adresa se v řádku neukazuje. Dlouhý název se zkrátí, aby ikony zůstaly na displeji.

Název i ikona otevřou skutečný https odkaz v nové záložce. Tužka rozbalí editaci toho zdroje, včetně poznámky. Poznámka nezvětšuje zavřený řádek. Přidat zdroj otevře nový formulář. Zdroj lze odebrat. Otevření odkazu v nové záložce nerozbije rozpracovanou editaci.

Náročnost správy, poslední ověření, termín příští kontroly, pravidelnost kontroly a interní poznámka jsou v části Zdroje a kontrola. Obě data kontroly jsou nepovinná. Pravidelnost je 7, 14, 30 nebo 90 dní, nebo individuální termín. Termín se zadává ručně a volba intervalu ho neposouvá.

## Mobil

Stránka se neposouvá do stran. Pole jsou široká jako obsah a nejvýš 600 px. Řádky, tlačítka a navigace se zalamují. Kořen administrace vodorovný posun ořízne.

## Chybová hlášení

Toto pravidlo platí pro další práci. V etapě 3A.1 se stávající hlášení neměnila.

Hlášení je určené redaktorovi, ne programátorovi. Používá se běžná srozumitelná čeština a konkrétní návod k nápravě. Technické výrazy, například „null“, do hlášení nepatří.

Příklad: „Zadejte platný odkaz Mapy.com nebo ponechte pole prázdné.“

Neúspěšné uložení je společné pro celou administraci NA KOLE. Hlášení je červené `#B91C1C`, stejně jako chyba v kulturní administraci záloh, a má 14 px. Úspěch, například „Uloženo.“, červený není.

Obrazovka se posune k hlášení. Rozpracované údaje zůstanou. Část, do které chyba patří, se otevře a u zdroje se rozbalí vadný zdroj.

## Zadávání času a data

Tato pravidla platí pro další části administrace.

Čas a datum se zadávají přímo čísly. Systémový ciferník ani systémový kalendář se nepoužívají. Čas `1400`, `14:00` a `14.00` znamená 14:00. `900` znamená 09:00. `140` znamená 01:40. Datum `25072027` a `25.7.2027` znamená 25.07.2027. `250727` a `25.7.27` znamená 25.07.2027. Dvojciferný rok znamená roky 2000–2099. Chybějící rok se nedoplňuje.

Při vstupu do vyplněného pole se označí celá původní hodnota. Nový zápis ji nahradí. Samotné klepnutí hodnotu nesmaže. Další klepnutí do už otevřeného pole nechá upravit jednotlivou číslici.

Zápis se sjednotí při opuštění pole i při uložení. Uložený čas má tvar HH:MM a uložené datum tvar RRRR-MM-DD. Sbalený souhrn ukazuje datum s mezerami, například 1. 6. 2026. Prázdný konec období znamená jeden den u sezon a výjimek. U omezené platnosti běžného týdne jsou začátek i konec povinné a prázdný konec se jako jeden den neuloží.

Neplatný rozepsaný údaj zůstane v poli. Neúspěšné uložení má červené hlášení podle pravidla výše.

Běžný týden, jeho platnost, sezony, výjimky, kontroly i další části administrace používají stejná společná pole času a data. Nové zadávání se nezavádí.

## Hranice etalonu

Etalon popisuje schválenou administraci. Nemění datový model, ukládání, zálohování, přihlášení, pojistku úložiště, OIDC, veřejnou část NA KOLE, kulturní BRÁNU, Třeboň po celý rok, PWA, analytiku ani nastavení Vercelu.
