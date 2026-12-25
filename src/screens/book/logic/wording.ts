/**
 * What the German receipt says, always in German: that is the form a German tax office knows. The sentences are the club's own
 * draft, put together from its settings; the tax office's form is binding, so nothing is issued before somebody has compared the
 * two and put their name to it in the settings.
 */
import { str, type Row } from "../../../data/rows.ts";
import { day } from "../../../staff/ports/money.ts";
import { isStatutes, type Form } from "./receipts.ts";

export const GERMAN = {
  single: "Bestätigung über eine Geldzuwendung",
  yearly: "Sammelbestätigung über Geldzuwendungen",
  under: "im Sinne des § 10b des Einkommensteuergesetzes an eine der in § 5 Abs. 1 Nr. 9 des Körperschaftsteuergesetzes bezeichneten Körperschaften",
  number: "Nummer", noNumber: "noch keine", who: "Name und Anschrift", figures: "Betrag in Ziffern", words: "Betrag in Buchstaben", all: "Gesamtbetrag in Ziffern", allWords: "Gesamtbetrag in Buchstaben", on: "Tag der Zuwendung", span: "Zeitraum der Sammelbestätigung", day: "Tag", kind: "Art", sum: "Betrag", gift: "Geldzuwendung", waiver: "Verzicht auf die Erstattung von Aufwendungen", no: "nein",
  noWaiver: "Es handelt sich nicht um den Verzicht auf die Erstattung von Aufwendungen.",
  sample: "MUSTER.", sampleText: "Dieser Wortlaut ist ein Entwurf. Bitte vor dem ersten Einsatz mit der amtlichen Vorlage vergleichen.",
  draft: "ENTWURF", withdrawn: "ZURÜCKGEZOGEN", copy: "Kopie", office: "Kassenführung", board: "Vorstand", missing: "(fehlt)",
} as const;
export const germanDay = (d: string | null): string => (d === null ? GERMAN.missing : new Intl.DateTimeFormat("de-DE", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`)));
/** The sentences under the sums, in their order. */
export function sentences(settings: Row, form: Exclude<Form, "letter">): string[] {
  const of = (column: string): string => str(settings[column]) ?? GERMAN.missing;
  const [office, number, kind, on, purposes] = [of("tax_office"), of("tax_number"), of("tax_notice_kind"), germanDay(day(settings["tax_notice_on"])), of("purposes_text")];
  return [
    isStatutes(settings["tax_notice_kind"])
      ? `Das Finanzamt (${office}, Steuernummer ${number}) hat mit Bescheid vom ${on} nach § 60a AO gesondert festgestellt, dass unsere Satzung die Voraussetzungen der §§ 51, 59, 60 und 61 AO einhält. Nach unserer Satzung fördern wir: ${purposes}.`
      : `Wir fördern: ${purposes}. Nach dem letzten uns zugegangenen Bescheid (${kind}) des Finanzamts (${office}, Steuernummer ${number}) vom ${on} sind wir nach § 5 Abs. 1 Nr. 9 KStG von der Körperschaftsteuer und nach § 3 Nr. 6 GewStG von der Gewerbesteuer befreit.`,
    `Wir bestätigen, dass die Zuwendung nur für diese Zwecke verwendet wird: ${purposes}.`,
    "Es handelt sich nicht um einen Mitgliedsbeitrag, dessen Abzug nach § 10b Abs. 1 EStG ausgeschlossen ist.",
    ...(form === "de_yearly" ? ["Über die aufgeführten Zuwendungen wurden keine weiteren Bestätigungen ausgestellt, weder förmliche noch Beitragsquittungen oder ähnliche, und es werden auch keine ausgestellt."] : []),
  ];
}
/** The two notes at the foot: who answers for a wrong receipt, and how old the notice may be. */
export const NOTES = [
  "Hinweis: Wer vorsätzlich oder grob fahrlässig eine unrichtige Bestätigung ausstellt oder veranlasst, dass Zuwendungen nicht zu den angegebenen steuerbegünstigten Zwecken verwendet werden, haftet für die entgangene Steuer (§ 10b Abs. 4 EStG, § 9 Abs. 3 KStG, § 9 Nr. 5 GewStG).",
  "Diese Bestätigung wird nicht als Nachweis anerkannt, wenn der Freistellungsbescheid länger als fünf Jahre oder die Feststellung nach § 60a Abs. 1 AO länger als drei Jahre seit Ausstellung der Bestätigung zurückliegt (§ 63 Abs. 5 AO).",
] as const;
