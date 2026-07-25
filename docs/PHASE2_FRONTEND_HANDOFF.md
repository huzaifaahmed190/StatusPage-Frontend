# Phase 2 — Real-Time Updates
### Frontend Handoff Document

**Date:** 2026-07-15  
**From:** Backend Team  
**Status:** Complete ✅ — Ready for frontend integration  

---

## What Changed in Phase 2

In Phase 1, the public status page was a static snapshot. A viewer had to manually refresh the browser to see any changes an admin made.

In Phase 2, the backend now pushes changes to every connected viewer **instantly** — no refresh needed. This is done using **Socket.io** (WebSockets) combined with **Redis Pub/Sub**.

The REST API has not changed. All existing endpoints work exactly the same way. Phase 2 is purely additive — you are adding a Socket.io connection on top of what already exists.

---

## How It Works (Overview)

```
Admin changes a component status via the dashboard
          ↓
Backend saves to PostgreSQL
          ↓
Backend publishes event to Redis
          ↓
Redis delivers to our subscriber
          ↓
Socket.io pushes to all viewers watching that page
          ↓
Viewer UI updates live — no refresh
```

The Socket.io server runs on the **same port as the REST API** — `http://localhost:5000`. No separate URL or port needed.

---

## Step 1 — Install Socket.io Client

```bash
npm install socket.io-client
```

---

## Step 2 — Connect to the Socket.io Server

On the **public status page only** (not the admin dashboard), connect to Socket.io after the initial page data loads.

```js
import { io } from 'socket.io-client'

const socket = io('http://localhost:5000')
```

> In production replace `http://localhost:5000` with your deployed backend URL.

---

## Step 3 — Join the Page Room

The backend groups viewers into rooms by `pageId`. Each status page has its own room — events for page 6 only go to viewers watching page 6.

After the initial `GET /public/:slug` call returns, you have the `page.id`. Use it to join the room:

```js
// after GET /public/:slug returns data.page.id
socket.emit('join', data.page.id)
```

This tells the server: "this viewer is watching page X — send them events for that page."

**Important:** The `join` must be sent after connection is confirmed:

```js
socket.on('connect', () => {
  socket.emit('join', pageId)
})
```

---

## Step 4 — Listen for Events

There are 4 events the backend emits. Listen for each one and update the UI accordingly.

---

### Event 1 — `component:updated`

Fires when an admin changes a component's status.

**Payload:**
```json
{
  "pageId": 6,
  "componentId": 3,
  "status": "major_outage"
}
```

**What to do:** Find the component card with `id === componentId` and update its status badge.

```js
socket.on('component:updated', (data) => {
  // data.pageId      → which page this belongs to
  // data.componentId → which component changed
  // data.status      → new status value

  // update the component in your state/store
  setComponents(prev =>
    prev.map(c => c.id === data.componentId ? { ...c, status: data.status } : c)
  )

  // also recompute the overall page status from all components
})
```

**Valid status values:** `operational` | `degraded` | `partial_outage` | `major_outage`

---

### Event 2 — `incident:created`

Fires when an admin creates a new incident.

**Payload:**
```json
{
  "pageId": 6,
  "incident": {
    "id": 12,
    "page_id": 6,
    "title": "API is down",
    "status": "investigating",
    "created_at": "2026-07-15T10:30:00.000Z",
    "resolved_at": null
  }
}
```

**What to do:** Add the new incident to the top of the incidents list. Attach an empty `updates` array since it has no updates yet.

```js
socket.on('incident:created', (data) => {
  // data.pageId  → which page
  // data.incident → the full new incident object

  setIncidents(prev => [{ ...data.incident, updates: [] }, ...prev])
})
```

---

### Event 3 — `incident:updated`

Fires when an admin changes an incident's status (e.g. from `investigating` to `resolved`).

**Payload:**
```json
{
  "pageId": 6,
  "incidentId": 12,
  "status": "resolved"
}
```

**What to do:** Find the incident with `id === incidentId` and update its status. If status is `resolved`, remove it from the active incidents list on the public page (the public page only shows active incidents).

```js
socket.on('incident:updated', (data) => {
  // data.pageId    → which page
  // data.incidentId → which incident changed
  // data.status    → new status value

  if (data.status === 'resolved') {
    // remove from public page — only active incidents are shown
    setIncidents(prev => prev.filter(i => i.id !== data.incidentId))
  } else {
    // update status in place
    setIncidents(prev =>
      prev.map(i => i.id === data.incidentId ? { ...i, status: data.status } : i)
    )
  }
})
```

**Valid status values:** `investigating` | `identified` | `monitoring` | `resolved`

---

### Event 4 — `update:posted`

Fires when an admin posts a new update message to an incident.

