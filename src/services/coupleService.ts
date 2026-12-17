import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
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
  NextTimePost,
  PlaylistTrack,
  PoseStatus,
  PrivateFantasy,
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
  rawCode: string
): Promise<PairingResult> {
  const trimmed = rawCode.trim();
  const code = trimmed.toUpperCase();
  if (!code || !/^[A-Z0-9_-]{4,32}$/i.test(trimmed)) {
    throw new Error('Código de invitación inválido.');
  }
  const cleanName = displayName.trim().slice(0, 80) || 'Pareja 2';
  await ensureUserProfile(uid, cleanName);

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
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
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
    message: coupon.description || 'Vale especial canjeado para disfrutar juntos.',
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
    await addDoc(collection(db, 'couples', coupleId, 'flashMessages'), {
      ...payload,
      coupleId,
      userId: uid,
      textBody: (payload.textBody || '').trim().slice(0, 1200),
      audioBase64: payload.audioBase64 || '',
      audioDurationSec: payload.audioDurationSec || 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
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
  addedByRole: ActiveRole
): Promise<void> {
  const path = `couples/${coupleId}/playlistTracks`;
  try {
    await addDoc(collection(db, 'couples', coupleId, 'playlistTracks'), {
      coupleId,
      userId: uid,
      title: title.trim().slice(0, 140),
      artist: artist.trim().slice(0, 120),
      addedByRole,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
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
