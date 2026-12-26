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
Registergericht: [Amtsgericht, bei dem der Verein eingetragen ist], Registernummer: VR [Nummer]
[Ein Verein, der in keinem Register steht, löscht die Zeile darüber und schreibt stattdessen, dass er ein nicht eingetragener Verein ist.]

## Umsatzsteuer-ID und Wirtschafts-ID
[Umsatzsteuer-Identifikationsnummer, falls der Verein eine hat.]
[Wirtschafts-Identifikationsnummer, falls der Verein eine hat.]
[Hat der Verein keine von beiden, diesen Teil löschen. Die Steuernummer selbst gehört nicht hierher.]

## Verantwortlich für den Inhalt
[Name und Postanschrift einer Person, falls auf der Seite auch Neuigkeiten oder Berichte stehen.]
[Wo das Gesetz es verlangt, etwa in Frankreich: wer die Seite hostet, mit Anschrift und Telefonnummer, und wer für die Veröffentlichung verantwortlich ist.]

## Streitbeilegung
[Ob der Verein an Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teilnimmt, und vor welcher.]
`;

const PRIVACY = `
${SAMPLE}

## Verantwortlich
{club_name}, {street}, {zip} {town}. Telefon {phone}, E-Mail {email}.
[Datenschutzbeauftragte Person, falls der Verein eine haben muss: Name und wie man sie erreicht.]

[Für den Vorstand: Dieser Text nennt alles, was die App speichern kann. Löscht, was zu einem Teil gehört, den der Verein ausgeschaltet hat: Training, Mithelfen und Helferstunden, Mitgliederversammlung, Spenden und Bestätigungen, Kassenbuch.]

## Wenn Sie aufgenommen werden möchten
- Was Sie ausfüllen, für sich und für alle, die Sie mit anmelden: Namen, Geburtstage, Anschrift, Mailadresse, Telefon, die gewünschten Abteilungen, wer zahlt, und das Konto, wenn Sie eine Lastschrift erlauben.
- Was wir entschieden haben, und wann.

## Was wir über Mitglieder speichern
- Name, Geburtstag, Anschrift, Mailadresse, Telefon und Sprache, für die Mitgliedschaft.
- Ihre Nummer, die Mitgliedsart, den ersten Tag und Ihre Abteilungen und Gruppen.
- Ihr Geschlecht, nur wenn Sie es angeben. Das ist freiwillig und dient der jährlichen Statistik unseres Verbands.
- Wer zu Ihrem Haushalt gehört und wer für wen zahlt.
- Bei einem Kind: wer die Eltern sind und dass wir das geprüft haben.
- Das Konto, von dem die Beiträge kommen, wem es gehört, und wann und wie Sie die Lastschrift erlaubt haben.
- Für einen ermäßigten Beitrag: welche Art von Nachweis wir gesehen haben, wer ihn gesehen hat und bis wann er gilt. Den Nachweis selbst behalten wir nicht.
- Einen Preis, der nur für Sie festgelegt wurde, mit dem Grund.
- Eine kurze Notiz des Büros. [Angeben, wofür der Verein sie nutzt, oder diese Zeile löschen.]

Das brauchen wir für die Mitgliedschaft (Art. 6 Abs. 1 lit. b DSGVO), außer dem, was als freiwillig bezeichnet ist (Art. 6 Abs. 1 lit. a DSGVO). [Angeben, ohne was niemand Mitglied werden kann, zum Beispiel Name, Geburtstag und Anschrift.]