**Payload:**
```json
{
  "pageId": 6,
  "incidentId": 12,
  "update": {
    "id": 45,
    "incident_id": 12,
    "message": "We have identified the root cause and applied a fix.",
    "created_at": "2026-07-15T11:00:00.000Z"
  }
}
```

**What to do:** Find the incident with `id === incidentId` and append the new update to its `updates` array.

```js
socket.on('update:posted', (data) => {
  // data.pageId    → which page
  // data.incidentId → which incident got the update
  // data.update    → the full new update object

  setIncidents(prev =>
    prev.map(i =>
      i.id === data.incidentId
        ? { ...i, updates: [...i.updates, data.update] }
        : i
    )
  )
})
```

---

## Step 5 — Handle Connection Status

Show the "Live" badge only when the Socket.io connection is active. Hide or grey it out when disconnected.

```js
const [isLive, setIsLive] = useState(false)

socket.on('connect', () => {
  setIsLive(true)
  socket.emit('join', pageId)  // re-join room on reconnect too
})

socket.on('disconnect', () => {
  setIsLive(false)
})
```

Socket.io automatically tries to reconnect if the connection drops — you do not need to handle this manually.

---

## Step 6 — Cleanup on Unmount

Disconnect the socket when the public page component unmounts:

```js
useEffect(() => {
  return () => {
    socket.disconnect()
  }
}, [])
```

---

## Complete Integration Example

Here is everything together in one React component structure:

```js
import { useEffect, useState } from 'react'
import { io } from 'socket.io-client'

const socket = io('http://localhost:5000', { autoConnect: false })

export default function PublicPage({ slug }) {
  const [page, setPage] = useState(null)
  const [components, setComponents] = useState([])
  const [incidents, setIncidents] = useState([])
  const [isLive, setIsLive] = useState(false)

  useEffect(() => {
    // 1. load initial data from REST API
    fetch(`/api/v1/public/${slug}`)
      .then(r => r.json())
      .then(({ data }) => {
        setPage(data.page)
        setComponents(data.components)
        setIncidents(data.incidents)

        // 2. connect socket and join room using the pageId from REST response
        socket.connect()
        socket.emit('join', data.page.id)
      })

    // 3. connection status
    socket.on('connect', () => setIsLive(true))
    socket.on('disconnect', () => setIsLive(false))

    // 4. real-time event listeners
    socket.on('component:updated', (data) => {
      setComponents(prev =>
        prev.map(c => c.id === data.componentId ? { ...c, status: data.status } : c)
      )
    })

    socket.on('incident:created', (data) => {
      setIncidents(prev => [{ ...data.incident, updates: [] }, ...prev])
    })

    socket.on('incident:updated', (data) => {
      if (data.status === 'resolved') {
        setIncidents(prev => prev.filter(i => i.id !== data.incidentId))
      } else {
        setIncidents(prev =>
          prev.map(i => i.id === data.incidentId ? { ...i, status: data.status } : i)
        )
      }
    })

    socket.on('update:posted', (data) => {
      setIncidents(prev =>
        prev.map(i =>
          i.id === data.incidentId
            ? { ...i, updates: [...i.updates, data.update] }
            : i
        )
      )
    })

    // 5. cleanup
    return () => {
      socket.off('connect')
      socket.off('disconnect')
      socket.off('component:updated')
      socket.off('incident:created')
      socket.off('incident:updated')
      socket.off('update:posted')
      socket.disconnect()
    }
  }, [slug])
}
```

---

## Summary of All Events

| Event | Trigger | Key Fields | What Frontend Does |
|---|---|---|---|
| `component:updated` | Admin changes component status | `componentId`, `status` | Update component badge |
| `incident:created` | Admin creates incident | `incident` (full object) | Add to top of incidents list |
| `incident:updated` | Admin changes incident status | `incidentId`, `status` | Update status or remove if resolved |
| `update:posted` | Admin posts update message | `incidentId`, `update` (full object) | Append to incident's updates array |

---

## Important Notes

1. **Public page only** — Socket.io connection is only needed on the public status page. The admin dashboard uses the REST API exclusively.

2. **REST API unchanged** — all Phase 1 endpoints work exactly the same. Phase 2 adds nothing to the REST API, only the Socket.io layer on top.

3. **Initial load is still REST** — the first load of the page uses `GET /public/:slug` as before. Socket.io only handles live updates after that first load.

4. **pageId comes from REST response** — the public URL only has the slug. The `pageId` needed for `socket.emit('join', pageId)` comes from `data.page.id` in the `GET /public/:slug` response.

5. **Socket server URL** — `http://localhost:5000` in development. Update to the production backend URL when deploying.

6. **CORS** — the backend Socket.io CORS is configured for `http://localhost:3000`. If your frontend runs on a different port, let the backend team know so they can update the config.
