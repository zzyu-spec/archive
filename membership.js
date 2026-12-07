import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signInWithEmailAndPassword, signOut, updateProfile } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';

const auth = getAuth(initializeApp({
  apiKey: "AIzaSyClFQlfSb4XzKaJh9rsPFCHjHLomJukjLc",
  authDomain: "harugyeol-e7866.firebaseapp.com",
  projectId: "harugyeol-e7866",
  storageBucket: "harugyeol-e7866.firebasestorage.app",
  messagingSenderId: "498163753241",
  appId: "1:498163753241:web:e0e55fe369c6be76cca588"
}));
let previousAccount = null;
let initialized = false;
const listeners = new Set();
export const authReady = new Promise((resolve, reject) => {
  onAuthStateChanged(auth, user => {
    previousAccount = user;
    initialized = true;
    resolve(user);
    for (const listener of listeners) listener(user);
  }, reject);
});
export const account = () => previousAccount;
export function subscribe(listener) {
  listeners.add(listener);
  if (initialized) listener(previousAccount);
  return () => listeners.delete(listener);
}

export const googleLogin = () => signInWithPopup(auth, new GoogleAuthProvider());
export const emailLogin = (email, password) => signInWithEmailAndPassword(auth, email, password);
export const logout = () => signOut(auth);
export const changeName = name => updateProfile(auth.currentUser, {displayName:name});
export const validDate = date => typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date);
const prefix = user => 'morning-briefing:account:' + user.uid + ':';

export function readRecord(user, date) {
  const raw = localStorage.getItem(prefix(user) + date);
  return raw ? JSON.parse(raw) : {};
}
export function saveRecord(user, date, fields) {
  if (!user || user.uid !== auth.currentUser?.uid || !validDate(date)) throw new Error('account-required');
  const key = prefix(user) + date;
  const next = {...readRecord(user, date), ...fields};
  if (next.saved || next.readAt || next.note) localStorage.setItem(key, JSON.stringify(next));
  else localStorage.removeItem(key);
  window.dispatchEvent(new Event('morning-records-change'));
  return next;
}
export function listRecords(user) {
  const base = prefix(user);
  return Object.keys(localStorage)
    .filter(key => key.startsWith(base) && validDate(key.slice(base.length)))
    .map(key => {
      const date = key.slice(base.length);
      return {date, ...readRecord(user, date)};
    });
}

const bookmarkPath = window.location.pathname;
const base = new URL('./', import.meta.url);
const bookmarkIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="M6 4h12v16l-6-4-6 4z"/></svg>';
const renderedButtons = new Map();

function updateBookmarks() {
  for (const [button, date] of renderedButtons) {
    if (!button.isConnected) {
      renderedButtons.delete(button);
      continue;
    }
    let saved = false;
    try { saved = Boolean(previousAccount && readRecord(previousAccount, date).saved); } catch {}
    const label = saved ? '북마크 해제' : '북마크 추가';
    button.setAttribute('aria-pressed', String(saved));
    button.setAttribute('aria-label', label);
    button.title = label;
  }
}

export function addBookmark(parent, date) {
  if (!validDate(date)) return;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'member-icon bookmark-icon';
  button.innerHTML = bookmarkIcon;
  parent.append(button);
  renderedButtons.set(button, date);
  updateBookmarks();
  button.addEventListener('click', async () => {
    try {
      await authReady;
      const user = account();
      if (!user) {
        const profile = new URL('profile/', base);
        profile.searchParams.set('next', bookmarkPath + window.location.search);
        profile.searchParams.set('bookmark', date);
        window.location.assign(profile);
        return;
      }
      saveRecord(user, date, {saved:!readRecord(user, date).saved});
    } catch {
      document.getElementById('memberStatus').textContent = '북마크를 변경하지 못했습니다. 브라우저 저장 설정을 확인해 주세요.';
    }
  });
}
export function markRead(date) {
  if (!validDate(date)) return;
  authReady.then(() => {
    const user = account();
    if (user) saveRecord(user, date, {readAt:Date.now()});
  }).catch(() => {});
}

subscribe(updateBookmarks);
window.addEventListener('storage', updateBookmarks);
window.addEventListener('morning-records-change', updateBookmarks);
