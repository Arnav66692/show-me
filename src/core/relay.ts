import { getAuth, signInAnonymously } from 'firebase/auth';
import { addDoc, collection, doc, getDoc, getFirestore, onSnapshot, serverTimestamp, Timestamp, updateDoc } from 'firebase/firestore';
import { firebaseApp } from './firebase';
import { buildRelayPayload, RELAY_TTL_MS, type RelayPayload } from './relay-doc';
import type { PageSnapshot } from './types';

const RELAYS = 'relays';

async function signedIn(): Promise<string> {
  const auth = getAuth(firebaseApp());
  if (auth.currentUser) return auth.currentUser.uid;
  const cred = await signInAnonymously(auth);
  return cred.user.uid;
}

export async function createRelay(goal: string, page: PageSnapshot): Promise<string> {
  const uid = await signedIn();
  const db = getFirestore(firebaseApp());
  const ref = await addDoc(collection(db, RELAYS), {
    ...buildRelayPayload(goal, page),
    owner: uid,
    status: 'waiting',
    createdAt: serverTimestamp(),
    expiresAt: Timestamp.fromMillis(Date.now() + RELAY_TTL_MS),
  });
  return ref.id;
}

export function watchRelay(id: string, onAnswer: (elementId: number) => void, onError: (e: Error) => void): () => void {
  const db = getFirestore(firebaseApp());
  return onSnapshot(
    doc(db, RELAYS, id),
    (snap) => {
      const data = snap.data();
      if (data?.status === 'answered' && typeof data.answer?.elementId === 'number') onAnswer(data.answer.elementId);
    },
    onError,
  );
}

export interface LoadedRelay extends RelayPayload {
  status: string;
}

export async function loadRelay(id: string): Promise<LoadedRelay | null> {
  await signedIn();
  const snap = await getDoc(doc(getFirestore(firebaseApp()), RELAYS, id));
  return snap.exists() ? (snap.data() as LoadedRelay) : null;
}

export async function answerRelay(id: string, elementId: number): Promise<void> {
  const uid = await signedIn();
  await updateDoc(doc(getFirestore(firebaseApp()), RELAYS, id), { status: 'answered', answer: { elementId }, helper: uid });
}
