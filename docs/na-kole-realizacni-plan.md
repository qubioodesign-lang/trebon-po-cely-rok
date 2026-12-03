# NA KOLE — realizační plán

Větev `na-kole-etapa-1`. Plán nemění produkci ani `main`.

## Pořadí

- 3B.2 sezony a mimořádné výjimky v části Provoz. Dokončeno.
- 3B.3 platnost běžné doby a kontroly. Dokončeno.
- 3B.4 Učení. Dokončeno.
- 3C vyhodnocování provozu a veřejné zobrazení skutečných dat. Dokončeno.
- 3D administrace záchranných záloh. Dokončeno.
- 4A interní lokalita. Dokončeno.
- 4B Výběr. Dokončeno.
- 4C Mapy.com. Dokončeno.
- 4D.1 Plovoucí předěl. Dokončeno.
- 4D.2 Společné údaje. Dokončeno.
- 4E.1 Pata a Aktualizováno. Dokončeno.
- 4E.2 Vzkaz BRÁNĚ. Dokončeno.
- Kontrolní milník po etapě 4. Uzavřeno. Připraveno pro zadávání skutečných dat.

## 3B.2 Sezony a výjimky

Dokončeno. V části Provoz je běžný týden, sezony a mimořádné výjimky, včetně číselného zadávání času a data. Praktická zkouška na notebooku a Honor 70 prošla. Testovací místo bylo odstraněno a seznam míst je prázdný.

## 3B.3 Platnost a kontroly

Dokončeno. V části Provoz je pod běžným týdnem a nad sezonami platnost běžného týdne. Nové místo začíná jako neomezené. U volby Od–do jsou povinná obě data. Prázdný konec se neukládá jako jeden den. Sezony a výjimky prázdný konec dál berou jako jeden den.

V části Zdroje a kontrola jsou nepovinná data posledního ověření a příštího termínu a pravidelnost 7, 14, 30 nebo 90 dní, nebo individuální termín. Termíny se zadávají ručně. Volba intervalu ani uložení datum neposouvá. Platnost a kontrolní údaje jsou nezávislé. Ostatní údaje místa zůstávají.

Praktická zkouška na notebooku a Honor 70 prošla. Grafika a ergonomie byly na obou schváleny. Ověřilo se:

- uložení omezené platnosti
- nezávislost platnosti a kontrolních údajů v obou směrech
- změny termínu a pravidelnosti kontroly
- návrat na neomezenou platnost
- odmítnutí prázdného konce platnosti
- odmítnutí neexistujícího data
- odmítnutí konce před začátkem
- zkrácené šestimístné zadávání data
- odstranění nepovinného data kontroly
- zachování ostatních údajů
- červená chybová hlášení

Testovací místo bylo odstraněno a seznam míst je prázdný.

## 3B.4 Učení

Samostatná historie místa. Není to kulturní Učení, živý dokument míst ani záchranná záloha.

Po potvrzeném uložení nebo odstranění místa se automaticky přidá jeden záznam. Nese datum a čas zápisu a kopii místa tak, jak bylo uloženo, včetně známé platnosti, sezon a výjimek. Datum se nevymýšlí. Historické záznamy se nepřepisují. Stejné uložení beze změny údajů nový záznam nepřidá. Odstranění místa záznam přidá a starší záznamy nechá být.

Redaktor kvůli historii nic nevyplňuje. Když se historii nepodaří zapsat, redaktor to uvidí a úspěšné uložení místa se neruší.

Stažení je jeden JSON v záložce Záloha. Na stránce je počet záznamů, období zápisů a velikost. Výpis historie tam není. Napojení na AI API tam není.

Online historie slouží pouze ke sběru. Dlouhodobý archiv uchovává autor mimo online úložiště. Stažený soubor se jmenuje `na-kole-uceni-RRRR-MM-DD-HH-MM-SS.json` podle data a času stažení. Stažení historii nemění. Vyprázdnění je samostatné, vyžaduje potvrzení a projde jen pro přesně staženou verzi. Když se historie od stažení změní, vyprázdnění se odmítne a soubor zůstane. Výsledkem je platný prázdný archiv, ne smazaný soubor.

Dokončeno. Automatické testy prošly. Autor potvrdil praktickou zkoušku na notebooku a na Honor 70. Ověřilo se:

- grafika na notebooku a Honor 70
- správný název staženého JSON
- úplnost osmi historických záznamů
- úplný stav odstraněného místa
- zachování historie při stažení
- deaktivace vyprázdnění po obnovení stránky
- ochrana novějších záznamů
- odmítnutí zastaralého požadavku
- bezpečné vyprázdnění historie
- zachování živého dokumentu míst
- nový sběr historie od nuly
- závěrečný úklid

Konečný stav je Místa 0 a Učení 0.

