# NA KOLE — vývojové prostředí

Referenční bod etapy, ve které se ověřilo oddělení testovacího úložiště od produkce. Platí pro další vývoj na větvi `na-kole-etapa-1`. Značka tohoto bodu je `na-kole-prostredi-overeno`. Větev není součástí `main` ani produkce.

## Co je ověřené

- Vývoj jede na větvi `na-kole-etapa-1` a jejím náhledu.
- Testovací úložiště je soukromé `brana-na-kole-test`.
- K náhledu této větve je připojené přes OIDC. Statický zápisový token se nepoužívá.
- Pojistka platí jen na této větvi v náhledu. Čtení i zápis Blobu jdou jen do testovacího úložiště. Cizí token se zahodí. Když OIDC chybí, volání se zastaví dřív, než se úložiště kontaktuje.
- Mimo tuto větev pojistka nic nemění. Produkce a ostatní náhledy fungují jako dřív. Ostatní náhledové větve tato pojistka nechrání.
- Přihlášení správce používá stejný mechanismus jako zbytek administrace. Heslo a tajemství relace pro tento náhled jsou samostatné a nejsou kopií produkce.
- Zkušební zápis do testovacího úložiště prošel: soubor se zapsal, přečetl, smazal a úložiště zůstalo prázdné. Samotná adresa, která zápis spouštěla, je odstraněná. Čtecí kontrola pro přihlášeného správce zůstává.
- Produkční nasazení se touto etapou nezměnilo.

## Pravidla

- Do produkčních úložišť se z této větve nezapisuje.
- Produkční přístupy se nekopírují a nemění.
- Větev se neslučuje do `main`, dokud to není samostatně schválené.
- Zákaz otevírání veřejných stránek náhledu platil během ověřování bezpečnosti úložiště. Některé veřejné stránky při návštěvě zapisují údaje a tehdy ještě nebylo jisté, kam zápis míří.
- Veřejnou část NA KOLE budeme v dalším vývoji potřebovat bezpečně testovat. To už není součást tohoto ověření. Než se veřejné stránky náhledu začnou běžně otevírat, ověří se, že jejich zápisy zůstávají v testovacím úložišti.

V dokumentu nejsou hesla, tokeny ani adresy souborů z úložiště.
