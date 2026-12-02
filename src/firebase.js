import { initializeApp } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  initializeFirestore,
  onSnapshot,
  persistentLocalCache,
  setDoc,
} from 'firebase/firestore'
import { useEffect, useState } from 'react'
import { firebaseConfig } from './firebaseConfig'

export const configured = Boolean(firebaseConfig.apiKey)

// Without config nothing is initialised (getAuth would throw), so the app can show its setup message.
export const app = configured ? initializeApp(firebaseConfig) : null
export const auth = app && getAuth(app)
// Persistent cache: data loads and saves offline, syncs when back online.
const db = app && initializeFirestore(app, { localCache: persistentLocalCache() })

// Writes are not awaited: offline they resolve only after sync. A rejection means the server refused it.
const report = (p) => p.catch((e) => alert(`Could not save: ${e.message}`))

export const save = (uid, col, data, id) =>
  report(id ? setDoc(doc(db, 'users', uid, col, id), data) : addDoc(collection(db, 'users', uid, col), data))

export const remove = (uid, col, id) => report(deleteDoc(doc(db, 'users', uid, col, id)))

// shortcut: subscribes to the whole collection, fine for one person's records; add a date-range query past ~10k transactions.
export function useCol(uid, col) {
  const [rows, setRows] = useState(null)
  useEffect(
    () =>
      onSnapshot(
        collection(db, 'users', uid, col),
        (snap) => setRows(snap.docs.map((d) => ({ ...d.data(), id: d.id }))),
        (e) => alert(`Could not load ${col}: ${e.message}`),
      ),
    [uid, col],
  )
  return rows
}
