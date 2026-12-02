import { tr } from './i18n.js'

// Firebase's own messages are technical and English-only; these cover what people actually hit.
const WRONG_LOGIN = 'Wrong email or password.'
const AUTH_ERRORS = {
  'auth/invalid-credential': WRONG_LOGIN,
  'auth/wrong-password': WRONG_LOGIN,
  'auth/user-not-found': WRONG_LOGIN,
  'auth/email-already-in-use': 'This email already has an account. Sign in instead.',
  'auth/weak-password': 'Password must be at least 6 characters.',
  'auth/invalid-email': 'That email address does not look right.',
  'auth/too-many-requests': 'Too many attempts. Wait a few minutes and try again.',
  'auth/network-request-failed': 'No internet connection. Try again.',
}

// A message a person can act on, in the app's language; the raw error only when it is one we have not seen.
export const authMessage = (error) => (AUTH_ERRORS[error.code] ? tr(AUTH_ERRORS[error.code]) : error.message)
