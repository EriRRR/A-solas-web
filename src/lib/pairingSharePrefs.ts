export interface PairingSharePrefs {
  mode: 'ALL' | 'CUSTOM';
  wish: boolean;
  fantasy: boolean;
  fav: boolean;
  ag: boolean;
}

const DEFAULT_PREFS: PairingSharePrefs = {
  mode: 'ALL',
  wish: true,
  fantasy: true,
  fav: true,
  ag: true,
};

function storageKey(uid: string): string {
  return `asolas_pairing_share_prefs_${uid}`;
}

export function loadPairingSharePrefs(uid: string): PairingSharePrefs {
  if (!uid || typeof window === 'undefined') return DEFAULT_PREFS;
  try {
    const raw = window.localStorage.getItem(storageKey(uid));
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<PairingSharePrefs>;
    const mode = parsed.mode === 'CUSTOM' ? 'CUSTOM' : 'ALL';
    if (mode === 'ALL') return DEFAULT_PREFS;
    return {
      mode: 'CUSTOM',
      wish: Boolean(parsed.wish),
      fantasy: Boolean(parsed.fantasy),
      fav: Boolean(parsed.fav),
      ag: Boolean(parsed.ag),
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function savePairingSharePrefs(uid: string, prefs: PairingSharePrefs): void {
  if (!uid || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(storageKey(uid), JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}
