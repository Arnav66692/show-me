import { getAuth, signInAnonymously } from 'firebase/auth';
import { addDoc, collection, doc, getDoc, getDocs, getFirestore, serverTimestamp, Timestamp, updateDoc } from 'firebase/firestore';
import { firebaseApp } from '../src/core/firebase';

type Case = { name: string; expect: 'allow' | 'deny'; run: () => Promise<unknown> };

async function main() {
  const app = firebaseApp();
  await signInAnonymously(getAuth(app));
  const db = getFirestore(app);
  const uid = getAuth(app).currentUser!.uid;
  const good = () => ({ goal: 'renew', title: 't', origin: 'https://x.gov', elements: [{ id: 1, role: 'link', label: 'Renew' }], owner: uid, status: 'waiting', createdAt: serverTimestamp(), expiresAt: Timestamp.fromMillis(Date.now() + 29 * 60 * 1000) });
  let id = '';
  const cases: Case[] = [
    { name: 'create a valid relay', expect: 'allow', run: async () => { id = (await addDoc(collection(db, 'relays'), good())).id; } },
    { name: 'read it by id', expect: 'allow', run: () => getDoc(doc(db, 'relays', id)) },
    { name: 'list all relays', expect: 'deny', run: () => getDocs(collection(db, 'relays')) },
    { name: 'create with someone else as owner', expect: 'deny', run: () => addDoc(collection(db, 'relays'), { ...good(), owner: 'someone-else' }) },
    { name: 'create with an extra field', expect: 'deny', run: () => addDoc(collection(db, 'relays'), { ...good(), screenshot: 'data:...' }) },
    { name: 'create with a 2 hour expiry', expect: 'deny', run: () => addDoc(collection(db, 'relays'), { ...good(), expiresAt: Timestamp.fromMillis(Date.now() + 2 * 3600 * 1000) }) },
    { name: 'answer with a string id', expect: 'deny', run: () => updateDoc(doc(db, 'relays', id), { status: 'answered', answer: { elementId: 'x' }, helper: uid }) },
    { name: 'change the goal while answering', expect: 'deny', run: () => updateDoc(doc(db, 'relays', id), { status: 'answered', answer: { elementId: 1 }, helper: uid, goal: 'hacked' }) },
    { name: 'answer properly', expect: 'allow', run: () => updateDoc(doc(db, 'relays', id), { status: 'answered', answer: { elementId: 1 }, helper: uid }) },
    { name: 'answer a second time', expect: 'deny', run: () => updateDoc(doc(db, 'relays', id), { status: 'answered', answer: { elementId: 2 }, helper: uid }) },
  ];
  const lines: string[] = [];
  let pass = 0;
  for (const c of cases) {
    let got: 'allow' | 'deny' = 'allow';
    try { await c.run(); } catch { got = 'deny'; }
    const ok = got === c.expect;
    if (ok) pass++;
    lines.push(`${ok ? 'PASS' : 'FAIL'}  ${c.name}: expected ${c.expect}, got ${got}`);
  }
  lines.push(`${pass}/${cases.length} passed`);
  (document.getElementById('out') as HTMLElement).textContent = lines.join('\n');
}

void main().catch((e) => { (document.getElementById('out') as HTMLElement).textContent = `Error: ${e}`; });
