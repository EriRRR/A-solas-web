import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  compressForSharedUpload,
  loadCompressedPhotoLocally,
  saveCompressedPhotoLocally,
  type CompressedPhotoResult,
} from '../lib/imageCompression';
import {
  extractSharedPhotoId,
  isSharedPhotoToken,
  makeSharedPhotoToken,
} from '../lib/referenceMedia';
import { OperationType, handleFirestoreError } from '../lib/firestoreError';
import { recordKnownCoupleId } from './recoveryService';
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
  MatchTargetType,
  MatchVoteChoice,
  NextTimePost,
  PlaylistTrack,
  PoseStatus,
  PrivateFantasy,
  PrivateWishlistItem,
  UserProfile,
  WishlistItem,
} from '../types/asolas';

function randomInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export async function ensureUserProfile(uid: string, displayName: string): Promise<UserProfile> {
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const profile: UserProfile = {
      userId: uid,
      activeCoupleId: '',
      roleInCouple: 'NONE',
      displayName: displayName.trim().slice(0, 80) || 'Mi Amor',
    };
    await setDoc(ref, {
      ...profile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return profile;
  } catch (err) {
    return handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export interface PairingResult {
  coupleId: string;
  inviteCode?: string;
  role: 'PARTNER_ONE' | 'PARTNER_TWO';
  displayName: string;
  couple: CoupleSpace;
}

export async function createCoupleSpace(uid: string, displayName: string): Promise<PairingResult> {
  const cleanName = displayName.trim().slice(0, 80) || 'Pareja 1';
  await ensureUserProfile(uid, cleanName);
  const inviteCode = randomInviteCode();
  const coupleRef = doc(collection(db, 'couples'));
  const coupleId = coupleRef.id;
  const batch = writeBatch(db);

  const couplePayload = {
    ownerUid: uid,
    partnerOneUid: uid,
    partnerTwoUid: '',
    memberUids: [uid],
    partnerOneName: cleanName,
    partnerTwoName: '',
    inviteCode,
  };

  batch.set(coupleRef, {
    ...couplePayload,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'coupleInvites', inviteCode), {
    coupleId,
    ownerUid: uid,
    partnerOneName: cleanName,
    active: true,
    claimedByUid: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(
    doc(db, 'users', uid),
    {
      userId: uid,
      activeCoupleId: coupleId,
      roleInCouple: 'PARTNER_ONE',
      displayName: cleanName,
      ownCoupleId: coupleId,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );

  try {
    await batch.commit();
    recordKnownCoupleId(uid, coupleId);
    return {
      coupleId,
      inviteCode,
      role: 'PARTNER_ONE',
      displayName: cleanName,
      couple: { id: coupleId, ...couplePayload },
    };
  } catch (err) {
    return handleFirestoreError(err, OperationType.CREATE, `couples/${coupleId}`);
  }
}

export async function joinCoupleWithCode(
  uid: string,
  displayName: string,
  rawCode: string,
  options?: { currentSoloCouple?: CoupleSpace | null; ownCoupleId?: string }
): Promise<PairingResult> {
  const trimmed = rawCode.trim();
  const code = trimmed.toUpperCase();
  if (!code || !/^[A-Z0-9_-]{4,32}$/i.test(trimmed)) {
    throw new Error('Código de invitación inválido.');
  }
  const cleanName = displayName.trim().slice(0, 80) || 'Pareja 2';
  const existingProfile = await ensureUserProfile(uid, cleanName);
  const currentSolo = options?.currentSoloCouple;
  const soloOwnedId =
    currentSolo && (currentSolo.ownerUid === uid || currentSolo.partnerOneUid === uid)
      ? currentSolo.id
      : undefined;
  const preservedOwnCoupleId = options?.ownCoupleId || soloOwnedId || existingProfile.ownCoupleId;

  let inviteRef = doc(db, 'coupleInvites', code);
  let inviteSnap;
  try {
    inviteSnap = await getDoc(inviteRef);
    if (!inviteSnap.exists() && trimmed !== code) {
      const altRef = doc(db, 'coupleInvites', trimmed);
      const altSnap = await getDoc(altRef);
      if (altSnap.exists()) {
        inviteRef = altRef;
        inviteSnap = altSnap;
      }
    }
  } catch (err) {
    return handleFirestoreError(err, OperationType.GET, `coupleInvites/${code}`);
  }

  if (!inviteSnap.exists()) {
    throw new Error('No encontramos ese código de invitación.');
  }
  const invite = inviteSnap.data();
  if (invite.ownerUid === uid) {
    throw new Error(
      'Este código fue creado con esta misma cuenta de Google. Inicia sesión con la cuenta de tu pareja para unirla.'
    );
  }

  const coupleId = String(invite.coupleId);
  const coupleRef = doc(db, 'couples', coupleId);

  if (!invite.active) {
    try {
      const existingCoupleSnap = await getDoc(coupleRef);
      if (existingCoupleSnap.exists()) {
        const coupleData = existingCoupleSnap.data() as Omit<CoupleSpace, 'id'>;
        const members: string[] = Array.isArray(coupleData.memberUids) ? coupleData.memberUids : [];
        if (coupleData.partnerTwoUid === uid || members.includes(uid)) {
          await setDoc(
            doc(db, 'users', uid),
            {
              userId: uid,
              activeCoupleId: coupleId,
              roleInCouple: 'PARTNER_TWO',
              displayName: cleanName,
              ...(preservedOwnCoupleId ? { ownCoupleId: preservedOwnCoupleId } : {}),
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
          recordKnownCoupleId(uid, coupleId);
          return {
            coupleId,
            role: 'PARTNER_TWO',
            displayName: cleanName,
            couple: { id: coupleId, ...coupleData },
          };
        }
      }
    } catch {
      // Fall through to standard used-invite error if not a member of that couple
    }
    throw new Error('Ese código ya fue utilizado o desactivado.');
  }

  let coupleSnap;
  try {
    coupleSnap = await getDoc(coupleRef);
  } catch (err) {
    return handleFirestoreError(err, OperationType.GET, `couples/${coupleId}`);
  }
  if (!coupleSnap.exists()) {
    throw new Error('El espacio de pareja asociado ya no existe.');
  }
  const coupleData = coupleSnap.data() as Omit<CoupleSpace, 'id'>;
  const existingMembers: string[] = Array.isArray(coupleData.memberUids) ? coupleData.memberUids : [];
  if (existingMembers.length >= 2 && !existingMembers.includes(uid)) {
    throw new Error('Este espacio de pareja ya tiene dos integrantes.');
  }

  const nextMembers = existingMembers.includes(uid) ? existingMembers : [...existingMembers, uid];
  const batch = writeBatch(db);
  batch.update(coupleRef, {
    partnerTwoUid: uid,
    partnerTwoName: cleanName,
    memberUids: nextMembers,
    updatedAt: serverTimestamp(),
  });
  batch.update(inviteRef, {
    active: false,
    claimedByUid: uid,
    updatedAt: serverTimestamp(),
  });
  batch.set(
    doc(db, 'users', uid),
    {
      userId: uid,
      activeCoupleId: coupleId,
      roleInCouple: 'PARTNER_TWO',
      displayName: cleanName,
      ...(preservedOwnCoupleId ? { ownCoupleId: preservedOwnCoupleId } : {}),
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );

  try {
    await batch.commit();
    recordKnownCoupleId(uid, coupleId);
    return {
      coupleId,
      role: 'PARTNER_TWO',
      displayName: cleanName,
      couple: {
        ...coupleData,
        id: coupleId,
        partnerTwoUid: uid,
        partnerTwoName: cleanName,
        memberUids: nextMembers,
      },
    };
  } catch (err) {
    return handleFirestoreError(err, OperationType.UPDATE, `couples/${coupleId}`);
  }
}

export async function regenerateInviteCode(
  coupleId: string,
  ownerUid: string,
  partnerOneName: string,
  oldCode?: string
): Promise<string> {
  const newCode = randomInviteCode();
  const batch = writeBatch(db);
  if (oldCode) {
    batch.update(doc(db, 'coupleInvites', oldCode), {
      active: false,
      updatedAt: serverTimestamp(),
    });
  }
  batch.set(doc(db, 'coupleInvites', newCode), {
    coupleId,
    ownerUid,
    partnerOneName,
    active: true,
    claimedByUid: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'couples', coupleId), {
    inviteCode: newCode,
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
    return newCode;
  } catch (err) {
    return handleFirestoreError(err, OperationType.UPDATE, `couples/${coupleId}`);
  }
}

export async function updateCoupleNames(
  coupleId: string,
  partnerOneName: string,
  partnerTwoName: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'couples', coupleId), {
      partnerOneName: partnerOneName.trim().slice(0, 80) || 'Pareja 1',
      partnerTwoName: partnerTwoName.trim().slice(0, 80),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    return handleFirestoreError(err, OperationType.UPDATE, `couples/${coupleId}`);
  }
}

export async function rememberOwnCoupleSpace(uid: string, coupleId: string): Promise<void> {
  if (!uid || !coupleId) return;
  recordKnownCoupleId(uid, coupleId);
  try {
    await updateDoc(doc(db, 'users', uid), {
      ownCoupleId: coupleId,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Could not remember own couple space:', err);
  }
}

export async function reopenOwnSpace(
  uid: string,
  ownCoupleId: string,
  fallbackDisplayName: string
): Promise<PairingResult> {
  const path = `couples/${ownCoupleId}`;
  let coupleSnap;
  try {
    coupleSnap = await getDoc(doc(db, 'couples', ownCoupleId));
  } catch (err) {
    return handleFirestoreError(err, OperationType.GET, path);
  }
  if (!coupleSnap.exists()) {
    throw new Error('Ese espacio guardado ya no está disponible.');
  }
  const coupleData = coupleSnap.data() as Omit<CoupleSpace, 'id'>;
  if (coupleData.ownerUid !== uid && coupleData.partnerOneUid !== uid) {
    throw new Error('No tienes acceso de titular sobre ese espacio guardado.');
  }

  const cleanName = coupleData.partnerOneName || fallbackDisplayName.trim().slice(0, 80) || 'Mi Amor';
  await ensureUserProfile(uid, cleanName);

  try {
    await updateDoc(doc(db, 'users', uid), {
      activeCoupleId: ownCoupleId,
      roleInCouple: 'PARTNER_ONE',
      ownCoupleId,
      updatedAt: serverTimestamp(),
    });
    recordKnownCoupleId(uid, ownCoupleId);
    return {
      coupleId: ownCoupleId,
      inviteCode: coupleData.inviteCode,
      role: 'PARTNER_ONE',
      displayName: cleanName,
      couple: { id: ownCoupleId, ...coupleData },
    };
  } catch (err) {
    return handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function unlinkCoupleSpace(couple: CoupleSpace, uid: string): Promise<void> {
  recordKnownCoupleId(uid, couple.id);
  const isOwner = couple.ownerUid === uid || couple.partnerOneUid === uid;
  const fallbackName = isOwner
    ? couple.partnerOneName || 'Mi Amor'
    : couple.partnerTwoName || 'Mi Amor';
  await ensureUserProfile(uid, fallbackName);

  const batch = writeBatch(db);

  if (isOwner) {
    // Never delete couples/{coupleId} so the owner conserves all saved fantasies, wishes, logs and agreements.
    const nextInviteCode = randomInviteCode();
    if (couple.inviteCode) {
      try {
        const oldInviteRef = doc(db, 'coupleInvites', couple.inviteCode);
        const oldInviteSnap = await getDoc(oldInviteRef);
        if (oldInviteSnap.exists() && oldInviteSnap.data()?.ownerUid === uid) {
          batch.update(oldInviteRef, {
            active: false,
            updatedAt: serverTimestamp(),
          });
        }
      } catch {
        // Ignore invite lookup errors
      }
    }

    batch.set(doc(db, 'coupleInvites', nextInviteCode), {
      coupleId: couple.id,
      ownerUid: couple.ownerUid,
      partnerOneName: couple.partnerOneName || fallbackName,
      active: true,
      claimedByUid: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'couples', couple.id), {
      partnerTwoUid: '',
      partnerTwoName: '',
      memberUids: [couple.partnerOneUid || couple.ownerUid].filter(Boolean),
      inviteCode: nextInviteCode,
      updatedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'users', uid), {
      activeCoupleId: '',
      roleInCouple: 'NONE',
      ownCoupleId: couple.id,
      updatedAt: serverTimestamp(),
    });
  } else {
    const remainingMembers = [couple.partnerOneUid || couple.ownerUid].filter(Boolean);
    batch.update(doc(db, 'couples', couple.id), {
      partnerTwoUid: '',
      partnerTwoName: '',
      memberUids: remainingMembers,
      updatedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'users', uid), {
      activeCoupleId: '',
      roleInCouple: 'NONE',
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    return handleFirestoreError(err, OperationType.WRITE, `couples/${couple.id}`);
  }
}

const ACCOUNT_COUPLE_SUBCOLLECTIONS = [
  'wishlistItems',
  'nextTimePosts',
  'activityLogs',
  'fantasies',
  'favoriteFantasies',
  'agreements',
  'poseStatuses',
  'coupons',
  'dailyQuestions',
  'flashMessages',
  'playlistTracks',
  'intimateSignals',
  'sharedPhotos',
  'matchVotes',
] as const;

export async function deleteUserAccountData(
  uid: string,
  activeCouple: CoupleSpace | null,
  ownCoupleId?: string
): Promise<void> {
  // 1. Delete all personal private fantasies (/users/{uid}/privateFantasies)
  try {
    while (true) {
      const privSnap = await getDocs(
        query(collection(db, 'users', uid, 'privateFantasies'), where('userId', '==', uid), limit(200))
      );
      if (privSnap.empty) break;
      const b = writeBatch(db);
      privSnap.docs.forEach((d) => b.delete(d.ref));
      await b.commit();
    }
  } catch (err) {
    return handleFirestoreError(err, OperationType.DELETE, `users/${uid}/privateFantasies`);
  }

  // 1b. Delete all personal private wishlist items (/users/{uid}/privateWishlist)
  try {
    while (true) {
      const privWishSnap = await getDocs(
        query(collection(db, 'users', uid, 'privateWishlist'), where('userId', '==', uid), limit(200))
      );
      if (privWishSnap.empty) break;
      const b = writeBatch(db);
      privWishSnap.docs.forEach((d) => b.delete(d.ref));
      await b.commit();
    }
  } catch (err) {
    return handleFirestoreError(err, OperationType.DELETE, `users/${uid}/privateWishlist`);
  }

  // 2. If user is currently linked as PARTNER_TWO in another user's space, detach cleanly without deleting their space
  if (
    activeCouple &&
    activeCouple.ownerUid !== uid &&
    activeCouple.partnerOneUid !== uid
  ) {
    try {
      const remaining = [activeCouple.partnerOneUid || activeCouple.ownerUid].filter(Boolean);
      await updateDoc(doc(db, 'couples', activeCouple.id), {
        partnerTwoUid: '',
        partnerTwoName: '',
        memberUids: remaining,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Ignore if couple was already removed
    }
  }

  // 3. Delete couples owned by this user and their subcollections
  const ownedCoupleIds = new Set<string>();
  if (ownCoupleId) ownedCoupleIds.add(ownCoupleId);
  if (activeCouple && (activeCouple.ownerUid === uid || activeCouple.partnerOneUid === uid)) {
    ownedCoupleIds.add(activeCouple.id);
  }
  try {
    const ownedSnap = await getDocs(
      query(collection(db, 'couples'), where('ownerUid', '==', uid), limit(20))
    );
    ownedSnap.docs.forEach((d) => ownedCoupleIds.add(d.id));
  } catch {
    // Ignore query errors
  }

  for (const coupleId of ownedCoupleIds) {
    for (const sub of ACCOUNT_COUPLE_SUBCOLLECTIONS) {
      try {
        while (true) {
          const subSnap = await getDocs(
            query(collection(db, 'couples', coupleId, sub), limit(200))
          );
          if (subSnap.empty) break;
          const b = writeBatch(db);
          subSnap.docs.forEach((d) => b.delete(d.ref));
          await b.commit();
        }
      } catch {
        // Continue deleting remaining subcollections
      }
    }
    try {
      await deleteDoc(doc(db, 'couples', coupleId));
    } catch {
      // Ignore if already deleted or not owner
    }
  }

  // 4. Delete coupleInvites owned by this user
  try {
    const invitesSnap = await getDocs(
      query(collection(db, 'coupleInvites'), where('ownerUid', '==', uid), limit(50))
    );
    if (!invitesSnap.empty) {
      const b = writeBatch(db);
      invitesSnap.docs.forEach((d) => b.delete(d.ref));
      await b.commit();
    }
  } catch {
    // Ignore invite cleanup errors
  }

  // 5. Delete user profile doc (/users/{uid})
  try {
    await deleteDoc(doc(db, 'users', uid));
  } catch (err) {
    return handleFirestoreError(err, OperationType.DELETE, `users/${uid}`);
  }

  // 6. Clean local browser state for this user
  try {
    localStorage.removeItem(`asolas_known_couples_${uid}`);
    localStorage.removeItem('asolas_pin');
    localStorage.removeItem('asolas_panic_mode');
    sessionStorage.removeItem('asolas_pending_invite_code');
    sessionStorage.removeItem('asolas_auth_redirect_pending');
  } catch {
    // Ignore storage cleanup errors
  }
}

// Personal Private Fantasies (/users/{uid}/privateFantasies)
export async function addPrivateFantasy(
  uid: string,
  payload: Omit<PrivateFantasy, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
): Promise<void> {
  const path = `users/${uid}/privateFantasies`;
  try {
    await addDoc(collection(db, 'users', uid, 'privateFantasies'), {
      userId: uid,
      title: payload.title.trim().slice(0, 140),
      scenario: (payload.scenario || '').trim().slice(0, 1200),
      mood: payload.mood,
      photoFileNames: payload.photoFileNames || [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    return handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updatePrivateFantasy(
  uid: string,
  fantasyId: string,
  patch: Partial<Pick<PrivateFantasy, 'title' | 'scenario' | 'mood' | 'photoFileNames'>>
): Promise<void> {
  const path = `users/${uid}/privateFantasies/${fantasyId}`;
  const cleanPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (typeof patch.title === 'string') cleanPatch.title = patch.title.trim().slice(0, 140);
  if (typeof patch.scenario === 'string') cleanPatch.scenario = patch.scenario.trim().slice(0, 1200);
  if (patch.mood) cleanPatch.mood = patch.mood;
  if (Array.isArray(patch.photoFileNames)) cleanPatch.photoFileNames = patch.photoFileNames;
  try {
    await updateDoc(doc(db, 'users', uid, 'privateFantasies', fantasyId), cleanPatch);
  } catch (err) {
    return handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deletePrivateFantasy(uid: string, fantasyId: string): Promise<void> {
  const path = `users/${uid}/privateFantasies/${fantasyId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'privateFantasies', fantasyId));
  } catch (err) {
    return handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// Personal Private Wishlist (/users/{uid}/privateWishlist)
export async function addPrivateWishlistItem(
  uid: string,
  payload: Omit<PrivateWishlistItem, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
): Promise<void> {
  const path = `users/${uid}/privateWishlist`;
  try {
    await addDoc(collection(db, 'users', uid, 'privateWishlist'), {
      userId: uid,
      title: payload.title.trim().slice(0, 140),
      notes: (payload.notes || '').trim().slice(0, 800),
      category: payload.category,
      completed: Boolean(payload.completed),
      completedCount: Math.max(0, Math.min(10000, Math.round(payload.completedCount || 0))),
      photoFileNames: payload.photoFileNames || [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    return handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updatePrivateWishlistItem(
  uid: string,
  itemId: string,
  patch: Partial<
    Pick<
      PrivateWishlistItem,
      'title' | 'notes' | 'category' | 'completed' | 'completedCount' | 'photoFileNames'
    >
  >
): Promise<void> {
  const path = `users/${uid}/privateWishlist/${itemId}`;
  const cleanPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (typeof patch.title === 'string') cleanPatch.title = patch.title.trim().slice(0, 140);
  if (typeof patch.notes === 'string') cleanPatch.notes = patch.notes.trim().slice(0, 800);
  if (patch.category) cleanPatch.category = patch.category;
  if (typeof patch.completed === 'boolean') cleanPatch.completed = patch.completed;
  if (typeof patch.completedCount === 'number') {
    cleanPatch.completedCount = Math.max(0, Math.min(10000, Math.round(patch.completedCount)));
  }
  if (Array.isArray(patch.photoFileNames)) cleanPatch.photoFileNames = patch.photoFileNames;
  try {
    await updateDoc(doc(db, 'users', uid, 'privateWishlist', itemId), cleanPatch);
  } catch (err) {
    return handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deletePrivateWishlistItem(uid: string, itemId: string): Promise<void> {
  const path = `users/${uid}/privateWishlist/${itemId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'privateWishlist', itemId));
  } catch (err) {
    return handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// Wishlist
export async function addWishlistItem(
  coupleId: string,
  uid: string,
  payload: Omit<WishlistItem, 'id' | 'coupleId' | 'userId' | 'createdAt' | 'updatedAt'>
): Promise<void> {
  const path = `couples/${coupleId}/wishlistItems`;
  try {
    await addDoc(collection(db, 'couples', coupleId, 'wishlistItems'), {
      ...payload,
      coupleId,
      userId: uid,
      title: payload.title.trim().slice(0, 140),
      notes: (payload.notes || '').trim().slice(0, 800),
      photoFileNames: payload.photoFileNames || [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    return handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateWishlistItem(
  coupleId: string,
  itemId: string,
  patch: Partial<WishlistItem>
): Promise<void> {
  const path = `couples/${coupleId}/wishlistItems/${itemId}`;
  try {
    await updateDoc(doc(db, 'couples', coupleId, 'wishlistItems', itemId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    return handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteSubcollectionDoc(
  coupleId: string,
  subcollection: string,
  docId: string
): Promise<void> {
  const path = `couples/${coupleId}/${subcollection}/${docId}`;
  try {
    await deleteDoc(doc(db, 'couples', coupleId, subcollection, docId));
  } catch (err) {
    return handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// Fantasies ("Compartidas")
export async function addFantasy(
  coupleId: string,
  uid: string,
  payload: Omit<Fantasy, 'id' | 'coupleId' | 'userId' | 'createdAt' | 'updatedAt'>
): Promise<void> {
  const path = `couples/${coupleId}/fantasies`;
  try {
    await addDoc(collection(db, 'couples', coupleId, 'fantasies'), {
      ...payload,
      coupleId,
      userId: uid,
      title: payload.title.trim().slice(0, 140),
      scenario: (payload.scenario || '').trim().slice(0, 1200),
      photoFileNames: payload.photoFileNames || [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    return handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateFantasy(
  coupleId: string,
  fantasyId: string,
  patch: Partial<Fantasy>
): Promise<void> {
  const path = `couples/${coupleId}/fantasies/${fantasyId}`;
  try {
    await updateDoc(doc(db, 'couples', coupleId, 'fantasies', fantasyId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    return handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// Favorite Fantasies
export async function addFavoriteFantasy(
  coupleId: string,
  uid: string,
  payload: Omit<FavoriteFantasy, 'id' | 'coupleId' | 'userId' | 'createdAt' | 'updatedAt'>
): Promise<void> {
  const path = `couples/${coupleId}/favoriteFantasies`;
  try {
    await addDoc(collection(db, 'couples', coupleId, 'favoriteFantasies'), {
      ...payload,
      coupleId,
      userId: uid,
      title: payload.title.trim().slice(0, 140),
      description: payload.description.trim().slice(0, 1000),
      howToTry: (payload.howToTry || '').trim().slice(0, 1000),
      visualCue: (payload.visualCue || '').trim().slice(0, 240),
      photoFileNames: payload.photoFileNames || [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    return handleFirestoreError(err, OperationType.CREATE, path);
  }
}

// Pose Statuses
export async function upsertPoseStatus(
  coupleId: string,
  uid: string,
  poseId: string,
  payload: Omit<PoseStatus, 'id' | 'coupleId' | 'userId' | 'poseId' | 'createdAt' | 'updatedAt'>,
  existsAlready: boolean
): Promise<void> {
  const path = `couples/${coupleId}/poseStatuses/${poseId}`;
  const ref = doc(db, 'couples', coupleId, 'poseStatuses', poseId);
  try {
    if (existsAlready) {
      await updateDoc(ref, {
        ...payload,
        notes: (payload.notes || '').slice(0, 600),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        coupleId,
        userId: uid,
        poseId,
        ...payload,
        notes: (payload.notes || '').slice(0, 600),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    return handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// Next Time Posts (Planes)
export async function addNextTimePost(
  coupleId: string,
  uid: string,
  payload: Omit<NextTimePost, 'id' | 'coupleId' | 'userId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const path = `couples/${coupleId}/nextTimePosts`;
  try {
    const docRef = await addDoc(collection(db, 'couples', coupleId, 'nextTimePosts'), {
      ...payload,
      coupleId,
      userId: uid,
      title: payload.title.trim().slice(0, 140),
      message: (payload.message || '').trim().slice(0, 1000),
      targetWhen: (payload.targetWhen || '').trim().slice(0, 120),
      mentionedItemIds: payload.mentionedItemIds || [],
      mentionedItemTitles: payload.mentionedItemTitles || [],
      partnerReaction: payload.partnerReaction || '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (err) {
    return handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateNextTimePost(
  coupleId: string,
  postId: string,
  patch: Partial<NextTimePost>
): Promise<void> {
  const path = `couples/${coupleId}/nextTimePosts/${postId}`;
  try {
    await updateDoc(doc(db, 'couples', coupleId, 'nextTimePosts', postId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    return handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// Coupons (canje -> crea plan automáticamente)
export async function addCoupon(
  coupleId: string,
  uid: string,
  payload: Omit<Coupon, 'id' | 'coupleId' | 'userId' | 'createdAt' | 'updatedAt'>
): Promise<void> {
  const path = `couples/${coupleId}/coupons`;
  try {
    await addDoc(collection(db, 'couples', coupleId, 'coupons'), {
      ...payload,
      coupleId,
      userId: uid,
      title: payload.title.trim().slice(0, 140),
      description: (payload.description || '').trim().slice(0, 600),
      categoryLabel: (payload.categoryLabel || 'Especial').trim().slice(0, 60),
      linkedFavoriteId: payload.linkedFavoriteId || '',
      linkedFavoriteTitle: payload.linkedFavoriteTitle || '',
      redeemedAtMillis: payload.redeemedAtMillis || 0,
      scheduledPlanId: payload.scheduledPlanId || '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    return handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function redeemCouponAndCreatePlan(
  coupleId: string,
  uid: string,
  myRole: ActiveRole,
  coupon: Coupon,
  targetWhen: string
): Promise<void> {
  const planRef = doc(collection(db, 'couples', coupleId, 'nextTimePosts'));
  const couponRef = doc(db, 'couples', coupleId, 'coupons', coupon.id);
  const nowMillis = Date.now();
  const batch = writeBatch(db);

  batch.set(planRef, {
    coupleId,
    userId: uid,
    authorRole: myRole,
    title: `Cupón canjeado: ${coupon.title}`.slice(0, 140),
    message: coupon.description || 'Cupón especial canjeado para disfrutar juntos.',
    planKind: 'SPECIAL_ACTIVITY',
    targetWhen: targetWhen.trim().slice(0, 120) || 'Esta semana',
    mentionedItemIds: coupon.linkedFavoriteId ? [coupon.linkedFavoriteId] : [],
    mentionedItemTitles: coupon.linkedFavoriteTitle ? [coupon.linkedFavoriteTitle] : [],
    partnerReaction: 'Cupón canjeado',
    partnerOneVote: myRole === 'PARTNER_ONE' ? 'YES' : 'PENDING',
    partnerTwoVote: myRole === 'PARTNER_TWO' ? 'YES' : 'PENDING',
    status: 'ACTIVE',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.update(couponRef, {
    status: 'REDEEMED',
    redeemedAtMillis: nowMillis,
    scheduledPlanId: planRef.id,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    return handleFirestoreError(err, OperationType.WRITE, `couples/${coupleId}/coupons/${coupon.id}`);
  }
}

function normalizeAccessories(accessories?: string[]): string[] {
  if (!Array.isArray(accessories)) return [];
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const item of accessories) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim().slice(0, 60);
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    clean.push(trimmed);
    if (clean.length >= 15) break;
  }
  return clean;
}

// Activity Logs (Historial)
export async function addActivityLog(
  coupleId: string,
  uid: string,
  payload: Omit<ActivityLog, 'id' | 'coupleId' | 'userId' | 'createdAt' | 'updatedAt'>
): Promise<void> {
  const path = `couples/${coupleId}/activityLogs`;
  try {
    await addDoc(collection(db, 'couples', coupleId, 'activityLogs'), {
      ...payload,
      coupleId,
      userId: uid,
      title: payload.title.trim().slice(0, 140),
      notes: (payload.notes || '').trim().slice(0, 1000),
      linkedItemId: payload.linkedItemId || '',
      category: payload.category.slice(0, 40),
      rating: Math.max(1, Math.min(5, Math.round(payload.rating))),
      accessories: normalizeAccessories(payload.accessories),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    return handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateActivityLog(
  coupleId: string,
  logId: string,
  patch: Partial<ActivityLog>
): Promise<void> {
  const path = `couples/${coupleId}/activityLogs/${logId}`;
  const cleanPatch: Partial<ActivityLog> = { ...patch };
  if (patch.accessories !== undefined) {
    cleanPatch.accessories = normalizeAccessories(patch.accessories);
  }
  try {
    await updateDoc(doc(db, 'couples', coupleId, 'activityLogs', logId), {
      ...cleanPatch,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    return handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// Agreements
export async function addAgreement(
  coupleId: string,
  uid: string,
  payload: Omit<Agreement, 'id' | 'coupleId' | 'userId' | 'createdAt' | 'updatedAt'>
): Promise<void> {
  const path = `couples/${coupleId}/agreements`;
  try {
    await addDoc(collection(db, 'couples', coupleId, 'agreements'), {
      ...payload,
      coupleId,
      userId: uid,
      title: payload.title.trim().slice(0, 140),
      details: (payload.details || '').trim().slice(0, 1000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    return handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateAgreement(
  coupleId: string,
  agreementId: string,
  patch: Partial<Agreement>
): Promise<void> {
  const path = `couples/${coupleId}/agreements/${agreementId}`;
  try {
    await updateDoc(doc(db, 'couples', coupleId, 'agreements', agreementId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    return handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// Daily Questions (Carta del día)
export async function submitDailyAnswer(
  coupleId: string,
  uid: string,
  myRole: ActiveRole,
  questionDoc: DailyQuestion | null,
  seed: { questionId: string; dayKey: string; category: DailyQuestion['category']; questionText: string },
  answer: string
): Promise<void> {
  const cleanAnswer = answer.trim().slice(0, 1200);
  if (!cleanAnswer) return;
  const docId = questionDoc?.id || seed.dayKey;
  const ref = doc(db, 'couples', coupleId, 'dailyQuestions', docId);
  const path = `couples/${coupleId}/dailyQuestions/${docId}`;

  try {
    if (!questionDoc) {
      const p1Answered = myRole === 'PARTNER_ONE';
      const p2Answered = myRole === 'PARTNER_TWO';
      await setDoc(ref, {
        coupleId,
        userId: uid,
        questionId: seed.questionId,
        dayKey: seed.dayKey,
        category: seed.category,
        questionText: seed.questionText,
        partnerOneAnswer: p1Answered ? cleanAnswer : '',
        partnerTwoAnswer: p2Answered ? cleanAnswer : '',
        partnerOneAnswered: p1Answered,
        partnerTwoAnswered: p2Answered,
        revealed: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const p1Answered = myRole === 'PARTNER_ONE' ? true : questionDoc.partnerOneAnswered;
      const p2Answered = myRole === 'PARTNER_TWO' ? true : questionDoc.partnerTwoAnswered;
      const revealed = p1Answered && p2Answered;
      const patch =
        myRole === 'PARTNER_ONE'
          ? { partnerOneAnswer: cleanAnswer, partnerOneAnswered: true, revealed }
          : { partnerTwoAnswer: cleanAnswer, partnerTwoAnswered: true, revealed };
      await updateDoc(ref, {
        ...patch,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    return handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// Flash Messages (Modo Destello)
export async function sendFlashMessage(
  coupleId: string,
  uid: string,
  payload: Omit<FlashMessage, 'id' | 'coupleId' | 'userId' | 'createdAt' | 'updatedAt'>
): Promise<void> {
  const path = `couples/${coupleId}/flashMessages`;
  try {
    const docData: Record<string, unknown> = {
      coupleId,
      userId: uid,
      senderRole: payload.senderRole,
      recipientRole: payload.recipientRole,
      kind: payload.kind,
      textBody: (payload.textBody || '').trim().slice(0, 2800),
      audioBase64: payload.audioBase64 || '',
      audioDurationSec: Math.max(0, Math.min(180, Math.round(payload.audioDurationSec || 0))),
      destructAfterRead: Boolean(payload.destructAfterRead),
      ttlHours: Math.max(1, Math.min(168, Math.round(payload.ttlHours || 6))),
      expiresAtMillis: payload.expiresAtMillis,
      openedByRecipient: Boolean(payload.openedByRecipient),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (payload.audioMimeType) docData.audioMimeType = payload.audioMimeType.slice(0, 80);
    if (typeof payload.encrypted === 'boolean') docData.encrypted = payload.encrypted;
    if (typeof payload.hasPassphrase === 'boolean') docData.hasPassphrase = payload.hasPassphrase;
    await addDoc(collection(db, 'couples', coupleId, 'flashMessages'), docData);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function markFlashMessageOpened(coupleId: string, messageId: string): Promise<void> {
  const path = `couples/${coupleId}/flashMessages/${messageId}`;
  try {
    await updateDoc(doc(db, 'couples', coupleId, 'flashMessages', messageId), {
      openedByRecipient: true,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// Playlist Tracks
export async function addPlaylistTrack(
  coupleId: string,
  uid: string,
  title: string,
  artist: string,
  addedByRole: ActiveRole,
  youtubeMeta?: { youtubeId?: string; youtubeUrl?: string }
): Promise<void> {
  const path = `couples/${coupleId}/playlistTracks`;
  try {
    const payload: Record<string, unknown> = {
      coupleId,
      userId: uid,
      title: title.trim().slice(0, 140),
      artist: artist.trim().slice(0, 120),
      addedByRole,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    const cleanId = youtubeMeta?.youtubeId?.trim();
    const cleanUrl = youtubeMeta?.youtubeUrl?.trim();
    if (cleanId && /^[a-zA-Z0-9_-]{11}$/.test(cleanId)) {
      payload.youtubeId = cleanId;
      payload.youtubeUrl = (cleanUrl && cleanUrl.length <= 240)
        ? cleanUrl
        : `https://music.youtube.com/watch?v=${cleanId}`;
    }
    await addDoc(collection(db, 'couples', coupleId, 'playlistTracks'), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

// Intimate Signals (Señal en casa)
export async function sendIntimateSignal(
  coupleId: string,
  uid: string,
  payload: Omit<IntimateSignal, 'id' | 'coupleId' | 'userId' | 'createdAt' | 'updatedAt'>
): Promise<void> {
  const path = `couples/${coupleId}/intimateSignals`;
  try {
    await addDoc(collection(db, 'couples', coupleId, 'intimateSignals'), {
      ...payload,
      coupleId,
      userId: uid,
      title: payload.title.trim().slice(0, 120),
      message: (payload.message || '').trim().slice(0, 400),
      replyMessage: payload.replyMessage || '',
      respondedAtMillis: payload.respondedAtMillis || 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function respondToIntimateSignal(
  coupleId: string,
  signalId: string,
  replyStatus: 'BUSY' | 'CALL_ME',
  replyMessage: string
): Promise<void> {
  const path = `couples/${coupleId}/intimateSignals/${signalId}`;
  try {
    await updateDoc(doc(db, 'couples', coupleId, 'intimateSignals', signalId), {
      replyStatus,
      replyMessage: replyMessage.trim().slice(0, 240),
      respondedAtMillis: Date.now(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function acknowledgeIntimateSignal(coupleId: string, signalId: string): Promise<void> {
  const path = `couples/${coupleId}/intimateSignals/${signalId}`;
  try {
    await updateDoc(doc(db, 'couples', coupleId, 'intimateSignals', signalId), {
      acknowledgedBySender: true,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// Shared Photos (/couples/{coupleId}/sharedPhotos/{photoId})
const sharedPhotoCache = new Map<string, string>();

export async function uploadSharedPhoto(
  coupleId: string,
  uid: string,
  photo: CompressedPhotoResult
): Promise<string> {
  const prepared = await compressForSharedUpload(photo);
  const rand = Math.random().toString(36).slice(2, 8);
  const photoId = `sp_${Date.now()}_${rand}`;
  const path = `couples/${coupleId}/sharedPhotos/${photoId}`;
  try {
    await setDoc(doc(db, 'couples', coupleId, 'sharedPhotos', photoId), {
      coupleId,
      userId: uid,
      dataUrl: prepared.dataUrl,
      contentType: prepared.contentType,
      fileName: photo.fileName.slice(0, 120),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const token = makeSharedPhotoToken(photoId);
    sharedPhotoCache.set(`${coupleId}:${photoId}`, prepared.dataUrl);
    await saveCompressedPhotoLocally(token, prepared.dataUrl);
    return token;
  } catch (err) {
    return handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function resolvePhotoSource(
  token: string,
  coupleId?: string
): Promise<string | null> {
  if (!token) return null;
  if (!isSharedPhotoToken(token)) {
    return loadCompressedPhotoLocally(token);
  }
  const photoId = extractSharedPhotoId(token);
  if (!photoId) return null;

  const memKey = `${coupleId || 'local'}:${photoId}`;
  const inMem = sharedPhotoCache.get(memKey);
  if (inMem) return inMem;

  const cached = await loadCompressedPhotoLocally(token);
  if (cached) {
    sharedPhotoCache.set(memKey, cached);
    return cached;
  }

  if (!coupleId) return null;
  try {
    const snap = await getDoc(doc(db, 'couples', coupleId, 'sharedPhotos', photoId));
    if (!snap.exists()) return null;
    const dataUrl = snap.data()?.dataUrl;
    if (typeof dataUrl === 'string' && dataUrl.startsWith('data:image/')) {
      sharedPhotoCache.set(memKey, dataUrl);
      await saveCompressedPhotoLocally(token, dataUrl);
      return dataUrl;
    }
    return null;
  } catch {
    return null;
  }
}

export async function persistPhotosForSubmission(
  photos: CompressedPhotoResult[],
  coupleId?: string,
  uid?: string
): Promise<string[]> {
  const tokens: string[] = [];
  for (const photo of photos) {
    if (photo.visibility === 'shared' && coupleId && uid) {
      const token = await uploadSharedPhoto(coupleId, uid, photo);
      tokens.push(token);
    } else {
      tokens.push(photo.fileName);
    }
  }
  return tokens;
}

// Selective import from saved solo space (ownCoupleId) into active shared space
export interface SoloSpaceSnapshot {
  wishlistItems: WishlistItem[];
  fantasies: Fantasy[];
  favoriteFantasies: FavoriteFantasy[];
  agreements: Agreement[];
}

export async function loadSoloSpaceForImport(ownCoupleId: string): Promise<SoloSpaceSnapshot> {
  const [wishSnap, fanSnap, favSnap, agSnap] = await Promise.all([
    getDocs(query(collection(db, 'couples', ownCoupleId, 'wishlistItems'), limit(100))).catch(() => null),
    getDocs(query(collection(db, 'couples', ownCoupleId, 'fantasies'), limit(100))).catch(() => null),
    getDocs(query(collection(db, 'couples', ownCoupleId, 'favoriteFantasies'), limit(100))).catch(() => null),
    getDocs(query(collection(db, 'couples', ownCoupleId, 'agreements'), limit(100))).catch(() => null),
  ]);
  return {
    wishlistItems: wishSnap ? wishSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as WishlistItem) : [],
    fantasies: fanSnap ? fanSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as Fantasy) : [],
    favoriteFantasies: favSnap
      ? favSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as FavoriteFantasy)
      : [],
    agreements: agSnap ? agSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as Agreement) : [],
  };
}

async function copyPhotoTokensToTargetCouple(
  tokens: string[] | undefined,
  fromCoupleId: string,
  toCoupleId: string,
  uid: string
): Promise<string[]> {
  if (!Array.isArray(tokens) || tokens.length === 0) return [];
  const next: string[] = [];
  for (const token of tokens) {
    if (!isSharedPhotoToken(token)) {
      next.push(token);
      continue;
    }
    const oldId = extractSharedPhotoId(token);
    if (!oldId) continue;
    try {
      const oldSnap = await getDoc(doc(db, 'couples', fromCoupleId, 'sharedPhotos', oldId));
      if (!oldSnap.exists()) continue;
      const d = oldSnap.data();
      if (typeof d?.dataUrl !== 'string') continue;
      const newId = `sp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      await setDoc(doc(db, 'couples', toCoupleId, 'sharedPhotos', newId), {
        coupleId: toCoupleId,
        userId: uid,
        dataUrl: d.dataUrl,
        contentType: ['image/webp', 'image/jpeg', 'image/png'].includes(String(d.contentType))
          ? d.contentType
          : 'image/webp',
        fileName: String(d.fileName || 'foto.webp').slice(0, 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const newToken = makeSharedPhotoToken(newId);
      await saveCompressedPhotoLocally(newToken, d.dataUrl);
      next.push(newToken);
    } catch {
      // Skip if photo cannot be copied
    }
  }
  return next;
}

export async function importSelectedFromSoloSpace(params: {
  fromCoupleId: string;
  toCoupleId: string;
  uid: string;
  myRole: ActiveRole;
  wishlistItems: WishlistItem[];
  fantasies: Fantasy[];
  favoriteFantasies: FavoriteFantasy[];
  agreements: Agreement[];
}): Promise<number> {
  const { fromCoupleId, toCoupleId, uid, myRole, wishlistItems, fantasies, favoriteFantasies, agreements } =
    params;
  let imported = 0;

  for (const w of wishlistItems) {
    const photos = await copyPhotoTokensToTargetCouple(w.photoFileNames, fromCoupleId, toCoupleId, uid);
    await addWishlistItem(toCoupleId, uid, {
      title: w.title,
      notes: w.notes || '',
      category: w.category,
      myConsent: w.myConsent || 'ACCEPT',
      partnerConsent: 'NEGOTIABLE',
      proposedBy: myRole,
      completed: false,
      completedCount: 0,
      photoFileNames: photos,
    });
    imported++;
  }

  for (const f of fantasies) {
    const photos = await copyPhotoTokensToTargetCouple(f.photoFileNames, fromCoupleId, toCoupleId, uid);
    await addFantasy(toCoupleId, uid, {
      title: f.title,
      scenario: f.scenario || '',
      mood: f.mood,
      partnerOneInterest: myRole === 'PARTNER_ONE' ? 'YES' : 'PENDING',
      partnerTwoInterest: myRole === 'PARTNER_TWO' ? 'YES' : 'PENDING',
      secretMode: Boolean(f.secretMode),
      matched: false,
      photoFileNames: photos,
    });
    imported++;
  }

  for (const fav of favoriteFantasies) {
    const photos = await copyPhotoTokensToTargetCouple(fav.photoFileNames, fromCoupleId, toCoupleId, uid);
    await addFavoriteFantasy(toCoupleId, uid, {
      title: fav.title,
      category: fav.category,
      intensity: fav.intensity || 'Media',
      description: fav.description,
      howToTry: fav.howToTry || '',
      visualCue: fav.visualCue || '',
      photoFileNames: photos,
    });
    imported++;
  }

  for (const ag of agreements) {
    await addAgreement(toCoupleId, uid, {
      title: ag.title,
      details: ag.details || '',
      kind: ag.kind,
      scope: ag.scope,
      partnerOneConfirmed: myRole === 'PARTNER_ONE',
      partnerTwoConfirmed: myRole === 'PARTNER_TWO',
      essential: Boolean(ag.essential),
    });
    imported++;
  }

  return imported;
}

// Complete a NextTimePost plan and log it atomically in Historial (activityLogs)
export async function completePlanToHistory(
  coupleId: string,
  uid: string,
  plan: NextTimePost,
  logPayload: Omit<ActivityLog, 'id' | 'coupleId' | 'userId' | 'createdAt' | 'updatedAt'>,
  incrementWishlist = false
): Promise<string> {
  const logRef = doc(collection(db, 'couples', coupleId, 'activityLogs'));
  const planRef = doc(db, 'couples', coupleId, 'nextTimePosts', plan.id);
  const batch = writeBatch(db);

  batch.set(logRef, {
    ...logPayload,
    coupleId,
    userId: uid,
    title: logPayload.title.trim().slice(0, 140),
    notes: (logPayload.notes || '').trim().slice(0, 1000),
    linkedItemId: logPayload.linkedItemId || '',
    category: (logPayload.category || 'ROMANCE').slice(0, 40),
    rating: Math.max(1, Math.min(5, Math.round(logPayload.rating))),
    accessories: normalizeAccessories(logPayload.accessories),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.update(planRef, {
    status: 'DONE',
    updatedAt: serverTimestamp(),
  });

  if (incrementWishlist && logPayload.linkedItemId) {
    const wishRef = doc(db, 'couples', coupleId, 'wishlistItems', logPayload.linkedItemId);
    batch.update(wishRef, {
      completed: true,
      completedCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return logRef.id;
  } catch (err) {
    return handleFirestoreError(
      err,
      OperationType.WRITE,
      `couples/${coupleId}/nextTimePosts/${plan.id}`
    );
  }
}

// Private Match Votes (/couples/{coupleId}/matchVotes)
export function makeMatchVoteId(
  targetType: MatchTargetType,
  targetId: string,
  uid: string
): string {
  const safeTarget = targetId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 72);
  const safeUid = uid.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 42);
  return `${targetType}_${safeTarget}_${safeUid}`;
}

export async function upsertMatchVote(
  coupleId: string,
  uid: string,
  voterRole: ActiveRole,
  targetType: MatchTargetType,
  targetId: string,
  targetTitle: string,
  vote: MatchVoteChoice,
  alreadyExists: boolean
): Promise<string> {
  const voteId = makeMatchVoteId(targetType, targetId, uid);
  const path = `couples/${coupleId}/matchVotes/${voteId}`;
  const ref = doc(db, 'couples', coupleId, 'matchVotes', voteId);
  const cleanTitle = targetTitle.trim().slice(0, 140) || 'Idea';

  try {
    if (alreadyExists) {
      await updateDoc(ref, {
        vote,
        targetTitle: cleanTitle,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        coupleId,
        userId: uid,
        voterRole,
        targetType,
        targetId: targetId.slice(0, 128),
        targetTitle: cleanTitle,
        vote,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return voteId;
  } catch (err) {
    return handleFirestoreError(
      err,
      alreadyExists ? OperationType.UPDATE : OperationType.CREATE,
      path
    );
  }
}

export async function deleteMatchVote(coupleId: string, voteId: string): Promise<void> {
  const path = `couples/${coupleId}/matchVotes/${voteId}`;
  try {
    await deleteDoc(doc(db, 'couples', coupleId, 'matchVotes', voteId));
  } catch (err) {
    return handleFirestoreError(err, OperationType.DELETE, path);
  }
}