Vlastní strukturovaná historie je dlouhodobým podkladem pro budoucí analýzu a případné spojení s AI a veřejně dostupnými informacemi. Napojení na AI API tam není.

## 3C Vyhodnocování provozu

Dokončeno. Administrace i veřejné NA KOLE používají jeden vyhodnocovací mechanismus. Pořadí je platná výjimka, platná sezona, platný běžný provoz a jinak Nezjištěno. Veřejná stránka bere skutečná místa z veřejného výřezu. Skrytá místa se nezobrazují. Při chybě načtení se nevracejí ukázková místa.

Praktická zkouška prošla. Ověřilo se:

- čtyři veřejné časové pohledy
- chronologie a slučování sousedních dnů
- provoz přes půlnoc
- přednost výjimky před sezonou
- přednost sezony před běžným provozem
- automatický návrat po skončení výjimky a sezony
- vypršení platnosti na Nezjištěno
- skrytí a obnovení místa
- počet Dnes otevřeno
- odstranění místa
- ergonomie na Honor 70
- zachování časového pohledu a hledaného výrazu

Zachování pozice při návratu z Mapy.com a zobrazení špendlíku pouze u místa s platným odkazem jsou ověřené v etapě 4C.

## 3D Administrace záchranných záloh

Dokončeno. V záložce Záloha, nad Učením, je sekce Záchranné zálohy. Záloha vzniká ručně. Seznam jde od nejnovější. U platné zálohy je datum a čas v Europe/Prague, počet míst, velikost a akce Stáhnout, Obnovit a Odstranit. Obnova z online zálohy i z místního souboru používá stejný postup, vyžaduje potvrzení a před přepisem uloží bezpečnostní zálohu současného stavu. Místní soubor se mezi online zálohy neukládá. Obnova historii Učení nemění. Automatické zálohování a automatické mazání záloh tam není.

Autor potvrdil praktickou zkoušku na notebooku a na Honor 70. Ověřilo se:

- vytvoření prázdné i naplněné zálohy
- správné řazení záloh
- stažení a kontrola obsahu JSON
- potvrzovací dialogy obnovy
- obnova z online zálohy
- obnova z místního souboru
- automatické bezpečnostní zálohy před oběma obnovami
- zachování historie Učení
- shoda dat notebooku a Honor 70
- schválená grafika a ergonomie
- odstranění všech čtyř záloh prostřednictvím Honor 70
- závěrečný úklid

Konečný stav je Místa 0, Záchranné zálohy 0 a Učení 0.

## 3E Facebook

Záložka Facebook používá stejnou obsluhu jako kulturní BRÁNA. Správce vybere PNG nebo JPEG do 8 MB. Systém složí kartu 1200×630 na podkladu #FAF8F5 a odkaz vrátí až po veřejném ověření souboru. Odkaz je https://www.trebonpocelyrok.cz/na-kole?fbk={id} a otevírá NA KOLE – DNES. Parametr fbk obsah stránky nemění a do analytiky se nezapisuje.

Praktické ověření zápisu, veřejné dostupnosti obrázku a celého facebookového mechanismu je povinnou součástí závěrečné integrace před veřejným spuštěním.

## 4A Interní lokalita

Dokončeno. V části Místo je nepovinné pole Interní lokalita pod Názvem a nad Místopisem. Údaj se ukládá s místem, zůstává v záloze i v Učení a ve veřejném výřezu není. Veřejné řazení se nemění. Vyhledávání v administraci Místa porovnává název, interní lokalitu i místopis stejnou cestou, včetně zápisu bez diakritiky.

Autor potvrdil praktickou zkoušku na notebooku a na Honor 70. Ověřilo se:

- grafika na notebooku a Honor 70
- uložení a načtení interní lokality
- úprava na Honor 70
- shoda dat mezi zařízeními
- vyhledávání podle interní lokality
- vyhledávání bez diakritiky
- nezměněné veřejné řazení
- interní lokalita veřejně skrytá
- zachování údaje v záloze a obnově
- úplné záznamy v Učení
- kontrola staženého JSON

Při prvním hledání výrazu stankov se místo nenašlo. Po Ctrl + F5 se stejné hledání zopakovalo a místo se našlo. Přesná příčina nebyla prokázána. Kód se kvůli tomu neměnil.

Konečný stav je Místa 0, Záchranné zálohy 0 a Učení 0.

## 4B Výběr

Dokončeno. Záložka Výběr má část Výběr a část Ostatní místa. Ve Výběru je počet zařazených míst, redakční pořadí, posun nahoru a dolů a odebrání. Ostatní místa jsou seřazená podle názvu a nové místo se zařadí na konec. Každá změna se uloží hned. Zařazení nemění viditelnost místa. Veřejné pohledy Dnes, Zítra, Víkend a Týden mají stejné pořadí. Každé místo je veřejně jednou. Odebrané místo se vrací do abecedy.