## Was später dazukommt
- Rechnungen, Zahlungen, zurückgezahltes Geld, die Lastschriften an die Bank und die Rücklastschriften, weil wir Bücher führen müssen (Art. 6 Abs. 1 lit. c DSGVO).
- Die Umsätze unseres Bankkontos: Tag, Betrag sowie Name und Text, die die Bank angibt, auch von Personen, die nicht Mitglied sind (Art. 6 Abs. 1 lit. c DSGVO).
- Das Kassenbuch, mit Fotos der Belege (Art. 6 Abs. 1 lit. c DSGVO).
- Erinnerungen, und was der Vorstand über offenes Geld entschieden hat (Art. 6 Abs. 1 lit. b DSGVO).
- Wer beim Training war, wer nicht, und wer abgesagt hat. Einen Grund speichern wir nicht (Art. 6 Abs. 1 lit. f DSGVO).
- Den Vornamen eines Gasts beim Training, der noch auf keiner Liste steht (Art. 6 Abs. 1 lit. f DSGVO).
- Wofür Sie sich zum Helfen eingetragen haben, ob Sie da waren, und Ihre Helferstunden [nur falls der Verein sie zählt] (Art. 6 Abs. 1 lit. b DSGVO).
- Zu einer Versammlung: wie Sie eingeladen wurden, ob Sie eine Stimme haben und wenn nicht, warum; wer für Sie abstimmt, ob Sie da waren, und von wann bis wann (Art. 6 Abs. 1 lit. b DSGVO).
- Anträge, das Protokoll, und wer in welches Amt gewählt wurde. Wer wie abgestimmt hat, speichern wir nicht (Art. 6 Abs. 1 lit. b DSGVO).
- Ihre Kündigung, wer sie erklärt hat, und den Grund, wenn Sie einen nennen. Beendet der Vorstand eine Mitgliedschaft: seine Gründe (Art. 6 Abs. 1 lit. b DSGVO).
- Welche Mails und SMS wir Ihnen geschickt haben, wann, an welche Adresse oder Nummer, ob sie angekommen sind, und warum, wenn Sie keine bekommen (Art. 6 Abs. 1 lit. f DSGVO).

## Wenn Sie etwas spenden
- Ihren Namen und Ihre Anschrift, den Tag, den Betrag oder die Sache, und wofür es ist.
- Die Zuwendungsbestätigung, die wir dafür ausgestellt haben, weil das Steuerrecht es verlangt (Art. 6 Abs. 1 lit. c DSGVO).

## Wen wir für ein Kind anrufen
Nur wenn Sie es uns sagen, für eine Gruppe: wen wir anrufen und unter welcher Nummer, ob das Kind allein nach Hause geht, wer es abholen darf, und wer uns das gesagt hat (Art. 6 Abs. 1 lit. f DSGVO). Bitte sagen Sie den Personen Bescheid, die Sie nennen. Jedes Öffnen dieser Angaben wird festgehalten, mit dem Namen der Person, die sie geöffnet hat.

## Wenn Sie für den Verein arbeiten
- Welche Aufgaben, Abteilungen und Gruppen Sie haben, und von wann bis wann.
- Was Sie eingetragen, geprüft, bestätigt oder angekündigt haben, und wann.
- Wenn Sie mit Kindern arbeiten: wann Ihr Führungszeugnis ausgestellt wurde, wann wir es gesehen haben, wer es gesehen hat, und wann wir es wieder sehen müssen. Wir behalten weder das Führungszeugnis noch das, was darin steht.
[Die Rechtsgrundlage für jeden Punkt: zum Beispiel die Vereinbarung mit den Menschen, die für den Verein arbeiten, oder das Recht zum Kinderschutz.]

## Fotos
Bilder eines Mitglieds zeigen wir auf unserer Website, in der Zeitung oder in sozialen Medien nur, wenn Sie genau dafür Ja gesagt haben (Art. 6 Abs. 1 lit. a DSGVO). Wir speichern jede Antwort mit ihrem Tag. Keine Antwort zählt als Nein. Jede Antwort können Sie jederzeit auf Ihrer eigenen Seite ändern. Was schon gedruckt ist, bleibt gedruckt. Sagt jemand, der für ein Kind spricht, Nein, wird kein Bild gezeigt, egal was jemand anderes gesagt hat. Die anderen Eltern und das Büro erfahren von diesem Nein.

