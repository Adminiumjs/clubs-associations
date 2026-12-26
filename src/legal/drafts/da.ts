import type { Draft } from "../drafts.ts";

/** Stands on top of every Danish draft, and goes when somebody has checked it. */
const SAMPLE = "EKSEMPEL, skal gennemgås af en advokat. Slet denne linje, når det er gjort.";

const NOTICE = `
${SAMPLE}

{club_name}
{street}
{zip} {town}

Telefon: {phone}
Mail: {email}

## Hvem der tegner foreningen
[De medlemmer af bestyrelsen, der må skrive under for foreningen sammen, med fulde navne og poster.]

## Register
CVR-nummer: [nummer, hvis foreningen har et]
[En forening uden CVR-nummer sletter linjen ovenfor og skriver i stedet, at den ikke står i noget register. Kun for en forening i Tyskland: retten, der fører foreningsregistret, og nummeret dér.]

## Moms
[Momsnummer, hvis foreningen har et.]
[Kun i Tyskland: virksomhedens id-nummer (Wirtschafts-Identifikationsnummer), hvis foreningen har et.]
[En forening uden de numre sletter denne del. Kun i Tyskland: skattenummeret (Steuernummer) hører ikke til her.]

## Hvem der har ansvaret for teksterne
[Navn og postadresse på én person, hvis siden også har nyheder eller reportager.]
[Hvor loven kræver det, for eksempel i Frankrig: hvem der hoster siden, med adresse og telefonnummer, og hvem der er ansvarlig for at udgive den.]

## Klager fra forbrugere
[Om foreningen er med i en ordning for klager fra forbrugere, og hvilken.]
`;

