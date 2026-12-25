/**
 * What this app decided for everybody and a lawyer or a tax adviser should look at in the club's own country. Adminium lists
 * them for whoever runs the club; what must not go wrong, a gift receipt, waits for its own mark in the settings.
 */
import { l } from "./labels.ts";

type Ask = "lawyer" | "tax";
const point = (key: string, ask: Ask, where: string[], title: string, does: string, why: string, choice: string, countries?: string[]) => ({
  key, rev: 1, ask, ...(countries === undefined ? {} : { countries }), where, title: l(title), does: l(does), why: l(why), choice: l(choice),
});

export const POINTS = {
  country: { table: "settings", column: "country" },
  list: [
    point("receipt-wording", "tax", ["setting:settings.receipt_wording_checked_on"], "The wording of a gift receipt", "A German receipt is issued only once every field of the tax notice is filled in and somebody has marked the wording as checked.", "A wrong receipt can make the club pay the tax the giver saved.", "The wording follows the official sample. Compare it with your notice before the first receipt.", ["DE"]),
    point("fees-as-gifts", "tax", ["setting:settings.fees_deductible"], "Fees are no gifts", "Fees never stand on a receipt while this is off.", "In Germany fees of a sports, music or garden club can't be deducted.", "Off beforehand.", ["DE"]),
    point("debit-notice", "lawyer", ["setting:settings.notice_days", "email:clubs-notice"], "How early a payer is told of a debit", "Each payer gets a mail 21 days before, never later than 14.", "The rules of direct debit ask for 14 days unless a shorter time was agreed.", "21 days, and no shorter time than 14 can be set.", ["EU"]),
    point("typed-mandate", "lawyer", ["email:clubs-account-changed"], "A mandate typed on the page", "A payer may type a mandate on the members' page. It is marked as typed, with the time.", "A debit without a signed mandate can be objected to for 13 months. Many banks accept a typed one, not all do.", "Accepted, and marked. Ask your bank.", ["EU"]),
    point("reminder-charges", "lawyer", ["setting:settings.charge_1", "email:clubs-reminder", "email:clubs-last-reminder"], "Charges for reminders and returned debits", "Nothing is charged until you set an amount.", "What may be charged depends on the statutes, and a flat charge above the real cost may be void.", "No charges beforehand."),
    point("striking-off", "lawyer", ["email:clubs-struck"], "Striking off a member who does not pay", "Only the board can do it, with a reason, never by itself.", "It needs a rule in the statutes, and reminders that say it.", "Two reminders first."),
    point("who-votes", "lawyer", ["setting:settings.vote_from_age", "setting:settings.guardian_votes"], "Who votes at the meeting", "No invitation goes out before both questions are answered.", "The statutes say from which age members vote and whether parents vote for their children.", "No answer beforehand."),
    point("invitation-by-mail", "lawyer", ["setting:settings.invite_way", "setting:settings.invite_days", "email:clubs-invitation"], "The invitation by mail", "The invitation goes by mail to whoever gave an address; the others are printed a letter. How each member was invited is kept.", "The statutes say how and how early a club invites, and a decision can be contested where it did not.", "Mail, 14 days."),
    point("keeping", "lawyer", ["legal:privacy"], "How long data is kept", "Money papers eleven years, then without names. Contact data one year after nobody needs it, marks at trainings one year.", "Tax and privacy law set these periods, and they differ by country.", "Long enough for ten full years; everything else as short as the work allows."),
    point("certificates", "lawyer", ["legal:privacy"], "Certificates of good conduct", "Only that one was looked at is noted, with the days. The paper and what it says are never kept.", "In Germany more than that may not be stored.", "Deleted three months after the last day with children.", ["DE"]),
    point("pickups", "lawyer", ["legal:privacy"], "Whom to call for a child", "A family can say whom to call and who may fetch the child. Only whoever trains or leads the group and the office read it, and each look is written down.", "It is about children, and the family has to know who reads it.", "Kept with who said it and when, and deleted a month after the child has left the group. There is no field for health data.", ["EU"]),
    point("area-tax", "tax", ["legal:privacy"], "The four areas of the book", "Each category belongs to one of four areas. The app adds up; it works out no tax.", "Which area an income belongs to decides about tax and about the club's status.", "A proposal for each category, which you can change.", ["DE"]),
  ],
};
