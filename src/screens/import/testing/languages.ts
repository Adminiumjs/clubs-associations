/**
 * Made-up lists as clubs have them: one for each language of the app, kept by hand in a spreadsheet, and one for each German club
 * program, with the columns it writes out. Nobody in them exists.
 */
export interface OneList { text: string; departments?: readonly string[] }
const IBAN = ["DE89370400440532013000", "DE02120300000000202051", "DE02500105170137075030", "AT611904300234573201"] as const;
const table = (sign: string, ...rows: string[]): string => rows.map((r) => r.replaceAll("|", sign)).join("\n");

export const BY_HAND = {
  "en-US": { text: table(",",
    "Member No|First name|Surname|DOB|Sex|Email address|Mobile|Address|Town|Postcode|Member since|Type|Football|Tennis|Annual fee|Discount|Who pays|Allergies",
    '1|Grace|Hollis|12/31/1984|F|grace@club.dev|+1 555 0100|4 Mill Lane|Ashford|TN23 1AA|"March 3, 2015"|Adult|x||$60.00||self|',
    "2|Owen|Hollis|06/09/2015|M|grace@club.dev||4 Mill Lane|Ashford|TN23 1AA|1 May 2021|Junior|x|x|free|Student|Grace Hollis|nuts") },
  "de-DE": { text: table(";",
    "Nr.|Name|Vorname|Geb.|m/w|E-Mail|Telefon privat|Straße/Nr.|PLZ Ort|Eintritt|gekündigt am|Mitgliedsart|Abteilung|Jahresbeitrag in €|Ermäßigungsgrund|Zahler|IBAN|Kontoinhaber/in|Mandatsreferenz|SEPA-Mandat vom|Letzte Lastschrift am|Offene Posten|Krankenkasse",
    `0101|Brandt|Selin|01.05.1985|w|selin@club.dev|0170 000001|Lindenweg 4|50667 Köln|1.1.2015||Aktiv|Turnen, Schwimmen|120,- €||ja|${IBAN[0]}||M-101|1.1.2015|15.2.2026||AOK`,
    "0102|Brandt|Mila|9. Juni 2015|weibl.|selin@club.dev||Lindenweg 4|50667 Köln|1.1.2020||Jugend|Turnen|60,00 €|Schülerin|0101||||||30,50|",
    "0103|von der Heide|Max|1954|männl.|||Am Berg 7|50668 Köln|1.3.1990||Ehrenmitglied|–|befreit||Selbstzahler||||||–|") },
  "da-DK": { text: table(";",
    "Medlemsnr.|Fornavn|Efternavn|Fødselsdato|CPR-nr.|Køn|Mailadresse|Mobil|Vej|Husnr.|Postnr.|By|Indmeldt den|Medlemstype|Hold|Kontingent|Rabat|Betaler|Restance",
    "11|Freja|Østergård|3. maj 1986|030586-0000|kvinde|freja@club.dev|20 00 00 01|Åvej|12|8000|Aarhus|1. februar 2012|Aktiv|Håndbold|1.200 kr.||selv|",
    "12|Aksel|Østergård|14.10.2014|141014-0000|dreng|freja@club.dev||Åvej|12|8000|Aarhus|1.8.2021|Ungdom|Håndbold / Svømning|gratis|elev|Freja Østergård|120 kr.") },
  "fr-FR": { text: table(";",
    "N° adhérent|Nom|Prénom|Sexe|Né(e) le|Courriel|Tél. portable|Adresse|CP|Ville|Date d'inscription|Catégorie|Section|Cotisation|Motif de réduction|Payeur|Solde|Certificat médical",
    "7|DUPRÉ|Camille|F|1er février 1983|camille@club.dev|06 00 00 00 01|3 rue des Tilleuls|69003|Lyon|15 septembre 2014|Adulte|Judo|120,00 €||oui||OK",
    "8|DUPRÉ|Léo|H|12 juillet 2013|camille@club.dev||3 rue des Tilleuls|69003|Lyon|03/09/2020|Enfant|Judo|gratuit|collégien|Camille Dupré|15,00 €|asthme",
    "9|MARTEL|Zoé|Mme|24 août 1999|zoe@club.dev||8 quai Neuf|69007|Lyon|1er juin 2022|Adulte|Escrime|120 €|étudiante|elle-même||") },
  "cs-CZ": { text: table(";",
    "Číslo člena|Jméno|Příjmení|Narozen|Rodné číslo|Pohlaví|E-mail|Telefon|Bydliště|Č. p.|Obec|PSČ|Členem od|Kategorie|Oddíl|Příspěvek|Důvod slevy|Platí|Číslo účtu|Dluh",
    "31|Jana|Dvorská|5. května 1984|845505/0000|žena|jana@club.dev|+420 600 000 001|Lipová|14|Brno|602 00|1. září 2010|dospělý|Kuželky|1 200 Kč||ano|123456789/0800|",
    "32|Petr|Dvorský|11. července 2012|120711/0000|chlapec|jana@club.dev||Lipová|14|Brno|602 00|12.6.2019|dítě|Kuželky|zdarma|žák|Jana Dvorská||300,- Kč") },
  "ar-EG": { text: table(",",
    "رقم العضوية|الاسم|تاريخ الميلاد|النوع|البريد الإلكتروني|رقم الموبايل|العنوان|المدينة|تاريخ الانضمام|نوع العضوية|النشاط|قيمة الاشتراك|سبب التخفيض|من يدفع|المبلغ المستحق|الحالة الصحية",
    "٢١|منى عبد الرحمن|٠٥/٠٤/١٩٨٤|أنثى|mona@club.dev|٠١٠٠٠٠٠٠٠٠١|شارع النخيل ٤|القاهرة|١ مارس ٢٠١٥|عامل|سباحة|١٢٠ ج.م||نفسها||جيدة",
    "٢٢|يوسف عبد الرحمن|٢١ يوليو ٢٠١٣|ذكر|mona@club.dev||شارع النخيل ٤|القاهرة|٢٠/٠٩/٢٠٢٠|ناشئ|سباحة، كرة اليد|مجاني|طالب|منى عبد الرحمن|٣٠٫٥٠|ربو") },
  "zh-CN": { text: table(",",
    "会员编号|姓名|性别|出生日期|手机号|电子邮箱|地址|入会日期|会员类型|乒乓球|围棋|年费|减免原因|缴费人|余额|过敏",
    "第1号|王小明|男|1984年4月5日|138 0000 0001|wang@club.dev|花园路4号|2015年12月31日|成人|√||¥120||本人||",
    "第2号|王子涵|女|2014/6/9|138 0000 0001|wang@club.dev|花园路4号|2020年3月|少年|√|√|免费|学生|王小明||花生",
    "第3号|欧阳娜娜|女|1990年||ou@club.dev|湖滨路9号|2019-05-01|成人|？|√|120元||是|30|") },
  "zh-TW": { text: table(",",
    "會員編號|姓|名|性別|生日|身分證字號|電話|電子信箱|郵遞區號|地址|入會日期|會員類別|組別|會費|減免原因|繳費人|未付金額|用藥",
    '001|陳|美玲|女|73/4/5|A200000000|0900-000-001|chen@club.dev|10617|台北市和平路4號|104/12/31|一般|桌球、圍棋|"NT$1,200"||自己||',
    "002|陳|志豪|男|民國103年6月9日|A100000000||chen@club.dev|10617|台北市和平路4號|109/3/1|青少年|桌球|免費|學生|陳美玲|NT$300|氣喘") },
} satisfies Record<string, OneList>;

