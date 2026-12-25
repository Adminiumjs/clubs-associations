/**
 * The headings lists of members have, in the eight languages of the app and as club programs write them. A line is one language: German,
 * English, Danish, French, Czech, Arabic, Chinese (simplified, then traditional). Each word stands in one field alone.
 */
import type { FieldKey } from "./fields.ts";

type Lines = Readonly<Partial<Record<FieldKey, readonly string[]>>>;
export const HEADINGS: Lines = {
  number: [
    "Mitgliedsnummer|Mitglieds-Nr.|Mitgliedsnr.|Mitgliednr|Mitglied Nr|Mitglied Nummer|Mitgliedernummer|Mitglnr|Mitgl.-Nr.|Mgl.-Nr.|Mgl-Nummer|externe Mitgliedsnummer",
    "member number|member no|member id|membership number|membership no|membership id",
    "medlemsnummer|medlemsnr|medlem nr|medlems id",
    "numéro d'adhérent|n° d'adhérent|n° adhérent|no adhérent|code adhérent|numéro adhérent|numéro de membre|n° de membre|n° licence club|matricule",
    "členské číslo|číslo člena|číslo členství|evidenční číslo|ev. číslo|id člena",
    "رقم العضوية|رقم العضو|رقم عضوية|رقم الاشتراك|كود العضو|كود العضوية",
    "会员编号|会员号|会员号码|会员卡号|會員編號|會員號碼|會員號|會員卡號",
  ],
  first: [
    "Vorname|Vornamen|Rufname", "first name|firstname|given name|forename|christian name", "fornavn|fornavne", "prénom|prénoms", "křestní jméno",
    "الاسم الأول|اسم العضو الأول", "名|名字",
  ],
  last: [
    "Nachname|Familienname|Zuname", "last name|lastname|surname|family name", "efternavn", "nom de famille|nom d'usage|nom usuel", "příjmení",
    "اسم العائلة|اللقب|الاسم الأخير|العائلة|اسم الأب والعائلة", "姓|姓氏",
  ],
  name: [
    "vollständiger Name|ganzer Name|Name Vorname|Name, Vorname|Nachname Vorname|Vorname Nachname|Vor- und Nachname|Name und Vorname|Nachname und Vorname|Vorname und Nachname|Mitglied|Mitgliedsname",
    "full name|member name|member|name surname", "fulde navn|navn og efternavn|for- og efternavn|medlem|medlemsnavn", "nom complet|nom prénom|nom et prénom|prénom nom|prénom et nom|adhérent",
    "celé jméno|jméno a příjmení|příjmení a jméno|jméno příjmení|příjmení jméno|člen", "الاسم الكامل|الاسم بالكامل|الاسم كاملا|الاسم الثلاثي|الاسم الرباعي|اسم العضو|العضو", "姓名|会员姓名|会员名称|會員姓名|會員名稱",
  ],
  born: [
    "Geburtsdatum|Geburtstag|Geb.|Geb.-Datum|Geb.-Dat.|geb. am|geboren|geboren am|Gebdat|Geburtsjahr|Jahrgang", "birthday|birth date|birthdate|date of birth|dob|born|born on|year of birth|birth year",
    "fødselsdag|fødselsdato|født|født den|fødselsår|fødselsdagsdato", "date de naissance|naissance|date naissance|né le|née le|né(e) le|ddn|année de naissance", "datum narození|narozen|narozena|narození|datum nar.|dat. nar.|rok narození",
    "تاريخ الميلاد|الميلاد|تاريخ الولادة|سنة الميلاد|مواليد|المواليد", "生日|出生日期|出生年月|出生年月日|出生",
  ],
  gender: [
    "Geschlecht|m/w|m/w/d|w/m|Anrede", "gender|sex|salutation", "køn", "genre|sexe|civilité|h/f|f/h", "pohlaví|oslovení", "النوع|الجنس|ذكر/أنثى", "性别|性別",
  ],
  email: [
    "E-Mail|Mail|Mailadresse|E-Mail-Adresse|E-Mail privat|private E-Mail", "email|email address|mail address|mail", "e-mailadresse|mailadresse", "adresse e-mail|courriel|mél|adresse mail|adresse électronique|adresse courriel", "e-mailová adresa|emailová adresa|mailová adresa",
    "البريد الإلكتروني|بريد إلكتروني|الإيميل|ايميل|عنوان البريد الإلكتروني", "邮箱|电子邮箱|电子邮件|电邮|郵箱|電子信箱|電子郵件|電子郵箱|電郵|信箱",
  ],
  phone: [
    "Telefon|Telefonnummer|Telefon privat|private Telefonnummer|private Mobilnummer|Tel.|Tel. privat|Festnetz|Mobil|Mobiltelefon|Mobilnummer|Handy|Handynummer|Telefon mobil|Mobil privat|Telefon Arbeit|Telefon dienstlich|Telefon geschäftlich",
    "phone|phone number|telephone|mobile|mobile phone|mobile number|cell|cell phone|home phone", "tlf|tlf nr|telefonnr|mobilnr|mobiltlf", "téléphone|portable|tél. portable|téléphone portable|tél. fixe|téléphone fixe|gsm|mobile perso|numéro de téléphone",
    "telefonní číslo|mobilní telefon|telefon domů|číslo telefonu", "الهاتف|رقم الهاتف|التليفون|رقم التليفون|الموبايل|رقم الموبايل|المحمول|رقم المحمول|الجوال|رقم الجوال|هاتف المنزل|تليفون المنزل|هاتف",
    "电话|电话号码|手机|手机号|手机号码|联系电话|電話|電話號碼|手機|手機號碼|聯絡電話|行動電話",
  ],
  street: [
    "Straße|Str.|Straße Hausnummer|Straße und Hausnummer|Straße/Nr.|Straße, Hausnr.|Straße u. Hausnummer|Anschrift|Postanschrift|Adresse", "street|street address|address|address 1|address line 1|address1", "vej|gade|vejnavn|vej og nr|gadenavn",
    "rue|voie|adresse postale|adresse 1", "ulice|adresa|bydliště|trvalé bydliště|ulice a číslo|ulice a č. p.", "الشارع|العنوان|اسم الشارع|الشارع ورقم المبنى|عنوان السكن|محل الإقامة", "街道|地址|住址|通讯地址|家庭住址|通訊地址|聯絡地址",
  ],
  house: [
    "Hausnummer|Hausnr.|Haus-Nr.", "house number|house no", "husnummer|husnr|hus nr", "numéro de rue|n° de rue|numéro de voie|n° de voie", "číslo domu|číslo popisné|č. p.|domovní číslo", "رقم المبنى|رقم المنزل|رقم العقار|رقم البيت", "门牌号|门牌|門牌號碼|門牌號|門牌",
  ],
  zip: [
    "PLZ|Postleitzahl", "zip|zip code|zipcode|postcode|post code|postal code", "postnummer|postnr", "code postal", "PSČ|poštovní směrovací číslo", "الرمز البريدي|الكود البريدي|رمز بريدي", "邮编|邮政编码|郵遞區號|郵編",
  ],
  town: [
    "Ort|Wohnort|Stadt", "town|city|town/city", "by|bynavn|postdistrikt", "ville|commune|localité", "obec|město", "المدينة|البلدة|مدينة|المحافظة", "城市|市|縣市|城鎮",
  ],
  place: [
    "PLZ Ort|PLZ/Ort|PLZ und Ort|PLZ, Wohnort|PLZ Wohnort|Postleitzahl Ort", "postcode and town|zip city|postcode town", "postnummer og by|postnr by|postnr og by", "code postal et ville|cp ville|code postal ville|cp et ville", "PSČ a město|PSČ město|PSČ a obec|PSČ obec",
    "الرمز البريدي والمدينة", "邮编和城市|邮编城市|郵遞區號與城市|郵遞區號縣市",
  ],
  country: ["Land|Staat|Länderkennzeichen|LKZ", "country", "", "pays", "země|stát", "البلد|الدولة", "国家|國家|国家/地区|國家/地區"],
  kind: [
    "Mitgliedsart|Art der Mitgliedschaft|Mitgliedschaft|Mitgliedschaftsart|Mitgliedstyp|Mitgliedsstatus|Mitgliedsgruppe|Mitgliedskategorie", "kind of member|member type|membership type|membership|membership level|type", "medlemstype|medlemskab|medlemskategori|medlemsart",
    "type d'adhésion|type d'adhérent|catégorie d'adhérent|type de membre|catégorie", "druh členství|typ členství|typ člena|kategorie člena|kategorie", "نوع العضوية|نوع العضو|فئة العضوية|العضوية", "会员类型|会员类别|会员种类|會員類別|會員類型|會員種類",
  ],
  joined: [
    "Eintritt|Eintrittsdatum|Eintritt am|eingetreten|eingetreten am|Beitritt|Beitrittsdatum|Mitglied seit|Vereinseintritt|Aufnahmedatum|Mitgliedschaft seit|Beginn der Mitgliedschaft", "joined|joined on|join date|date joined|member since|start date",
    "indmeldt|indmeldt den|indmeldelsesdato|indmeldelse|medlem siden", "date d'adhésion|date d'inscription|date d'entrée|adhérent depuis|première adhésion|membre depuis|adhésion", "členství od|datum vstupu|vstup|členem od|člen od|datum přijetí",
    "تاريخ الانضمام|تاريخ الالتحاق|تاريخ الاشتراك|تاريخ بداية العضوية|بداية العضوية|عضو منذ|تاريخ التسجيل", "入会日期|加入日期|入会时间|入會日期|入會時間",
  ],
  left: [
    "Austritt|Austrittsdatum|Austritt am|ausgetreten|ausgetreten am|Austritt zum|Kündigung zum|gekündigt zum|Vereinsaustritt|Ende der Mitgliedschaft|Mitglied bis", "left|left on|leaves on|last day|end date|date left|leaving date", "udmeldt|udmeldt den|udmeldelsesdato|udmeldelse",
    "date de départ|date de sortie|départ|fin d'adhésion", "členství do|ukončení členství|datum ukončení|konec členství|datum vystoupení|člen do", "تاريخ انتهاء العضوية|نهاية العضوية|تاريخ الانسحاب|تاريخ الخروج|تاريخ إنهاء العضوية|آخر يوم", "退会日期|退会时间|退會日期|退會時間",
  ],
  household: [
    "Haushalt|Haushaltsnummer|Haushaltsnr.|Familie|Familien-Nr.|Familiennr|Familiennummer|Familien-ID|Familienverband", "household|household number|household no|household id|family|family id|family number|family no", "husstand|husstandsnr|husstandsnummer|familienr",
    "foyer|famille|numéro de famille|n° de famille|n° famille", "domácnost|rodina|číslo rodiny", "الأسرة|رقم الأسرة|رقم العائلة|كود الأسرة", "家庭|家庭编号|家庭編號|戶號",
  ],
  payer: [
    "Zahler|Zahlt|Beitragszahler|Beitragszahler-Nr.|abweichender Zahler|abw. Zahler|zahlendes Mitglied|Wer zahlt|Zahler-Nr.|Zahlungspflichtiger|zahlungspflichtige Person", "payer|paid by|who pays|bill to", "betaler|hvem betaler|betales af", "qui paie|payeur|payé par|payeur de la cotisation",
    "plátce|platí|kdo platí", "الدافع|من يدفع|يدفع|المسؤول عن الدفع", "缴费人|付款人|缴费者|繳費人|繳費者",
  ],
  department: [
    "Abteilung|Abteilungen|Sparte|Sparten|Sportart|Sportarten|Hauptsparte", "department|departments|section|sections|sport|sports", "afdeling|afdelinger|hold|idræt|idrætsgren", "activité|activités|discipline|disciplines",
    "oddíl|oddíly|sekce", "القسم|الأقسام|الرياضة|اللعبة|النشاط|الفرع", "分部|部门|项目|运动项目|部門|項目|運動項目|組別",
  ],
  fee: [
    "Beitrag|Jahresbeitrag|Beitragshöhe|Mitgliedsbeitrag|Beitrag EUR|Beitrag in EUR|Beitrag Euro|Beitrag (Betrag)|Beitrag pro Jahr|Beitrag/Jahr|Jahresbeitrag in €|Beitrag in €|Beitragssatz|Halbjahresbeitrag", "fee|fees|dues|membership fee|annual fee|subscription", "kontingent|kontingentsats|årskontingent",
    "cotisation|montant cotisation|montant de la cotisation|cotisation annuelle", "příspěvek|členský příspěvek|výše příspěvku|roční příspěvek|příspěvky", "الاشتراك|قيمة الاشتراك|الاشتراك السنوي|رسوم الاشتراك|رسوم العضوية|مبلغ الاشتراك", "会费|年费|会费金额|會費|年費|會費金額",
  ],
  proof: [
    "Nachweis|Ermäßigung|Ermäßigungsgrund|ermäßigt|Status Ermäßigung|Grund der Ermäßigung|Beitragsermäßigung", "proof|reduced|reduction|reason for reduction|concession|discount", "grund til nedsættelse|nedsættelse|rabat|nedsat kontingent", "motif de réduction|réduction|justificatif|tarif réduit",
    "důvod slevy|sleva|doklad", "سبب التخفيض|التخفيض|الخصم|سبب الخصم|الإثبات", "减免原因|优惠原因|减免|優惠原因|減免原因|減免",
  ],
  proofUntil: [
    "Nachweis bis|Nachweis gültig bis|Ermäßigung bis|ermäßigt bis|Ermäßigung gültig bis", "proof until|proof good until|reduced until|concession until", "nedsættelse til|nedsat til|rabat til", "justificatif jusqu'au|réduction jusqu'au|tarif réduit jusqu'au", "sleva do|doklad do|potvrzení do|sleva platí do",
    "التخفيض حتى|الإثبات حتى|انتهاء التخفيض|تاريخ انتهاء التخفيض", "减免有效期至|证明有效期|减免有效期|減免有效期至|證明有效期限|減免有效期限",
  ],
  iban: [
    "IBAN|IBAN-Nummer|IBAN-Nr.|Kontonummer (IBAN)|Konto IBAN|Kontonummer|Konto-Nr.", "account iban|bank account|account number", "kontonr|bankkonto", "compte bancaire|numéro de compte|n° de compte", "číslo účtu|bankovní účet|účet",
    "رقم IBAN|الآيبان|ايبان|رقم الآيبان|الحساب البنكي|رقم الحساب|رقم الحساب البنكي|رقم الحساب الدولي", "银行账号|银行帐号|账号|银行卡号|銀行帳號|銀行賬號|帳號",
  ],
  holder: [
    "Kontoinhaber|Kontoinhaberin|Kontoinhaber/in|Konto-Inhaber|Ktoi|Ktoi. Name|abweichender Kontoinhaber|Name Kontoinhaber|Name des Kontoinhabers", "account holder|holder|account name|account owner", "kontohaver|kontoindehaver", "titulaire du compte|titulaire",
    "majitel účtu|vlastník účtu", "صاحب الحساب|اسم صاحب الحساب", "账户持有人|户名|开户名|帳戶持有人|戶名",
  ],
  reference: [
    "Mandatsreferenz|SEPA-Mandatsreferenz|Mandatsref.|Mandatsnummer|Mandats-Nr.|Mandat|Mandatsreferenznummer|Mandatsreferenz-Nr.|Mandat-ID|SEPA-Mandat", "mandate|mandate reference|mandate ref|mandate id", "mandatreference|mandatnummer|mandatnr",
    "référence du mandat|RUM|référence unique de mandat|référence mandat", "označení mandátu|číslo mandátu|reference mandátu|mandát", "مرجع التفويض|رقم التفويض|التفويض", "授权编号|授权号|授權編號|授權號碼",
  ],
  signed: [
    "Mandatsdatum|Mandat vom|Mandat Datum|SEPA-Mandatsdatum|Datum Mandat|Mandat unterschrieben|Unterschrift Mandat|SEPA-Lastschrift erteilt am|Mandat erteilt am|erteilt am|Mandat unterschrieben am|SEPA-Mandat vom|SEPA-Mandat erteilt am|Datum des Mandats",
    "mandate date|mandate signed|mandate signed on|date of mandate|signed on", "mandat underskrevet|mandatdato|mandat underskrevet den", "mandat signé le|date du mandat|date de signature du mandat|signé le", "mandát podepsán dne|datum mandátu|mandát podepsán|podepsáno",
    "تاريخ توقيع التفويض|تاريخ التفويض", "授权签名日期|授权日期|授權簽名日期|授權日期",
  ],
  used: [
    "letzte Abbuchung|letzte Lastschrift|letzter Einzug|zuletzt abgebucht|zuletzt eingezogen|letzte Verwendung|letzte Lastschrift am|letzter Lastschrifteinzug", "last debit|last debited|last debited on|last collection|last used", "seneste debitering|sidste debitering|sidst opkrævet|seneste opkrævning",
    "dernier prélèvement le|date du dernier prélèvement|dernier prélèvement", "poslední inkaso dne|poslední inkaso", "تاريخ آخر خصم|آخر خصم|آخر استخدام للتفويض", "上次扣款日期|最近扣款日期|上次扣款",
  ],
  balance: [
    "offen|offener Betrag|offene Beträge|offener Beitrag|offene Forderung|offene Forderungen|offene Posten|Außenstände|Rückstand|Schulden", "open|open amount|open balance|owes|owed|arrears|outstanding", "skyldigt beløb|restance|skylder|udestående", "montant dû|reste dû|reste à payer|impayé|impayés",
    "nezaplacená částka|dluh|nedoplatek|nezaplaceno|zbývá zaplatit", "المبلغ المستحق|المستحق|المتبقي|المتأخرات|مبلغ مستحق|المديونية", "未付金额|欠费|欠费金额|未付金額|欠費|欠費金額",
  ],
};
/** Good only where no other column says it better. */
export const SECOND: Lines = {
  number: ["Nr.|Nummer|externe Nummer", "number|no|id", "", "numéro|n°", "číslo", "الرقم|رقم", "编号|編號"],
  email: ["E-Mail Arbeit|E-Mail geschäftlich|E-Mail dienstlich|E-Mail 2|zweite E-Mail", "work email", "e-mail arbejde", "e-mail professionnel|e-mail pro", "e-mail do práce"],
  kind: ["Status|Beitragsart|Beitragsgruppe|Beitragsklasse", "", "beitragsgruppe", "statut|formule", "", "حالة العضوية", "会员状态|會員狀態"],
};
/** One word that is a last name, a first name or both, as the columns beside it have it. */
export const BARE_NAME = "Name|navn|nom|jméno|الاسم|اسم|名称";
/** What each of these is only the club knows. A single field stands beside "not taken over". */
export const EITHER: readonly (readonly [words: string, fields: readonly FieldKey[]])[] = [
  // The day of the letter, or the last day.
  ["Kündigungsdatum|Kündigung|gekündigt|gekündigt am|date de démission|opsagt|opsagt den|datum výpovědi", ["left"]],
  // A child's parent, who pays or doesn't.
  ["Ebene 1", ["department"]],
  ["valable jusqu'au|gültig bis|valid until|gyldig til|platí do|platnost do|صالح حتى|有效期至|有效期限", ["proofUntil", "left"]],
  ["übergeordnetes Mitglied|Erziehungsberechtigter|Erziehungsberechtigte|gesetzlicher Vertreter|Eltern|legal guardian|guardian|parent|forælder|værge|responsable légal|représentant légal|zákonný zástupce|ولي الأمر|يدفع عنه|监护人|監護人|家长|家長", ["payer"]],
  ["Beitragsbezeichnung|tarif", ["kind", "fee"]],
  ["Betrag|Summe|amount|sum|beløb|montant|částka|المبلغ|مبلغ|金额|金額", ["fee", "balance"]],
  ["Monatsbeitrag|monthly fee|månedskontingent|cotisation mensuelle|měsíční příspěvek|الاشتراك الشهري|月费|月費", ["fee"]],
  // Above or below nothing, and nobody says which of them is a debt.
  ["Saldo|Kontostand|balance|opening balance|solde|zůstatek|الرصيد|رصيد|余额|餘額|結餘|结余", ["balance"]],
  // The day somebody signed, but what?
  ["Unterschriftsdatum|Datum der Unterschrift|unterschrieben am|date signed|underskrevet den|date de signature|datum podpisu|تاريخ التوقيع|签名日期|簽名日期", ["signed", "joined"]],
  // A running number, or the member's.
  ["lfd. Nr.|laufende Nummer|pos.|løbenr|n° d'ordre|poř. č.|pořadové číslo|م|مسلسل|序号|序號", ["number"]],
];
/** The postcode in French, the number of the house in Czech. */
export const POSTCODE_OR_HOUSE = "cp";
/** Yes or no of something that is no department. */
export const NO_DEPARTMENT =
  /datenschutz|dsgvo|gdpr|rgpd|newsletter|rundbrief|foto|photo|bild|einwillig|einverst|consent|samtykke|souhlas|accord|aktiv|active|actif|zahlt|bezahlt|paid|betalt|paye|zaplaceno|lastschrift|sepa|mandat|موافقة|صورة|مدفوع|同意|照片|隐私|隱私|个资|個資|已付|已缴|已繳/;

