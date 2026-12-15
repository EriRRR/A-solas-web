import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { collection, doc, limit, onSnapshot, query } from 'firebase/firestore';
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
import { PairingScreen } from './components/PairingScreen';
import { PanicScreen } from './components/PanicScreen';
import { PinLockScreen } from './components/PinLockScreen';
import { SignalBanner } from './components/SignalBanner';
import { DailyQuestionModal } from './components/modals/DailyQuestionModal';
import { FlashMessagesModal } from './components/modals/FlashMessagesModal';
import { PlaylistModal } from './components/modals/PlaylistModal';
import { RouletteModal } from './components/modals/RouletteModal';
import { SignalsModal } from './components/modals/SignalsModal';
import { ConfigTab } from './components/tabs/ConfigTab';
import { FantasiasTab, type FantasySubTab } from './components/tabs/FantasiasTab';
import { HistorialTab } from './components/tabs/HistorialTab';
import { ListaTab } from './components/tabs/ListaTab';
import { PlanesTab, type PlanesSubTab } from './components/tabs/PlanesTab';
import { getTodayKey } from './data/dailyQuestionsDeck';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { auth, db, resolveRedirectSignIn } from './lib/firebase';
import { OperationType, handleFirestoreError } from './lib/firestoreError';
import { ensureUserProfile } from './services/coupleService';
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
  ThemeAppearance,
  UserProfile,
  WishlistItem,
} from './types/asolas';

const THEME_KEY = 'asolas_theme';
const PIN_KEY = 'asolas_pin';
const PANIC_MODE_KEY = 'asolas_panic_mode';

export default function App() {
  const isOnline = useOnlineStatus();

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [couple, setCouple] = useState<CoupleSpace | null>(null);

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

  // UI & privacy states
  const [activeTab, setActiveTab] = useState<MainTab>('lista');
  const [fantasySubTab, setFantasySubTab] = useState<FantasySubTab>('vuestras');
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

  // Auth listener
  useEffect(() => {
    resolveRedirectSignIn();
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        try {
          const p = await ensureUserProfile(nextUser.uid, nextUser.displayName || 'Mi Amor');
          setProfile(p);
        } catch (err) {
          console.error('Profile init error:', err);
        }
      } else {
        setProfile(null);
        setCouple(null);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // User profile live listener
  const uid = user?.uid;
  useEffect(() => {
    if (!authReady || !uid) return;
    const path = `users/${uid}`;
    const unsub = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (snap.exists()) {
          setProfile(snap.data() as UserProfile);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, path)
    );
    return unsub;
  }, [authReady, uid]);

  // Couple & subcollections live listeners
  const activeCoupleId = profile?.activeCoupleId || '';
  useEffect(() => {
    if (!authReady || !uid || !activeCoupleId) {
      setCouple(null);
      return;
    }

    const unsubs: Array<() => void> = [];

    const couplePath = `couples/${activeCoupleId}`;
    unsubs.push(
      onSnapshot(
        doc(db, 'couples', activeCoupleId),
        (snap) => {
          if (snap.exists()) {
            setCouple({ id: snap.id, ...(snap.data() as Omit<CoupleSpace, 'id'>) });
          } else {
            setCouple(null);
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, couplePath)
      )
    );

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
          (err) => handleFirestoreError(err, OperationType.LIST, subPath)
        )
      );
    };

    bindSub<WishlistItem>('wishlistItems', setWishlistItems);
    bindSub<NextTimePost>('nextTimePosts', setNextTimePosts);
    bindSub<ActivityLog>('activityLogs', setActivityLogs);
    bindSub<Fantasy>('fantasies', setFantasies);
    bindSub<FavoriteFantasy>('favoriteFantasies', setFavoriteFantasies);
    bindSub<Agreement>('agreements', setAgreements);
    bindSub<PoseStatus>('poseStatuses', setPoseStatuses);
    bindSub<Coupon>('coupons', setCoupons);
    bindSub<DailyQuestion>('dailyQuestions', setDailyQuestions, 30);
    bindSub<FlashMessage>('flashMessages', setFlashMessages, 50);
    bindSub<PlaylistTrack>('playlistTracks', setPlaylistTracks);
    bindSub<IntimateSignal>('intimateSignals', setIntimateSignals, 25);

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, uid, activeCoupleId]);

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
    return <PanicScreen mode={panicMode} onExit={() => setIsPanicActive(false)} />;
  }

  // PIN lock gate
  if (pinCode && !unlocked) {
    return <PinLockScreen expectedPin={pinCode} onUnlock={() => setUnlocked(true)} />;
  }

  // Loading gate
  if (!authReady) {
    return (
      <div className="min-h-[100dvh] flex flex-col items-center justify-center bg-[var(--as-bg)] text-[var(--as-text)] gap-3">
        <img src="/icon.svg" alt="A Solas" className="w-12 h-12 rounded-2xl" />
        <p className="font-display text-2xl">A Solas</p>
      </div>
    );
  }

  // Auth gate
  if (!user) {
    return <AuthScreen />;
  }

  // Pairing gate
  if (!activeCoupleId || !couple) {
    return (
      <PairingScreen
        uid={user.uid}
        defaultName={profile?.displayName || user.displayName || ''}
        onPaired={() => {}}
      />
    );
  }

  const navItems: Array<{ id: MainTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'lista', label: 'Lista', icon: ListChecks },
    { id: 'fantasias', label: 'Fantasías', icon: Flame },
    { id: 'planes', label: 'Planes', icon: CalendarHeart },
    { id: 'historial', label: 'Historial', icon: History },
    { id: 'config', label: 'Ajustes', icon: Settings },
  ];

  return (
    <div className="min-h-[100dvh] bg-[var(--as-bg)] text-[var(--as-text)] flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 pt-safe bg-[var(--as-bg)]/90 backdrop-blur-md border-b border-[var(--as-border)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-12 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="font-display text-2xl font-semibold tracking-tight text-[var(--as-text)] whitespace-nowrap shrink-0">
              A Solas
            </span>
          </div>

          <nav className="hidden md:flex items-center gap-6">
            {navItems.map((item) => (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`text-sm font-medium whitespace-nowrap shrink-0 transition-colors pb-0.5 border-b-2 ${
                  activeTab === item.id
                    ? 'border-[var(--as-crimson-bright)] text-[var(--as-text)]'
                    : 'border-transparent text-[var(--as-muted)] hover:text-[var(--as-text)]'
                }`}
              >
                {item.id === 'config' ? 'Configuración' : item.label}
              </button>
            ))}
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

        <SignalBanner
          coupleId={couple.id}
          myRole={myRole}
          partnerName={partnerName}
          signals={intimateSignals}
        />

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
            onOpenPlaylist={() => setShowPlaylistModal(true)}
            onOpenRoulette={() => setShowRouletteModal(true)}
            onGoToCoupons={() => {
              setPlanesSubTab('cupones');
              setActiveTab('planes');
            }}
            onGoToPoses={() => {
              setFantasySubTab('poses');
              setActiveTab('fantasias');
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
          />
        )}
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
                onClick={() => setActiveTab(item.id)}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors ${
                  active ? 'text-[var(--as-crimson-bright)]' : 'text-[var(--as-muted)]'
                }`}
              >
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
          onClose={() => setShowRouletteModal(false)}
        />
      )}
    </div>
  );
}
