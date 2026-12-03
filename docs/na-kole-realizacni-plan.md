# NA KOLE — realizační plán

Větev `na-kole-etapa-1`. Plán nemění produkci ani `main`.

## Pořadí

- 3B.2 sezony a mimořádné výjimky v části Provoz. Dokončeno.
- 3B.3 platnost běžné doby a kontroly. Dokončeno.
- 3B.4 Učení. Technicky dokončeno. Praktické provozní ověření se odkládá na zadávání skutečných míst.
- 3C veřejné vyhodnocení čtyř časových pohledů. Zatím se nedělá.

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

Stažení je jeden JSON v záložce Záloha. Na stránce je počet záznamů, období zápisů a velikost. Výpis historie tam není. Vyprázdnění archivu tam není. Napojení na AI API tam není.

Technicky dokončeno. Automatické testy prošly. Grafika sekce Učení byla schválena na notebooku. Výchozí stav archivu je 0 záznamů a 0 B.

Praktické provozní ověření se na rozhodnutí autora odkládá na zadávání skutečných míst. Testovací místo se nezakládá. Ověření odstranění místa a zachování jeho historie zůstává otevřené.

## Zadávání skutečných míst

Až se budou zadávat skutečná místa, u Učení se ověří:

- první historický záznam
- uložení beze změny
- záznam skutečné úpravy
- úplnost staženého JSON
- obsluha na Honor 70

Ověření odstranění místa a zachování jeho historie zůstává otevřené i při tom zadávání.
