import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { collection, doc, limit, onSnapshot, query, where } from 'firebase/firestore';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  CalendarHeart,
  EyeOff,
  Flame,
  History,
  ListChecks,
  Settings,
  WifiOff,
} from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
import { SignalBanner } from './components/SignalBanner';
import type { FantasySubTab } from './components/tabs/FantasiasTab';
import type { PlanesSubTab } from './components/tabs/PlanesTab';
import { getTodayKey } from './data/dailyQuestionsDeck';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { auth, db, resolveRedirectSignIn } from './lib/firebase';
import { OperationType, handleFirestoreError } from './lib/firestoreError';
import {
  ensureUserProfile,
  rememberOwnCoupleSpace,
  unlinkCoupleSpace,
  type PairingResult,
} from './services/coupleService';
import { discoverAndRecoverBestSpace, recordKnownCoupleId } from './services/recoveryService';
import type {
  ActiveRole,
  ActivityLog,
  Agreement,
  CoupleSpace,
  Coupon,
  DailyQuestion,
  Fantasy,
  FavoriteFantasy,
  FlashMessage,
  IntimateSignal,
  MainTab,
  NextTimePost,
  PanicModeType,
  PlaylistTrack,
  PoseStatus,
  PrivateFantasy,
  ThemeAppearance,
  UserProfile,
  WishlistItem,
} from './types/asolas';

const PairingScreen = lazy(() =>
  import('./components/PairingScreen').then((m) => ({ default: m.PairingScreen }))
);
const PanicScreen = lazy(() =>
  import('./components/PanicScreen').then((m) => ({ default: m.PanicScreen }))
);
const PinLockScreen = lazy(() =>
  import('./components/PinLockScreen').then((m) => ({ default: m.PinLockScreen }))
);

const ListaTab = lazy(() =>
  import('./components/tabs/ListaTab').then((m) => ({ default: m.ListaTab }))
);
const FantasiasTab = lazy(() =>
  import('./components/tabs/FantasiasTab').then((m) => ({ default: m.FantasiasTab }))
);
const PlanesTab = lazy(() =>
  import('./components/tabs/PlanesTab').then((m) => ({ default: m.PlanesTab }))
);
const HistorialTab = lazy(() =>
  import('./components/tabs/HistorialTab').then((m) => ({ default: m.HistorialTab }))
);
const ConfigTab = lazy(() =>
  import('./components/tabs/ConfigTab').then((m) => ({ default: m.ConfigTab }))
);

const SignalsModal = lazy(() =>
  import('./components/modals/SignalsModal').then((m) => ({ default: m.SignalsModal }))
);
const DailyQuestionModal = lazy(() =>
  import('./components/modals/DailyQuestionModal').then((m) => ({ default: m.DailyQuestionModal }))
);
const FlashMessagesModal = lazy(() =>
  import('./components/modals/FlashMessagesModal').then((m) => ({ default: m.FlashMessagesModal }))
);
const PlaylistModal = lazy(() =>
  import('./components/modals/PlaylistModal').then((m) => ({ default: m.PlaylistModal }))
);
const RouletteModal = lazy(() =>
  import('./components/modals/RouletteModal').then((m) => ({ default: m.RouletteModal }))
);

const THEME_KEY = 'asolas_theme';
const PIN_KEY = 'asolas_pin';
const PANIC_MODE_KEY = 'asolas_panic_mode';
const TAB_ORDER: MainTab[] = ['lista', 'fantasias', 'planes', 'historial', 'config'];

const TabSkeleton: React.FC = () => (
  <div className="space-y-4 animate-pulse" aria-hidden="true">
    <div className="h-24 rounded-2xl bg-[var(--as-card)] border border-[var(--as-border)]" />
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
      <div className="h-36 rounded-2xl bg-[var(--as-card)] border border-[var(--as-border)]" />
      <div className="h-36 rounded-2xl bg-[var(--as-card)] border border-[var(--as-border)]" />
    </div>
  </div>
);

