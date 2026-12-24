/** The members' screens, by view, each a chunk of its own: a stranger who fills in the form loads no part of a bill. */
import type { ComponentType } from "react";

import type { PublicPort } from "../data/public/port.ts";
import { piece } from "../lib/pieces.tsx";
import type { CustomerView } from "../surface-nav.ts";

export interface MemberProps {
  port: PublicPort;
  /** The screen's own part of the address (a step, a bill's id), or null. */
  rest: string | null;
}
export const MEMBER_SCREENS: Record<CustomerView, ComponentType<MemberProps>> = {
  home: piece(() => import("../screens/member/Home.tsx")),
  join: piece(() => import("../screens/member/Join.tsx")),
  owe: piece(() => import("../screens/member/Owe.tsx")),
  account: piece(() => import("../screens/member/Account.tsx")),
  leave: piece(() => import("../screens/member/Leave.tsx")),
  training: piece(() => import("../screens/member/Training.tsx")),
  meeting: piece(() => import("../screens/member/Meeting.tsx")),
  hours: piece(() => import("../screens/member/Hours.tsx")),
  papers: piece(() => import("../screens/member/Papers.tsx")),
  bill: piece(() => import("../screens/member/Bill.tsx")),
  stop: piece(() => import("../screens/member/Stop.tsx")),
  decision: piece(() => import("../screens/member/Decision.tsx")),
  legal: piece(() => import("../screens/member/LegalText.tsx")),
};
