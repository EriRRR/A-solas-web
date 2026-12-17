import {
  addDoc,
  collection,
  collectionGroup,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { db } from '../lib/firebase';
import { ensureUserProfile, type PairingResult } from './coupleService';
import type { CoupleSpace } from '../types/asolas';

const KNOWN_COUPLES_KEY_PREFIX = 'asolas_known_couples_';

const RECOVERY_SUBCOLLECTIONS = [
  'wishlistItems',
  'fantasies',
  'favoriteFantasies',
  'activityLogs',
  'agreements',
  'poseStatuses',
  'coupons',
  'nextTimePosts',
  'dailyQuestions',
  'playlistTracks',
] as const;

function randomInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function isValidCoupleDocId(id: string): boolean {
  return /^[a-zA-Z0-9_-]{4,128}$/.test(id);
}

export function recordKnownCoupleId(uid: string, coupleId: string): void {
  if (!uid || !coupleId || typeof localStorage === 'undefined') return;
  try {
    const key = `${KNOWN_COUPLES_KEY_PREFIX}${uid}`;
    const raw = localStorage.getItem(key);
    const parsed: string[] = raw ? (JSON.parse(raw) as string[]) : [];
    if (!Array.isArray(parsed)) return;
    if (!parsed.includes(coupleId)) {
      localStorage.setItem(key, JSON.stringify([coupleId, ...parsed].slice(0, 20)));
    }
  } catch {
    // Ignore storage errors
  }
}

function readKnownCoupleIdsFromLocalStorage(uid: string): string[] {
  if (!uid || typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(`${KNOWN_COUPLES_KEY_PREFIX}${uid}`);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === 'string' && isValidCoupleDocId(x))
      : [];
  } catch {
    return [];
  }
}

async function scanIndexedDbForCoupleIds(uid: string): Promise<string[]> {
  if (typeof indexedDB === 'undefined') return [];

  const found = new Set<string>();
  const couplePathRegex = /couples(?:\/|\\x[0-9a-f]{2}|[\x00-\x1f])+([A-Za-z0-9_-]{12,64})/g;
  const textDecoder = typeof TextDecoder !== 'undefined' ? new TextDecoder('utf-8', { fatal: false }) : null;

  const inspectString = (str: string) => {
    let match: RegExpExecArray | null;
    couplePathRegex.lastIndex = 0;
    while ((match = couplePathRegex.exec(str)) !== null) {
      if (isValidCoupleDocId(match[1]) && match[1] !== 'couples') {
        found.add(match[1]);
      }
    }
  };

  const inspectValue = (val: unknown, depth = 0) => {
    if (depth > 5 || val == null) return;
    if (typeof val === 'string') {
      inspectString(val);
      return;
    }
    if (val instanceof Uint8Array || val instanceof ArrayBuffer) {
      if (textDecoder) {
        const bytes = val instanceof Uint8Array ? val : new Uint8Array(val);
        inspectString(textDecoder.decode(bytes));
      }
      return;
    }
    if (Array.isArray(val)) {
      for (let i = 0; i < Math.min(val.length, 40); i++) {
        if (val[i] === 'couples' && typeof val[i + 1] === 'string' && isValidCoupleDocId(val[i + 1])) {
          found.add(val[i + 1]);
        }
        inspectValue(val[i], depth + 1);
      }
      return;
    }
    if (typeof val === 'object') {
      const rec = val as Record<string, unknown>;
      if (typeof rec.coupleId === 'string' && isValidCoupleDocId(rec.coupleId)) {
        if (!rec.userId || rec.userId === uid) {
          found.add(rec.coupleId);
        }
      }
      const keys = Object.keys(rec);
      for (let i = 0; i < Math.min(keys.length, 30); i++) {
        inspectValue(rec[keys[i]], depth + 1);
      }
    }
  };

  const scanDatabase = (dbName: string): Promise<void> =>
    new Promise((resolve) => {
      let settled = false;
      const done = () => {
        if (!settled) {
          settled = true;
          resolve();
        }
      };
      const timer = setTimeout(done, 1200);

      try {
        const req = indexedDB.open(dbName);
        req.onupgradeneeded = () => {
          try {
            req.transaction?.abort();
          } catch {
            // Ignore
          }
          clearTimeout(timer);
          done();
        };
        req.onerror = () => {
          clearTimeout(timer);
          done();
        };
        req.onsuccess = () => {
          const idb = req.result;
          try {
            const storeNames = Array.from(idb.objectStoreNames);
            if (storeNames.length === 0) {
              idb.close();
              clearTimeout(timer);
              done();
              return;
            }
            const tx = idb.transaction(storeNames, 'readonly');
            tx.oncomplete = () => {
              idb.close();
              clearTimeout(timer);
              done();
            };
            tx.onerror = () => {
              idb.close();
              clearTimeout(timer);
              done();
            };
            tx.onabort = () => {
              idb.close();
              clearTimeout(timer);
              done();
            };

            for (const storeName of storeNames) {
              const store = tx.objectStore(storeName);
              let count = 0;
              const cursorReq = store.openCursor();
              cursorReq.onsuccess = () => {
                const cursor = cursorReq.result;
                if (!cursor || count >= 2500) return;
                count++;
                inspectValue(cursor.key);
                inspectValue(cursor.value);
                cursor.continue();
              };
            }
          } catch {
            try {
              idb.close();
            } catch {
              // Ignore
            }
            clearTimeout(timer);
            done();
          }
        };
      } catch {
        clearTimeout(timer);
        done();
      }
    });

  try {
    const dbNames = new Set<string>();
    const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
    dbNames.add(`firestore/[DEFAULT]/${firebaseConfig.projectId}/${dbId}/main`);
    if (typeof (indexedDB as unknown as { databases?: () => Promise<Array<{ name?: string }>> }).databases === 'function') {
      const list = await (indexedDB as unknown as { databases: () => Promise<Array<{ name?: string }>> }).databases();
      list.forEach((entry) => {
        if (entry?.name && entry.name.toLowerCase().includes('firestore')) {
          dbNames.add(entry.name);
        }
      });
    }
    await Promise.race([
      Promise.all(Array.from(dbNames).map(scanDatabase)),
      new Promise<void>((resolve) => setTimeout(resolve, 2500)),
    ]);
  } catch {
    // Ignore IDB access errors
  }

  return Array.from(found);
}