const FullscreenFallback: React.FC = () => (
  <div className="min-h-[100dvh] flex flex-col items-center justify-center bg-[var(--as-bg)] text-[var(--as-text)] gap-3">
    <img src="/icon.svg" alt="A Solas" decoding="async" className="w-12 h-12 rounded-2xl" />
    <p className="font-display text-2xl">A Solas</p>
  </div>
);

export default function App() {
  const isOnline = useOnlineStatus();
  const prefersReducedMotion = useReducedMotion();

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [couple, setCouple] = useState<CoupleSpace | null>(null);
  const [coupleResolvedId, setCoupleResolvedId] = useState<string | null>(null);
  const [isPairingBusy, setIsPairingBusy] = useState(false);
  const [isUnlinking, setIsUnlinking] = useState(false);

  // Live subcollections
  const [wishlistItems, setWishlistItems] = useState<WishlistItem[]>([]);
  const [nextTimePosts, setNextTimePosts] = useState<NextTimePost[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);
  const [fantasies, setFantasies] = useState<Fantasy[]>([]);
  const [favoriteFantasies, setFavoriteFantasies] = useState<FavoriteFantasy[]>([]);
  const [agreements, setAgreements] = useState<Agreement[]>([]);
  const [poseStatuses, setPoseStatuses] = useState<PoseStatus[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [dailyQuestions, setDailyQuestions] = useState<DailyQuestion[]>([]);
  const [flashMessages, setFlashMessages] = useState<FlashMessage[]>([]);
  const [playlistTracks, setPlaylistTracks] = useState<PlaylistTrack[]>([]);
  const [intimateSignals, setIntimateSignals] = useState<IntimateSignal[]>([]);
  const [privateFantasies, setPrivateFantasies] = useState<PrivateFantasy[]>([]);
  const rememberedOwnCoupleRef = useRef<string | null>(null);
  const autoRecoveryDoneRef = useRef(false);
  const [recoveryNotice, setRecoveryNotice] = useState<string | null>(null);

  // UI, tab transition & lazy subscription states
  const [activeTab, setActiveTab] = useState<MainTab>('lista');
  const [tabDirection, setTabDirection] = useState<number>(1);
  const prevTabIndexRef = useRef<number>(0);

  const [visitedTabs, setVisitedTabs] = useState<Record<MainTab, boolean>>({
    lista: true,
    fantasias: false,
    planes: false,
    historial: false,
    config: false,
  });
  const [openedPlaylist, setOpenedPlaylist] = useState(false);

  const [fantasySubTab, setFantasySubTab] = useState<FantasySubTab>('compartidas');
  const [planesSubTab, setPlanesSubTab] = useState<PlanesSubTab>('propuestas');

  const [showSignalsModal, setShowSignalsModal] = useState(false);
  const [showDailyModal, setShowDailyModal] = useState(false);
  const [showFlashModal, setShowFlashModal] = useState(false);
  const [showPlaylistModal, setShowPlaylistModal] = useState(false);
  const [showRouletteModal, setShowRouletteModal] = useState(false);

  const [theme, setTheme] = useState<ThemeAppearance>(() => {
    const saved = localStorage.getItem(THEME_KEY);
    return saved === 'bordeaux' ? 'bordeaux' : 'night';
  });

  const [pinCode, setPinCode] = useState<string | null>(() => localStorage.getItem(PIN_KEY));
  const [unlocked, setUnlocked] = useState<boolean>(() => !localStorage.getItem(PIN_KEY));

  const [panicMode, setPanicMode] = useState<PanicModeType>(() => {
    const saved = localStorage.getItem(PANIC_MODE_KEY);
    return saved === 'notes' ? 'notes' : 'calculator';
  });
  const [isPanicActive, setIsPanicActive] = useState(false);

  const navigateTab = useCallback((nextTab: MainTab) => {
    const nextIdx = TAB_ORDER.indexOf(nextTab);
    const prevIdx = prevTabIndexRef.current;
    setTabDirection(nextIdx >= prevIdx ? 1 : -1);
    prevTabIndexRef.current = nextIdx;
    setActiveTab(nextTab);
    setVisitedTabs((prev) => (prev[nextTab] ? prev : { ...prev, [nextTab]: true }));
  }, []);

  // Sync theme to DOM & iOS status bar color
  useEffect(() => {
    localStorage.setItem(THEME_KEY, theme);
    if (theme === 'bordeaux') {
      document.documentElement.dataset.theme = 'bordeaux';
    } else {
      delete document.documentElement.dataset.theme;
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'bordeaux' ? '#26070D' : '#0A090B');
    }
  }, [theme]);

  const handleSetPin = (nextPin: string | null) => {
    if (nextPin) {
      localStorage.setItem(PIN_KEY, nextPin);
      setPinCode(nextPin);
    } else {
      localStorage.removeItem(PIN_KEY);
      setPinCode(null);
      setUnlocked(true);
    }
  };

  const handleChangePanicMode = (m: PanicModeType) => {
    localStorage.setItem(PANIC_MODE_KEY, m);
    setPanicMode(m);
  };

  // Auth listener (wait for any pending iOS Safari redirect sign-in before marking authReady)
  useEffect(() => {
    let active = true;
    let unsubAuth: (() => void) | undefined;

    (async () => {
      await resolveRedirectSignIn();
      if (!active) return;
      unsubAuth = onAuthStateChanged(auth, async (nextUser) => {
        setUser(nextUser);
        if (nextUser) {
          try {
            const p = await ensureUserProfile(nextUser.uid, nextUser.displayName || 'Mi Amor');
            if (active) {
              setProfile((prev) => {
                if (prev?.activeCoupleId && !p.activeCoupleId) return prev;
                return p;
              });
            }
          } catch (err) {
            console.error('Profile init error:', err);
          }
        } else {
          setProfile(null);
          setCouple(null);
          setCoupleResolvedId(null);
        }
        if (active) {
          setAuthReady(true);
        }
      });
    })();

    return () => {
      active = false;
      unsubAuth?.();
    };
  }, []);

  // User profile live listener
  const uid = user?.uid;
  useEffect(() => {
    if (!authReady || !uid) return;
    const path = `users/${uid}`;
    const unsub = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (!snap.exists()) return;
        const incoming = snap.data() as UserProfile;
        setProfile((prev) => {
          // Do not overwrite an active paired session with a stale cached/pending empty activeCoupleId
          if (
            prev?.activeCoupleId &&
            !incoming.activeCoupleId &&
            (snap.metadata.fromCache || snap.metadata.hasPendingWrites)
          ) {
            return prev;
          }
          return incoming;
        });
      },
      (err) => handleFirestoreError(err, OperationType.GET, path)
    );
    return unsub;
  }, [authReady, uid]);

  // Couple document live listener (must resolve and confirm membership before binding subcollections)
  const activeCoupleId = profile?.activeCoupleId || '';
  useEffect(() => {
    if (!authReady || !uid || !activeCoupleId) {
      setCouple(null);
      setCoupleResolvedId(null);
      return;
    }

    const couplePath = `couples/${activeCoupleId}`;
    const unsub = onSnapshot(
      doc(db, 'couples', activeCoupleId),
      (snap) => {
        if (snap.exists()) {
          setCouple({ id: snap.id, ...(snap.data() as Omit<CoupleSpace, 'id'>) });
          setCoupleResolvedId(activeCoupleId);
        } else if (!snap.metadata.fromCache) {
          setCouple(null);
          setCoupleResolvedId(activeCoupleId);
        }
      },
      (err) => {
        if ((err as { code?: string })?.code === 'permission-denied') {
          setCouple(null);
          setCoupleResolvedId(activeCoupleId);
          console.warn('No active couple membership for:', couplePath);
          return;
        }
        handleFirestoreError(err, OperationType.GET, couplePath);
      }
    );

    return unsub;
  }, [authReady, uid, activeCoupleId]);

  const isCoupleMemberClient = useMemo(() => {
    if (!couple || !uid || !activeCoupleId || couple.id !== activeCoupleId) return false;
    const members = Array.isArray(couple.memberUids) ? couple.memberUids : [];
    return (
      members.includes(uid) ||
      couple.partnerOneUid === uid ||
      couple.partnerTwoUid === uid ||
      couple.ownerUid === uid
    );
  }, [couple, uid, activeCoupleId]);

  // Personal private fantasies live listener (persists across solo, paired, and unlinked states)
  useEffect(() => {
    if (!authReady || !uid) {
      setPrivateFantasies([]);
      return;
    }
    const subPath = `users/${uid}/privateFantasies`;
    const q = query(
      collection(db, 'users', uid, 'privateFantasies'),
      where('userId', '==', uid),
      limit(100)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setPrivateFantasies(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as PrivateFantasy));
      },
      (err) => {
        if ((err as { code?: string })?.code === 'permission-denied') {
          setPrivateFantasies([]);
          return;
        }
        handleFirestoreError(err, OperationType.LIST, subPath);
      }
    );
    return unsub;
  }, [authReady, uid]);

  // Ensure existing owner couples are remembered in ownCoupleId & local cache so nothing is ever lost
  useEffect(() => {
    if (!authReady || !uid || !couple || !profile) return;
    recordKnownCoupleId(uid, couple.id);
    const isOwner = couple.ownerUid === uid || couple.partnerOneUid === uid;
    if (!isOwner) return;
    if (profile.ownCoupleId === couple.id) return;
    if (rememberedOwnCoupleRef.current === couple.id) return;
    rememberedOwnCoupleRef.current = couple.id;
    rememberOwnCoupleSpace(uid, couple.id);
  }, [authReady, uid, couple, profile]);

  // Automatic recovery if user lost access to an orphaned space on an earlier unlink
  useEffect(() => {
    if (
      !authReady ||
      !uid ||
      !profile ||
      activeCoupleId ||
      profile.ownCoupleId ||
      isPairingBusy ||
      isUnlinking ||
      autoRecoveryDoneRef.current
    ) {
      return;
    }
    autoRecoveryDoneRef.current = true;
    let cancelled = false;
    (async () => {
      try {
        const outcome = await discoverAndRecoverBestSpace(
          uid,
          profile.displayName || user?.displayName || 'Mi Amor',
          { minItemsRequired: 1 }
        );
        if (!cancelled && outcome.recovered && outcome.pairing) {
          const recovered = outcome.pairing;
          setProfile((prev) => ({
            userId: uid,
            activeCoupleId: recovered.coupleId,
            roleInCouple: recovered.role,
            displayName: recovered.displayName,
            ownCoupleId: recovered.role === 'PARTNER_ONE' ? recovered.coupleId : prev?.ownCoupleId,
          }));
          setCouple(recovered.couple);
          setCoupleResolvedId(recovered.coupleId);
          setRecoveryNotice(
            `Recuperamos automáticamente tu espacio anterior con ${outcome.itemCount} elementos guardados.`
          );
        }
      } catch {
        // Silent fallback to normal PairingScreen
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authReady, uid, profile, activeCoupleId, isPairingBusy, isUnlinking, user?.displayName]);

  // Verified + Lazy-loaded subcollection listeners (data stays cached locally via Firestore persistentLocalCache)
  useEffect(() => {
    if (!authReady || !uid || !activeCoupleId || !isCoupleMemberClient || isUnlinking) {
      return;
    }

    const unsubs: Array<() => void> = [];

    const bindSub = <T extends { id: string }>(
      subName: string,
      setter: React.Dispatch<React.SetStateAction<T[]>>,
      maxDocs = 100
    ) => {
      const subPath = `couples/${activeCoupleId}/${subName}`;
      const q = query(collection(db, 'couples', activeCoupleId, subName), limit(maxDocs));
      unsubs.push(
        onSnapshot(
          q,
          (snap) => {
            setter(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as T));
          },
          (err) => {
            if ((err as { code?: string })?.code === 'permission-denied') {
              setter([]);
              return;
            }
            handleFirestoreError(err, OperationType.LIST, subPath);
          }
        )
      );
    };

    // Core listeners always active for home & header badges
    bindSub<WishlistItem>('wishlistItems', setWishlistItems);
    bindSub<DailyQuestion>('dailyQuestions', setDailyQuestions, 30);
    bindSub<FlashMessage>('flashMessages', setFlashMessages, 50);
    bindSub<IntimateSignal>('intimateSignals', setIntimateSignals, 25);

    // Tab-deferred listeners (attached once user opens the section)
    if (visitedTabs.fantasias) {
      bindSub<Fantasy>('fantasies', setFantasies);
      bindSub<FavoriteFantasy>('favoriteFantasies', setFavoriteFantasies);
      bindSub<PoseStatus>('poseStatuses', setPoseStatuses);
    }
    if (visitedTabs.planes) {
      bindSub<NextTimePost>('nextTimePosts', setNextTimePosts);
      bindSub<Coupon>('coupons', setCoupons);
    }
    if (visitedTabs.historial) {
      bindSub<ActivityLog>('activityLogs', setActivityLogs);
    }
    if (visitedTabs.config) {
      bindSub<Agreement>('agreements', setAgreements);
    }
    if (openedPlaylist) {
      bindSub<PlaylistTrack>('playlistTracks', setPlaylistTracks);
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [
    authReady,
    uid,
    activeCoupleId,
    isCoupleMemberClient,
    isUnlinking,
    visitedTabs.fantasias,
    visitedTabs.planes,
    visitedTabs.historial,
    visitedTabs.config,
    openedPlaylist,
  ]);

  const handleUnlinkCouple = useCallback(async () => {
    if (!couple || !uid) return;
    autoRecoveryDoneRef.current = true;
    setIsUnlinking(true);
    try {
      await unlinkCoupleSpace(couple, uid);
      setCouple(null);
      setCoupleResolvedId(null);
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              activeCoupleId: '',
              roleInCouple: 'NONE',
              ownCoupleId:
                couple.ownerUid === uid || couple.partnerOneUid === uid ? couple.id : prev.ownCoupleId,
            }
          : prev
      );
      setWishlistItems([]);
      setNextTimePosts([]);
      setActivityLogs([]);
      setFantasies([]);
      setFavoriteFantasies([]);
      setAgreements([]);
      setPoseStatuses([]);
      setCoupons([]);
      setDailyQuestions([]);
      setFlashMessages([]);
      setPlaylistTracks([]);
      setIntimateSignals([]);
      setVisitedTabs({
        lista: true,
        fantasias: false,
        planes: false,
        historial: false,
        config: false,
      });
      setOpenedPlaylist(false);
      setActiveTab('lista');
      prevTabIndexRef.current = 0;
    } finally {
      setIsUnlinking(false);
    }
  }, [couple, uid]);

  const myRole: ActiveRole = useMemo(() => {
    if (!couple || !uid) return 'PARTNER_ONE';
    if (couple.partnerOneUid === uid) return 'PARTNER_ONE';
    if (couple.partnerTwoUid === uid) return 'PARTNER_TWO';
    return profile?.roleInCouple === 'PARTNER_TWO' ? 'PARTNER_TWO' : 'PARTNER_ONE';
  }, [couple, uid, profile?.roleInCouple]);

  const myName = useMemo(() => {
    if (!couple) return profile?.displayName || 'Tú';
    return myRole === 'PARTNER_ONE'
      ? couple.partnerOneName || profile?.displayName || 'Pareja 1'
      : couple.partnerTwoName || profile?.displayName || 'Pareja 2';
  }, [couple, myRole, profile?.displayName]);

  const partnerName = useMemo(() => {
    if (!couple) return 'Tu pareja';
    return myRole === 'PARTNER_ONE'
      ? couple.partnerTwoName || 'Tu pareja'
      : couple.partnerOneName || 'Tu pareja';
  }, [couple, myRole]);

  const unreadSignalsCount = useMemo(
    () => intimateSignals.filter((s) => s.recipientRole === myRole && s.replyStatus === 'PENDING').length,
    [intimateSignals, myRole]
  );

  const unreadFlashCount = useMemo(() => {
    const now = Date.now();
    return flashMessages.filter(
      (m) => m.recipientRole === myRole && m.expiresAtMillis > now && !m.openedByRecipient
    ).length;
  }, [flashMessages, myRole]);

  const dailyAnsweredByMe = useMemo(() => {
    const today = getTodayKey();
    const docToday = dailyQuestions.find((q) => q.dayKey === today);
    if (!docToday) return false;
    return myRole === 'PARTNER_ONE' ? docToday.partnerOneAnswered : docToday.partnerTwoAnswered;
  }, [dailyQuestions, myRole]);

  // Panic screen overrides everything immediately
  if (isPanicActive) {
    return (
      <Suspense fallback={<FullscreenFallback />}>
        <PanicScreen mode={panicMode} onExit={() => setIsPanicActive(false)} />
      </Suspense>
    );
  }

  // PIN lock gate
  if (pinCode && !unlocked) {
    return (
      <Suspense fallback={<FullscreenFallback />}>
        <PinLockScreen expectedPin={pinCode} onUnlock={() => setUnlocked(true)} />
      </Suspense>
    );
  }

  // Loading gate
  if (!authReady) {
    return <FullscreenFallback />;
  }

  // Auth gate
  if (!user) {
    return <AuthScreen />;
  }

  // Wait for active couple document to resolve on initial load (only when NOT actively pairing)
  if (!isPairingBusy && activeCoupleId && coupleResolvedId !== activeCoupleId) {
    return <FullscreenFallback />;
  }

  // Unified pairing gate so PairingScreen never unmounts/remounts mid-flow
  if (isPairingBusy || !activeCoupleId || !couple) {
    return (
      <Suspense fallback={<FullscreenFallback />}>
        <PairingScreen
          uid={user.uid}
          defaultName={profile?.displayName || user.displayName || ''}
          ownCoupleId={profile?.ownCoupleId}
          privateFantasies={privateFantasies}
          onPairingStart={() => setIsPairingBusy(true)}
          onPairingEnd={() => setIsPairingBusy(false)}
          onPaired={(result: PairingResult) => {
            setProfile((prev) => ({
              userId: user.uid,
              activeCoupleId: result.coupleId,
              roleInCouple: result.role,
              displayName: result.displayName,
              ownCoupleId:
                result.role === 'PARTNER_ONE' ? result.coupleId : prev?.ownCoupleId,
            }));
            setCouple(result.couple);
            setCoupleResolvedId(result.coupleId);
          }}
        />
      </Suspense>
    );
  }

  const navItems: Array<{ id: MainTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'lista', label: 'Lista', icon: ListChecks },
    { id: 'fantasias', label: 'Fantasías', icon: Flame },
    { id: 'planes', label: 'Planes', icon: CalendarHeart },
    { id: 'historial', label: 'Historial', icon: History },
    { id: 'config', label: 'Ajustes', icon: Settings },
  ];

  const slideOffset = prefersReducedMotion ? 0 : 20;

  return (
    <div className="min-h-[100dvh] bg-[var(--as-bg)] text-[var(--as-text)] flex flex-col overflow-x-hidden">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 pt-safe bg-[var(--as-bg)]/90 backdrop-blur-md border-b border-[var(--as-border)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-12 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="font-display text-2xl font-semibold tracking-tight text-[var(--as-text)] whitespace-nowrap shrink-0">
              A Solas
            </span>
          </div>

          <nav className="hidden md:flex items-center gap-6" aria-label="Navegación de escritorio">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => navigateTab(item.id)}
                  className={`relative text-sm font-medium whitespace-nowrap shrink-0 transition-colors py-1.5 ${
                    active
                      ? 'text-[var(--as-text)]'
                      : 'text-[var(--as-muted)] hover:text-[var(--as-text)]'
                  }`}
                >
                  {item.id === 'config' ? 'Configuración' : item.label}
                  {active && (
                    <motion.span
                      layoutId="desktop-tab-indicator"
                      transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                      className="absolute left-0 right-0 -bottom-[1px] h-0.5 rounded-full bg-[var(--as-crimson-bright)]"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          <button
            onClick={() => setIsPanicActive(true)}
            title="Activar pantalla neutral"
            aria-label="Pantalla de pánico"
            className="min-w-[44px] min-h-[40px] rounded-xl border border-[var(--as-border)] bg-[var(--as-card)] hover:bg-[var(--as-elevated)] px-2.5 flex items-center justify-center gap-1.5 text-xs text-[var(--as-muted)] hover:text-[var(--as-text)] shrink-0"
          >
            <EyeOff className="w-4 h-4 text-[var(--as-gold)]" />
            <span className="hidden sm:inline whitespace-nowrap">Discreto</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-4 pb-24 md:pb-10">
        {!isOnline && (
          <div className="mb-4 rounded-xl border border-[var(--as-gold)]/50 bg-[var(--as-card)] px-3.5 py-2.5 flex items-center gap-2 text-xs text-[var(--as-gold)]">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>Sin conexión: mostrando tus datos en caché local. Se sincronizarán al volver internet.</span>
          </div>
        )}

        {recoveryNotice && (
          <div className="mb-4 rounded-xl border border-[var(--as-gold)]/60 bg-[var(--as-card)] px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-[var(--as-gold)]">
            <span>{recoveryNotice}</span>
            <button
              type="button"
              onClick={() => setRecoveryNotice(null)}
              className="text-[var(--as-text)] font-medium shrink-0"
            >
              Cerrar
            </button>
          </div>
        )}

        <SignalBanner
          coupleId={couple.id}
          myRole={myRole}
          partnerName={partnerName}
          signals={intimateSignals}
        />

        <AnimatePresence mode="wait" custom={tabDirection}>
          <motion.div
            key={activeTab}
            custom={tabDirection}
            initial={{ opacity: 0, x: tabDirection * slideOffset }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -tabDirection * slideOffset }}
            transition={{ duration: prefersReducedMotion ? 0.1 : 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="will-change-transform"
          >
            <Suspense fallback={<TabSkeleton />}>
              {activeTab === 'lista' && (
                <ListaTab
                  coupleId={couple.id}
                  uid={user.uid}
                  myRole={myRole}
                  myName={myName}
                  partnerName={partnerName}
                  items={wishlistItems}
                  unreadSignalsCount={unreadSignalsCount}
                  unreadFlashCount={unreadFlashCount}
                  dailyAnsweredByMe={dailyAnsweredByMe}
                  onOpenSignals={() => setShowSignalsModal(true)}
                  onOpenDailyCard={() => setShowDailyModal(true)}
                  onOpenFlash={() => setShowFlashModal(true)}
                  onOpenPlaylist={() => {
                    setOpenedPlaylist(true);
                    setShowPlaylistModal(true);
                  }}
                  onOpenRoulette={() => setShowRouletteModal(true)}
                  onGoToCoupons={() => {
                    setPlanesSubTab('cupones');
                    navigateTab('planes');
                  }}
                  onGoToPoses={() => {
                    setFantasySubTab('poses');
                    navigateTab('fantasias');
                  }}
                />
              )}

              {activeTab === 'fantasias' && (
                <FantasiasTab
                  coupleId={couple.id}
                  uid={user.uid}
                  myRole={myRole}
                  partnerName={partnerName}
                  activeSubTab={fantasySubTab}
                  onChangeSubTab={setFantasySubTab}
                  privateFantasies={privateFantasies}
                  fantasies={fantasies}
                  poseStatuses={poseStatuses}
                  favorites={favoriteFantasies}
                />
              )}

              {activeTab === 'planes' && (
                <PlanesTab
                  coupleId={couple.id}
                  uid={user.uid}
                  myRole={myRole}
                  myName={myName}
                  partnerName={partnerName}
                  activeSubTab={planesSubTab}
                  onChangeSubTab={setPlanesSubTab}
                  posts={nextTimePosts}
                  coupons={coupons}
                  wishlistItems={wishlistItems}
                />
              )}

              {activeTab === 'historial' && (
                <HistorialTab
                  coupleId={couple.id}
                  uid={user.uid}
                  myRole={myRole}
                  myName={myName}
                  partnerName={partnerName}
                  logs={activityLogs}
                  wishlistItems={wishlistItems}
                />
              )}

              {activeTab === 'config' && (
                <ConfigTab
                  couple={couple}
                  uid={user.uid}
                  myRole={myRole}
                  agreements={agreements}
                  theme={theme}
                  onChangeTheme={setTheme}
                  hasPin={Boolean(pinCode)}
                  onSetPin={handleSetPin}
                  panicMode={panicMode}
                  onChangePanicMode={handleChangePanicMode}
                  onTriggerPanic={() => setIsPanicActive(true)}
                  onUnlinkCouple={handleUnlinkCouple}
                  onRecoveredSpace={(result, itemCount) => {
                    setProfile((prev) => ({
                      userId: user.uid,
                      activeCoupleId: result.coupleId,
                      roleInCouple: result.role,
                      displayName: result.displayName,
                      ownCoupleId:
                        result.role === 'PARTNER_ONE' ? result.coupleId : prev?.ownCoupleId,
                    }));
                    setCouple(result.couple);
                    setCoupleResolvedId(result.coupleId);
                    setRecoveryNotice(
                      `Espacio recuperado con ${itemCount} elementos guardados y respaldado en Privadas.`
                    );
                  }}
                />
              )}
            </Suspense>
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Mobile Bottom Tab Bar (5 tabs) */}
      <nav
        aria-label="Navegación principal"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[var(--as-bg)]/95 backdrop-blur-md border-t border-[var(--as-border)] bottom-nav-safe"
      >
        <div className="grid grid-cols-5 items-center h-16">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => navigateTab(item.id)}
                className={`relative min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors ${
                  active ? 'text-[var(--as-crimson-bright)]' : 'text-[var(--as-muted)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="mobile-tab-indicator"
                    transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                    className="absolute top-0 w-8 h-0.5 rounded-full bg-[var(--as-crimson-bright)]"
                  />
                )}
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium tracking-tight whitespace-nowrap">
                  {item.id === 'config' ? 'Config.' : item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Live Modals */}
      <Suspense fallback={null}>
        {showSignalsModal && (
          <SignalsModal
            coupleId={couple.id}
            uid={user.uid}
            myRole={myRole}
            partnerName={partnerName}
            signals={intimateSignals}
            onClose={() => setShowSignalsModal(false)}
          />
        )}

        {showDailyModal && (
          <DailyQuestionModal
            coupleId={couple.id}
            uid={user.uid}
            myRole={myRole}
            myName={myName}
            partnerName={partnerName}
            questions={dailyQuestions}
            onClose={() => setShowDailyModal(false)}
          />
        )}

        {showFlashModal && (
          <FlashMessagesModal
            coupleId={couple.id}
            uid={user.uid}
            myRole={myRole}
            partnerName={partnerName}
            messages={flashMessages}
            onClose={() => setShowFlashModal(false)}
          />
        )}

        {showPlaylistModal && (
          <PlaylistModal
            coupleId={couple.id}
            uid={user.uid}
            myRole={myRole}
            myName={myName}
            partnerName={partnerName}
            tracks={playlistTracks}
            onClose={() => setShowPlaylistModal(false)}
          />
        )}

        {showRouletteModal && (
          <RouletteModal
            coupleId={couple.id}
            uid={user.uid}
            myRole={myRole}
            wishlistItems={wishlistItems}
            poseStatuses={poseStatuses}
            favorites={favoriteFantasies}
            onClose={() => setShowRouletteModal(false)}
          />
        )}
      </Suspense>
    </div>
  );
}
