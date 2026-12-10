export interface EmailHistory {
  sender: string;
  body: string;
  date: string;
}

export interface Email {
  id: string;
  sender: string;
  recipient: string;
  subject: string;
  body: string;
  folder: string;
  date: string;
  read: boolean;
  replied: boolean;
  bounced: boolean;
  threadId: string;
  history: EmailHistory[];
}

export type DynamicEmailStatus =
  | "Sent"
  | "Opened"
  | "Clicked"
  | "Opened + Clicked"
  | "Failed"
  | "Bounced"
  | "Invalid"
  | "Pending";

export interface EmailOpenEventItem {
  id: string;
  openedAt: string;
  isLikelyProxy: boolean;
  proxyProvider?: string | null;
}

export interface EmailClickEventItem {
  id: string;
  eventId: string;
  clickedAt: string;
  isLikelyScanner: boolean;
}

export interface EmailLinkStats {
  id: string;
  linkToken: string;
  linkText: string;
  originalUrl: string;
  clickCount: number;
  firstClickedAt?: string | null;
  lastClickedAt?: string | null;
  clickEvents: EmailClickEventItem[];
}

export interface EmailTimelineEvent {
  id: string;
  type: "EMAIL_SENT" | "EMAIL_OPENED" | "LINK_CLICKED" | "EMAIL_FAILED" | "EMAIL_BOUNCED";
  timestamp: string;
  title: string;
  description: string;
  linkText?: string;
  originalUrl?: string;
  isLikelyProxy?: boolean;
  proxyProvider?: string | null;
  isLikelyScanner?: boolean;
  emailLogId: string;
}

export interface EmailTrackingDetails {
  id: string;
  recipientName: string;
  recipientEmail: string;
  subject: string;
  sentAt: string;
  sentByUserId: string;
  sentByName?: string | null;
  status: DynamicEmailStatus;
  statusCode: string;
  errorMessage?: string | null;
  bounceReason?: string | null;
  bouncedAt?: string | null;
  attachments?: string | null;
  emailBody: string;
  openTracking: {
    isOpened: boolean;
    firstOpenedAt?: string | null;
    lastOpenedAt?: string | null;
    openCount: number;
    events: EmailOpenEventItem[];
  };
  clickTracking: {
    totalClickedLinks: number;
    totalClickCount: number;
    firstClickedAt?: string | null;
    lastClickedAt?: string | null;
    links: EmailLinkStats[];
  };
  timeline: EmailTimelineEvent[];
}