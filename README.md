# StudyShelf — Personal YouTube Learning Studio

> Turn YouTube playlists and lectures into a quiet, distraction-free study studio. Sequence courses, resume at your exact timestamp, track study sessions, and write rich timestamped notes — without ads, comments, or recommendation rabbit holes.

[![React](https://img.shields.io/badge/Frontend-React_18_%7C_Vite_5-61dafb?logo=react&style=flat-square)](https://react.dev/)
[![Node.js](https://img.shields.io/badge/Backend-Node.js_%7C_Express_4-339933?logo=node.js&style=flat-square)](https://nodejs.org/)
[![Database](https://img.shields.io/badge/Database-MySQL_8-4479A1?logo=mysql&style=flat-square)](https://www.mysql.com/)
[![License](https://img.shields.io/badge/License-MIT-black?style=flat-square)](./LICENSE)

---

## ⚡ Overview

**StudyShelf** (Lecturer) is a focused course workspace engineered for students, developers, and self-learners studying from YouTube. Instead of fighting distraction-heavy feeds, StudyShelf organizes your imported playlists and single lectures into a calm studio with resume telemetry, rich formatted notes, session analytics, and customizable playback controls.

### Why StudyShelf?
- 🚫 **Zero Distractions**: No home feed, comments, or sidebar recommendations.
- 🎯 **Linear Learning Paths**: Sequence saved playlists on your **Learning Ladder** (`Step 01`, `Step 02`, ...).
- ⏱️ **Exact Resume & Telemetry**: Saves playback position (`lastPosition`), duration, and per-day study sessions.
- ⚡ **Custom Studio Video Player**: Playback speed controls (`0.25x–2x`), A-B looping, skip controls, timeline bookmark pins, and live speed-adjusted ETA.
- 📝 **Rich Lecture Notes & Marker Mode**: Format headings, bold/italic/underline/strike, drag-to-highlight & drag-to-erase marker pens, interactive checklists, code blocks, clickable `[MM:SS]` timestamp jumps, and `.md` export.
- 🔄 **Local-First with Cloud Sync**: Instant `localStorage` responsiveness paired with MySQL + Express account synchronization.

---

## ✨ Key Features

### 1. Playlist & Video Importer
- Import courses via **Playlist URL** (`youtube.com/playlist?list=...`), **Watch URL** (`youtube.com/watch?v=...&list=...`), **Short URL** (`youtu.be/...`), **Single Video URL**, or **Raw ID**.
- Paginates automatically across large playlists (> 50 videos) via YouTube Data API v3 and caches lecture durations.
- Automatic course badge detection (`DSA`, `DBMS`, `SQL`, `OS`, `CN`, `OOPS`, `WEB DEV`, `AI / ML`, `PYTHON`, `JAVA`, `JS`, `C`).

### 2. Custom Studio Video Player (`/player`)
- **Chromeless YouTube Studio Deck**: Custom scrub bar with hover timestamp preview, pinned moments & note markers, `-30s / -10s / +10s / +30s` skip buttons, volume slider, captions (`CC`), and fullscreen (`C`).
- **Playback Speed (`0.25x – 2x`)**:
  - Quick-select preset grid (`0.25x`, `0.5x`, `0.75x`, `1x`, `1.25x`, `1.5x`, `1.75x`, `2x`) with `−` / `+` step controls, `<` / `>` keyboard shortcuts, and real-time remaining watch-time ETA *(YouTube's cross-origin embedded iframe caps native speed at `2x`; to go faster than `2x`, use a browser speed-controller extension inside the YouTube frame).*
- **A-B Loop & Timeline Pins**: Loop any tricky segment (`Loop A` → `Loop B`) and press `P` to pin moments onto the scrubber.
- **Persistent Left Icon Rail & Resizable Split Drawer**:
  - Toggle **Lectures** queue (with lecture durations), **Lecture Notes**, **Pinned Moments**, and **Ask / Track a Question** drawers.
  - Drag the vertical split resizer to customize panel width or adjust video stage size (`50%–100%`).
- **Focus & Zen Modes**:
  - **Focus (`F`)**: Minimizes header/rail chrome and dims the workspace backdrop while keeping the **video player + active side panel** lit side by side.
  - **Zen (`Z`)**: Minimizes all panels and centers only the video player in a dimmed theater view.
- **Pomodoro Timer & Auto-Next**: Built-in `25m / 50m` focus timer and auto-advance toggle in the single-line icon topbar.

### 3. Rich Lecture Notes & Organized Notes Library
- **In-Player WYSIWYG Editor**: Undo/Redo, `H2`/`H3`, Bold/Italic/Underline/Strikethrough, bullet & numbered lists, interactive `☐ / ☑` checklists, blockquotes, inline code, `{ }` code blocks, `[MM:SS]` timestamp insertion, Copy Markdown, and `.md` file download.
- **Drag-to-Highlight Marker Tool**: Select the highlighter pen (Yellow, Mint, or Coral) or Eraser, then drag across any note text to highlight or clear immediately.
- **Notes Tab (`/?tab=notes`)**: Lists playlists vertically; clicking a playlist opens its lecture notes in vertical lecture order, with a **Recent / Older** sort toggle backed by note edit timestamps.

### 4. Profile, Stats & Learning Ladder
- **Playlist & Lecture Stats (`/stats/:playlistId`)**: Per-playlist and per-lecture study logs, completion status, total time spent, remaining duration, daily activity breakdown, and inline rich note editing.
- **Profile Overview (`/?tab=profile`)**: Course completion overview, active streaks, daily focus ring, and quick links to per-playlist stats.
- **Command Palette (`Ctrl/Cmd + K`)**: Jump directly to any playlist, lecture, or rich note snippet from anywhere.

### 5. Authentication & Cloud Sync
- JWT authentication (7-day expiration) with `bcryptjs` password hashing (12 salt rounds).
- Non-blocking background sync via `/api/data` preserving active `/player` state, with 10 MB payload support and automatic offline fallback.

---

## 🛠️ Tech Stack

### Frontend
- **Framework**: [React 18.3](https://react.dev/) + [Vite 5.4](https://vitejs.dev/)
- **Routing**: [React Router DOM 6.28](https://reactrouter.com/)
- **Icons**: [Lucide React 0.468](https://lucide.dev/)
- **Styling**: Custom CSS variable design system (Warm Paper Light & Obsidian Dark) + [Tailwind CSS 3.4](https://tailwindcss.com/)
- **Typography**: [Bricolage Grotesque](https://fonts.google.com/specimen/Bricolage+Grotesque), [Plus Jakarta Sans](https://fonts.google.com/specimen/Plus+Jakarta+Sans), [JetBrains Mono](https://fonts.google.com/specimen/JetBrains+Mono)

### Backend
- **Runtime**: [Node.js](https://nodejs.org/) (ES Modules)
- **Server Framework**: [Express 4.21](https://expressjs.com/)
- **Database Driver**: [MySQL2 3.24](https://github.com/sidorares/node-mysql2)
- **Security & Auth**: [jsonwebtoken 9.0](https://github.com/auth0/node-jsonwebtoken), [bcryptjs 2.4](https://github.com/dcodeIO/bcrypt.js), [cors 2.8](https://github.com/expressjs/cors)
- **Configuration**: [dotenv 16.4](https://github.com/motdotla/dotenv)

---

## 📁 Project Structure

```text
Lecturer/
├── package.json                      # Root workspace scripts (dev, build, start)
├── README.md                         # Project documentation & setup instructions
├── design.md                         # Visual design system & UI specifications
│
├── frontend/                         # Client React single-page application
│   ├── index.html                    # Entry HTML with fonts & referrer policy meta
│   ├── vercel.json                   # Vercel SPA rewrites & Referrer-Policy headers
│   ├── package.json                  # Frontend dependencies & Vite scripts
│   ├── vite.config.js                # Vite build configuration
│   ├── tailwind.config.cjs           # Tailwind styling setup
│   ├── postcss.config.cjs            # PostCSS plugins
│   ├── .env.example                  # Frontend environment variables template
│   ├── public/                       # Static assets & favicon
│   └── src/
│       ├── main.jsx                  # React DOM root entry
│       ├── App.jsx                   # Router, Home/Notes/Progress/Settings & PlayerPage
│       ├── auth.jsx                  # AuthProvider context & session sync
│       ├── index.css                 # Application layout, themes & player styles
│       ├── components/
│       │   ├── BrandMark.jsx         # StudyShelf brand emblem
│       │   ├── CommandPalette.jsx    # Quick jump modal (Ctrl/Cmd+K)
│       │   ├── PlaylistStatsPage.jsx # Per-playlist & per-lecture analytics view
│       │   ├── ProfileView.jsx       # Learner profile & study streak summary
│       │   ├── RichNotesEditor.jsx   # WYSIWYG rich notes & drag-marker editor
│       │   └── StudioVideoPlayer.jsx # Chromeless YouTube player + custom speed deck
│       ├── services/
│       │   ├── api.js                # REST client with auth bearer headers
│       │   └── youtube.js            # YouTube Data API v3 helpers & duration cache
│       └── utils/
│           ├── formatters.js         # Duration, clock & day formatting utilities
│           ├── noteFormat.js         # HTML sanitization, plain-text & Markdown export
│           └── storage.js            # Local-first storage, telemetry & cloud sync
│
└── backend/                          # REST API server & MySQL database interface
    ├── package.json                  # Backend dependencies & dev scripts
    ├── .env.example                  # Backend environment variables template
    └── src/
        └── server.js                 # Express app, auth routes, DB pool & sync API
```

---

## 🗄️ Database Architecture

The backend uses MySQL with a `users` table storing the user's JSON workspace state:

```sql
CREATE DATABASE IF NOT EXISTS lecturer;
USE lecturer;

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  data JSON NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

---

## 🚀 Getting Started

### Prerequisites
- **Node.js**: v18.0.0 or higher
- **npm**: v9.0.0 or higher
- **MySQL**: v8.0 or higher (for cloud account persistence)
- **YouTube Data API v3 Key** (a default fallback key is bundled in `frontend/src/services/youtube.js`)

### Step 1: Clone and Install Dependencies

```bash
git clone https://github.com/aryanishan/Lecturer.git
cd Lecturer

npm install
npm install --prefix backend
npm install --prefix frontend
```

### Step 2: Configure Environment Variables

Create `backend/.env` based on `backend/.env.example`:

```env
PORT=4000
DB_HOST=localhost
DB_PORT=3306
DB_NAME=lecturer
DB_USER=root
DB_PASSWORD=your_mysql_password
JWT_SECRET=super_secret_jwt_random_key_study_shelf_2026
CLIENT_ORIGIN=http://localhost:5173
```

Create `frontend/.env` based on `frontend/.env.example`:

```env
VITE_API_URL=http://localhost:4000/api
# Optional: Provide your own YouTube Data API v3 key
# VITE_YOUTUBE_API_KEY=AIzaSy...
```

### Step 3: Run the Application

```bash
# Terminal 1 — Frontend (:5173)
npm run dev

# Terminal 2 — Backend API (:4000)
npm run dev:backend
```

Open `http://localhost:5173` in your browser.

---

## 📡 API Reference

Base URL: `http://localhost:4000/api`

| Method | Endpoint | Auth | Description |
|---|---|:---:|---|
| `GET` | `/health` | No | Server health check endpoint |
| `POST` | `/auth/register` | No | Create account with `{ email, password }` |
| `POST` | `/auth/login` | No | Authenticate user with `{ email, password }` |
| `GET` | `/data` | **Bearer Token** | Retrieve saved user state (playlists, progress, notes, telemetry) |
| `PUT` | `/data` | **Bearer Token** | Persist updated user state (up to 10 MB JSON payload) |

---

## ⌨️ Keyboard Shortcuts

### Workspace & Navigation
- `Ctrl + K` / `Cmd + K` : Open Command Palette
- `/` : Focus global search input (when not typing in a field or notes editor)

### Studio Video Player
- `Space` / `K` : Play / Pause
- `←` / `→` : Seek `-5s` / `+5s` (`Shift + ← / →` for `-30s` / `+30s`)
- `J` / `L` : Seek `-10s` / `+10s`
- `<` / `>` : Step playback speed down / up
- `P` : Pin current timestamp bookmark
- `F` : Toggle Focus Mode (Player + active side panel)
- `Z` : Toggle Zen Mode (Centered player only)
- `C` : Toggle Fullscreen
- `Escape` : Exit Focus / Zen Mode (or exit Marker Mode inside notes)

*(Note: All global player and workspace shortcuts automatically yield while typing inside Lecture Notes or any input field.)*

---

## 📄 License

This project is open-source and distributed under the **MIT License**.
