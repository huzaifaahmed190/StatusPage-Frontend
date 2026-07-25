# Phase 2 — Real-Time Public Status Page
### Frontend Implementation Plan

**Date:** 2026-07-23  
**Completed:** 2026-07-25 ✅  
**Based on:** Backend handoff document (`PHASE2_FRONTEND_HANDOFF.md`)  
**Scope:** Public status page only — admin dashboard is unchanged

---

## Goal

Right now the public status page is a static snapshot. A viewer loads the page, sees data at that moment, and has to manually refresh to see changes.

After Phase 2, changes made by an admin (component status, new incidents, incident updates) appear on every viewer's screen instantly — no refresh. The "Live" badge in the UI goes from decorative to functional.

---

## What Is NOT Changing

- The REST API — all existing endpoints stay exactly the same
- The admin dashboard — no changes at all
- The initial page load — `GET /public/:slug` still happens first via REST, as it does today
- All other frontend files — routing, auth, slices, other pages are untouched

---

## Files That Will Change

| File | Type of change |
|---|---|
| `.env` | Add `VITE_SOCKET_URL=http://localhost:5000` |
| `src/features/public/PublicStatusPage.tsx` | Main work — split state, add socket logic |

That's it. One env variable. One file.

---

## What Changes Inside `PublicStatusPage.tsx`

### 1. Install dependency first

```bash
npm install socket.io-client
```

### 2. State restructure (before adding socket)

The current single `data` state object must be split into three independent pieces. This is required because socket event handlers update components and incidents separately.

**Before:**
```ts
const [data, setData] = useState<PublicPageData | null>(null)
```

**After:**
```ts
const [page, setPage]           = useState<{ id: number; name: string; slug: string } | null>(null)
const [components, setComponents] = useState<PublicComponent[]>([])
const [incidents, setIncidents]   = useState<PublicIncident[]>([])
```

Every place in the JSX that reads `data?.page`, `data?.components`, `data?.incidents` gets updated to use the new variables.

### 3. Add `isLive` state

```ts
const [isLive, setIsLive] = useState(false)
```

The Live badge in the JSX already exists. Right now it always shows. After this change it only shows when the socket connection is active.

### 4. Socket instance — outside the component

The socket is created once, outside the component function, so it is not recreated on every render. It uses `autoConnect: false` so it does not connect until we have the `pageId` from the REST response.

```ts
const SOCKET_URL = import.meta.env.VITE_SOCKET_URL
const socket = io(SOCKET_URL, { autoConnect: false })
```

### 5. Socket logic inside `useEffect`

The existing `useEffect` that loads initial data gets extended. After the REST call succeeds and we have `data.page.id`, we:

1. Connect the socket
2. Join the room for this page
3. Register all event listeners

**Order matters:** join and listeners go inside `socket.on('connect', ...)` so they re-register automatically if the connection drops and reconnects.

---

## The 4 Socket Events to Handle

| Event | What happened | What we do |
|---|---|---|
| `component:updated` | Admin changed a component status | Find component by `componentId`, update its `status` in local state. Recompute overall status banner. |
| `incident:created` | Admin created a new incident | Prepend new incident (with empty `updates: []`) to the top of incidents list |
| `incident:updated` | Admin changed incident status | If `resolved` → remove from list (public page only shows active). Otherwise update status in place. |
| `update:posted` | Admin posted an update message | Find incident by `incidentId`, append new update to its `updates` array |

### Connection status events

| Event | What we do |
|---|---|
| `connect` | `setIsLive(true)` + `socket.emit('join', pageId)` |
| `disconnect` | `setIsLive(false)` |

Socket.io handles reconnection automatically — we do not write any retry logic.

---

## Cleanup on Unmount

When the viewer navigates away from the public page, the `useEffect` cleanup function must:
1. Remove all event listeners with `socket.off()`
2. Call `socket.disconnect()`

This prevents memory leaks and stale listeners if the user navigates back to the same page.

---

## Implementation Order

Follow these steps in order. Test after each one before moving to the next.

```
Step 1 — npm install socket.io-client
Step 2 — add VITE_SOCKET_URL to .env
Step 3 — update imports in PublicStatusPage.tsx
Step 4 — split data state into page / components / incidents
Step 5 — update all JSX references from data?.x to x
Step 6 — add isLive state, update the Live badge in JSX
Step 7 — create socket instance outside component
Step 8 — extend useEffect: REST load → socket connect → join room
Step 9 — add connect / disconnect handlers
Step 10 — add the 4 event handlers
Step 11 — add cleanup in useEffect return
Step 12 — test end to end
```

---

## Test Checklist

Once implementation is done, verify these scenarios manually:

- [x] Open public page → data loads correctly (REST still works)
- [x] Live badge appears after connection (not before)
- [x] Change a component status in admin → badge updates on public page without refresh
- [x] Overall status banner updates when component changes (e.g. one goes to major_outage → banner goes red)
- [x] Create a new incident in admin → appears on public page instantly
- [x] Post an update to an incident → appears in the timeline on public page
- [x] Mark incident as resolved → disappears from public page
- [x] Close public page tab → no errors in backend console (clean disconnect)
- [x] Open multiple tabs of the same public page → all update together
- [x] Live badge disappears if backend server is stopped

### Bugs Found and Fixed During Testing

| Bug | Cause | Fix |
|---|---|---|
| New incident appeared twice on public page | React Strict Mode runs effects twice — async `load()` continued after cleanup, registering socket listeners twice | Added `cancelled` flag: `if (cancelled) return` immediately after `await fetchPublicPage` |
| "Failed to post update" on admin, data saved to DB | PostgreSQL `"inconsistent types deduced for parameter $1"` — same param used in both `SET status = $1` and `CASE WHEN $1 = 'resolved'` | Backend fix: pass status as two separate params (`$1`, `$2`) so PostgreSQL can type-check each independently |

---

## Out of Scope for Phase 2

- Admin dashboard real-time updates (Phase 3 candidate)
- 90-day uptime history bar chart (separate Phase 3 item)
- Push notifications or email alerts