async function countSubcollectionDocs(coupleId: string): Promise<number> {
  let total = 0;
  const counts = await Promise.all(
    RECOVERY_SUBCOLLECTIONS.map(async (subName) => {
      try {
        const snap = await getDocs(query(collection(db, 'couples', coupleId, subName), limit(50)));
        return snap.size;
      } catch {
        return 0;
      }
    })
  );
  for (const c of counts) total += c;
  return total;
}

export interface RecoveryOutcome {
  recovered: boolean;
  pairing?: PairingResult;
  itemCount: number;
}

export async function discoverAndRecoverBestSpace(
  uid: string,
  displayName: string,
  options?: { excludeCoupleId?: string; minItemsRequired?: number }
): Promise<RecoveryOutcome> {
  const excludeCoupleId = options?.excludeCoupleId || '';
  const minItemsRequired = options?.minItemsRequired ?? 1;
  const cleanName = displayName.trim().slice(0, 80) || 'Mi Amor';

  const existingCouples = new Map<string, CoupleSpace>();
  const candidateIds = new Set<string>(readKnownCoupleIdsFromLocalStorage(uid));

  // 1. Existing couple docs owned or joined by user
  const coupleQueries = [
    query(collection(db, 'couples'), where('ownerUid', '==', uid), limit(15)),
    query(collection(db, 'couples'), where('partnerOneUid', '==', uid), limit(15)),
    query(collection(db, 'couples'), where('memberUids', 'array-contains', uid), limit(15)),
  ];
  await Promise.all(
    coupleQueries.map(async (q) => {
      try {
        const snap = await getDocs(q);
        snap.docs.forEach((d) => {
          const data = d.data() as Omit<CoupleSpace, 'id'>;
          existingCouples.set(d.id, { id: d.id, ...data });
          candidateIds.add(d.id);
        });
      } catch {
        // Ignore
      }
    })
  );

  // 2. Old coupleInvites owned by user
  try {
    const inviteSnap = await getDocs(
      query(collection(db, 'coupleInvites'), where('ownerUid', '==', uid), limit(25))
    );
    inviteSnap.docs.forEach((d) => {
      const cId = d.data()?.coupleId;
      if (typeof cId === 'string' && isValidCoupleDocId(cId)) {
        candidateIds.add(cId);
      }
    });
  } catch {
    // Ignore
  }

  // 3. CollectionGroup scan for orphaned subcollection docs authored by user
  await Promise.all(
    RECOVERY_SUBCOLLECTIONS.map(async (subName) => {
      try {
        const cgSnap = await getDocs(
          query(collectionGroup(db, subName), where('userId', '==', uid), limit(25))
        );
        cgSnap.docs.forEach((d) => {
          const fromField = d.data()?.coupleId;
          const fromPath = d.ref.parent.parent?.id;
          if (typeof fromField === 'string' && isValidCoupleDocId(fromField)) {
            candidateIds.add(fromField);
          }
          if (typeof fromPath === 'string' && isValidCoupleDocId(fromPath)) {
            candidateIds.add(fromPath);
          }
        });
      } catch {
        // Silently skip if collectionGroup index is unavailable
      }
    })
  );

  // 4. Local browser IndexedDB Firestore cache scan
  const idbCandidates = await scanIndexedDbForCoupleIds(uid);
  idbCandidates.forEach((id) => candidateIds.add(id));

  // Evaluate each candidate (skip excluded space if caller wants another space)
  const candidates = Array.from(candidateIds).filter(
    (id) => isValidCoupleDocId(id) && id !== excludeCoupleId
  );

  if (candidates.length === 0) {
    return { recovered: false, itemCount: 0 };
  }

  let bestCouple: CoupleSpace | null = null;
  let bestCount = -1;

  for (const coupleId of candidates) {
    let space = existingCouples.get(coupleId) || null;

    if (!space) {
      // Attempt to recreate orphaned parent couple doc if it was deleted on unlink
      const newCode = randomInviteCode();
      const batch = writeBatch(db);
      const payload = {
        ownerUid: uid,
        partnerOneUid: uid,
        partnerTwoUid: '',
        memberUids: [uid],
        partnerOneName: cleanName,
        partnerTwoName: '',
        inviteCode: newCode,
      };
      batch.set(doc(db, 'couples', coupleId), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'coupleInvites', newCode), {
        coupleId,
        ownerUid: uid,
        partnerOneName: cleanName,
        active: true,
        claimedByUid: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      try {
        await batch.commit();
        space = { id: coupleId, ...payload };
      } catch {
        // Either belongs to someone else or cannot be created — skip safely
        continue;
      }
    }

    const isOwner = space.ownerUid === uid || space.partnerOneUid === uid;
    if (!isOwner && !space.memberUids?.includes(uid)) {
      continue;
    }

    const itemCount = await countSubcollectionDocs(coupleId);
    if (itemCount > bestCount) {
      bestCount = itemCount;
      bestCouple = space;
    }
  }

  if (!bestCouple || bestCount < minItemsRequired) {
    return { recovered: false, itemCount: Math.max(0, bestCount) };
  }

  await ensureUserProfile(uid, cleanName);
  const role: 'PARTNER_ONE' | 'PARTNER_TWO' =
    bestCouple.ownerUid === uid || bestCouple.partnerOneUid === uid ? 'PARTNER_ONE' : 'PARTNER_TWO';

  await updateDoc(doc(db, 'users', uid), {
    activeCoupleId: bestCouple.id,
    roleInCouple: role,
    ...(role === 'PARTNER_ONE' ? { ownCoupleId: bestCouple.id } : {}),
    updatedAt: serverTimestamp(),
  });
  recordKnownCoupleId(uid, bestCouple.id);

  await backupCoupleFantasiesToPrivate(uid, bestCouple.id);

  return {
    recovered: true,
    itemCount: bestCount,
    pairing: {
      coupleId: bestCouple.id,
      inviteCode: bestCouple.inviteCode,
      role,
      displayName: cleanName,
      couple: bestCouple,
    },
  };
}

export async function backupCoupleFantasiesToPrivate(uid: string, coupleId: string): Promise<number> {
  if (!uid || !coupleId) return 0;
  try {
    const [existingPrivateSnap, coupleFantasiesSnap] = await Promise.all([
      getDocs(query(collection(db, 'users', uid, 'privateFantasies'), where('userId', '==', uid), limit(100))),
      getDocs(query(collection(db, 'couples', coupleId, 'fantasies'), limit(100))),
    ]);
    const existingTitles = new Set(
      existingPrivateSnap.docs
        .map((d) => String(d.data()?.title || '').trim().toLowerCase())
        .filter(Boolean)
    );
    let copied = 0;
    for (const d of coupleFantasiesSnap.docs) {
      const data = d.data();
      if (data?.userId !== uid) continue;
      const title = String(data?.title || '').trim();
      if (!title || existingTitles.has(title.toLowerCase())) continue;
      existingTitles.add(title.toLowerCase());
      await addDoc(collection(db, 'users', uid, 'privateFantasies'), {
        userId: uid,
        title: title.slice(0, 140),
        scenario: String(data?.scenario || '').trim().slice(0, 1200),
        mood: ['SUAVE', 'APASIONADA', 'ATREVIDA', 'ROL', 'LUGAR'].includes(String(data?.mood))
          ? data.mood
          : 'APASIONADA',
        photoFileNames: Array.isArray(data?.photoFileNames) ? data.photoFileNames.slice(0, 10) : [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      copied++;
    }
    return copied;
  } catch {
    return 0;
  }
}
