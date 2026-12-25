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
[Foreningens CVR-nummer, hvis den har et.]
[Kun for en forening i Tyskland: retten, der fører foreningsregistret, og nummeret dér.]

## Moms
[Momsnummer, hvis foreningen har et. Ellers slettes denne del. Kun for en forening i Tyskland: skattenummeret (Steuernummer) hører ikke til her.]

## Hvem der har ansvaret for teksterne
[Navn og adresse på én person, hvis siden også har nyheder eller reportager.]

## Klager fra forbrugere
[Om foreningen er med i en ordning for klager fra forbrugere, og hvilken.]
`;

const PRIVACY = `
${SAMPLE}

## Dataansvarlig
{club_name}, {street}, {zip} {town}. Telefon {phone}, mail {email}.
[Databeskyttelsesrådgiver, hvis foreningen skal have en: navn, og hvordan man får fat i vedkommende.]

## Hvad vi gemmer, når du melder dig ind
- Navn, fødselsdag, adresse, mailadresse og telefon, til medlemskabet.
- Afdelinger og hold, til træning og kampe.
- Dit køn, kun hvis du oplyser det. Det er frivilligt og bruges til vores forbunds årlige tal.
- For et barn: hvem forældrene er, og at de har sagt ja.
- Den konto, kontingentet kommer fra, hvem der ejer den, og hvornår og hvordan du gav lov til at hæve på den.

Det har vi brug for til medlemskabet (databeskyttelsesforordningen, artikel 6, stk. 1, litra b), undtagen det, der er markeret som frivilligt (artikel 6, stk. 1, litra a).

## Hvad der kommer til senere
- Regninger, betalinger og påmindelser, fordi vi skal føre regnskab (artikel 6, stk. 1, litra c).
- Hvem der ikke kunne komme til træning, så træneren kan planlægge (artikel 6, stk. 1, litra f).
- Hjælpetimer, hvis foreningen tæller dem.
- Indkaldelser til møder, hvem der kom, og referatet.
- At en træner har vist en børneattest, og hvornår. Vi gemmer ikke selve attesten. [Ret det, så det passer til, hvordan foreningen får attesten at se.]

## Fotos
Vi viser kun billeder af et medlem på vores hjemmeside, i avisen eller på sociale medier, hvis du har sagt ja til netop det sted. Intet svar tæller som et nej. Du kan altid ændre hvert svar på din egen side. Det, der allerede er trykt, forbliver trykt.

## Hvem der ser hvad
- Kontoret ser medlemmerne og deres adresser, men ikke hele kontonummeret, når det først er gemt.
- Kassereren ser regninger og betalinger.
- En træner ser kun sine egne hold: navn, fødselsår, det telefonnummer, du har givet til træneren, og svarene om fotos.
- Forældre ser deres barns side, indtil barnet fylder 18.

## Hvem der ellers får oplysninger
- Banken, for at opkræve kontingentet.
- [Betalingstjeneste], hvis du betaler en regning med kort eller PayPal.
- [Forbund]: tal uden navne, én gang om året. [Navne til spillercertifikater, hvis det er relevant.]
- [Hostingfirma], der driver de computere, siden ligger på, med en aftale med os.
- [Firma, der sender vores mails.]
[Skriv her, om nogen af dem ligger uden for Den Europæiske Union, og på hvilket grundlag oplysningerne må sendes dertil.]

## Hvor længe
- Når du har meldt dig ud, sletter vi det, vi ikke længere har brug for: telefon og mailadresse efter [tid], kontonummer efter [tid].
- Regninger og betalinger bliver, så længe skattereglerne kræver det: [antal år].
- En indmeldelse, vi ikke har godkendt, slettes efter [tid].
- Navne på folk, der har haft en tillidspost eller er blevet hædret, kan blive i foreningens historie. Du kan gøre indsigelse.

## Cookies
Siden sætter kun det, den har brug for, så du forbliver logget ind. Den følger ingen. [Ret det, hvis foreningen tilføjer noget.]

## Dine rettigheder
Du kan spørge, hvad vi gemmer om dig, få det rettet, slettet eller begrænset, gøre indsigelse mod, at vi bruger det, og tage det med dig. På din side kan du selv hente det under “Mig”. Det, du har sagt ja til, kan du altid trække tilbage; så gælder det ikke længere fra den dag.
Du kan klage til databeskyttelsesmyndigheden: [i Danmark Datatilsynet; i Tyskland myndigheden i jeres delstat].
`;

const ACCESS = `
${SAMPLE}

Vi vil gerne have, at alle kan bruge siderne fra {club_name}.

## Hvad der virker
- Alle sider kan bruges alene med tastaturet.
- Skærmlæsere får at vide, hvad der er overskrifter, felter og fejl, og hvad der har ændret sig.
- Teksten kan gøres større, og siderne passer til en smal telefon.
- Intet vises kun med farve.

## Hvad der ikke virker endnu
[Det, foreningen kender til, for eksempel PDF-filer eller billeder uden beskrivelse.]

## Hvordan vi har tjekket det
[Hvem der har tjekket det, hvordan og hvilken dag.]

## Skriv til os
Er der noget, der ikke virker for dig? Skriv til {email}, eller ring på {phone}. Vi svarer inden for [antal dage].
[Navn på den myndighed, der fører tilsyn med tilgængelighed, hvis foreningen skal nævne en.]
`;

export const DANISH: readonly Draft[] = [
  { kind: "legal_notice", language: "da-DK", body: NOTICE.trim() },
  { kind: "privacy", language: "da-DK", body: PRIVACY.trim() },
  { kind: "accessibility", language: "da-DK", body: ACCESS.trim() },
];