/** What a list says in brackets behind a heading, and what makes another thing of it. */
export const ANOTHER_THING = /bezeichnung|\btyp\b|\bart\b|zeitraum|faellig|waehrung|turnus|intervall|\bvon\b|\bbis\b|\bid\b|\bname\b|\btype\b|period|due|currency|label|libelle|periode|echeance|devise|nazev|obdobi|splatn|mena|betegnelse|forfald|نوع|فترة|عملة|استحقاق|名称|名稱|类型|類型|周期|週期|到期|币种|幣別/;
/** Words that say something about somebody's health, as `bareWords` writes them. */
export const HEALTH = new RegExp([
  "allerg|krank|gesundheit|behinder|schwerbeschaed|\\bgdb\\b|diagnos|medikament|medizin|arznei|attest(?!ation)|impf|blutgruppe|blutdruck|diabet|asthma|epileps|herzfehler|herzleiden|rheuma|pflegegrad|pflegestufe|reha\\b|schwanger|chronisch|rollstuhl|autis|\\badhs\\b|verletzung|unvertraeglich|insulin|depress",
  "\\bhealth|illness|disease|disab|handicap|medical|medication|medicine|vaccin|blood|pregnan|chronic|wheelchair|\\badhd\\b|injur|\\bcancer\\b|intoleran",
  "\\bsygdom|\\bhelbred|\\bblodtype|\\bgravid|\\bmedicin|epilepsi|sukkersyge|korestol|kørestol|\\bastma|\\bskade",
  "\\bmaladi|\\bsante\\b|groupe sanguin|enceinte|invalidit|\\basthm|\\btraitement|\\bblessure|fauteuil roulant|certificat medical|epilep",
  "zdravot|\\bnemoc|alergi|postizen|\\bleky\\b|\\blekar|ockovan|krevni|tehoten|invalidn|cukrovk|\\bztp\\b|\\bzraneni|\\buraz",
  "حساسي|مرض|امراض|مريض|الصحة|صحية|اعاق|معاق|ذوي الهمم|احتياجات خاصة|الاحتياجات الخاصة|تشخيص|دواء|ادوية|علاج|تقرير طبي|طبية|تطعيم|لقاح|فصيلة الدم|ضغط الدم|السكري|الربو|الصرع|كرسي متحرك|توحد|اكتياب|اصابة|اصابات|مزمن|نسبة العجز",
  "过敏|過敏|健康|疾病|病史|病症|病历|病歷|残疾|殘疾|残障|殘障|身心障|诊断|診斷|药物|藥物|用药|用藥|医疗|醫療|疫苗|血型|怀孕|懷孕|慢性|糖尿|哮喘|气喘|氣喘|癫痫|癲癇|自闭|自閉|抑郁|憂鬱|轮椅|輪椅|受伤|受傷|体检|體檢",
].join("|"));
/** The number a state gives each person, and the papers it stands on: nothing for a club's list. */
export const STATE_NUMBER = new RegExp([
  "\\bcpr\\b|\\bpersonnummer|sozialversicherung|\\bsv nr\\b|\\bsteuer ?id|steueridentif|steuernummer|\\bpersonalausweis|\\bausweisnummer|\\bausweis nr\\b|\\breisepass|\\bssn\\b|social security|national id|national insurance|\\bpassport|identity card|\\bid card",
  "\\bpasnummer\\b|\\bnir\\b|securite sociale|\\bpasseport|carte d identite|piece d identite|\\brodne c|\\brodneho cisla|\\brc\\b|obcansk|cestovni pas",
  "الرقم القومي|الرقم الوطني|رقم الهوية|بطاقة الهوية|البطاقة الشخصية|جواز|身份证|身份證|身分證|护照|護照|证件号|證件號|居留证|居留證",
].join("|"));
/** How such numbers look: Danish, Czech, Chinese, of Taiwan, Egyptian, French. */
export const LIKE_STATE_NUMBER = /^(\d{6}-\d{4}|\d{6}\/\d{3,4}|\d{17}[\dXx]|[A-Z][12]\d{8}|[23]\d{13}|[1-4] ?\d\d ?\d\d ?\d[\dAB] ?\d{3} ?\d{3}( ?\d\d)?)$/;
