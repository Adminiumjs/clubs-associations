import type { Draft } from "../drafts.ts";

/** Stands on top of every Czech draft, and goes when somebody has checked it. */
const SAMPLE = "VZOR, má ho zkontrolovat právník. Až se to stane, tento řádek smažte.";

const NOTICE = `
${SAMPLE}

{club_name}
{street}
{zip} {town}

Telefon: {phone}
E-mail: {email}

## Kdo za spolek jedná
[Členové výboru, kteří smějí za spolek společně podepisovat, s celým jménem a funkcí.]

## Rejstřík
Zapsáno v rejstříku, který vede [soud, který vede rejstřík], číslo [číslo, v Česku spisová značka a IČO].
[Spolek, který v žádném rejstříku není, řádek nad tímto smaže a místo něj napíše, že je spolkem bez zápisu v rejstříku.]

## Daňová čísla
[DIČ, pokud ho spolek má.]
[Jen v Německu: hospodářské identifikační číslo (Wirtschafts-Identifikationsnummer), pokud ho spolek má.]
[Spolek, který nemá ani jedno, tuto část smaže. Jen v Německu: samotné daňové číslo (Steuernummer) sem nepatří.]

## Kdo odpovídá za texty
[Jméno a poštovní adresa jednoho člověka, pokud jsou na stránce i novinky nebo zprávy.]
[Kde to žádá zákon, jako ve Francii: kdo stránku hostuje, s adresou a telefonním číslem, a kdo odpovídá za její zveřejnění.]

## Spory se spotřebiteli
[Zda se spolek účastní řešení sporů u orgánu pro spotřebitele, a u kterého.]
`;

