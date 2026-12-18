export type CoupleRole = 'NONE' | 'PARTNER_ONE' | 'PARTNER_TWO';
export type ActiveRole = 'PARTNER_ONE' | 'PARTNER_TWO';

export interface UserProfile {
  userId: string;
  activeCoupleId: string;
  roleInCouple: CoupleRole;
  displayName: string;
  ownCoupleId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CoupleInvite {
  inviteCode: string;
  coupleId: string;
  ownerUid: string;
  partnerOneName: string;
  active: boolean;
  claimedByUid?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CoupleSpace {
  id: string;
  ownerUid: string;
  partnerOneUid: string;
  partnerTwoUid: string;
  memberUids: string[];
  partnerOneName: string;
  partnerTwoName: string;
  inviteCode: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type WishlistCategory = 'ROMANCE' | 'JUEGOS' | 'LUGARES' | 'SENSORIAL' | 'FANTASIAS' | 'OTRO';
export type ConsentState = 'ACCEPT' | 'NEGOTIABLE' | 'DECLINE';
export type InitiatorRole = 'PARTNER_ONE' | 'PARTNER_TWO' | 'BOTH';

export interface WishlistItem {
  id: string;
  coupleId: string;
  userId: string;
  title: string;
  notes?: string;
  category: WishlistCategory;
  myConsent: ConsentState;
  partnerConsent: ConsentState;
  proposedBy: InitiatorRole;
  completed: boolean;
  completedCount: number;
  photoFileNames?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type PlanKind = 'ROMANTIC_DATE' | 'UPCOMING_PLAN' | 'SPECIAL_ACTIVITY' | 'WISHLIST_PICK';
export type VoteState = 'PENDING' | 'YES' | 'MAYBE' | 'NO';

export interface NextTimePost {
  id: string;
  coupleId: string;
  userId: string;
  authorRole: ActiveRole;
  title: string;
  message?: string;
  planKind: PlanKind;
  targetWhen?: string;
  mentionedItemIds?: string[];
  mentionedItemTitles?: string[];
  partnerReaction?: string;
  partnerOneVote: VoteState;
  partnerTwoVote: VoteState;
  status: 'ACTIVE' | 'DONE';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ActivityLog {
  id: string;
  coupleId: string;
  userId: string;
  title: string;
  notes?: string;
  linkedItemId?: string;
  category: string;
  rating: number;
  initiatedBy: InitiatorRole;
  occurredAtMillis: number;
  accessories?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type FantasyMood = 'SUAVE' | 'APASIONADA' | 'ATREVIDA' | 'ROL' | 'LUGAR';
export type FantasyInterest = 'PENDING' | 'YES' | 'NO';

export interface Fantasy {
  id: string;
  coupleId: string;
  userId: string;
  title: string;
  scenario?: string;
  mood: FantasyMood;
  partnerOneInterest: FantasyInterest;
  partnerTwoInterest: FantasyInterest;
  secretMode: boolean;
  matched: boolean;
  photoFileNames?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PrivateFantasy {
  id: string;
  userId: string;
  title: string;
  scenario?: string;
  mood: FantasyMood;
  photoFileNames?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PrivateWishlistItem {
  id: string;
  userId: string;
  title: string;
  notes?: string;
  category: WishlistCategory;
  completed: boolean;
  completedCount: number;
  photoFileNames?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type FavoriteCategory =
  | 'ALL'
  | 'BDSM'
  | 'ROMANTICA'
  | 'SENSORIAL'
  | 'ROL'
  | 'TANTRICO'
  | 'FETICHES'
  | 'ESCAPADAS';

export interface FavoriteFantasy {
  id: string;
  coupleId: string;
  userId: string;
  title: string;
  category: FavoriteCategory;
  intensity?: string;
  description: string;
  howToTry?: string;
  visualCue?: string;
  photoFileNames?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type AgreementKind = 'AGREEMENT' | 'RULE' | 'BOUNDARY' | 'CHECKIN';
export type AgreementScope = 'INTIMACY' | 'PRIVACY' | 'COMMUNICATION' | 'AFTERCARE' | 'GENERAL';

export interface Agreement {
  id: string;
  coupleId: string;
  userId: string;
  title: string;
  details?: string;
  kind: AgreementKind;
  scope: AgreementScope;
  partnerOneConfirmed: boolean;
  partnerTwoConfirmed: boolean;
  essential: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type PosePreference = 'NONE' | 'LIKED' | 'DISLIKED';

export interface PoseStatus {
  id: string;
  coupleId: string;
  userId: string;
  poseId: string;
  done: boolean;
  doneCount: number;
  preference: PosePreference;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Coupon {
  id: string;
  coupleId: string;
  userId: string;
  title: string;
  description?: string;
  categoryLabel?: string;
  issuedByRole: ActiveRole;
  recipientRole: ActiveRole;
  linkedFavoriteId?: string;
  linkedFavoriteTitle?: string;
  status: 'AVAILABLE' | 'REDEEMED';
  redeemedAtMillis?: number;
  scheduledPlanId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type DailyQuestionCategory = 'PROFUNDA' | 'PICANTE' | 'JUEGO';

export interface DailyQuestion {
  id: string;
  coupleId: string;
  userId: string;
  questionId: string;
  dayKey: string;
  category: DailyQuestionCategory;
  questionText: string;
  partnerOneAnswer?: string;
  partnerTwoAnswer?: string;
  partnerOneAnswered: boolean;
  partnerTwoAnswered: boolean;
  revealed: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FlashMessage {
  id: string;
  coupleId: string;
  userId: string;
  senderRole: ActiveRole;
  recipientRole: ActiveRole;
  kind: 'TEXT' | 'VOICE';
  textBody?: string;
  audioBase64?: string;
  audioDurationSec?: number;
  audioMimeType?: string;
  encrypted?: boolean;
  hasPassphrase?: boolean;
  destructAfterRead: boolean;
  ttlHours: number;
  expiresAtMillis: number;
  openedByRecipient: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PlaylistTrack {
  id: string;
  coupleId: string;
  userId: string;
  title: string;
  artist: string;
  addedByRole: ActiveRole;
  youtubeId?: string;
  youtubeUrl?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type SignalType = 'TOY_AT_HOME' | 'ALONE_AT_HOME';
export type SignalReplyStatus = 'PENDING' | 'BUSY' | 'CALL_ME';

export interface IntimateSignal {
  id: string;
  coupleId: string;
  userId: string;
  senderRole: ActiveRole;
  recipientRole: ActiveRole;
  signalType: SignalType;
  title: string;
  message?: string;
  replyStatus: SignalReplyStatus;
  replyMessage?: string;
  respondedAtMillis?: number;
  acknowledgedBySender: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type MatchTargetType = 'WISH' | 'FANTASY' | 'POSE';
export type MatchVoteChoice = 'YES' | 'MAYBE' | 'PASS';

export interface MatchVote {
  id: string;
  coupleId: string;
  userId: string;
  voterRole: ActiveRole;
  targetType: MatchTargetType;
  targetId: string;
  targetTitle: string;
  vote: MatchVoteChoice;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type ThemeAppearance = 'night' | 'bordeaux';
export type PanicModeType = 'calculator' | 'notes';
export type MainTab = 'lista' | 'fantasias' | 'planes' | 'historial' | 'config';