Autor potvrdil praktickou zkoušku na notebooku a na Honor 70. Ověřilo se:

- schválená grafika na notebooku a Honor 70
- pohodlná obsluha na mobilu
- zařazování a odebírání míst
- změna redakčního pořadí
- okamžité ukládání
- shoda mezi zařízeními
- stejné pořadí ve všech čtyřech pohledech
- žádné duplicity
- zachování viditelnosti míst
- správný návrat do abecedy
- kontrola 11 záznamů Učení

Konečný stav je Místa 0, Záchranné zálohy 0 a Učení 0.

## 4C Mapy.com

Dokončeno. Veřejný špendlík se zobrazí jen u místa s uloženým odkazem Mapy.com a otevře původní adresu mimo BRÁNU. Místo bez odkazu špendlík nemá. Schválená grafika zůstala. Gesta mezi čtyřmi pohledy zůstala. Vlastní mechanismus ukládání pozice scrollu není potřeba.

Autor potvrdil praktickou zkoušku na notebooku a na Honor 70. Ověřilo se:

- špendlík pouze u míst s odkazem
- zachování schválené grafiky
- otevření konkrétního místa v Mapy.com
- funkčnost ve všech čtyřech pohledech
- zachování funkčnosti gest
- návrat do původního pohledu
- zachování přesné pozice scrollu
- funkčnost odkazu na ručně zvolený geografický bod

Redakční pravidlo: preferujeme odkaz Mapy.com na ručně zvolený geografický bod vhodný pro příjezd cyklisty, například stojan na kola nebo vstup do občerstvení, namísto katalogového detailu podniku. Využije se místní znalost redaktora. Stejné řešení platí i pro zastávky, které nejsou evidované v Mapy.com. V automaticky otevřeném detailu se neukáže konkurenční otevírací doba. Jde o redakční pravidlo, nikoliv o technické omezení administrace.

Při závěrečné integraci PWA se ještě prakticky ověří otevření Mapy.com a návrat z nainstalované BRÁNY.

Konečný stav je Místa 0, Záchranné zálohy 0 a Učení 0.

## 4D.1 Plovoucí předěl

Dokončeno. Plovoucí předěl se řídí počtem veřejně viditelných míst a ve všech čtyřech pohledech se chová stejně. Skryté místo se nepočítá.

Praktická zkouška ověřila čtyři stavy:

- část veřejných míst ve Výběru ukáže Výběr, Nakouknout do Třeboně, Dále A–Z a ostatní místa
- žádné veřejné místo ve Výběru ukáže pouze abecední seznam, bez předělu
- všechna veřejná místa ve Výběru ukážou pouze Výběr, bez předělu
- žádné veřejné místo nechá úvodní část bez seznamu a bez předělu

Grafika seznamu Místa je schválená na notebooku a na Honor 70 a je zapsaná v etalonu. Testovací místa Alfa, Beta a Žába zůstávají pro další testy.

## 4D.2 Společné údaje

Dokončeno. Počet srdcí a text prolnutí berou stejné čtení jako kulturní BRÁNA. Provizorní počet a ukázková věta jsou pryč. Když údaj není dostupný, počet se neukáže a řádek prolnutí se nevykreslí. Schválená grafika zůstala. Izolace testovacího prostředí zůstala.

Autor potvrdil praktickou zkoušku na notebooku a na Honor 70. Ověřilo se:

- odstranění provizorního počtu srdcí
- odstranění ukázkového textu prolnutí
- správné zobrazení bez dostupných údajů
- zachování schválené grafiky
- zachování izolace testovacího prostředí

Živý počet srdcí a skutečný text prolnutí se ověří při závěrečné integraci s kulturní BRÁNOU.

Testovací místa Alfa, Beta a Žába zůstávají pro další testy.

## 4E.1 Pata a Aktualizováno

Dokončeno. Pata je na konci scrollovaného obsahu ve všech čtyřech pohledech, ve dne i v noci. Grafika paty je schválená. Velikost a výraznost obálky zůstávají. Provizorní čas 9:40 je pryč. Hlavička i pata ukazují stejné Aktualizováno.

Autor potvrdil praktickou zkoušku na notebooku a na Honor 70. Ověřilo se:

- schválená grafika paty
- denní a noční vzhled
- funkčnost ve všech čtyřech pohledech
- pata jako součást scrollovaného obsahu
- shodné Aktualizováno v hlavičce a patě
- odstranění provizorního času 9:40

Automatické testy časových přechodů v 6:00, 15:30 a o půlnoci prošly. Skutečné časové přechody během dne zatím nebyly prakticky ověřeny.

