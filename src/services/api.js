import { API_URL, USE_MOCK } from './config.js';
import * as mock from '../mocks/mockApi.js';
import { ApiError } from './errors.js';

/**
 * REST client for the Spring Boot backend.
 * Every function has the same signature in mock mode (src/mocks/mockApi.js),
 * so pages never need to know which one is running.
 *
 * Account endpoints:
 *   POST /auth/login            { usernameOrEmail, password } -> { accessToken, refreshToken, user }
 *   POST /auth/register         { displayName, username, email, password } -> user
 *   GET  /users/me              -> user
 *   PUT  /users/me              { displayName, bio, avatarUrl } -> user
 *   POST /users/me/avatar       multipart file -> user ; DELETE /users/me/avatar -> user
 *   GET  /users/search?q=       -> [{ ...user, relationship: none|pending|incoming|friends }]
 *   GET  /friends               -> [user + presence]
 *   GET  /friends/requests      -> { incoming: [...], outgoing: [...] }
 *   POST /friends/requests      { username }
 *   POST /friends/requests/{id}/accept | /reject
 *   DELETE /friends/{username}
 *   GET  /conversations         -> [{ peer, lastMessage, unread }]
 *   GET  /conversations/{username}/messages?before=&limit=
 *   GET  /calls                 -> call history
 *   GET  /notifications         -> notifications ; POST /notifications/read-all ; POST /notifications/{id}/read
 */

let token = (() => { try { return localStorage.getItem('pp_token'); } catch (e) { return null; } })();
let refreshToken = (() => { try { return localStorage.getItem('pp_refresh_token'); } catch (e) { return null; } })();

export function setToken(t) {
  token = t;
  try { t ? localStorage.setItem('pp_token', t) : localStorage.removeItem('pp_token'); } catch (e) { /* storage blocked */ }
}
function setRefreshToken(t) {
  refreshToken = t;
  try { t ? localStorage.setItem('pp_refresh_token', t) : localStorage.removeItem('pp_refresh_token'); } catch (e) { /* storage blocked */ }
}
function clearSessionTokens() { setToken(null); setRefreshToken(null); }
export function getToken() { return token; }

export { ApiError };

async function request(method, path, body, { retryAuth = true, includeAuth = true } = {}) {
  let res;
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
  try {
    res = await fetch(API_URL + path, {
      method,
      // FormData (file upload): the browser sets the multipart Content-Type with its boundary.
      headers: { ...(isForm ? {} : { 'Content-Type': 'application/json' }), ...(includeAuth && token ? { Authorization: `Bearer ${token}` } : {}) },
      body: isForm ? body : body ? JSON.stringify(body) : undefined
    });
  } catch (e) {
    throw new ApiError("Can't reach the server", 0);
  }
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (res.status === 401 && retryAuth && refreshToken && !path.startsWith('/auth/')) {
    try {
      const refreshed = await request('POST', '/auth/refresh', { refreshToken }, { retryAuth: false, includeAuth: false });
      storeAuthResponse(refreshed);
      return request(method, path, body, { retryAuth: false, includeAuth });
    } catch (e) {
      clearSessionTokens();
      throw e;
    }
  }
  if (!res.ok) {
    const field = data?.field || data?.details?.[0]?.field ||
      ({ USERNAME_EXISTS: 'username', EMAIL_EXISTS: 'email' })[data?.code];
    const message = data?.details?.[0]?.message || data?.message || 'Something went wrong';
    throw new ApiError(message, res.status, field);
  }
  return data;
}

function storeAuthResponse(response) {
  setToken(response.accessToken);
  setRefreshToken(response.refreshToken);
  return { token: response.accessToken, user: response.user };
}

const real = {
  login: async (usernameOrEmail, password) => storeAuthResponse(
    await request('POST', '/auth/login', { usernameOrEmail, password }, { retryAuth: false })
  ),
  register: async (form) => {
    await request('POST', '/auth/register', form, { retryAuth: false });
    return real.login(form.username, form.password);
  },
  logout: async () => {
    try {
      if (refreshToken) await request('POST', '/auth/logout', { refreshToken }, { retryAuth: false });
    } finally {
      clearSessionTokens();
    }
  },
  me: () => request('GET', '/users/me'),
  updateProfile: (patch) => request('PUT', '/users/me', patch),
  uploadAvatar: (blob) => { const form = new FormData(); form.append('file', blob, 'avatar.jpg'); return request('POST', '/users/me/avatar', form); },
  removeAvatar: () => request('DELETE', '/users/me/avatar'),
  searchUsers: (q) => request('GET', `/users/search?q=${encodeURIComponent(q)}`),
  friends: () => request('GET', '/friends'),
  friendRequests: () => request('GET', '/friends/requests'),
  sendFriendRequest: (username) => request('POST', '/friends/requests', { username }),
  acceptRequest: (id) => request('POST', `/friends/requests/${id}/accept`),
  rejectRequest: (id) => request('POST', `/friends/requests/${id}/reject`),
  unfriend: (username) => request('DELETE', `/friends/${username}`),
  conversations: () => request('GET', '/conversations'),
  messages: (username, before) => request('GET', `/conversations/${username}/messages?limit=50${before ? `&before=${before}` : ''}`),
  calls: () => request('GET', '/calls'),
  notifications: () => request('GET', '/notifications'),
  markAllRead: () => request('POST', '/notifications/read-all'),
  markRead: (id) => request('POST', `/notifications/${id}/read`)
};

export const api = USE_MOCK ? mock : real;
