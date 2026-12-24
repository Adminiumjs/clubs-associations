/**
 * The staff screens, by view; each is a chunk of its own, and a file in the folder of the part it belongs to
 * (`src/screens/<part>/`). A screen is a default export that takes `ScreenProps`; its address is in `src/surface-nav.ts`.
 */
import type { ComponentType } from "react";

import { piece } from "../lib/pieces.tsx";
import type { StaffPort } from "../staff/port.ts";
import type { StaffView } from "../surface-nav.ts";

export interface ScreenProps {
  port: StaffPort;
  /** The screen's own part of the address (a row's id), or null. */
  rest: string | null;
}
export const STAFF_SCREENS: Record<StaffView, ComponentType<ScreenProps>> = {
  // office
  today: piece(() => import("../screens/office/Today.tsx")),
  members: piece(() => import("../screens/office/Members.tsx")),
  member: piece(() => import("../screens/office/Member.tsx")),
  household: piece(() => import("../screens/office/Household.tsx")),
  applications: piece(() => import("../screens/office/Applications.tsx")),
  application: piece(() => import("../screens/office/Application.tsx")),
  certificates: piece(() => import("../screens/office/Certificates.tsx")),
  setup: piece(() => import("../screens/office/SetUp.tsx")),
  settings: piece(() => import("../screens/office/Settings.tsx")),
  // money
  fees: piece(() => import("../screens/money/Fees.tsx")),
  runs: piece(() => import("../screens/money/Runs.tsx")),
  run: piece(() => import("../screens/money/Run.tsx")),
  bank: piece(() => import("../screens/money/Bank.tsx")),
  bankfile: piece(() => import("../screens/money/BankFile.tsx")),
  returned: piece(() => import("../screens/money/Returned.tsx")),
  behind: piece(() => import("../screens/money/Behind.tsx")),
  // meetings
  meetings: piece(() => import("../screens/meetings/Meetings.tsx")),
  meeting: piece(() => import("../screens/meetings/Meeting.tsx")),
  meetingday: piece(() => import("../screens/meetings/MeetingDay.tsx")),
  minutes: piece(() => import("../screens/meetings/Minutes.tsx")),
  // book
  gifts: piece(() => import("../screens/book/Gifts.tsx")),
  book: piece(() => import("../screens/book/Book.tsx")),
  year: piece(() => import("../screens/book/Year.tsx")),
  audit: piece(() => import("../screens/book/Audit.tsx")),
  // sport
  department: piece(() => import("../screens/sport/Department.tsx")),
  training: piece(() => import("../screens/sport/Training.tsx")),
  duties: piece(() => import("../screens/sport/Duties.tsx")),
  figures: piece(() => import("../screens/sport/Figures.tsx")),
  // import
  import: piece(() => import("../screens/import/Import.tsx")),
};