Testovací místa Alfa, Beta a Žába zůstávají pro další testy.

## 4E.2 Vzkaz BRÁNĚ

Dokončeno. Obálka v hlavičce a celá redakční výzva v patě otevírají stávající Vzkaz BRÁNĚ. Aktualizováno zůstává mimo klikací plochu. Funguje to ve všech čtyřech pohledech. Návrat systémovým Zpět vede do původního pohledu. Původní grafika formuláře je schválená a beze změny. Vzkazy zůstávají ve společné schránce BRÁNY. Samostatná schránka ani notifikace pro NA KOLE se nezavádějí.

Autor potvrdil praktickou zkoušku na Honor 70. Ověřilo se:

- funkční obálka v hlavičce
- funkční redakční výzva v patě
- funkčnost ve všech čtyřech pohledech
- funkční návrat systémovým Zpět
- schválená původní grafika formuláře
- zachování společné schránky BRÁNY

Praktický test křížku na mobilu nebylo možné dokončit kvůli překrývajícímu ovládacímu prvku testovacího prostředí.

Při závěrečné integraci se ještě prakticky ověří křížek, skutečné odeslání vzkazu, doručení do stávající schránky, doručení stávající notifikace a návrat po úspěšném odeslání.

Testovací místa Alfa, Beta a Žába zůstávají pro další testy.

## Kontrolní milník po etapě 4

Uzavřeno. Závěrečná inventura byla pouze ke čtení a nic nezapisovala. Verdikt je připraveno pro zadávání skutečných dat. Referenční značka je `na-kole-pripraveno-pro-redakci`.

Redaktor dokončil úklid prostřednictvím administrace. Prakticky potvrzeno:

- Místa 0
- Záchranné zálohy 0
- Učení 0 záznamů
- prázdná historie 24 B

Od tohoto milníku jsou všechna nově zadávaná redakční data skutečná a nepostradatelná. Patří do Preview větve `na-kole-etapa-1` a soukromého úložiště `brana-na-kole-test`.

Před každou další implementační etapou se vytvoří a stáhne aktuální záchranná záloha a uloží se mimo online úložiště.

### Bezpečnost dalšího vývoje

- Zápis míst jde jen stávajícím příkazem nad `na-kole/dokument.json`.
- Verze dokumentu zůstává 1, dokud čtení bezpečně přijme dosavadní soubor. Nové pole nesmí udělat uložená místa neplatnými.
- Pozornost smí z míst jen číst. Upozornění a Analytika dostanou vlastní soubory a do dokumentu míst se nezapíší.
- Obnova starší zálohy se nepoužije jako způsob vývoje. Před obnovou, vyprázdněním nebo změnou úložiště se stáhne čerstvá záchranná záloha mimo online úložiště.
- Vyprázdnění Učení projde jen pro přesně staženou verzi, která je archivovaná mimo úložiště.
- Skutečná místa se neodstraňují hromadným přepsáním dokumentu.

### Budoucí přenos do produkce

Přenos je proveditelný a v kódu zatím není. Nasazení této větve do produkce data samo nepřenese. Produkční běh testovací úložiště nečte a dokument NA KOLE nezapíše.

Přenést se mají tři samostatné soukromé celky, beze změny identifikátorů:

- `na-kole/dokument.json` se všemi místy, provozem, zdroji, kontrolami, interními lokalitami, viditelností a Výběrem
- `na-kole/historie.json`
- soubory v `na-kole/zalohy/`

Identifikátor místa vznikne z názvu při založení, úprava ho nemění a druhé místo se stejným identifikátorem se nezaloží. Facebookové karty jsou jiný celek a k místům nepatří.

Před prohlášením přenosu za hotový se ověří stejný počet míst, stejné identifikátory, stejný dokument, stejný počet a pořadí záznamů Učení včetně času a identifikátoru místa, stejné identifikátory záloh a u každé zálohy shodný vložený dokument. Veřejné čtyři pohledy v produkci se porovnají s Preview. Do té doby se testovací úložiště nemaže. Přenos se tímto milníkem neprovádí.

### Odložené úkoly dalších etap

- Pozornost
- Upozornění
- Analytika
- praktické ověření zápisu, veřejné dostupnosti obrázku a celého facebookového mechanismu
- přenos skutečných dat do produkčního úložiště

### Odložené praktické testy závěrečné integrace

- skutečné časové přechody Aktualizováno v 6:00, 15:30 a o půlnoci
- živý počet srdcí a skutečný text prolnutí
- praktický test křížku vzkazu na mobilu
- skutečné odeslání vzkazu
- doručení do stávající schránky
- doručení stávající notifikace
- návrat po úspěšném odeslání
- otevření Mapy.com a návrat z nainstalované BRÁNY

Etapa 5 se nezahajuje.
