import type { Draft } from "../drafts.ts";

/** Stands on top of every German draft, and goes when somebody has checked it. */
const SAMPLE = "MUSTER, muss noch anwaltlich geprüft werden. Diese Zeile löschen, wenn das geschehen ist.";

const NOTICE = `
${SAMPLE}

{club_name}
{street}
{zip} {town}

Telefon: {phone}
E-Mail: {email}

## Vertretungsberechtigter Vorstand
[Die Vorstandsmitglieder, die den Verein gemeinsam vertreten dürfen (§ 26 BGB), mit vollem Namen und Amt.]

## Registereintrag
Registergericht: [Amtsgericht, bei dem der Verein eingetragen ist]
Registernummer: VR [Nummer]

## Umsatzsteuer-ID
[Umsatzsteuer-Identifikationsnummer, falls der Verein eine hat. Sonst diesen Teil löschen. Die Steuernummer selbst gehört nicht hierher.]

## Verantwortlich für den Inhalt
[Name und Anschrift einer Person, falls auf der Seite auch Neuigkeiten oder Berichte stehen.]

## Streitbeilegung
[Ob der Verein an Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teilnimmt, und vor welcher.]
`;

const PRIVACY = `
${SAMPLE}

## Verantwortlich
{club_name}, {street}, {zip} {town}. Telefon {phone}, E-Mail {email}.
[Datenschutzbeauftragte Person, falls der Verein eine haben muss: Name und wie man sie erreicht.]

## Was wir speichern, wenn Sie eintreten
- Name, Geburtstag, Anschrift, Mailadresse und Telefon, für die Mitgliedschaft.
- Abteilungen und Gruppen, für Training und Mannschaften.
- Ihr Geschlecht, nur wenn Sie es angeben. Das ist freiwillig und dient der jährlichen Statistik unseres Verbands.
- Bei einem Kind: wer die Eltern sind und dass sie zugestimmt haben.
- Das Konto, von dem die Beiträge kommen, wem es gehört, und wann und wie Sie die Lastschrift erlaubt haben.

Das brauchen wir für die Mitgliedschaft (Art. 6 Abs. 1 lit. b DSGVO), außer dem, was als freiwillig bezeichnet ist (Art. 6 Abs. 1 lit. a DSGVO).

## Was später dazukommt
- Rechnungen, Zahlungen und Erinnerungen, weil wir Bücher führen müssen (Art. 6 Abs. 1 lit. c DSGVO).
- Wer nicht zum Training kommen konnte, damit sich das Training planen lässt (Art. 6 Abs. 1 lit. f DSGVO).
- Geleistete Helferstunden, falls der Verein sie zählt.
- Einladungen zu Versammlungen, wer da war, und das Protokoll.
- Dass jemand aus dem Trainerteam ein Führungszeugnis gezeigt hat, und wann. Das Führungszeugnis selbst behalten wir nicht.

## Fotos
Bilder eines Mitglieds zeigen wir auf unserer Website, in der Zeitung oder in sozialen Medien nur, wenn Sie genau dafür Ja gesagt haben. Keine Antwort zählt als Nein. Jede Antwort können Sie jederzeit auf Ihrer eigenen Seite ändern. Was schon gedruckt ist, bleibt gedruckt.

## Wer was sieht
- Das Büro sieht die Mitglieder und ihre Anschriften, aber nicht die ganze Kontonummer, sobald sie gespeichert ist.
- Wer die Kasse führt, sieht Rechnungen und Zahlungen.
- Wer trainiert, sieht nur die eigenen Gruppen: Name, Geburtsjahr, die Telefonnummer, die Sie für das Training angegeben haben, und die Antworten zu Fotos.
- Eltern sehen die Seite ihres Kindes, bis es 18 wird.

## Wer sonst Daten bekommt
- Die Bank, um die Beiträge einzuziehen.
- [Zahlungsdienst], wenn Sie eine Rechnung mit Karte oder PayPal bezahlen.
- [Landesverband]: Zahlen ohne Namen, einmal im Jahr. [Namen für Spielerpässe, falls das zutrifft.]
- [Hosting-Anbieter], der die Computer betreibt, auf denen diese Seite liegt, mit einem Vertrag mit uns.
- [Dienst, der unsere Mails verschickt.]
[Hier angeben, ob einer davon außerhalb der Europäischen Union sitzt und auf welcher Grundlage die Daten dorthin dürfen.]

## Wie lange
- Nach Ihrem Austritt löschen wir, was wir nicht mehr brauchen: Telefon und Mailadresse nach [Zeit], die Kontonummer nach [Zeit].
- Rechnungen und Zahlungen bleiben so lange, wie das Steuerrecht es verlangt: [Jahre].
- Einen Aufnahmeantrag, den wir nicht angenommen haben, löschen wir nach [Zeit].
- Namen von Menschen, die ein Amt hatten oder geehrt wurden, können in der Vereinsgeschichte bleiben. Sie können widersprechen.

## Cookies
Diese Seite setzt nur, was sie braucht, damit Sie angemeldet bleiben. Sie verfolgt niemanden. [Ändern, wenn der Verein etwas hinzufügt.]

## Ihre Rechte
Sie können Auskunft verlangen, was wir über Sie speichern, es berichtigen, löschen oder einschränken lassen, der Nutzung widersprechen und Ihre Daten mitnehmen. Auf Ihrer Seite können Sie sie unter „Ich“ selbst herunterladen. Was Sie erlaubt haben, können Sie jederzeit widerrufen; es gilt dann von diesem Tag an nicht mehr.
Sie können sich bei der Datenschutzbehörde beschweren: [Name der Behörde Ihres Bundeslands].
`;

const ACCESS = `
${SAMPLE}

Wir möchten, dass alle die Seiten von {club_name} nutzen können.

## Was geht
- Jede Seite lässt sich allein mit der Tastatur bedienen.
- Screenreader erfahren Überschriften, Felder, Fehler und was sich geändert hat.
- Der Text lässt sich vergrößern, und die Seiten passen auf ein schmales Handy.
- Nichts wird nur durch Farbe mitgeteilt.

## Was noch nicht geht
[Was der Verein weiß, zum Beispiel PDF-Dateien oder Bilder ohne Beschreibung.]

## Wie wir geprüft haben
[Wer geprüft hat, wie und an welchem Tag.]

## Sagen Sie es uns
Etwas funktioniert für Sie nicht? Schreiben Sie an {email} oder rufen Sie an: {phone}. Wir antworten innerhalb von [Tage].
[Name der Stelle, die über die Barrierefreiheit wacht, falls der Verein eine nennen muss.]
`;

export const GERMAN: readonly Draft[] = [
  { kind: "legal_notice", language: "de-DE", body: NOTICE.trim() },
  { kind: "privacy", language: "de-DE", body: PRIVACY.trim() },
  { kind: "accessibility", language: "de-DE", body: ACCESS.trim() },
];
