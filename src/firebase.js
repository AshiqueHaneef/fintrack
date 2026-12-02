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
  query,
  setDoc,
  where,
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

// ---- shared, top-level data: plan settings, plans, payment requests, profiles ----

// One document by path, live. undefined while loading, null when missing or not allowed.
export function useDocAt(path) {
  const [data, setData] = useState(undefined)
  useEffect(() => onSnapshot(doc(db, path), (snap) => setData(snap.exists() ? { ...snap.data(), id: snap.id } : null), () => setData(null)), [path])
  return data
}

// A top-level collection, optionally only the documents where field == value. Empty when not allowed.
export function useListAt(col, field, value) {
  const [rows, setRows] = useState([])
  useEffect(() => {
    const source = field ? query(collection(db, col), where(field, '==', value)) : collection(db, col)
    return onSnapshot(source, (snap) => setRows(snap.docs.map((d) => ({ ...d.data(), id: d.id }))), () => setRows([]))
  }, [col, field, value])
  return rows
}

// Merge fields into a document by path; add a document to a collection by path.
export const writeAt = (path, data) => report(setDoc(doc(db, path), data, { merge: true }))
export const addAt = (col, data) => addDoc(collection(db, col), data)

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
