/**
 * Line icons for the management center (task #985) — stroke = currentColor,
 * thin and rounded.
 */

import type { ReactNode, SVGProps } from 'react';

type P = SVGProps<SVGSVGElement> & { size?: number };

function Svg({ size = 16, children, ...rest }: P & { children: ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden {...rest}>
      {children}
    </svg>
  );
}

/** A warning triangle — the customer-problems page. */
export const IconAlert = (p: P) => (
  <Svg {...p}><path d="M10.3 4.2L2.8 17.5A2 2 0 0 0 4.5 20.5h15a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0z" /><path d="M12 9.5v4.2" /><path d="M12 17h.01" strokeWidth={2.4} /></Svg>
);
/** Rows with a mark — the field setup page. */
export const IconFields = (p: P) => (
  <Svg {...p}><rect x="3.5" y="4.5" width="17" height="15" rx="2" /><path d="M3.5 9.5h17M3.5 14.5h17M9 9.5v10" /></Svg>
);
export const IconCheckCircle = (p: P) => (
  <Svg {...p}><circle cx="12" cy="12" r="9" /><path d="M8 12.3l2.7 2.7L16.2 9.4" /></Svg>
);
export const IconChat = (p: P) => (
  <Svg {...p}><path d="M20 12a8 8 0 0 1-11.6 7.1L4 20l1-4A8 8 0 1 1 20 12z" /></Svg>
);
export const IconClock = (p: P) => (<Svg {...p}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></Svg>);
/** An hourglass — the data retention page. */
export const IconHourglass = (p: P) => (
  <Svg {...p}><path d="M6.5 3.5h11M6.5 20.5h11" /><path d="M7.5 3.5c0 4.5 4.5 5.5 4.5 8.5s-4.5 4-4.5 8.5M16.5 3.5c0 4.5-4.5 5.5-4.5 8.5s4.5 4 4.5 8.5" /></Svg>
);
export const IconFlask = (p: P) => (
  <Svg {...p}><path d="M9.5 3.5h5M10.5 3.5v5.2L5.2 18a1.7 1.7 0 0 0 1.5 2.5h10.6a1.7 1.7 0 0 0 1.5-2.5l-5.3-9.3V3.5" /><path d="M7.6 14h8.8" /></Svg>
);
export const IconCheck = (p: P) => (<Svg {...p}><path d="M5 12.5l4.5 4.5L19 7.5" /></Svg>);
export const IconChevronDown = (p: P) => (<Svg {...p}><path d="M6 9l6 6 6-6" /></Svg>);
export const IconRefresh = (p: P) => (
  <Svg {...p}><path d="M20 11a8 8 0 0 0-14.3-4.5L4 8.5" /><path d="M4 4v4.5h4.5" /><path d="M4 13a8 8 0 0 0 14.3 4.5l1.7-2" /><path d="M20 20v-4.5h-4.5" /></Svg>
);
export const IconExternal = (p: P) => (
  <Svg {...p}><path d="M14 4h6v6" /><path d="M20 4l-9 9" /><path d="M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10" /></Svg>
);
export const IconClose = (p: P) => (<Svg {...p}><path d="M6 6l12 12M18 6L6 18" /></Svg>);
/** Sign out, drawn for RTL: the door on the right, the arrow leaving to the left (the way Hebrew reads on). */
export const IconSignOut = (p: P) => (
  <Svg {...p}><path d="M15 4h3.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H15" /><path d="M10 16l-4-4 4-4" /><path d="M6 12h10" /></Svg>
);
export const IconAgent = (p: P) => (
  <Svg {...p}><rect x="4.5" y="7" width="15" height="11" rx="3" /><path d="M12 7V4.5" /><circle cx="9.3" cy="12.5" r="1" fill="currentColor" /><circle cx="14.7" cy="12.5" r="1" fill="currentColor" /></Svg>
);
/** Two people — the users page. */
export const IconUsers = (p: P) => (
  <Svg {...p}><circle cx="9" cy="8.5" r="3.2" /><path d="M3.5 19.5a5.5 5.5 0 0 1 11 0" /><path d="M15.5 5.6a3.2 3.2 0 0 1 0 5.8" /><path d="M17.5 14.3a5.5 5.5 0 0 1 3 5.2" /></Svg>
);
/** A bell — the error center (who gets an email about which error). */
export const IconBell = (p: P) => (
  <Svg {...p}><path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z" /><path d="M10 20.5a2 2 0 0 0 4 0" /></Svg>
);
/** A badge with a person — the team page (the people who work on the platform). */
export const IconTeam = (p: P) => (
  <Svg {...p}><rect x="4" y="3.5" width="16" height="17" rx="2.5" /><circle cx="12" cy="10" r="2.6" /><path d="M7.8 17a4.3 4.3 0 0 1 8.4 0" /></Svg>
);
export const IconPause =(p: P) => (<Svg {...p}><path d="M9 5.5v13M15 5.5v13" /></Svg>);
export const IconPlay = (p: P) => (<Svg {...p}><path d="M8 5.5l10.5 6.5L8 18.5z" /></Svg>);
export const IconTrash = (p: P) => (
  <Svg {...p}><path d="M4.5 7h15" /><path d="M9.5 7V5a1.5 1.5 0 0 1 1.5-1.5h2A1.5 1.5 0 0 1 14.5 5v2" /><path d="M6.5 7l.8 11.6A2 2 0 0 0 9.3 20.5h5.4a2 2 0 0 0 2-1.9L17.5 7" /><path d="M10.2 11v5.5M13.8 11v5.5" /></Svg>
);
export const IconGrid = (p: P) => (
  <Svg {...p}><rect x="4" y="4" width="6.5" height="6.5" rx="1.4" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.4" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.4" /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.4" /></Svg>
);
/** A point sending waves — the live data page (#1058). */
export const IconLive = (p: P) => (
  <Svg {...p}><circle cx="12" cy="12" r="1.8" /><path d="M8.2 8.2a5.4 5.4 0 0 0 0 7.6M15.8 8.2a5.4 5.4 0 0 1 0 7.6" /><path d="M5.3 5.3a9.5 9.5 0 0 0 0 13.4M18.7 5.3a9.5 9.5 0 0 1 0 13.4" /></Svg>
);
/* What a live source reads — one plain picture per kind of reader, never a publisher's logo. */
/** A feed. */
export const IconFeed = (p: P) => (
  <Svg {...p}><path d="M5 11a8 8 0 0 1 8 8" /><path d="M5 5a14 14 0 0 1 14 14" /><circle cx="6" cy="18" r="1.3" fill="currentColor" /></Svg>
);
/** An API. */
export const IconApi = (p: P) => (
  <Svg {...p}><path d="M8.5 5C6.5 5 6 6 6 7.5v2.2c0 1-.6 2.3-2 2.3 1.4 0 2 1.3 2 2.3v2.2C6 18 6.5 19 8.5 19" /><path d="M15.5 5c2 0 2.5 1 2.5 2.5v2.2c0 1 .6 2.3 2 2.3-1.4 0-2 1.3-2 2.3v2.2c0 1.5-.5 2.5-2.5 2.5" /></Svg>
);
/** A web page. */
export const IconGlobe = (p: P) => (
  <Svg {...p}><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17" /><path d="M12 3.5c2.4 2.4 3.5 5.3 3.5 8.5s-1.1 6.1-3.5 8.5c-2.4-2.4-3.5-5.3-3.5-8.5s1.1-6.1 3.5-8.5z" /></Svg>
);
/** Figures (an official data service). */
export const IconData = (p: P) => (
  <Svg {...p}><path d="M4.5 19.5h15" /><path d="M7 16v-4.5M11 16V8M15 16v-6M19 16V5.5" /></Svg>
);
/** Anything else. */
export const IconPlug = (p: P) => (
  <Svg {...p}><path d="M9 3.5v4M15 3.5v4" /><path d="M6.5 7.5h11v3a5.5 5.5 0 0 1-11 0z" /><path d="M12 16v4.5" /></Svg>
);
/** A chat bubble with a handset — the WhatsApp page (#1037). Our own line drawing, not the brand logo. */
export const IconWhatsApp = (p: P) => (
  <Svg {...p}>
    <path d="M20 12a8 8 0 0 1-11.6 7.1L4 20l1-4A8 8 0 1 1 20 12z" />
    <path d="M9.4 8.7c.3-.3.7-.3.9.1l.6 1.2c.1.3.1.6-.2.8l-.4.4c.5 1 1.3 1.8 2.4 2.4l.4-.4c.2-.3.5-.3.8-.2l1.2.6c.4.2.4.6.1.9l-.5.5c-.5.5-1.3.6-2 .3a8 8 0 0 1-3.9-3.9c-.3-.7-.2-1.5.3-2z" strokeWidth={1.4} />
  </Svg>
);
/** A bubble with three dots — a number on the default (automatic) reply. */
export const IconAutoReply = (p: P) => (
  <Svg {...p}>
    <path d="M20 12a8 8 0 0 1-11.6 7.1L4 20l1-4A8 8 0 1 1 20 12z" />
    <path d="M8.5 12h.01M12 12h.01M15.5 12h.01" strokeWidth={2.6} />
  </Svg>
);
/** Two opposite arrows — switching who answers. */
export const IconSwap = (p: P) => (
  <Svg {...p}><path d="M4 8h14" /><path d="M15 5l3 3-3 3" /><path d="M20 16H6" /><path d="M9 13l-3 3 3 3" /></Svg>
);
/** An "i" in a circle. */
export const IconInfo = (p: P) => (
  <Svg {...p}><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5" /><path d="M12 8h.01" strokeWidth={2.4} /></Svg>
);
/** One person. */
export const IconPerson = (p: P) => (
  <Svg {...p}><circle cx="12" cy="8.5" r="3.5" /><path d="M5 20a7 7 0 0 1 14 0" /></Svg>
);
/** A calendar — the period toggle's from–to (#1001). */
export const IconCalendar = (p: P) => (
  <Svg {...p}><rect x="4" y="5.5" width="16" height="14.5" rx="2" /><path d="M4 10h16" /><path d="M8.5 3.5v4M15.5 3.5v4" /></Svg>
);
/** Bars — "שימוש במודלים" (#1068). */
export const IconBars = (p: P) => (
  <Svg {...p}><path d="M4 20h16" /><path d="M7 16.5V11M12 16.5V6.5M17 16.5v-3.5" /></Svg>
);
/** A receipt — "חיוב בפועל" (#1068). */
export const IconReceipt = (p: P) => (
  <Svg {...p}><path d="M6 3.5h12v17l-2.4-1.6-2.4 1.6-2.4-1.6-2.4 1.6L6 20.5z" /><path d="M9.5 8.5h5M9.5 12h5M9.5 15.5h3" /></Svg>
);
/** A paper plane — a WhatsApp message that left Lybi; sending a template (#1100 / #1101). */
export const IconSend = (p: P) => (
  <Svg {...p}><path d="M20.5 3.5L10 14" /><path d="M20.5 3.5l-6.5 17-4-6.5-6.5-4z" /></Svg>
);
/** Two ticks — a WhatsApp message delivered / read (#1100). */
export const IconChecks = (p: P) => (
  <Svg {...p}><path d="M2.5 12.5l4.5 4.5 9-9.5" /><path d="M12 16l1 1 9-9.5" /></Svg>
);
/** A plus — adding a row (#1092). */
export const IconPlus = (p: P) => (<Svg {...p}><path d="M12 5v14M5 12h14" /></Svg>);
/** Two sheets — copying a user's personal link (#1067). */
export const IconCopy = (p: P) => (
  <Svg {...p}><rect x="8.5" y="8.5" width="11" height="11" rx="2" /><path d="M15.5 8.5V6.5a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2" /></Svg>
);