## Wer was sieht
- Sie sehen Ihre eigene Seite. Eltern sehen die Seite ihres Kindes, bis es 18 wird. Wer zahlt, sieht die Rechnungen.
- Das Büro sieht Mitglieder, Familien, Aufnahmeanträge, Kündigungen, Nachweise, Trainings, Helfende und Helferstunden, Versammlungen, welche Mails wir verschickt haben, und wen wir für ein Kind anrufen. Von einer Rechnung sieht es, ob sie bezahlt ist, von einem Konto höchstens die letzten vier Ziffern.
- Wer die Kasse führt, sieht Namen, Anschriften, Familien, Aufnahmeanträge, Kündigungen, Nachweise, Helferstunden, Rechnungen, Zahlungen, Spenden, die Umsätze des Bankkontos, das Kassenbuch, welche Mails wir verschickt haben, und die ganzen Kontonummern.
- Der Vorstand sieht, was das Büro sieht, aber nicht, wen wir für ein Kind anrufen. Dazu sieht er Rechnungen, Zahlungen, Spenden und das Kassenbuch, aber keine Umsätze des Bankkontos und von einem Konto nur die letzten vier Ziffern. Ihr Geschlecht, die Notiz des Büros und der Grund eines Ausschlusses bleiben beim Büro. Einen Aufnahmeantrag liest er ganz, denn er kann darüber entscheiden. [Geht nach Ihrer Satzung ein Einspruch gegen einen Ausschluss an den Vorstand: Dann liest er auch diesen Grund.]
- Die Abteilungsleitungen sehen die eigene Abteilung: Name, Geburtsjahr, die Telefonnummer, die Sie für das Training angegeben haben, die Antworten zu Fotos, Trainings, Helfende und Helferstunden, und wen wir für ein Kind anrufen.
- Wer trainiert, sieht nur die eigenen Gruppen: Name, Geburtsjahr, die Telefonnummer, die Sie für das Training angegeben haben, die Antworten zu Fotos, wer da war, und wen wir für ein Kind anrufen.
- Wer sich um den Kinderschutz kümmert, sieht, wer welche Gruppe trainiert, und die Vermerke zu Führungszeugnissen. Vorstand und Abteilungsleitungen sehen nur, bis wann eines gilt.
- Wer die Kasse prüft, sieht das Kassenbuch und seine Belege für die geprüften Jahre, und von den Umsätzen des Bankkontos nur Tag und Betrag.
[Wer die App mit der Rolle „Set-up“ einrichtet, sieht fast alles, auch Kontonummern. Nehmt die Rolle danach wieder weg, oder nennt die Person hier. Schreibt auch, wer den Server betreibt.]

## Wer sonst Daten bekommt
- Die Bank, um die Beiträge einzuziehen.
- [Zahlungsdienst, zum Beispiel Stripe oder PayPal], wenn Sie eine Rechnung online bezahlen.
- [Landesverband]: Zahlen ohne Namen, einmal im Jahr. [Namen für Spielerpässe, falls das zutrifft.]
- [Hosting-Anbieter], der die Computer betreibt, auf denen diese Seite liegt, mit einem Vertrag mit uns.
- [Dienst, der unsere Mails verschickt.]
- [Dienst, der unsere SMS verschickt, nur falls der Verein in den Einstellungen „SMS: Training fällt aus“ eingeschaltet hat.]
- [Wer die Steuern des Vereins macht, falls das Kassenbuch dorthin geht.]
- [Das Registergericht, falls der Verein eingetragen ist: wer im Vorstand ist.]
[Hier angeben, ob einer davon außerhalb der Europäischen Union sitzt und auf welcher Grundlage die Daten dorthin dürfen.]

