# Task 3 — Project Management Tool ("TaskBoard")

A Trello/Asana-style collaborative tool: projects, task boards, assignment,
comments, and **real-time updates via WebSockets (Socket.io)** — the bonus
requirement from the PDF — built for the CodeAlpha Full Stack Development
internship.

## Tech Stack

| Layer     | Choice |
|-----------|--------|
| Frontend  | HTML5, CSS3, vanilla JavaScript, native HTML5 drag-and-drop |
| Backend   | Node.js + Express.js |
| Real-time | Socket.io (project "rooms" + per-user notification channels) |
| Auth      | JWT + bcrypt |
| Database  | File-based JSON store (same pattern as Tasks 1 & 2) |
| Testing   | Jest + Supertest (19 integration tests) |

## Features Implemented (mapped to PDF requirements)

- ✅ Create group projects
- ✅ Assign tasks (to any project member, enforced server-side)
- ✅ Comment and communicate within tasks
- ✅ Full auth system, project boards, task cards
- ✅ Backend manages users, projects, tasks, comments
- ✅ **Bonus: real-time notifications + live board updates via WebSockets**
  — when a task is created, moved, or assigned, every connected board
  updates instantly without a page refresh, and the assignee gets a
  notification badge even if they're on a different page.

## Quick Start

```bash
cd backend
npm install
cp .env.example .env
npm start
```

Backend (REST + Socket.io on the same port) runs at `http://localhost:5003`.
Open `frontend/login.html` in your browser. Two demo accounts are seeded
with one shared demo project ("Website Relaunch"):

| Email | Password |
|---|---|
| `priya@example.com` | `demo1234` |
| `marcus@example.com` | `demo1234` |

**To see real-time sync in action:** open the same board
(`board.html?id=1`) in two browser tabs/windows logged in as different
users, then drag a task or add a comment in one tab and watch it appear
instantly in the other.

## Deep Dive

### Folder Structure

```
Task3_Project_Management_Tool/
├── backend/
│   ├── src/
│   │   ├── app.js                  # REST API wiring
│   │   ├── server.js               # HTTP server + Socket.io attachment
│   │   ├── config/seed.js          # Seeds 2 users, 1 project, 3 tasks
│   │   ├── middleware/             # auth.js, validate.js, errorHandler.js (shared pattern)
│   │   ├── routes/
│   │   │   ├── authRoutes.js       # register/login/me
│   │   │   ├── userRoutes.js       # directory (for assignee/member pickers)
│   │   │   ├── projectRoutes.js    # create/list/view, add/remove members
│   │   │   ├── taskRoutes.js       # kanban CRUD, status/assignee updates, emits socket events
│   │   │   ├── commentRoutes.js    # per-task comments, emits socket events
│   │   │   └── notificationRoutes.js # persisted notification log + mark-as-read
│   │   ├── utils/
│   │   │   ├── jsonDb.js, authUtils.js  (shared pattern)
│   │   │   └── socketManager.js    # Socket.io init, project rooms, per-user channels
│   │   └── data/                   # auto-generated JSON collections (gitignored)
│   ├── tests/
│   │   ├── auth.test.js            # 5 tests
│   │   └── board.test.js           # 14 tests: membership auth, task assignment rules,
│   │   │                            #   status validation, comments, notifications
│   └── package.json
├── frontend/
│   ├── projects.html               # List + create projects
│   ├── board.html                  # Kanban board: drag-and-drop, task modal, comments,
│   │   │                            #   live Socket.io updates, notification bell
│   ├── login.html / register.html
│   ├── css/styles.css
│   └── js/api.js                    # fetch wrapper + shared Socket.io client + notif panel
└── README.md
```

### API Reference

| Method | Route | Auth | Description |
|--------|-------|------|--------------|
| POST | `/api/auth/register` | — | Create account |
| POST | `/api/auth/login` | — | Login |
| GET | `/api/auth/me` | Bearer | Current user |
| GET | `/api/users` | Bearer | Directory for assignee/member pickers |
| GET | `/api/projects` | Bearer | Projects you own or are a member of |
| GET | `/api/projects/:id` | Member | Project detail + task counts |
| POST | `/api/projects` | Bearer | Create project (creator = owner) |
| POST | `/api/projects/:id/members` | Owner | Add member by email |
| DELETE | `/api/projects/:id/members/:userId` | Owner | Remove member |
| GET | `/api/projects/:id/tasks` | Member | List tasks |
| POST | `/api/projects/:id/tasks` | Member | Create task (optionally assigned) |
| PUT | `/api/projects/:id/tasks/:taskId` | Member | Update title/description/status/assignee |
| DELETE | `/api/projects/:id/tasks/:taskId` | Member | Delete task |
| GET/POST | `/api/tasks/:taskId/comments` | Member | List / add comments |
| GET | `/api/notifications` | Bearer | Your notification log |
| PUT | `/api/notifications/:id/read` | Bearer | Mark as read |

### Socket.io Events

| Event | Direction | Payload | Trigger |
|-------|-----------|---------|---------|
| `project:join` / `project:leave` | client → server | `projectId` | Join/leave a board's live room |
| `task:created` / `task:updated` / `task:deleted` | server → room | task object | Any task mutation |
| `comment:created` | server → room | `{taskId, comment}` | New comment |
| `project:updated` | server → room | project object | Member added/removed |
| `notification:new` | server → user channel | notification object | Assigned to a task / added to a project |

Auth for sockets: the client sends its JWT in the connection handshake
(`io(url, { auth: { token } })`); the server verifies it once at connect
time and joins that socket to a private `user:<id>` room for direct
notification delivery, in addition to whichever `project:<id>` rooms it
explicitly joins for board updates.

### Running Tests

```bash
cd backend && npm test
```
19/19 passing — covers project membership authorization (owner vs. member
vs. outsider), assignment-must-be-a-member validation, status-value
validation, comment creation, and notification persistence.

### Design Notes / Assumptions

- The PDF describes "project boards" and "task cards" without mandating a
  specific column set — three fixed statuses (`todo`, `in-progress`,
  `done`) were chosen as the conventional Kanban minimum; adding
  custom/renameable columns is a natural extension noted in the submission
  report's "future enhancements" section.
- "Real-time updates using WebSockets" (explicitly called out as a bonus)
  was implemented with Socket.io rather than raw WebSockets for reliability
  (automatic reconnection, fallback transports) — a well-established,
  production-common choice for this exact use case.
- Notifications are both pushed live (Socket.io) and persisted to a
  `notifications` collection, so a user who was offline when assigned still
  sees it the next time they log in — this wasn't explicitly required but
  follows naturally from "notifications" being listed as a bonus feature.
- Membership is enforced on every project/task/comment route (owner or
  member only); there's no public/discoverable project listing, which
  matches "collaborative tool" implying private team spaces.
