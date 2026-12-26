/** Everything the club tells somebody: a message is a mail or a text, so a text is a kind of its own. */
export interface Kind {
  kind: string;
  name: string;
  /** Whether a new club sends it. */
  starts: boolean;
  /** What a payer or a member has to be told: no switch turns it off. */
  always?: true;
  /** The part of the app it belongs to. */
  module?: string;
}
const on = (key: string, name: string, module?: string): Kind => ({ kind: key, name, starts: true, ...(module === undefined ? {} : { module }) });
const off = (key: string, name: string, module?: string): Kind => ({ ...on(key, name, module), starts: false });
const always = (key: string, name: string): Kind => ({ ...on(key, name), always: true });

export const MEMBER_MAILS: Kind[] = [
  on("application_received", "Application received"),
  on("welcome", "Welcome to the club"),
  on("refused", "Application refused"),
  on("confirm_parent", "Are you the parent?"),
  on("leaving_received", "Notice to leave received"),
  off("goodbye", "Goodbye"),
  always("struck", "Membership ended by the board"),
  always("struck_child", "Membership of a child ended by the board"),
  always("struck_back", "The board took its decision back"),
  on("proof_ends", "A proof runs out"),
  on("turn_18", "Of age soon"),
  on("photo_no", "A no to photos of a child"),
];
export const MONEY_MAILS: Kind[] = [
  always("notice", "Notice before a debit"),
  always("notice_again", "Notice with a new day or sum"),
  on("owe", "What is owed"),
  on("returned", "A debit came back"),
  on("try_again", "We try the debit again"),
  on("reminder", "Reminder"),
  on("last_reminder", "Last reminder"),
  on("cancelled", "A bill was cancelled"),
  on("account_changed", "Bank account changed"),
  on("sign_mandate", "A mandate to sign"),
];
export const CLUB_MAILS: Kind[] = [
  on("invitation", "Invitation to a meeting", "meetings"),
  on("meeting_changed", "A meeting was moved", "meetings"),
  on("meeting_off", "A meeting was called off", "meetings"),
  on("training_cancelled", "Training called off", "sport"),
  on("training_moved", "A training was moved", "sport"),
  off("helpers_wanted", "Helpers wanted", "hours"),
  off("hours_half", "Your hours so far", "hours"),
  on("gift_thanks", "Thank you for a gift", "gifts"),
  on("receipt", "A gift receipt", "gifts"),
];
export const OFFICE_MAILS: Kind[] = [
  on("office_new", "Office: a new application"),
  on("office_leaving", "Office: a notice to leave"),
  on("office_photo_no", "Office: a no to photos"),
  on("office_returned", "Office: debits came back"),
  on("office_term_ends", "Office: a term of office ends"),
  on("run_look", "Office: a run waits for a second look"),
  on("run_back", "Office: a run was sent back"),
  on("file_from", "Office: the bank file can go"),
  on("file_last", "Office: last days for the bank file"),
];
export const MAIL_KINDS: Kind[] = [...MEMBER_MAILS, ...MONEY_MAILS, ...CLUB_MAILS, ...OFFICE_MAILS];
export const TEXT_KINDS: Kind[] = [off("training_cancelled_text", "Text message: training called off", "sport")];
export const ALL_KINDS: Kind[] = [...MAIL_KINDS, ...TEXT_KINDS];
/** The ones a club turns on and off, one box each in its settings. */
export const SWITCHED: Kind[] = ALL_KINDS.filter((kind) => kind.always !== true);
export const switchOf = (kind: string): string => `${kind}_on`;
/** `gift_thanks` → `clubs-gift-thanks`. */
export const templateKey = (key: string): string => `clubs-${key.replaceAll("_", "-")}`;