## Wie lange
[Das sind die Fristen, mit denen die App kommt. Die meisten kann der Vorstand in Adminium ändern, unter „Datenschutz & öffentliche Seiten“, „Aufbewahrung“. Dann ändert sie auch hier.]
- Was Sie für die Aufnahme ausgefüllt haben: 6 Monate nach unserer Entscheidung.
- Anschrift, Geburtstag, Geschlecht, Mailadresse, Telefon und die Notiz des Büros: 2 Jahre nach Ihrem Austritt, wenn nichts mehr offen ist und der Vorstand die Namen durchgesehen hat.
- Warum eine Mitgliedschaft endete, wer für Sie gezahlt hat, und die Telefonnummer für das Training: 3 Jahre nach Ihrem letzten Tag. Nachweise, Preise nur für Sie und Kündigungen: ebenfalls 3 Jahre danach.
- Was der Vorstand über offenes Geld entschieden hat: 3 Jahre nach dem Tag, bis zu dem es gilt.
- Rechnungen, Erinnerungen, Zahlungen, Lastschriften mit der Kontonummer, Spenden, Zuwendungsbestätigungen, die Umsätze des Bankkontos und das Kassenbuch mit seinen Belegen: 11 Jahre, damit 10 ganze Jahre abgedeckt sind. [Prüfen, was das Steuerrecht verlangt.] Danach gehen die Namen, und die Summen bleiben.
- Ihr Lastschriftmandat mit der Kontonummer: 3 Jahre nach seinem Ende.
- Wen wir für ein Kind anrufen: 1 Monat, nachdem das Kind die Gruppe verlassen hat.
- Wer beim Training war: 1 Jahr. Der Vorname eines Gasts: 3 Monate.
- Wer sich zum Helfen eingetragen hat: 1 Jahr. Helferstunden: 3 Jahre.
- Wer zu einer Versammlung eingeladen war und wer kam, und Anträge: 3 Jahre nach der Versammlung.
- Vermerke zu Führungszeugnissen: 3 Monate nach dem letzten Tag mit Kindern oder nach dem Tag, an dem das Zeugnis abgelaufen ist.
- Antworten zu Fotos: 3 Jahre, nachdem Sie sie widerrufen haben oder nachdem Sie ausgetreten sind.
- Wer die Eltern eines Kindes sind und wer zu einem Haushalt gehört: 1 Jahr, nachdem das endete.
- Welche Mails und SMS wir verschickt haben: 14 Monate.
- Was bleibt: Ihr Name, Geburtsjahr und Ihre Nummer, wann Sie Mitglied waren und in welchen Abteilungen und Gruppen, die Protokolle, und wer welches Amt hatte. Sie können widersprechen. [Entscheiden, ob der Verein das alles braucht.]

## Was Ihr Browser speichert
- Die Sprache, die Sie gewählt haben, bis Sie Ihren Browser leeren.
- Solange die Seite in einem Tab offen ist: dass Sie angemeldet sind, den Link, über den Sie kamen, und was Sie für die Aufnahme eingetippt haben, aber nicht die Kontonummer.
- Bei allen, die für den Verein arbeiten: ein Cookie, mit dem sie angemeldet bleiben, wie sie manche Seiten eingestellt haben, und was noch nicht gesendet werden konnte, zum Beispiel wer beim Training war.
Nichts davon verfolgt Sie. [Falls der Verein Besuche zählt, unter „Tracking“ in Adminium: hier den Absatz einsetzen, den Adminium dafür schreibt. Diesen Teil ändern, wenn der Verein etwas anderes hinzufügt.]

## Ihre Rechte
Sie können Auskunft verlangen, was wir über Sie speichern, es berichtigen, löschen oder einschränken lassen, der Nutzung widersprechen und Ihre Daten mitnehmen. Auf Ihrer Seite können Sie sie unter „Ich“ selbst herunterladen. Was Sie erlaubt haben, können Sie jederzeit widerrufen; es gilt dann von diesem Tag an nicht mehr.
Sie können sich bei der Datenschutzbehörde beschweren: [Name der Behörde Ihres Bundeslands].
`;

const ACCESS = `
${SAMPLE}

Wir möchten, dass alle die Seiten von {club_name} nutzen können.

## Was geht
[Nur was jemand aus dem Verein ausprobiert hat, zum Beispiel: Mitglied werden, eine Rechnung bezahlen und kündigen allein mit der Tastatur, mit einem Screenreader, auf dem Handy oder mit großer Schrift.]

## Was noch nicht geht
[Was der Verein weiß, zum Beispiel PDF-Dateien oder Bilder ohne Beschreibung.]

## Wie wir geprüft haben
[Wer geprüft hat, wie und an welchem Tag.]

## Sagen Sie es uns
Etwas funktioniert für Sie nicht? Schreiben Sie an {email} oder rufen Sie an: {phone}. [Innerhalb von wie vielen Tagen der Verein antwortet.]
[Name der Stelle, die über die Barrierefreiheit wacht, falls der Verein eine nennen muss.]
`;

export const GERMAN: readonly Draft[] = [
  { kind: "legal_notice", language: "de-DE", body: NOTICE.trim() },
  { kind: "privacy", language: "de-DE", body: PRIVACY.trim() },
  { kind: "accessibility", language: "de-DE", body: ACCESS.trim() },
];