const PRIVACY = `
${SAMPLE}

## Dataansvarlig
{club_name}, {street}, {zip} {town}. Telefon {phone}, mail {email}.
[Databeskyttelsesrådgiver, hvis foreningen skal have en: navn, og hvordan man får fat i vedkommende.]

[Til bestyrelsen: Teksten nævner alt, hvad appen kan gemme. Slet det, der hører til en del, foreningen har slået fra: Træning, Hjælp og hjælpetimer, Generalforsamling, Gaver og kvitteringer, Kassebog.]

## Når du vil være medlem
- Det, du udfylder for dig selv og for dem, du melder ind sammen med dig: navne, fødselsdage, adresse, mailadresse, telefon, de afdelinger, I ønsker, hvem der betaler, og kontoen, hvis du giver lov til at hæve på den.
- Hvad vi besluttede, og hvornår.

## Hvad vi gemmer om medlemmer
- Navn, fødselsdag, adresse, mailadresse, telefon og sprog, til medlemskabet.
- Dit nummer, din medlemstype, din første dag og dine afdelinger og hold.
- Dit køn, kun hvis du oplyser det. Det er frivilligt og bruges til vores forbunds årlige tal.
- Hvem der hører til din husstand, og hvem der betaler for hvem.
- For et barn: hvem forældrene er, og at vi har tjekket det.
- Den konto, kontingentet kommer fra, hvem der ejer den, og hvornår og hvordan du gav lov til at hæve på den.
- For et lavere kontingent: hvilken slags dokumentation vi har set, hvem der så den, og hvor længe den gælder. Vi gemmer ikke selve papiret.
- En pris, der kun er fastsat for dig, med grunden.
- En kort note fra kontoret. [Skriv, hvad foreningen bruger den til, eller slet linjen.]

Det har vi brug for til medlemskabet (databeskyttelsesforordningen, artikel 6, stk. 1, litra b), undtagen det, der er markeret som frivilligt (artikel 6, stk. 1, litra a). [Skriv, hvad ingen kan blive medlem uden, for eksempel navn, fødselsdag og adresse.]

## Hvad der kommer til senere
- Regninger, betalinger, penge, der er betalt tilbage, de debiteringer, vi har sendt til banken, og dem, der kom retur, fordi vi skal føre regnskab (artikel 6, stk. 1, litra c).
- Listerne fra vores bank: dagen, beløbet og det navn og den tekst, banken oplyser, også om folk, der ikke er medlemmer (artikel 6, stk. 1, litra c).
- Kassebogen, med fotos af bilagene (artikel 6, stk. 1, litra c).
- Påmindelser, og hvad bestyrelsen besluttede om penge, der stadig mangler (artikel 6, stk. 1, litra b).
- Hvem der var til træning, hvem der ikke var, og hvem der sagde, at de ikke kan komme. Vi gemmer ingen grund (artikel 6, stk. 1, litra f).
- Fornavnet på en gæst til træning, der ikke står på nogen liste endnu (artikel 6, stk. 1, litra f).
- Hvad du har meldt dig til at hjælpe med, om du kom, og dine hjælpetimer [kun hvis foreningen tæller dem] (artikel 6, stk. 1, litra b).
- Til et møde: hvordan du blev indkaldt, om du har stemmeret, og hvis ikke, hvorfor; hvem der stemmer for dig, om du kom, og fra hvornår til hvornår (artikel 6, stk. 1, litra b).
- Forslag, referatet, og hvem der blev valgt til hvilken post. Vi gemmer ikke, hvem der stemte hvad (artikel 6, stk. 1, litra b).
- Din udmeldelse, hvem der gav den, og grunden, hvis du nævner en. Hvis bestyrelsen afslutter et medlemskab: dens begrundelse (artikel 6, stk. 1, litra b).
- Hvilke mails og sms'er vi har sendt dig, hvornår, til hvilken adresse eller hvilket nummer, om de kom frem, og hvorfor, hvis du ingen får (artikel 6, stk. 1, litra f).

## Når du giver en gave
- Dit navn og din adresse, dagen, beløbet eller tingen, og hvad det er til.
- Den gavekvittering, vi har skrevet, fordi skattereglerne kræver det (artikel 6, stk. 1, litra c).

## Hvem vi ringer til om et barn
Kun hvis du fortæller os det, til ét hold: hvem vi ringer til og på hvilket nummer, om barnet går alene hjem, hvem der må hente det, og hvem der har sagt det til os (artikel 6, stk. 1, litra f). Sig det til dem, du nævner. Hver gang nogen åbner oplysningerne, bliver det noteret med navnet på den, der åbnede dem.

## Når du arbejder for foreningen
- Hvilke opgaver, afdelinger og hold du har, og fra hvornår til hvornår.
- Hvad du har skrevet ind, tjekket, bekræftet eller varslet, og hvornår.
- Hvis du arbejder med børn: hvornår din børneattest er udstedt, hvornår vi så den, hvem der så den, og hvornår vi skal se den igen. Vi gemmer hverken attesten eller det, der står i den. [Ret det, så det passer til, hvordan foreningen får attesten at se.]
[Grundlaget for hvert punkt: for eksempel aftalen med dem, der arbejder for foreningen, eller reglerne om beskyttelse af børn.]

## Fotos
Vi viser kun billeder af et medlem på vores hjemmeside, i avisen eller på sociale medier, hvis du har sagt ja til netop det sted (artikel 6, stk. 1, litra a). Vi gemmer hvert svar med dagen. Intet svar tæller som et nej. Du kan altid ændre hvert svar på din egen side. Det, der allerede er trykt, forbliver trykt. Siger en, der taler for et barn, nej, vises der ingen billeder, uanset hvad en anden har sagt. De andre forældre og kontoret får besked om det nej.

## Hvem der ser hvad
- Du ser din egen side. Forældre ser deres barns side, indtil barnet fylder 18. Den, der betaler, ser regningerne.
- Kontoret ser medlemmer, familier, indmeldelser, udmeldelser, dokumentation, træninger, hjælpere og hjælpetimer, møder, hvilke mails vi har sendt, og hvem vi ringer til om et barn. Af en regning ser det, om den er betalt, og af en konto højst de sidste fire cifre.
- Kassereren ser navne, adresser, familier, indmeldelser, udmeldelser, dokumentation, hjælpetimer, regninger, betalinger, gaver, listerne fra banken, kassebogen, hvilke mails vi har sendt, og de hele kontonumre.
- Bestyrelsen ser det, kontoret ser, men ikke hvem vi ringer til om et barn. Den ser også regninger, betalinger, gaver og kassebogen, men ingen lister fra banken og af en konto kun de sidste fire cifre. Dit køn, kontorets note og grunden til en udelukkelse bliver på kontoret. En indmeldelse læser den i sin helhed, for den kan afgøre den. [Hvis jeres vedtægter sender en klage over en udelukkelse til bestyrelsen: så læser den også den grund.]
- Afdelingsledere ser deres egen afdeling: navn, fødselsår, det telefonnummer, du har givet til træneren, svarene om fotos, træninger, hjælpere og hjælpetimer, og hvem vi ringer til om et barn.
- Trænere ser kun deres egne hold: navn, fødselsår, det telefonnummer, du har givet til træneren, svarene om fotos, hvem der kom, og hvem vi ringer til om et barn.
- Den, der tager sig af børnebeskyttelse, ser, hvem der træner hvilket hold, og noterne om børneattester. Bestyrelsen og afdelingslederne ser kun, hvor længe en gælder.
- Revisorerne ser kassebogen og dens bilag for de år, de gennemgår, og af listerne fra banken kun dagen og beløbet.
[Den, der sætter appen op med rollen “Set-up”, ser næsten alt, også kontonumre. Tag rollen væk bagefter, eller nævn personen her. Skriv også, hvem der driver serveren.]

## Hvem der ellers får oplysninger
- Banken, for at opkræve kontingentet.
- [Betalingstjeneste, for eksempel Stripe eller PayPal], hvis du betaler en regning online.
- [Forbund]: tal uden navne, én gang om året. [Navne til spillercertifikater, hvis det er relevant.]
- [Hostingfirma], der driver de computere, siden ligger på, med en aftale med os.
- [Firma, der sender vores mails.]
- [Firma, der sender vores sms'er, kun hvis foreningen har slået “SMS: træning aflyst” til i indstillingerne.]
- [Den, der tager sig af foreningens skat, hvis vedkommende får kassebogen.]
- [Registret, hvis foreningen står i et: hvem der er i bestyrelsen.]
[Skriv her, om nogen af dem ligger uden for Den Europæiske Union, og på hvilket grundlag oplysningerne må sendes dertil.]

## Hvor længe
[Det er de frister, appen kommer med. Bestyrelsen kan ændre de fleste i Adminium under “Privatliv & offentlige sider”, “Registrering”. Ret dem så også her.]
- Det, du udfyldte for at blive medlem: 6 måneder efter vores beslutning.
- Adresse, fødselsdag, køn, mailadresse, telefon og kontorets note: 2 år efter, at du har forladt foreningen, hvis der ikke mangler noget, og bestyrelsen har set navnene igennem.
- Hvorfor et medlemskab sluttede, hvem der betalte for dig, og telefonnummeret til træneren: 3 år efter din sidste dag. Dokumentation, priser kun for dig og udmeldelser: også 3 år efter den.
- Hvad bestyrelsen besluttede om penge, der stadig mangler: 3 år efter den dag, beslutningen gælder til.
- Regninger, påmindelser, betalinger, debiteringer med kontonummeret, gaver, gavekvitteringer, listerne fra banken og kassebogen med bilag: 11 år, så 10 hele år er dækket. [Tjek, hvad skatte- og bogføringsreglerne kræver.] Derefter fjernes navnene, og beløbene bliver.
- Det, der giver os lov til at hæve på din konto, med kontonummeret: 3 år efter, at det sluttede.
- Hvem vi ringer til om et barn: 1 måned efter, at barnet har forladt holdet.
- Hvem der var til træning: 1 år. Fornavnet på en gæst: 3 måneder.
- Hvem der meldte sig til at hjælpe: 1 år. Hjælpetimer: 3 år.
- Hvem der var indkaldt til et møde, og hvem der kom, og forslag: 3 år efter mødet.
- Noter om børneattester: 3 måneder efter den sidste dag med børn eller efter den dag, attesten udløb.
- Svar om fotos: 3 år efter, at du har trukket dem tilbage eller efter at du har meldt dig ud.
- Hvem der er forælder til hvem, og hvem der hører til en husstand: 1 år efter, at det sluttede.
- Hvilke mails og sms'er vi har sendt: 14 måneder.
- Det, der bliver: dit navn, fødselsår og nummer, hvornår du var medlem og i hvilke afdelinger og på hvilke hold, referaterne, og hvem der havde hvilken post. Du kan gøre indsigelse. [Beslut, om foreningen har brug for det hele.]

## Hvad din browser gemmer
- Det sprog, du har valgt, indtil du rydder din browser.
- Så længe siden er åben i en fane: at du er logget ind, det link, du kom fra, og det, du skrev, da du ville være medlem, men ikke kontonummeret.
- Hos dem, der arbejder for foreningen: en cookie, så de forbliver logget ind, hvordan de har indstillet nogle af deres sider, og det, der ikke kunne sendes endnu, for eksempel hvem der var til træning.
Intet af det følger dig. [Hvis foreningen tæller besøg under “Tracking” i Adminium: indsæt det afsnit her, som Adminium skriver til det. Ret denne del, hvis foreningen tilføjer andet.]

## Dine rettigheder
Du kan spørge, hvad vi gemmer om dig, få det rettet, slettet eller begrænset, gøre indsigelse mod, at vi bruger det, og tage det med dig. På din side kan du selv hente det under “Mig”. Det, du har sagt ja til, kan du altid trække tilbage; så gælder det ikke længere fra den dag.
Du kan klage til databeskyttelsesmyndigheden: [i Danmark Datatilsynet; i Tyskland myndigheden i jeres delstat].
`;

const ACCESS = `
${SAMPLE}

Vi vil gerne have, at alle kan bruge siderne fra {club_name}.

## Hvad der virker
[Kun det, nogen i foreningen har prøvet, for eksempel: at blive medlem, betale en regning og melde sig ud alene med tastaturet, med en skærmlæser, på en telefon eller med stor tekst.]

## Hvad der ikke virker endnu
[Det, foreningen kender til, for eksempel PDF-filer eller billeder uden beskrivelse.]

## Hvordan vi har tjekket det
[Hvem der har tjekket det, hvordan og hvilken dag.]

## Skriv til os
Er der noget, der ikke virker for dig? Skriv til {email}, eller ring på {phone}. [Inden for hvor mange dage foreningen svarer.]
[Navn på den myndighed, der fører tilsyn med tilgængelighed, hvis foreningen skal nævne en.]
`;

export const DANISH: readonly Draft[] = [
  { kind: "legal_notice", language: "da-DK", body: NOTICE.trim() },
  { kind: "privacy", language: "da-DK", body: PRIVACY.trim() },
  { kind: "accessibility", language: "da-DK", body: ACCESS.trim() },
];