const PRIVACY = `
${SAMPLE}

## Kdo odpovídá za údaje
{club_name}, {street}, {zip} {town}. Telefon {phone}, e-mail {email}.
[Pověřenec pro ochranu osobních údajů, pokud ho spolek musí mít: jméno a kontakt.]

[Pro výbor: tento text jmenuje všechno, co aplikace umí uchovávat. Smažte, co patří k části, kterou má spolek vypnutou: Trénink, Brigády a hodiny, Členská schůze, Dary a potvrzení, Peněžní deník.]

## Když se chcete stát členem
- Co vyplníte za sebe a za ostatní, které přihlašujete: jména, data narození, adresu, e-mailovou adresu, telefon, požadované oddíly, kdo platí, a účet, pokud povolíte inkaso.
- Co jsme rozhodli a kdy.

## Co uchováváme o členech
- Jméno, datum narození, adresu, e-mailovou adresu, telefon a jazyk, kvůli členství.
- Vaše číslo, druh členství, první den a vaše oddíly a skupiny.
- Vaše pohlaví, jen pokud nám ho řeknete. Je to dobrovolné a slouží to pro roční čísla našeho svazu.
- Kdo patří do vaší domácnosti a kdo za koho platí.
- U dítěte: kdo jsou jeho rodiče a že jsme to ověřili.
- Účet, ze kterého chodí příspěvky, komu patří, a kdy a jak jste inkaso povolili.
- U nižšího příspěvku: jaký druh dokladu jsme viděli, kdo ho viděl a do kdy platí. Samotný doklad si nenecháváme.
- Cenu stanovenou jen pro vás, s důvodem.
- Krátkou poznámku kanceláře. [Napište, k čemu ji spolek používá, nebo tento řádek smažte.]

Potřebujeme to pro členství (čl. 6 odst. 1 písm. b) GDPR), kromě toho, co je označené jako dobrovolné (čl. 6 odst. 1 písm. a)). [Napište, bez čeho se nikdo nemůže stát členem, například jméno, datum narození a adresa.]

## Co přibude později
- Výzvy k platbě, platby, vrácené peníze, inkasa poslaná bance a inkasa, která se vrátila, protože musíme vést účetnictví (čl. 6 odst. 1 písm. c)).
- Výpisy z naší banky: den, částka a jméno a text, které banka uvádí, i u lidí, kteří nejsou členy (čl. 6 odst. 1 písm. c)).
- Peněžní deník s fotkami dokladů (čl. 6 odst. 1 písm. c)).
- Upomínky a co výbor rozhodl o penězích, které ještě nejsou zaplacené (čl. 6 odst. 1 písm. b)).
- Kdo byl na tréninku, kdo nebyl a kdo řekl, že nemůže přijít. Důvod neuchováváme (čl. 6 odst. 1 písm. f)).
- Křestní jméno hosta na tréninku, který ještě není na žádném seznamu (čl. 6 odst. 1 písm. f)).
- S čím jste se přihlásili pomoct, zda jste přišli, a vaše hodiny [jen pokud je spolek počítá] (čl. 6 odst. 1 písm. b)).
- Ke schůzi: jak jste byli pozváni, zda máte hlas, a pokud ne, proč; kdo hlasuje za vás, zda jste přišli a od kdy do kdy (čl. 6 odst. 1 písm. b)).
- Návrhy, zápis ze schůze a kdo byl zvolen do které funkce. Kdo jak hlasoval, neuchováváme (čl. 6 odst. 1 písm. b)).
- Vaše oznámení o ukončení členství, kdo ho podal, a důvod, pokud ho uvedete. Pokud členství ukončí výbor: jeho důvody (čl. 6 odst. 1 písm. b)).
- Které e-maily a SMS jsme vám poslali, kdy, na jakou adresu nebo číslo, zda došly, a proč, pokud žádné nedostáváte (čl. 6 odst. 1 písm. f)).

## Když něco darujete
- Vaše jméno a adresu, den, částku nebo věc a na co je dar určený.
- Potvrzení o daru, které jsme k němu vystavili, protože to žádá daňové právo (čl. 6 odst. 1 písm. c)).

## Komu zavolat kvůli dítěti
Jen pokud nám to řeknete, pro jednu skupinu: komu zavolat a na jaké číslo, zda dítě chodí domů samo, kdo ho smí vyzvednout a kdo nám to řekl (čl. 6 odst. 1 písm. f)). Lidem, které uvedete, to prosím řekněte. Každé nahlédnutí se zapisuje se jménem toho, kdo se díval.

## Když pro spolek pracujete
- Které úkoly, oddíly a skupiny máte a od kdy do kdy.
- Co jste zapsali, zkontrolovali, potvrdili nebo oznámili a kdy.
- Pokud pracujete s dětmi: kdy byl vydán váš výpis z rejstříku trestů, kdy jsme ho viděli, kdo ho viděl a kdy ho musíme vidět znovu. Neuchováváme výpis ani to, co v něm stojí.
[Právní důvod ke každému bodu: například dohoda s lidmi, kteří pro spolek pracují, nebo právo na ochranu dětí.]

## Fotky
Snímky člena ukazujeme na našem webu, v tisku nebo na sociálních sítích, jen pokud jste řekli ano právě pro toto místo (čl. 6 odst. 1 písm. a)). Každou odpověď uchováváme s jejím dnem. Žádná odpověď znamená ne. Každou odpověď můžete kdykoli změnit na své stránce. Co už je vytištěné, zůstane vytištěné. Řekne-li někdo, kdo mluví za dítě, ne, žádný snímek se neukáže, ať řekl kdokoli jiný cokoli. Ostatní rodiče a kancelář se o tomto ne dozvědí.

## Kdo co vidí
- Vy vidíte svou stránku. Rodiče vidí stránku svého dítěte, dokud mu nebude 18. Kdo platí, vidí výzvy k platbě.
- Kancelář vidí členy, rodiny, přihlášky, ukončení členství, doklady, tréninky, pomocníky a hodiny, schůze, které e-maily jsme poslali a komu zavolat kvůli dítěti. U výzvy k platbě vidí, zda je zaplacená, u účtu nejvýš poslední čtyři číslice.
- Pokladník vidí jména, adresy, rodiny, přihlášky, ukončení členství, doklady, hodiny, výzvy k platbě, platby, dary, výpisy z banky, peněžní deník, které e-maily jsme poslali, a celá čísla účtů.
- Výbor vidí to, co kancelář, ale ne komu zavolat kvůli dítěti. Vidí také výzvy k platbě, platby, dary a peněžní deník, ale žádný výpis z banky a u účtu jen poslední čtyři číslice. Vaše pohlaví, poznámka kanceláře a důvod vyloučení zůstávají v kanceláři. Přihlášku čte celou, protože o ní může rozhodnout. [Pokud vaše stanovy svěřují odvolání proti vyloučení výboru: pak čte i tento důvod.]
- Vedoucí oddílů vidí svůj oddíl: jméno, rok narození, telefonní číslo, které jste dali pro trenéra, odpovědi o fotkách, tréninky, pomocníky a hodiny a komu zavolat kvůli dítěti.
- Trenéři vidí jen své skupiny: jméno, rok narození, telefonní číslo, které jste dali pro trenéra, odpovědi o fotkách, kdo přišel a komu zavolat kvůli dítěti.
- Kdo se stará o ochranu dětí, vidí, kdo trénuje kterou skupinu, a poznámky k výpisům z rejstříku trestů. Výbor a vedoucí oddílů vidí jen, do kdy výpis platí.
- Revizoři vidí peněžní deník a jeho doklady za roky, které kontrolují, a z výpisů z banky jen den a částku.
[Kdo aplikaci nastavuje s rolí „Set-up“, vidí skoro všechno, i čísla účtů. Potom mu roli odeberte, nebo ho tu jmenujte. Napište také, kdo provozuje server.]

## Kdo další dostává údaje
- Banka, aby strhla příspěvky inkasem.
- [Platební služba, například Stripe nebo PayPal], pokud platíte výzvu online.
- [Krajský svaz]: čísla beze jmen, jednou za rok. [Jména hráčů pro registrace, pokud se to spolku týká.]
- [Poskytovatel hostingu], který provozuje počítače, na kterých je tato stránka, na základě smlouvy s námi.
- [Firma, která posílá naše e-maily.]
- [Firma, která posílá naše SMS, jen pokud má spolek v nastavení zapnuté „SMS: trénink zrušen“.]
- [Kdo spolku dělá daně, pokud dostává peněžní deník.]
- [Soud, který vede rejstřík, pokud v něm spolek je: kdo je ve výboru.]
[Napište sem, zda je někdo z nich mimo Evropskou unii a na jakém základě.]

## Jak dlouho
[To jsou lhůty, se kterými aplikace přichází. Většinu může výbor změnit v Adminiu, v části „Soukromí a veřejné stránky“, „Vedení záznamů“. Potom je změňte i tady.]
- Co jste vyplnili v přihlášce: 6 měsíců po našem rozhodnutí.
- Adresa, datum narození, pohlaví, e-mailová adresa, telefon a poznámka kanceláře: 2 roky po vašem odchodu, pokud už nic není nezaplacené a výbor jména prošel.
- Proč členství skončilo, kdo za vás platil, a telefonní číslo pro trenéra: 3 roky po vašem posledním dni. Doklady, ceny stanovené jen pro vás a oznámení o ukončení členství: také 3 roky po něm.
- Co výbor rozhodl o penězích, které ještě nejsou zaplacené: 3 roky po dni, do kterého rozhodnutí platí.
- Výzvy k platbě, upomínky, platby, inkasa s číslem účtu, dary, potvrzení, výpisy z banky a peněžní deník s doklady: 11 let, aby bylo pokryto 10 celých let. [Ověřte, co ve vaší zemi žádá daňové právo.] Potom zmizí jména a částky zůstanou.
- Co nám dovoluje strhávat z vašeho účtu, s číslem účtu: 3 roky po skončení.
- Komu zavolat kvůli dítěti: 1 měsíc poté, co dítě odešlo ze skupiny.
- Kdo přišel na trénink: 1 rok. Křestní jméno hosta: 3 měsíce.
- Kdo se přihlásil pomoct: 1 rok. Hodiny: 3 roky.
- Kdo byl pozván na schůzi a kdo přišel, a návrhy: 3 roky po schůzi.
- Poznámky k výpisům z rejstříku trestů: 3 měsíce po posledním dni s dětmi nebo po dni, kdy výpis vypršel.
- Odpovědi o fotkách: 3 roky poté, co jste je vzali zpět nebo po vašem odchodu.
- Kdo je čí rodič a kdo patří do domácnosti: 1 rok poté, co to skončilo.
- Které e-maily a SMS jsme poslali: 14 měsíců.
- Co zůstává: vaše jméno, rok narození a číslo, kdy jste byli členem a ve kterých oddílech a skupinách, zápisy ze schůzí a kdo měl kterou funkci. Můžete proti tomu vznést námitku. [Rozhodněte, zda spolek všechno z toho potřebuje.]

## Co si pamatuje váš prohlížeč
- Jazyk, který jste zvolili, dokud prohlížeč nevymažete.
- Dokud je stránka otevřená na kartě: že jste přihlášeni, odkaz, přes který jste přišli, a co jste napsali do přihlášky, ale ne číslo účtu.
- U lidí, kteří pro spolek pracují: cookie, díky které zůstanou přihlášeni, jak si nastavili některé stránky, a co se ještě nepodařilo odeslat, například kdo přišel na trénink.
Nic z toho vás nesleduje. [Pokud spolek počítá návštěvy, v části „Tracking“ v Adminiu: vložte sem odstavec, který k tomu Adminium napíše. Upravte tuto část, pokud spolek přidá něco jiného.]

## Vaše práva
Můžete se zeptat, co o vás uchováváme, nechat to opravit, vymazat nebo omezit, vznést námitku proti používání a údaje si odnést. Na své stránce si je můžete v části „Já“ sami stáhnout. Co jste povolili, můžete kdykoli vzít zpět; od toho dne to už neplatí.
Stížnost můžete podat u úřadu pro ochranu osobních údajů: [v Česku Úřad pro ochranu osobních údajů; v Německu úřad vaší spolkové země].
`;