export const PROGRAMS = {
  // One column a department with an X under it, and beside each when somebody came into it.
  "Netxp-Verein": { text: table(";",
    "Mitgliedsnummer|Anrede|Vorname|Nachname|Geburtsdatum|Straße|LKZ|PLZ|Ort|Telefon Privat|Email Privat|Email Arbeit|Eintrittsdatum|Austrittsdatum|Status|Sparte: Tischtennis|Datum Sparte: Tischtennis|Sparte: Turnen|IBAN|Kontoinhaber|SEPA-Mandatsreferenz|SEPA-Lastschrift erteilt am|Letzte Lastschrift",
    `1|Frau|Anke|Vogt|11122001|Ahornweg 1|D|12345|Ahornfeld||anke@club.dev|anke@work.dev|01032015||aktiv|X|01032015||${IBAN[1]}||N-1|01032015|15022026`,
    "2|Herr|Bernd|Kern|24121960|Ahornweg 2|D|12345|Ahornfeld||||01011990||passiv|||X|||||",
    "3|Herr|Curt|Ohm|24121940|Ahornweg 3|D|12345|Ahornfeld||||01011970||verstorben|X|01011970|||||") },
  // Five columns begin with "Beitrag", and one of them is the sum.
  MeinVerein: { text: table(";",
    "Mitgliedsnummer|Vorname|Nachname|Geburtstag|Geschlecht|E-Mail|Mobil|Straße|PLZ|Ort|Eintritt|Gekündigt zum|Übergeordnetes Mitglied|Abteilung|Ebene 1|Beitrag (Bezeichnung)|Beitrag (Typ)|Beitrag (Betrag)|Beitrag (Zeitraum)|Beitrag (Fälligkeit)|IBAN|Kontoinhaber|Mandatsreferenz|Erteilt am|Letzte Verwendung",
    `71|Dora|Falk|02.03.1979|weiblich|dora@club.dev||Weg 1|12345|Ahornfeld|01.01.2012|||Judo||Erwachsene|Regelbeitrag|120,00|jährlich|01.01.|${IBAN[0]}|Dora Falk|MV-71|01.01.2012|15.02.2026`,
    "72|Emil|Falk|05.06.2014|männlich|||Weg 1|12345|Ahornfeld|01.01.2021|31.12.2027|Dora Falk|Judo||Kinder|Regelbeitrag|60,00|jährlich|01.01.|||||") },
  "DFBnet Verein": { text: table(";",
    "Mitgliedsnr.|Nachname|Vorname|Geb.-Datum|Geschlecht|Strasse|Hausnr.|PLZ|Ort|Telefon|E-Mail|Eintritt|Austritt|Status|Abteilung_1|Abteilung_2|Beitragsbezeichnung_1|Betrag|Abw. Zahler|Passnummer",
    "501|Reuter|Finn|17.08.2010|m|Sportweg|3|12345|Ahornfeld|0000 501|finn@club.dev|01.07.2018||Aktiv|Fußball||Jugend|60,00|Ute Reuter|0000-501",
    "502|Pohl|Gerd|03.02.1966|m|Sportweg|5a|12345|Ahornfeld|||01.07.1984|30.06.2020|Passiv|Fußball|Alte Herren|Passiv|36,00||") },
} satisfies Record<string, OneList>;
