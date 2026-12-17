import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { initializeFirestore, doc, getDocFromServer } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();

export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const ADMIN_EMAIL = 'ibrahimrebwar88@gmail.com';

export function isVerifiedAdminUser(user: User | null | undefined): boolean {
  return Boolean(
    user &&
      user.emailVerified === true &&
      typeof user.email === 'string' &&
      user.email.trim().toLowerCase() === ADMIN_EMAIL
  );
}

export async function signInAdminWithGoogle(): Promise<User> {
  const credential = await signInWithPopup(auth, googleProvider);
  if (!isVerifiedAdminUser(credential.user)) {
    await signOut(auth).catch(() => {});
    const err = new Error('UNAUTHORIZED_ADMIN_EMAIL') as Error & { code?: string };
    err.code = 'UNAUTHORIZED_ADMIN_EMAIL';
    throw err;
  }
  return credential.user;
}

export async function signOutAdmin(): Promise<void> {
  await signOut(auth);
}

export function subscribeToAdminAuth(
  onChange: (isAdmin: boolean, user: User | null) => void
): () => void {
  return onAuthStateChanged(auth, (user) => {
    onChange(isVerifiedAdminUser(user), user);
  });
}

export async function getAdminAuthIdToken(): Promise<string | null> {
  const user = auth.currentUser;
  if (!isVerifiedAdminUser(user) || !user) return null;
  try {
    return await user.getIdToken();
  } catch {
    return null;
  }
}

export const db = initializeFirestore(
  app,
  {
    experimentalForceLongPolling: true,
  },
  firebaseConfig.firestoreDatabaseId
);

async function validateFirestoreConnection() {
  try {
    await getDocFromServer(doc(db, 'facts', '__connection_check__'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Firestore appears offline. Please check your Firebase configuration.');
    }
  }
}

if (typeof window !== 'undefined') {
  validateFirestoreConnection();
}

export default app;