const ACCESS = `
${SAMPLE}

Chceme, aby stránky spolku {club_name} mohl používat každý.

## Co funguje
[Jen to, co někdo ze spolku vyzkoušel, například: přihlásit se do spolku, zaplatit výzvu a ukončit členství jen s klávesnicí, se čtečkou obrazovky, na telefonu nebo s velkým písmem.]

## Co ještě nefunguje
[O čem spolek ví, například soubory PDF nebo obrázky bez popisu.]

## Jak jsme to ověřili
[Kdo to ověřil, jak a který den.]

## Řekněte nám to
Něco vám nefunguje? Napište na {email} nebo zavolejte na {phone}. [Do kolika dnů spolek odpoví.]
[Název orgánu, který dohlíží na přístupnost, pokud ho spolek musí uvést.]
`;

/** A word of one letter does not stay behind at the end of a line. */
const spaced = (text: string) => text.trim().replace(/(?<=(?:^|[\s([„])[ksvzouiaKSVZOUIA]) /gm, "\u00a0");

export const CZECH: readonly Draft[] = [
  { kind: "legal_notice", language: "cs-CZ", body: spaced(NOTICE) },
  { kind: "privacy", language: "cs-CZ", body: spaced(PRIVACY) },
  { kind: "accessibility", language: "cs-CZ", body: spaced(ACCESS) },
];
