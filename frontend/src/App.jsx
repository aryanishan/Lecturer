import React, { useEffect, useMemo, useState, useCallback, useRef } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpDown,
  BarChart3,
  Bookmark,
  Check,
  ChevronDown,
  CircleHelp,
  Clock,
  Compass,
  EllipsisVertical,
  Eye,
  EyeOff,
  FastForward,
  Flame,
  GripVertical,
  Heart,
  Home,
  Lightbulb,
  Link2,
  ListVideo,
  Loader2,
  Lock,
  LogOut,
  Maximize2,
  Menu,
  Mail,
  Minimize2,
  Moon,
  NotebookPen,
  Play,
  Plus,
  Save,
  Search,
  Send,
  Settings,
  SkipBack,
  SkipForward,
  Sun,
  Target,
  Timer,
  Trash2,
  User,
  X,
} from "lucide-react";
import {
  Navigate,
  Route,
  Routes,
  useNavigate,
  useSearchParams,
} from "react-router-dom";
import {
  extractPlaylistId,
  extractVideoId,
  fetchPlaylistTitle,
  fetchPlaylistVideos,
  fetchVideoDetails,
  fetchVideoDurations,
  formatDuration,
  formatHumanDuration,
} from "./services/youtube";
import {
  getCompletedDataSafe,
  getCurrentPlaylist,
  getPlaylistProgress,
  getSavedPlaylists,
  getFavorites,
  getLearningLadder,
  setLearningLadder,
  toggleFavorite,
  isFavorite,
  getAllNotes,
  getAllNoteTimestamps,
  getAllVideoProgress,
  countAllNotes,
  setCompletedForPlaylist,
  setCurrentPlaylist,
  setSavedPlaylists,
  setNoteForVideo,
  getNotesForPlaylist,
  getVideoProgress,
  setVideoProgress,
  recordStudySessionTick,
  getDailyGoalMinutes,
  setDailyGoalMinutes,
  getStudyTelemetry,
  addVideoBookmark,
  removeVideoBookmark,
} from "./utils/storage";
import { useAuth } from "./auth.jsx";
import { formatClockSeconds, getCourseLabel } from "./utils/formatters";
import BrandMark from "./components/BrandMark.jsx";
import CommandPalette from "./components/CommandPalette.jsx";
import ProfileView from "./components/ProfileView.jsx";
import PlaylistStatsPage from "./components/PlaylistStatsPage.jsx";
import StudioVideoPlayer from "./components/StudioVideoPlayer.jsx";
import RichNotesEditor from "./components/RichNotesEditor.jsx";
import { noteToPlainText, parseNoteTimestamps, sanitizeNoteHtml } from "./utils/noteFormat";

const cx = (...classes) => classes.filter(Boolean).join(" ");
const THEME_KEY = "lecture-viewer-theme";
const VALID_TABS = new Set(["home", "playlists", "favorites", "notes", "progress", "profile", "learning-ladder", "settings"]);

function formatWatchTime(seconds) {
  const safeSeconds = Math.max(0, Math.floor(Number(seconds) || 0));
  const minutes = Math.floor(safeSeconds / 60);
  const remainder = String(safeSeconds % 60).padStart(2, "0");
  return `${minutes}:${remainder}`;
}

function useTheme() {
  const [theme, setTheme] = useState(() => {
    const stored = window.localStorage.getItem(THEME_KEY);
    return stored === "dark" || stored === "light"
      ? stored
      : window.matchMedia?.("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light";
  });
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    window.localStorage.setItem(THEME_KEY, theme);
  }, [theme]);
  return [
    theme,
    () => setTheme((current) => (current === "dark" ? "light" : "dark")),
  ];
}

/* ─── Main App ─── */
function App() {
  const [theme, toggleTheme] = useTheme();
  const { user, isRestoring } = useAuth();
  if (isRestoring)
    return (
      <div className="auth-loading">
        <Loader2 size={28} className="spin" />
        <span>Restoring your study space…</span>
      </div>
    );
  if (!user)
    return (
      <Routes>
        <Route path="/" element={<PublicHome theme={theme} onToggleTheme={toggleTheme} />} />
        <Route path="/login" element={<AuthScreen theme={theme} onToggleTheme={toggleTheme} />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    );
  return (
    <Routes>
      <Route
        path="/"
        element={<HomePage theme={theme} onToggleTheme={toggleTheme} />}
      />
      <Route
        path="/profile"
        element={<Navigate to="/?tab=profile" replace />}
      />
      <Route
        path="/stats/:playlistId"
        element={<PlaylistStatsPage theme={theme} onToggleTheme={toggleTheme} />}
      />
      <Route
        path="/player"
        element={<PlayerPage theme={theme} onToggleTheme={toggleTheme} />}
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

function PublicHome({ theme, onToggleTheme }) {
  const navigate = useNavigate();

  return (
    <div className="public-home">
      <header className="public-topbar">
        <a className="auth-logo" href="/" aria-label="StudyShelf home">
          <BrandMark size={30} />
          <span>StudyShelf</span>
        </a>
        <p>Focused YouTube Course Studio</p>
        <div className="public-actions">
          <button type="button" className="auth-theme-toggle" onClick={onToggleTheme} aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}>
            {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <button type="button" className="public-login" onClick={() => navigate("/login")}>Sign in</button>
          <button type="button" className="public-signup" onClick={() => navigate("/login?mode=signup")}>Get started <ArrowRight size={15} /></button>
        </div>
      </header>

      <main className="public-hero">
        <section className="public-copy">
          <div className="auth-steps" aria-hidden="true"><span>Import</span><span>Sequence</span><span>Measure</span><span>Master</span></div>
          <h1>A quiet studio for<br /><em>serious YouTube study.</em></h1>
          <p>Strip away the feed, comments, and noise. Organize courses into a learning ladder, track exact study sessions, and write timestamped notes beside every lecture.</p>
          <div className="public-hero-actions">
            <button type="button" className="public-signup" onClick={() => navigate("/login?mode=signup")}>Open Study Studio <ArrowRight size={16} /></button>
            <button type="button" className="public-login" onClick={() => navigate("/login")}>I have an account</button>
          </div>
          <small>Local-first workspace · Cloud synced across sessions</small>
        </section>

        <section className="public-preview" aria-label="StudyShelf preview">
          <div className="preview-tab">
            <span>STUDY STUDIO · ACTIVE COURSE</span>
            <span>03 / 12 SESSIONS</span>
          </div>
          <div className="preview-head">
            <span className="preview-play"><Play size={14} fill="currentColor" /></span>
            <div>
              <b>Algorithms & Data Structures</b>
              <small>42 lectures · 14h 20m remaining</small>
            </div>
            <em>68%</em>
          </div>
          <div className="preview-progress"><span /></div>
          <div className="preview-lecture is-done"><Check size={15} /> Recursion & Call Stack <span>12:42</span></div>
          <div className="preview-lecture is-done"><Check size={15} /> Dynamic Programming I <span>18:30</span></div>
          <div className="preview-lecture is-active"><Play size={13} fill="currentColor" /> Graph Traversals (BFS/DFS) <span>24:15</span></div>
          <div className="preview-note">
            <span>[10:26]</span> Compare adjacency list vs matrix complexity before BFS queue setup
          </div>
        </section>
      </main>
    </div>
  );
}

/* ═══════════════════════════════════════════════
   AUTH SCREEN — Studio split-panel login
   ═══════════════════════════════════════════════ */
function AuthScreen({ theme, onToggleTheme }) {
  const { login, register } = useAuth();
  const [searchParams] = useSearchParams();
  const [isRegistering, setIsRegistering] = useState(() => searchParams.get("mode") === "signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);
    try {
      await (isRegistering ? register : login)({ email, password });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="auth-screen">
      <header className="auth-topbar">
        <a className="auth-logo" href="/" aria-label="StudyShelf home">
          <BrandMark size={30} />
          <span>StudyShelf</span>
        </a>
        <p>Focused YouTube Course Studio</p>
        <button type="button" className="auth-theme-toggle" onClick={onToggleTheme} aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}>
          {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
        </button>
      </header>

      <main className="auth-layout">
        <section className="auth-welcome" aria-label="Welcome to StudyShelf">
          <div className="auth-steps" aria-hidden="true"><span>Zero Feed</span><span>Exact Resume</span><span>Session Logs</span></div>
          <h1><strong>Pick up right</strong><em>where you left off.</em></h1>
          <div className="auth-welcome-rule"><span /> Personal Learning Workspace</div>
          <p>Sign in to sync your courses, playback positions, timestamped notes, and session analytics across devices.</p>
        </section>

        <div className="auth-form-section">
          <div className="auth-form-head">
            <h2>{isRegistering ? "Create account" : "Sign in"}</h2>
            <span>{isRegistering ? "Have an account?" : "New here?"}</span>
            <button type="button" className="auth-create-link" onClick={() => { setIsRegistering((value) => !value); setError(""); }}>
              {isRegistering ? "Sign in" : "Create account"}
            </button>
          </div>
          <form className="auth-form" onSubmit={handleSubmit}>
            <div className="form-group">
              <label htmlFor="email">Email</label>
              <div className="auth-input-wrap">
                <Mail size={16} aria-hidden="true" />
              <input
                id="email"
                className="form-input"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                required
              />
              </div>
            </div>
            <div className="form-group">
              <label htmlFor="password">Password</label>
              <div className="auth-input-wrap">
                <Lock size={16} aria-hidden="true" />
                <input
                id="password"
                className="form-input"
                type={isPasswordVisible ? "text" : "password"}
                autoComplete={
                  isRegistering ? "new-password" : "current-password"
                }
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                minLength="8"
                required
              />
                <button
                  className="auth-password-toggle"
                  type="button"
                  onClick={() => setIsPasswordVisible((visible) => !visible)}
                  aria-label={isPasswordVisible ? "Hide password" : "Show password"}
                  title={isPasswordVisible ? "Hide password" : "Show password"}
                >
                  {isPasswordVisible ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>
            {error && <p className="auth-error">{error}</p>}
            <button
              className="auth-submit"
              type="submit"
              disabled={isSubmitting}
            >
              {isSubmitting && <Loader2 size={16} className="spin" />}
              {isRegistering ? "Create account" : "Sign in"} <ArrowRight size={17} />
            </button>
          </form>
          <p className="auth-switch">{isRegistering ? "Your study space is one step away." : "Resume exactly at your last lecture timestamp."}</p>
        </div>

        <section className="auth-illustrations" aria-hidden="true">
          <div className="auth-learning-card">
            <div className="learning-card-head">SESSION TELEMETRY <span>LIVE</span></div>
            <div className="learning-row"><i>01</i><b>Operating Systems<small><span className="sage" /></small></b><em>74%</em></div>
            <div className="learning-row"><i>02</i><b>System Design<small><span className="amber" /></small></b><em>42%</em></div>
            <div className="learning-row"><i>03</i><b>Database Internals<small><span className="vermilion" /></small></b><em>88%</em></div>
          </div>
          <div className="auth-playlist-card">
            <b>TIMESTAMPED LOGS</b>
            <div className="playlist-line"><i>09:15</i><span>Lecture 04 · Virtual Memory · +34m</span></div>
            <div className="playlist-line"><i>18:40</i><span>Lecture 05 · Page Replacement · +22m</span></div>
          </div>
        </section>
      </main>
    </div>
  );
}

/* ═══════════════════════════════════════════════
   HOME PAGE — Full StudyShelf dashboard
   ═══════════════════════════════════════════════ */
function HomePage({ theme, onToggleTheme }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [playlistInput, setPlaylistInput] = useState("");
  const [currentPlaylist, setCurrentPlaylistState] = useState(null);
  const [loadedRawInput, setLoadedRawInput] = useState("");
  const [lecturesVisible, setLecturesVisible] = useState(true);
  const [savedPlaylists, setSavedPlaylistsState] = useState(() =>
    getSavedPlaylists(),
  );
  const [status, setStatus] = useState({ tone: "muted", message: "" });
  const [isLoading, setIsLoading] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [activeNav, setActiveNavState] = useState(() => {
    const requested = searchParams.get("tab");
    return requested && VALID_TABS.has(requested) ? requested : "home";
  });
  const [searchQuery, setSearchQuery] = useState("");
  const [favorites, setFavoritesState] = useState(() => getFavorites());
  const [learningLadderIds, setLearningLadderIds] = useState(() => getLearningLadder());
  const [dailyGoalMinutes, setDailyGoalMinutesState] = useState(() => getDailyGoalMinutes());
  const [isCommandOpen, setIsCommandOpen] = useState(false);

  const studyTelemetry = useMemo(
    () => getStudyTelemetry(savedPlaylists),
    [savedPlaylists, dailyGoalMinutes],
  );

  function updateDailyGoal(minutes) {
    setDailyGoalMinutesState(setDailyGoalMinutes(minutes));
  }

  function setActiveNav(tab) {
    setActiveNavState(tab);
    if (tab === "home") {
      setSearchParams({}, { replace: true });
    } else {
      setSearchParams({ tab }, { replace: true });
    }
  }

  useEffect(() => {
    const requested = searchParams.get("tab");
    if (requested && VALID_TABS.has(requested) && requested !== activeNav) {
      setActiveNavState(requested);
    }
  }, [searchParams]);

  const inputMatchesLoaded =
    currentPlaylist && playlistInput.trim() === loadedRawInput;

  useEffect(() => {
    const refreshSavedPlaylists = () =>
      setSavedPlaylistsState(getSavedPlaylists());
    window.addEventListener("focus", refreshSavedPlaylists);
    document.addEventListener("visibilitychange", refreshSavedPlaylists);
    return () => {
      window.removeEventListener("focus", refreshSavedPlaylists);
      document.removeEventListener("visibilitychange", refreshSavedPlaylists);
    };
  }, []);

  // Keyboard shortcut for Command Palette (Ctrl/Cmd+K) & quick search (/)
  useEffect(() => {
    const isEditableTarget = (el) => {
      if (!el || typeof el !== "object") return false;
      const tag = el.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
      if (el.isContentEditable) return true;
      return Boolean(
        el.closest?.('[contenteditable="true"], [contenteditable=""], [contenteditable="plaintext-only"]')
      );
    };

    function handleKeyDown(e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsCommandOpen((open) => !open);
      } else if (
        e.key === "/" &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !isCommandOpen &&
        !isEditableTarget(e.target) &&
        !isEditableTarget(document.activeElement)
      ) {
        e.preventDefault();
        document.getElementById("global-search")?.focus();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isCommandOpen]);

  async function handleLoadLectures() {
    if (inputMatchesLoaded) {
      setLecturesVisible((visible) => !visible);
      return;
    }
    const raw = playlistInput.trim();
    if (!raw) {
      setStatus({
        tone: "error",
        message: "Paste a playlist link or ID to begin.",
      });
      return;
    }
    const videoId = extractVideoId(raw);
    const playlistId = videoId ? null : extractPlaylistId(raw);
    if (!playlistId && !videoId) {
      setStatus({
        tone: "error",
        message: "Paste a valid YouTube playlist or video link.",
      });
      return;
    }
    setIsLoading(true);
    setStatus({ tone: "muted", message: "Fetching your lectures…" });
    try {
      const playlist = videoId
        ? await fetchSingleVideo(videoId)
        : await fetchPlaylist(playlistId);
      setCurrentPlaylist(playlist);
      setCurrentPlaylistState(playlist);
      setLoadedRawInput(raw);
      setLecturesVisible(true);
      setStatus({
        tone: "success",
        message: `${playlist.videos.length} ${playlist.sourceType === "video" ? "video is" : "lectures are"} ready to study.`,
      });
    } catch (error) {
      console.error(error);
      setCurrentPlaylistState(null);
      setStatus({
        tone: "error",
        message: "Couldn't load this playlist. Check the link and try again.",
      });
    } finally {
      setIsLoading(false);
    }
  }

  async function fetchPlaylist(playlistId) {
    const [videos, playlistTitle] = await Promise.all([
      fetchPlaylistVideos(playlistId),
      fetchPlaylistTitle(playlistId),
    ]);
    return {
      playlistId,
      playlistTitle,
      videos,
      sourceType: "playlist",
      addedAt: Date.now(),
    };
  }

  async function fetchSingleVideo(videoId) {
    const video = await fetchVideoDetails(videoId);
    return {
      playlistId: `video-${videoId}`,
      playlistTitle: video.title,
      channelTitle: video.channelTitle,
      sourceType: "video",
      videos: [{ title: video.title, videoId }],
      addedAt: Date.now(),
    };
  }

  function clearLoadedLectures() {
    setCurrentPlaylistState(null);
    setLoadedRawInput("");
    setLecturesVisible(true);
    setStatus({ tone: "muted", message: "" });
  }

  function savePlaylist() {
    if (!currentPlaylist) {
      setStatus({ tone: "error", message: "Load a playlist or video first." });
      return;
    }
    const saved = getSavedPlaylists();
    if (
      saved.some(
        (playlist) => playlist.playlistId === currentPlaylist.playlistId,
      )
    ) {
      setStatus({
        tone: "warning",
        message: "This playlist is already in your library.",
      });
      return;
    }
    const nextSaved = [...saved, currentPlaylist];
    setSavedPlaylists(nextSaved);
    setSavedPlaylistsState(nextSaved);
    setStatus({
      tone: "success",
      message: `${currentPlaylist.sourceType === "video" ? "Video" : "Playlist"} saved to your library.`,
    });
  }

  function openPlayerTab(playlist, index) {
    if (playlist) setCurrentPlaylist(playlist);
    const params = new URLSearchParams({ index: String(index) });
    if (playlist?.playlistId) params.set("playlist", playlist.playlistId);
    window.open(`/player?${params.toString()}`, "_blank", "noopener,noreferrer");
  }

  function openLecture(index) {
    openPlayerTab(currentPlaylist, index);
  }

  function openSavedPlaylist(playlist) {
    setCurrentPlaylist(playlist);
    // Resume from where the user left off
    const completed = getCompletedDataSafe()[playlist.playlistId] || [];
    const completedSet = new Set(completed);
    let resumeIndex = 0;
    // First: find a partially-watched, non-completed video
    let foundPartial = false;
    for (let i = 0; i < playlist.videos.length; i++) {
      if (!completedSet.has(i)) {
        const progress = getVideoProgress(playlist.videos[i].videoId);
        if (progress.watchedSeconds > 0) {
          resumeIndex = i;
          foundPartial = true;
          break;
        }
      }
    }
    // Fallback: first non-completed video
    if (!foundPartial) {
      for (let i = 0; i < playlist.videos.length; i++) {
        if (!completedSet.has(i)) { resumeIndex = i; break; }
      }
    }
    openPlayerTab(playlist, resumeIndex);
  }

  function deleteSavedPlaylist(playlistId) {
    const nextSaved = savedPlaylists.filter(
      (playlist) => playlist.playlistId !== playlistId,
    );
    setSavedPlaylists(nextSaved);
    setSavedPlaylistsState(nextSaved);
    setLearningLadderIds(setLearningLadder(
      learningLadderIds.filter((id) => id !== playlistId),
    ));
  }

  function updateLearningLadder(playlistIds) {
    const savedIds = new Set(savedPlaylists.map((playlist) => playlist.playlistId));
    setLearningLadderIds(setLearningLadder(
      playlistIds.filter((id) => savedIds.has(id)),
    ));
  }

  function handleToggleFavorite(playlistId) {
    const newFavs = toggleFavorite(playlistId);
    setFavoritesState(newFavs);
  }

  const totalProgress = useMemo(() => {
    if (savedPlaylists.length === 0) return 0;
    const completedData = getCompletedDataSafe();
    let totalVideos = 0;
    let totalDone = 0;
    savedPlaylists.forEach((pl) => {
      totalVideos += pl.videos.length;
      totalDone += (completedData[pl.playlistId] || []).length;
    });
    return totalVideos === 0 ? 0 : Math.round((totalDone / totalVideos) * 100);
  }, [savedPlaylists]);

  const completedPlaylistCount = useMemo(() => {
    const completedData = getCompletedDataSafe();
    return savedPlaylists.filter(
      (pl) =>
        pl.videos.length > 0 &&
        (completedData[pl.playlistId] || []).length === pl.videos.length,
    ).length;
  }, [savedPlaylists]);

  const completedVideoCount = useMemo(() => {
    const completedData = getCompletedDataSafe();
    return savedPlaylists.reduce(
      (total, playlist) => total + (completedData[playlist.playlistId] || []).length,
      0,
    );
  }, [savedPlaylists]);

  const filteredPlaylists = useMemo(() => {
    if (!searchQuery.trim()) return savedPlaylists;
    const q = searchQuery.toLowerCase();
    return savedPlaylists.filter((pl) =>
      pl.playlistTitle.toLowerCase().includes(q),
    );
  }, [savedPlaylists, searchQuery]);

  const favoritePlaylists = useMemo(
    () => savedPlaylists.filter((pl) => favorites.includes(pl.playlistId)),
    [savedPlaylists, favorites],
  );

  const loadButtonText = isLoading
    ? "Loading…"
    : inputMatchesLoaded
      ? lecturesVisible
        ? "Hide lectures"
        : "Show lectures"
      : "Load Playlist";

  function openLectureInPlaylist(playlist, index) {
    openPlayerTab(playlist, index);
  }

  function openPlaylistStats(playlistId, lectureIndex) {
    const base = `/stats/${encodeURIComponent(playlistId)}`;
    navigate(Number.isInteger(lectureIndex) ? `${base}?lecture=${lectureIndex}` : base);
  }

  const navItems = [
    { id: "home", label: "Home", icon: Home, color: "pink" },
    { id: "playlists", label: "My Playlists", icon: ListVideo, color: "blue" },
    { id: "favorites", label: "Favorites", icon: Heart, color: "yellow" },
    { id: "notes", label: "Notes", icon: NotebookPen, color: "green" },
    { id: "progress", label: "Progress", icon: BarChart3, color: "yellow" },
    { id: "profile", label: "Profile", icon: User, color: "purple" },
    { id: "settings", label: "Settings", icon: Settings, color: "blue" },
  ];

  return (
    <div className="app-layout">
      {/* ── TOPBAR ── */}
      <header className="topbar">
        <div className="topbar-left-cluster">
          <button
            className="topbar-hamburger"
            type="button"
            onClick={() => setIsSidebarOpen(true)}
            aria-label="Open menu"
          >
            <Menu size={20} />
          </button>
          <a className="topbar-logo" href="/">
            <BrandMark size={28} />
            <span className="logo-text">StudyShelf</span>
          </a>
        </div>

        <div className="topbar-search">
          <Search size={15} className="search-icon" />
          <input
            id="global-search"
            type="text"
            placeholder="Filter library or press ⌘K to jump anywhere..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          <button
            type="button"
            className="search-kbd"
            onClick={() => setIsCommandOpen(true)}
            title="Open Command Palette (Ctrl+K)"
          >
            ⌘K
          </button>
        </div>

        <div className="topbar-actions">
          <button
            type="button"
            className="theme-toggle-btn"
            onClick={onToggleTheme}
            aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
            title={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
          >
            {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
          </button>
          <button
            type="button"
            className="topbar-user-badge"
            onClick={() => {
              setActiveNav("profile");
              setIsSidebarOpen(false);
            }}
            title="Open profile"
          >
            <div className="user-avatar-box">{(user?.email?.[0] || "S").toUpperCase()}</div>
            <span className="user-email-text">{user?.email || "Account"}</span>
            <ChevronDown size={14} className="user-chevron" />
          </button>
        </div>
      </header>

      {/* ── APP BODY: SIDEBAR + MAIN AREA ── */}
      <div className="app-body">
        <button
          className={cx("sidebar-scrim", isSidebarOpen && "is-visible")}
          onClick={() => setIsSidebarOpen(false)}
          aria-label="Close sidebar"
        />
        <aside className={cx("sidebar", isSidebarOpen && "is-open")}>
          <nav className="sidebar-nav">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={cx("sidebar-nav-item", activeNav === item.id && "is-active")}
                  onClick={() => {
                    setActiveNav(item.id);
                    setIsSidebarOpen(false);
                  }}
                >
                  <Icon size={18} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Today's Focus & Course Progress */}
          <div className="sidebar-learning">
            <div className="sidebar-learning-header">
              <span>TODAY'S FOCUS</span>
              {studyTelemetry.streakDays > 0 && (
                <span className="sidebar-streak-pill">
                  <Flame size={11} /> {studyTelemetry.streakDays}d
                </span>
              )}
            </div>
            {(() => {
              const goalSec = dailyGoalMinutes * 60;
              const todayPct = goalSec > 0
                ? Math.min(100, Math.round((studyTelemetry.todaySeconds / goalSec) * 100))
                : 0;
              const ringPct = studyTelemetry.todaySeconds > 0 ? todayPct : totalProgress;
              return (
                <>
                  <div className="circular-progress-container">
                    <CircularProgress percent={ringPct} color="var(--accent-primary)" />
                  </div>
                  <p className="sidebar-learning-stat">
                    {studyTelemetry.todaySeconds > 0 ? (
                      <>
                        <strong>{formatHumanDuration(studyTelemetry.todaySeconds)}</strong> / {dailyGoalMinutes}m goal
                      </>
                    ) : (
                      <>
                        {completedPlaylistCount} of {savedPlaylists.length} courses completed
                      </>
                    )}
                  </p>
                </>
              );
            })()}
          </div>

          {/* Learning Ladder Quick Card */}
          <button
            type="button"
            className="sidebar-bottom-card"
            onClick={() => {
              setActiveNav("learning-ladder");
              setIsSidebarOpen(false);
            }}
            aria-label="Open Learning Ladder"
          >
            <div className="sidebar-motto-stack">
              <span className="sidebar-ladder-eyebrow">ROADMAP</span>
              <div className="sidebar-motto-word">Learning Ladder</div>
              <small>{learningLadderIds.length} courses sequenced</small>
            </div>
            <div className="sidebar-motto-arrow">→</div>
          </button>
        </aside>

        {/* ── MAIN AREA ── */}
        <main className="main-area">
          {activeNav === "home" && (
            <HomeView
              playlistInput={playlistInput}
              setPlaylistInput={setPlaylistInput}
              handleLoadLectures={handleLoadLectures}
              isLoading={isLoading}
              loadButtonText={loadButtonText}
              inputMatchesLoaded={inputMatchesLoaded}
              lecturesVisible={lecturesVisible}
              currentPlaylist={currentPlaylist}
              clearLoadedLectures={clearLoadedLectures}
              savePlaylist={savePlaylist}
              status={status}
              savedPlaylists={filteredPlaylists}
              openSavedPlaylist={openSavedPlaylist}
              deleteSavedPlaylist={deleteSavedPlaylist}
              handleToggleFavorite={handleToggleFavorite}
              favorites={favorites}
              openLecture={openLecture}
              onOpenStats={openPlaylistStats}
              onOpenLecture={openLectureInPlaylist}
              studyTelemetry={studyTelemetry}
              onViewAll={() => setActiveNav("playlists")}
            />
          )}
          {activeNav === "playlists" && (
            <PlaylistsView
              playlists={filteredPlaylists}
              onOpen={openSavedPlaylist}
              onDelete={deleteSavedPlaylist}
              onToggleFavorite={handleToggleFavorite}
              onOpenStats={openPlaylistStats}
              favorites={favorites}
            />
          )}
          {activeNav === "favorites" && (
            <FavoritesView
              playlists={favoritePlaylists}
              onOpen={openSavedPlaylist}
              onToggleFavorite={handleToggleFavorite}
              onOpenStats={openPlaylistStats}
            />
          )}
          {activeNav === "notes" && (
            <NotesView
              playlists={savedPlaylists}
              onOpenLecture={openLectureInPlaylist}
            />
          )}
          {activeNav === "progress" && (
            <ProgressView
              playlists={savedPlaylists}
              totalProgress={totalProgress}
              completedCount={completedPlaylistCount}
              onOpenStats={openPlaylistStats}
            />
          )}
          {activeNav === "profile" && (
            <ProfileView
              user={user}
              playlists={savedPlaylists}
              favorites={favorites}
              onOpenPlaylist={openSavedPlaylist}
              onOpenLecture={openLectureInPlaylist}
              onOpenStats={openPlaylistStats}
              onGoSettings={() => setActiveNav("settings")}
              onLogout={logout}
            />
          )}
          {activeNav === "learning-ladder" && (
            <LearningLadderView
              playlists={savedPlaylists}
              ladderIds={learningLadderIds}
              onChange={updateLearningLadder}
            />
          )}
          {activeNav === "settings" && (
            <SettingsView
              user={user}
              theme={theme}
              onToggleTheme={onToggleTheme}
              onLogout={logout}
              dailyGoalMinutes={dailyGoalMinutes}
              onChangeDailyGoal={updateDailyGoal}
            />
          )}
        </main>
      </div>
      <CommandPalette
        isOpen={isCommandOpen}
        onClose={() => setIsCommandOpen(false)}
        playlists={savedPlaylists}
        theme={theme}
        onToggleTheme={onToggleTheme}
        onNavigateTab={(tab) => {
          setActiveNav(tab);
          setIsSidebarOpen(false);
        }}
        onOpenPlaylist={openSavedPlaylist}
        onOpenLecture={openLectureInPlaylist}
        onOpenStats={openPlaylistStats}
        lastWatched={studyTelemetry.lastWatched}
      />
    </div>
  );
}

/* ─── HOME VIEW ─── */
function HomeView({
  playlistInput,
  setPlaylistInput,
  handleLoadLectures,
  isLoading,
  loadButtonText,
  inputMatchesLoaded,
  lecturesVisible,
  currentPlaylist,
  clearLoadedLectures,
  savePlaylist,
  status,
  savedPlaylists,
  openSavedPlaylist,
  deleteSavedPlaylist,
  handleToggleFavorite,
  favorites,
  openLecture,
  onOpenStats,
  onOpenLecture,
  studyTelemetry,
  onViewAll,
}) {
  const resumeItem = studyTelemetry?.lastWatched;
  const resumeSeconds = resumeItem
    ? Math.floor(resumeItem.progress?.lastPosition || resumeItem.progress?.watchedSeconds || 0)
    : 0;
  const resumeDuration = resumeItem?.progress?.duration || 0;
  const resumePct = resumeDuration > 0
    ? Math.min(100, Math.round((resumeSeconds / resumeDuration) * 100))
    : 0;

  return (
    <div className="home-view">
      {/* Studio Hero Section */}
      <section className="hero-section">
        <div className="hero-content">
          <div className="hero-eyebrow-row">
            <span className="hero-eyebrow">STUDY STUDIO</span>
            {studyTelemetry?.streakDays > 0 && (
              <span className="hero-streak-chip">
                <Flame size={13} /> {studyTelemetry.streakDays} day streak
              </span>
            )}
          </div>
          <h1 className="hero-title">
            Quiet focus for<br />every YouTube course.
          </h1>
          <p className="hero-desc">
            Import any YouTube playlist or lecture. Pick up at your exact second, log every
            study sitting, and write timestamped notes without feed distractions.
          </p>

          <div className="hero-input-container">
            <div className="hero-input-box">
              <div className="hero-input-row">
                <Link2 size={17} className="hero-link-icon" />
                <input
                  type="text"
                  placeholder="Paste a YouTube playlist or video URL..."
                  value={playlistInput}
                  onChange={(e) => setPlaylistInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleLoadLectures();
                  }}
                />
                <button
                  type="button"
                  onClick={handleLoadLectures}
                  disabled={isLoading}
                  className="hero-load-btn"
                >
                  {isLoading ? (
                    <Loader2 size={15} className="spin" />
                  ) : (
                    <Plus size={15} />
                  )}
                  {loadButtonText}
                </button>
              </div>
              <div className="hero-badges">
                <span className="hero-badge">Zero Recommendations</span>
                <span className="hero-badge">Timestamped Notes</span>
                <span className="hero-badge">Session Telemetry</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right Studio Telemetry / Continue Studying Card */}
        <div className="hero-studio-dock">
          {resumeItem ? (
            <div className="continue-dock-card">
              <div className="continue-dock-head">
                <span className="continue-eyebrow">CONTINUE STUDYING</span>
                <span className="continue-course-tag">{getCourseLabel(resumeItem.playlist)}</span>
              </div>
              <p className="continue-playlist-name">{resumeItem.playlist.playlistTitle}</p>
              <h2 className="continue-lecture-title">
                {String(resumeItem.videoIndex + 1).padStart(2, "0")}. {resumeItem.video.title}
              </h2>
              <div className="continue-progress-meta">
                <span>
                  {formatWatchTime(resumeSeconds)}
                  {resumeDuration > 0 ? ` / ${formatWatchTime(resumeDuration)}` : ""}
                </span>
                <span>{resumePct}% watched</span>
              </div>
              <div className="progress-bar">
                <div className="progress-bar-fill" style={{ width: `${resumePct}%` }} />
              </div>
              <div className="continue-dock-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => onOpenLecture(resumeItem.playlist, resumeItem.videoIndex)}
                >
                  <Play size={14} fill="currentColor" /> Resume Lecture
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => onOpenStats(resumeItem.playlist.playlistId, resumeItem.videoIndex)}
                >
                  <BarChart3 size={14} /> Stats
                </button>
              </div>
            </div>
          ) : (
            <div className="continue-dock-card is-empty">
              <div className="continue-dock-head">
                <span className="continue-eyebrow">WORKSPACE READY</span>
                <span className="continue-course-tag">⌘K</span>
              </div>
              <h2 className="continue-lecture-title">Start your first distraction-free session</h2>
              <p className="continue-empty-copy">
                Paste any YouTube playlist link on the left, save it to your shelf, and your resume
                position plus study history will appear right here.
              </p>
              <div className="continue-empty-pills">
                <span>Playback Speed 1x–2x</span>
                <span>Focus Mode</span>
                <span>Cloud Sync</span>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Loaded playlist actions */}
      {currentPlaylist && (
        <div className="loaded-actions">
          <button
            type="button"
            onClick={clearLoadedLectures}
            className="btn btn-ghost"
          >
            <X size={16} /> Clear
          </button>
          <button
            type="button"
            onClick={savePlaylist}
            className="btn btn-secondary"
          >
            <Save size={16} /> Save {currentPlaylist.sourceType === "video" ? "video" : "playlist"}
          </button>
        </div>
      )}
      {status.message && <StatusMessage status={status} />}

      {/* Loaded lectures */}
      <LectureResults
        playlist={currentPlaylist}
        visible={lecturesVisible}
        onOpen={openLecture}
      />

      {/* Recently Added section */}
      {savedPlaylists.length > 0 && (
        <section className="recently-added">
          <div className="section-header-brutal">
            <div className="section-title-wrapper">
              <h2>Recently Added</h2>
            </div>
            <div className="section-divider-line"></div>
            <button className="view-all-btn" type="button" onClick={onViewAll}>
              View all →
            </button>
          </div>
          <div className="playlist-cards">
            {savedPlaylists.slice(0, 6).map((playlist, index) => {
              const progress = getPlaylistProgress(playlist);
              const isFav = favorites.includes(playlist.playlistId);
              return (
                <PlaylistCard
                  key={playlist.playlistId}
                  playlist={playlist}
                  progress={progress}
                  isFav={isFav}
                  onOpen={() => openSavedPlaylist(playlist)}
                  onDelete={() => deleteSavedPlaylist(playlist.playlistId)}
                  onToggleFav={() => handleToggleFavorite(playlist.playlistId)}
                  onOpenStats={() => onOpenStats(playlist.playlistId)}
                  index={index}
                />
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

/* ─── Playlist Card ─── */
function PlaylistCard({ playlist, progress, isFav, onOpen, onDelete, onToggleFav, onOpenStats, index }) {
  const [isActionMenuOpen, setIsActionMenuOpen] = useState(false);
  const courseLabel = getCourseLabel(playlist);
  const cardConfigs = [
    {
      name: "vermilion",
      accent: "#E04626",
      surface: "linear-gradient(135deg, #271E1B 0%, #3E241C 100%)",
      author: playlist.channelTitle || "YouTube Course",
      progressColor: "#E04626",
    },
    {
      name: "sage",
      accent: "#2C8A63",
      surface: "linear-gradient(135deg, #192420 0%, #20372E 100%)",
      author: playlist.channelTitle || "YouTube Course",
      progressColor: "#2C8A63",
    },
    {
      name: "amber",
      accent: "#D98A16",
      surface: "linear-gradient(135deg, #252018 0%, #3B2E1B 100%)",
      author: playlist.channelTitle || "YouTube Course",
      progressColor: "#D98A16",
    },
    {
      name: "graphite",
      accent: "#7B7468",
      surface: "linear-gradient(135deg, #1B1A18 0%, #2E2B26 100%)",
      author: playlist.channelTitle || "YouTube Course",
      progressColor: "#141311",
    },
  ];
  const config = cardConfigs[index % cardConfigs.length];
  const videoCount = playlist.sourceType === "video"
    ? "1 lecture"
    : `${playlist.videos?.length || 0} lectures`;

  return (
    <div className={`playlist-card card-theme-${config.name}`}>
      <div
        className="playlist-card-thumb"
        style={{ background: config.surface }}
        onClick={onOpen}
      >
        <div className="card-thumb-top">
          <span className="card-video-pill">{videoCount}</span>
          <div className="card-top-actions">
            <button
              type="button"
              className="card-more-btn"
              onClick={(e) => {
                e.stopPropagation();
                setIsActionMenuOpen((isOpen) => !isOpen);
              }}
              aria-label="Open playlist actions"
              aria-expanded={isActionMenuOpen}
              aria-haspopup="menu"
              title="Playlist actions"
            >
              <EllipsisVertical size={16} aria-hidden="true" />
            </button>
            {isActionMenuOpen && (
              <div
                className="card-action-menu"
                role="menu"
                aria-label={`Actions for ${playlist.playlistTitle}`}
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setIsActionMenuOpen(false);
                    onOpen();
                  }}
                >
                  Open playlist
                </button>
                {onOpenStats && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsActionMenuOpen(false);
                      onOpenStats();
                    }}
                  >
                    View stats
                  </button>
                )}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onToggleFav();
                    setIsActionMenuOpen(false);
                  }}
                >
                  {isFav ? "Remove from favorites" : "Add to favorites"}
                </button>
              </div>
            )}
            {onDelete && (
              <button
                type="button"
                className="card-delete-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete();
                }}
                title="Remove from library"
                aria-label={`Remove ${playlist.playlistTitle} from library`}
              >
                <Trash2 size={14} />
              </button>
            )}
          </div>
        </div>

        <div className="card-center-art">
          <span
            className={cx("card-course-label", courseLabel.length > 5 && "is-long")}
            style={{ borderColor: config.accent }}
          >
            {courseLabel}
          </span>
        </div>

        <div className="card-thumb-bar" style={{ background: config.accent }} />
      </div>

      <div className="playlist-card-body">
        <div className="playlist-card-click" onClick={onOpen}>
          <h3 className="playlist-card-title">{playlist.playlistTitle}</h3>
          <p className="playlist-card-author">{playlist.channelTitle || config.author}</p>
        </div>
        <div className="playlist-card-progress-row">
          <div className="progress-bar-track">
            <div
              className="progress-bar-fill"
              style={{
                width: `${progress.percent}%`,
                background: config.progressColor,
              }}
            />
          </div>
          <span className="progress-pct-text">{progress.percent}%</span>
        </div>
        <div className="playlist-card-footer">
          <button type="button" className="card-footer-btn is-primary" onClick={onOpen}>
            <Play size={12} fill="currentColor" /> {progress.done > 0 ? "Resume" : "Start"}
          </button>
          {onOpenStats && (
            <button type="button" className="card-footer-btn" onClick={onOpenStats}>
              <BarChart3 size={12} /> Stats
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/* ─── PLAYLISTS VIEW ─── */
function PlaylistsView({ playlists, onOpen, onDelete, onToggleFavorite, onOpenStats, favorites }) {
  return (
    <div className="view-container">
      <div className="view-header">
        <h1>My Playlists</h1>
        <p className="view-desc">{playlists.length} playlists in your library</p>
      </div>
      {playlists.length === 0 ? (
        <div className="empty-state">
          <ListVideo size={40} />
          <h3>No playlists yet</h3>
          <p>Go to Home and add a YouTube playlist to get started.</p>
        </div>
      ) : (
        <div className="playlist-cards">
          {playlists.map((playlist, index) => {
            const progress = getPlaylistProgress(playlist);
            return (
              <PlaylistCard
                key={playlist.playlistId}
                playlist={playlist}
                progress={progress}
                isFav={favorites.includes(playlist.playlistId)}
                onOpen={() => onOpen(playlist)}
                onDelete={() => onDelete(playlist.playlistId)}
                onToggleFav={() => onToggleFavorite(playlist.playlistId)}
                onOpenStats={() => onOpenStats(playlist.playlistId)}
                index={index}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ─── FAVORITES VIEW ─── */
function FavoritesView({ playlists, onOpen, onToggleFavorite, onOpenStats }) {
  return (
    <div className="view-container">
      <div className="view-header">
        <h1>Favorites</h1>
        <p className="view-desc">Your favorite playlists for quick access</p>
      </div>
      {playlists.length === 0 ? (
        <div className="empty-state">
          <Heart size={40} />
          <h3>No favorites yet</h3>
          <p>Heart a playlist to add it to your favorites.</p>
        </div>
      ) : (
        <div className="playlist-cards">
          {playlists.map((playlist, index) => {
            const progress = getPlaylistProgress(playlist);
            return (
              <PlaylistCard
                key={playlist.playlistId}
                playlist={playlist}
                progress={progress}
                isFav={true}
                onOpen={() => onOpen(playlist)}
                onDelete={null}
                onToggleFav={() => onToggleFavorite(playlist.playlistId)}
                onOpenStats={() => onOpenStats(playlist.playlistId)}
                index={index}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ─── NOTES VIEW ─── */
function NotesView({ playlists, onOpenLecture }) {
  const [selectedPlaylistId, setSelectedPlaylistId] = useState(null);
  const [sortOrder, setSortOrder] = useState("recent"); // "recent" | "older"
  const allNotes = getAllNotes();
  const noteTimestamps = getAllNoteTimestamps();
  const allProgress = getAllVideoProgress();

  const groupedPlaylists = useMemo(() => {
    const groups = [];
    playlists.forEach((pl) => {
      const playlistNotes = allNotes[pl.playlistId];
      if (!playlistNotes) return;

      const plMeta = noteTimestamps?.[pl.playlistId] || {};
      const entries = Object.entries(playlistNotes)
        .filter(([, text]) => Boolean(noteToPlainText(text).trim()))
        .map(([videoIdxStr, text]) => {
          const videoIdx = Number(videoIdxStr);
          const video = pl.videos?.[videoIdx];
          const updatedAt =
            Number(plMeta[videoIdxStr]) ||
            Number(allProgress?.[video?.videoId]?.lastWatchedAt) ||
            Number(pl.addedAt) ||
            0;
          return {
            videoIdx,
            videoTitle: video?.title || `Lecture ${videoIdx + 1}`,
            text,
            updatedAt,
            key: `${pl.playlistId}-${videoIdx}`,
          };
        })
        .sort((a, b) =>
          sortOrder === "recent"
            ? b.updatedAt - a.updatedAt || b.videoIdx - a.videoIdx
            : a.updatedAt - b.updatedAt || a.videoIdx - b.videoIdx,
        );

      if (entries.length > 0) {
        const latestUpdatedAt = Math.max(...entries.map((e) => e.updatedAt), 0);
        const earliestUpdatedAt = Math.min(...entries.map((e) => e.updatedAt));
        groups.push({
          playlist: pl,
          playlistId: pl.playlistId,
          playlistTitle: pl.playlistTitle,
          entries,
          latestUpdatedAt,
          earliestUpdatedAt,
        });
      }
    });

    groups.sort((a, b) =>
      sortOrder === "recent"
        ? b.latestUpdatedAt - a.latestUpdatedAt
        : a.earliestUpdatedAt - b.earliestUpdatedAt,
    );
    return groups;
  }, [playlists, allNotes, noteTimestamps, allProgress, sortOrder]);

  const totalNotesCount = groupedPlaylists.reduce(
    (sum, group) => sum + group.entries.length,
    0,
  );

  const selectedGroup = groupedPlaylists.find(
    (group) => group.playlistId === selectedPlaylistId,
  );

  const sortButton = (
    <button
      type="button"
      className="btn btn-secondary btn-compact notes-sort-btn"
      onClick={() => setSortOrder((prev) => (prev === "recent" ? "older" : "recent"))}
      title={`Sorted by ${sortOrder === "recent" ? "most recent" : "oldest"} first — click to switch`}
    >
      <ArrowUpDown size={14} />
      <span>{sortOrder === "recent" ? "Recent" : "Older"}</span>
    </button>
  );

  return (
    <div className="view-container">
      {selectedGroup ? (
        <>
          <div className="notes-drill-header">
            <button
              type="button"
              className="back-link"
              onClick={() => setSelectedPlaylistId(null)}
            >
              <ArrowLeft size={15} /> All Playlists
            </button>
            <div className="notes-header-row">
              <div className="notes-drill-title">
                <h1>{selectedGroup.playlistTitle}</h1>
                <p className="view-desc">
                  {selectedGroup.entries.length}{" "}
                  {selectedGroup.entries.length === 1 ? "lecture note" : "lecture notes"}
                </p>
              </div>
              {sortButton}
            </div>
          </div>

          <div className="notes-list">
            {selectedGroup.entries.map((entry) => (
              <div key={entry.key} className="note-card note-card-lecture-row">
                <div className="note-lecture-row-head">
                  <div className="note-lecture-title-group">
                    <span className="note-lecture-num">
                      {String(entry.videoIdx + 1).padStart(2, "0")}
                    </span>
                    <span className="note-card-video">{entry.videoTitle}</span>
                  </div>
                  {onOpenLecture && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-compact"
                      onClick={() => onOpenLecture(selectedGroup.playlist, entry.videoIdx)}
                      title="Open this lecture in player"
                    >
                      <Play size={12} /> Watch
                    </button>
                  )}
                </div>
                <div
                  className="note-card-text note-card-rich"
                  dangerouslySetInnerHTML={{ __html: sanitizeNoteHtml(entry.text) }}
                />
              </div>
            ))}
          </div>
        </>
      ) : (
        <>
          <div className="view-header notes-header-row">
            <div>
              <h1>Notes</h1>
              <p className="view-desc">
                {groupedPlaylists.length > 0
                  ? `${groupedPlaylists.length} ${groupedPlaylists.length === 1 ? "playlist" : "playlists"} · ${totalNotesCount} ${totalNotesCount === 1 ? "note" : "notes"}`
                  : "Your lecture notes organized by playlist"}
              </p>
            </div>
            {groupedPlaylists.length > 0 && sortButton}
          </div>
          {groupedPlaylists.length === 0 ? (
            <div className="empty-state">
              <NotebookPen size={40} />
              <h3>No notes yet</h3>
              <p>Take notes while watching lectures in the player.</p>
            </div>
          ) : (
            <div className="notes-list">
              {groupedPlaylists.map((group) => (
                <button
                  key={group.playlistId}
                  type="button"
                  className="notes-playlist-row"
                  onClick={() => setSelectedPlaylistId(group.playlistId)}
                >
                  <span className="notes-playlist-name">{group.playlistTitle}</span>
                  <span className="notes-playlist-meta">
                    <span>
                      {group.entries.length}{" "}
                      {group.entries.length === 1 ? "note" : "notes"}
                    </span>
                    <ArrowRight size={16} />
                  </span>
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

/* ─── PROGRESS VIEW ─── */
function ProgressView({ playlists, totalProgress, completedCount, onOpenStats }) {
  const completedData = getCompletedDataSafe();
  const totalVideos = playlists.reduce((sum, pl) => sum + pl.videos.length, 0);
  const totalDone = playlists.reduce(
    (sum, pl) => sum + (completedData[pl.playlistId] || []).length,
    0,
  );

  if (totalDone === 0) {
    return (
      <div className="view-container">
        <div className="view-header">
          <h1>Progress</h1>
          <p className="view-desc">Track your learning journey</p>
        </div>
        <div className="empty-state no-progress-state">
          <BarChart3 size={40} />
          <h3>No progress yet</h3>
          <p>
            {playlists.length
              ? "Complete a video to start building your learning history."
              : "Save a playlist or a video, then start learning to see progress here."}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="view-container">
      <div className="view-header">
        <h1>Progress</h1>
        <p className="view-desc">Track your learning journey</p>
      </div>
      <div className="progress-overview">
        <div className="progress-stat-card card-accent-green">
          <CircularProgress percent={totalProgress} size={100} color="var(--accent-sage)" />
          <div>
            <h3>Overall Progress</h3>
            <p>{totalDone} of {totalVideos} videos completed</p>
          </div>
        </div>
        <div className="progress-stat-card stat-mini card-accent-vermilion">
          <div className="stat-number color-vermilion">{playlists.length}</div>
          <p>Total Playlists</p>
        </div>
        <div className="progress-stat-card stat-mini card-accent-green">
          <div className="stat-number color-green">{completedCount}</div>
          <p>Completed</p>
        </div>
        <div className="progress-stat-card stat-mini card-accent-amber">
          <div className="stat-number color-amber">{countAllNotes()}</div>
          <p>Notes Taken</p>
        </div>
      </div>
      {playlists.length > 0 && (
        <div className="progress-breakdown">
          <h2>Per Playlist</h2>
          {playlists.map((pl, idx) => {
            const prog = getPlaylistProgress(pl);
            const fillColors = ["var(--accent-primary)", "var(--accent-sage)", "var(--accent-amber)", "var(--ink-primary)"];
            return (
              <div key={pl.playlistId} className="progress-row">
                <span className="progress-row-title">{pl.playlistTitle}</span>
                <div className="progress-bar" style={{ flex: 1 }}>
                  <div
                    className="progress-bar-fill"
                    style={{
                      width: `${prog.percent}%`,
                      background: fillColors[idx % fillColors.length],
                    }}
                  />
                </div>
                <span className="progress-row-pct">{prog.percent}%</span>
                {onOpenStats && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-compact"
                    onClick={() => onOpenStats(pl.playlistId)}
                  >
                    Stats
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ─── LEARNING LADDER VIEW ─── */
function LearningLadderView({ playlists, ladderIds, onChange }) {
  const [draggedPlaylistId, setDraggedPlaylistId] = useState(null);
  const playlistsById = useMemo(
    () => new Map(playlists.map((playlist) => [playlist.playlistId, playlist])),
    [playlists],
  );
  const plannedIds = ladderIds.filter((playlistId) => playlistsById.has(playlistId));
  const plannedIdSet = new Set(plannedIds);

  function getDraggedId(event) {
    return event.dataTransfer.getData("text/plain") || draggedPlaylistId;
  }

  function startDrag(event, playlistId) {
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", playlistId);
    setDraggedPlaylistId(playlistId);
  }

  function placeAt(event, position) {
    event.preventDefault();
    const playlistId = getDraggedId(event);
    if (!playlistId || !playlistsById.has(playlistId)) return;
    const withoutPlaylist = plannedIds.filter((id) => id !== playlistId);
    const next = [...withoutPlaylist];
    next.splice(Math.min(position, next.length), 0, playlistId);
    onChange(next);
    setDraggedPlaylistId(null);
  }

  function removeFromLadder(playlistId) {
    onChange(plannedIds.filter((id) => id !== playlistId));
  }

  return (
    <div className="view-container learning-ladder-view">
      <div className="view-header learning-ladder-header">
        <div>
          <p className="section-eyebrow">YOUR STUDY PATH</p>
          <h1>Learning Ladder</h1>
          <p className="view-desc">Drag saved playlists onto the ladder in the order you want to learn them.</p>
        </div>
        <span className="ladder-count">{plannedIds.length} planned</span>
      </div>

      {playlists.length === 0 ? (
        <div className="empty-state">
          <ListVideo size={40} />
          <h3>No saved playlists yet</h3>
          <p>Save a playlist from Home, then come back to build your learning order.</p>
        </div>
      ) : (
        <div className="learning-ladder-layout">
          <aside
            className="ladder-library"
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              const playlistId = getDraggedId(event);
              if (playlistId) removeFromLadder(playlistId);
              setDraggedPlaylistId(null);
            }}
          >
            <div className="ladder-library-head">
              <h2>Saved playlists</h2>
              <span>{playlists.length}</span>
            </div>
            <p>Drag a playlist onto a rung. Drop it back here to remove it from your plan.</p>
            <div className="ladder-library-list">
              {playlists.map((playlist) => (
                <button
                  key={playlist.playlistId}
                  type="button"
                  draggable
                  className={cx("ladder-library-item", plannedIdSet.has(playlist.playlistId) && "is-planned")}
                  onDragStart={(event) => startDrag(event, playlist.playlistId)}
                  onDragEnd={() => setDraggedPlaylistId(null)}
                  title="Drag to the learning ladder"
                >
                  <span className="ladder-grip" aria-hidden="true">⠿</span>
                  <span className="ladder-library-item-copy">
                    <strong>{playlist.playlistTitle}</strong>
                    <small>{playlist.videos.length} videos{plannedIdSet.has(playlist.playlistId) ? " · on ladder" : ""}</small>
                  </span>
                </button>
              ))}
            </div>
          </aside>

          <section className="learning-ladder" aria-label="Your learning order">
            <div className="ladder-intro">
              <span>START HERE</span>
              <p>Build one clear path, one playlist at a time.</p>
            </div>
            <div className="ladder-steps">
              <button
                type="button"
                className={cx("ladder-drop-zone", plannedIds.length === 0 && "is-first")}
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => placeAt(event, 0)}
              >
                {plannedIds.length === 0 ? "Drop your first playlist here" : "Drop here to make this step 1"}
              </button>

              {plannedIds.map((playlistId, index) => {
                const playlist = playlistsById.get(playlistId);
                return (
                  <React.Fragment key={playlistId}>
                    <article
                      className="ladder-step"
                      draggable
                      onDragStart={(event) => startDrag(event, playlistId)}
                      onDragEnd={() => setDraggedPlaylistId(null)}
                      onDragOver={(event) => event.preventDefault()}
                      onDrop={(event) => placeAt(event, index)}
                    >
                      <span className="ladder-step-number">{String(index + 1).padStart(2, "0")}</span>
                      <div className="ladder-step-copy">
                        <span>STEP {index + 1}</span>
                        <h2>{playlist.playlistTitle}</h2>
                        <p>{playlist.channelTitle || "YouTube Creator"} · {playlist.videos.length} videos</p>
                      </div>
                      <button
                        type="button"
                        className="ladder-remove-btn"
                        onClick={() => removeFromLadder(playlistId)}
                        aria-label={`Remove ${playlist.playlistTitle} from learning ladder`}
                        title="Remove from ladder"
                      >
                        ×
                      </button>
                    </article>
                    <button
                      type="button"
                      className="ladder-drop-zone ladder-next-zone"
                      onDragOver={(event) => event.preventDefault()}
                      onDrop={(event) => placeAt(event, index + 1)}
                    >
                      Drop next playlist here
                    </button>
                  </React.Fragment>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

/* ─── SETTINGS VIEW ─── */
function SettingsView({ user, theme, onToggleTheme, onLogout, dailyGoalMinutes, onChangeDailyGoal }) {
  const goalOptions = [20, 30, 45, 60, 90, 120];
  return (
    <div className="view-container">
      <div className="view-header">
        <h1>Settings</h1>
        <p className="view-desc">Manage your studio preferences, study goal, and account</p>
      </div>
      <div className="settings-grid">
        <div className="settings-card">
          <h3>Account</h3>
          <div className="settings-row">
            <span>Email</span>
            <span className="settings-value">{user.email}</span>
          </div>
        </div>
        <div className="settings-card">
          <h3>Daily Study Goal</h3>
          <div className="settings-row settings-row-stack">
            <span>Target focus time per day</span>
            <div className="goal-pills-row">
              {goalOptions.map((mins) => (
                <button
                  key={mins}
                  type="button"
                  className={cx("goal-pill-btn", dailyGoalMinutes === mins && "is-active")}
                  onClick={() => onChangeDailyGoal(mins)}
                >
                  {mins}m
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="settings-card">
          <h3>Appearance</h3>
          <div className="settings-row">
            <span>Theme</span>
            <button className="btn btn-secondary" onClick={onToggleTheme}>
              {theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
              {theme === "dark" ? "Warm Paper Light" : "Obsidian Dark"}
            </button>
          </div>
        </div>
        <div className="settings-card">
          <h3>Session</h3>
          <div className="settings-row">
            <span>Sign out from this device</span>
            <button className="btn btn-danger" onClick={onLogout}>
              <LogOut size={15} /> Sign out
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ─── Shared: ThemeToggle ─── */
function ThemeToggle({ theme, onToggle }) {
  const isDark = theme === "dark";
  return (
    <button
      type="button"
      className={cx("theme-toggle", isDark ? "is-dark" : "is-light")}
      onClick={onToggle}
      aria-label={`Switch to ${isDark ? "light" : "dark"} mode`}
      title={`Switch to ${isDark ? "light" : "dark"} mode`}
    >
      {isDark ? <Sun size={17} className="icon-sun" /> : <Moon size={17} className="icon-moon" />}
    </button>
  );
}

/* ─── Shared: CircularProgress ─── */
function CircularProgress({ percent = 0, size = 80, color = "var(--accent-primary)" }) {
  const strokeWidth = 7;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (percent / 100) * circumference;
  return (
    <div className="circular-progress" style={{ width: size, height: size }}>
      <svg width={size} height={size}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--track-bg)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: "stroke-dashoffset 0.6s ease" }}
        />
      </svg>
      <span className="circular-progress-text">{percent}%</span>
    </div>
  );
}

/* ─── Shared: StatusMessage ─── */
function StatusMessage({ status }) {
  return (
    <p className={cx("status-message", `status-${status.tone}`)} role="status">
      {status.message}
    </p>
  );
}

/* ─── Shared: LectureResults ─── */
function LectureResults({ playlist, visible, onOpen }) {
  if (!playlist || !visible) return null;
  return (
    <section className="lecture-results" aria-labelledby="lectures-heading">
      <div className="section-header">
        <div>
          <p className="section-eyebrow">PLAYLIST</p>
          <h2 id="lectures-heading">{playlist.playlistTitle}</h2>
        </div>
        <span className="lecture-count">{playlist.videos.length} lectures</span>
      </div>
      <div className="lecture-list">
        {playlist.videos.map((video, index) => (
          <button
            key={`${video.videoId}-${index}`}
            type="button"
            onClick={() => onOpen(index)}
            className="lecture-row"
          >
            <span className="lecture-number">
              {String(index + 1).padStart(2, "0")}
            </span>
            <span className="lecture-title">{video.title}</span>
            <span className="play-circle">
              <Play size={14} fill="currentColor" />
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

/* ═══════════════════════════════════════════════
   PLAYER PAGE
   ═══════════════════════════════════════════════ */
function PlayerPage({ theme, onToggleTheme }) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedPlaylistId = searchParams.get("playlist");
  const playlistData = useMemo(() => {
    if (requestedPlaylistId) {
      const fromSaved = getSavedPlaylists().find((p) => p.playlistId === requestedPlaylistId);
      if (fromSaved) return fromSaved;
      const current = getCurrentPlaylist();
      if (current?.playlistId === requestedPlaylistId) return current;
    }
    return getCurrentPlaylist();
  }, [requestedPlaylistId]);
  const videos = playlistData?.videos || [];
  const playlistId = playlistData?.playlistId;
  const playerHandleRef = useRef(null);
  const [currentIndex, setCurrentIndex] = useState(() => {
    const rawIndex = Number.parseInt(searchParams.get("index") || "0", 10);
    return Number.isInteger(rawIndex) && rawIndex >= 0 ? rawIndex : 0;
  });
  const [completedData, setCompletedData] = useState(() =>
    getCompletedDataSafe(),
  );
  const [doubtText, setDoubtText] = useState("");
  const [doubtResponse, setDoubtResponse] = useState({
    tone: "muted",
    message: "",
  });
  const [noteText, setNoteText] = useState("");
  const [videoWatchProgress, setVideoWatchProgress] = useState({
    watchedSeconds: 0,
    duration: 0,
  });
  const [videoDurations, setVideoDurations] = useState({});
  const [playbackRate, setPlaybackRate] = useState(1);
  const [activePanel, setActivePanel] = useState(null); // null | "lectures" | "notes" | "bookmarks" | "questions"
  const [drawerWidth, setDrawerWidth] = useState(() => {
    const saved = Number(window.localStorage.getItem("studyshelf-drawer-width"));
    return Number.isFinite(saved) && saved >= 280 && saved <= 640 ? saved : 370;
  });
  const [playerScale, setPlayerScale] = useState(() => {
    const saved = Number(window.localStorage.getItem("studyshelf-player-scale"));
    return Number.isFinite(saved) && saved >= 50 && saved <= 100 ? saved : 100;
  });
  const [isResizingDrawer, setIsResizingDrawer] = useState(false);
  const [dimMode, setDimMode] = useState("off"); // "off" | "focus" (minimize chrome, lecture+notes side by side) | "zen" (minimize all + center lecture only)
  const isDimmed = dimMode !== "off";
  const isFocusSplit = dimMode === "focus";
  const isZen = dimMode === "zen";
  const [autoAdvance, setAutoAdvance] = useState(true);
  const [bookmarks, setBookmarks] = useState([]);
  const [bookmarkLabel, setBookmarkLabel] = useState("");
  const [pomoMinutes, setPomoMinutes] = useState(25);
  const [pomoSecondsLeft, setPomoSecondsLeft] = useState(25 * 60);
  const [pomoRunning, setPomoRunning] = useState(false);
  const activeVideoId = videos[currentIndex]?.videoId;
  const noteTimestamps = useMemo(() => parseNoteTimestamps(noteText), [noteText]);
  const initialStartSeconds = useMemo(() => {
    if (!activeVideoId) return 0;
    const isDone = (completedData[playlistId] || []).includes(currentIndex);
    if (isDone) return 0;
    const saved = getVideoProgress(activeVideoId);
    const pos = Math.floor(saved.lastPosition || saved.watchedSeconds || 0);
    if (saved.duration > 0 && pos >= saved.duration - 2) return 0;
    return pos;
  }, [activeVideoId]);

  function toggleFocusDim() {
    setDimMode((prev) => {
      const next = prev === "focus" ? "off" : "focus";
      if (next === "focus") {
        setActivePanel((panel) => panel || "notes");
      }
      return next;
    });
  }

  function toggleZenDim() {
    setDimMode((prev) => (prev === "zen" ? "off" : "zen"));
  }

  function handleTogglePanel(panelId) {
    setActivePanel((prev) => (prev === panelId ? null : panelId));
  }

  function updatePlayerScale(nextScale) {
    const clamped = Math.max(50, Math.min(100, Math.round(Number(nextScale))));
    setPlayerScale(clamped);
    window.localStorage.setItem("studyshelf-player-scale", String(clamped));
  }

  function startDrawerResize(e) {
    e.preventDefault();
    setIsResizingDrawer(true);
    const startX = e.clientX;
    const startWidth = drawerWidth;
    const railWidth = window.innerWidth <= 900 ? 0 : 60;
    const maxAllowed = Math.min(640, Math.max(300, window.innerWidth - railWidth - 360));

    const onMove = (moveEvt) => {
      const delta = moveEvt.clientX - startX;
      const next = Math.max(280, Math.min(maxAllowed, startWidth + delta));
      setDrawerWidth(next);
      window.localStorage.setItem("studyshelf-drawer-width", String(Math.round(next)));
    };
    const onUp = () => {
      setIsResizingDrawer(false);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  useEffect(() => {
    const isEditableTarget = (el) => {
      if (!el || typeof el !== "object") return false;
      const tag = el.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
      if (el.isContentEditable) return true;
      return Boolean(
        el.closest?.('[contenteditable="true"], [contenteditable=""], [contenteditable="plaintext-only"]')
      );
    };

    function handlePlayerKey(e) {
      if (e.key === "Escape" && dimMode !== "off") {
        setDimMode("off");
        return;
      }
      if (isEditableTarget(e.target) || isEditableTarget(document.activeElement)) {
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key.toLowerCase() === "f") {
        e.preventDefault();
        toggleFocusDim();
      } else if (e.key.toLowerCase() === "z") {
        e.preventDefault();
        toggleZenDim();
      }
    }
    window.addEventListener("keydown", handlePlayerKey);
    return () => window.removeEventListener("keydown", handlePlayerKey);
  }, [dimMode]);

  useEffect(() => {
    if (videos.length === 0) return;
    const videoIds = videos.map((v) => v.videoId);
    fetchVideoDurations(videoIds).then((durations) => {
      // Merge with any existing progress durations from localStorage
      const merged = { ...durations };
      for (const v of videos) {
        if (!merged[v.videoId]) {
          const progress = getVideoProgress(v.videoId);
          if (progress.duration > 0) merged[v.videoId] = progress.duration;
        }
      }
      setVideoDurations(merged);
    });
  }, [videos.length]);

  useEffect(() => {
    if (videos.length > 0 && currentIndex >= videos.length) selectVideo(0);
  }, [currentIndex, videos.length]);

  useEffect(() => {
    if (playlistId) {
      const notes = getNotesForPlaylist(playlistId);
      setNoteText(notes[currentIndex] || "");
    }
  }, [currentIndex, playlistId]);

  useEffect(() => {
    const progress = getVideoProgress(activeVideoId);
    setVideoWatchProgress(progress);
    setBookmarks(progress.bookmarks || []);
  }, [activeVideoId]);

  useEffect(() => {
    if (!pomoRunning) return;
    const id = window.setInterval(() => {
      setPomoSecondsLeft((prev) => {
        if (prev <= 1) {
          setPomoRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [pomoRunning]);

  if (!playlistData)
    return (
      <EmptyPlayerState
        onBack={() => navigate("/")}
        theme={theme}
        onToggleTheme={onToggleTheme}
      />
    );

  const completed = completedData[playlistId] || [];
  const currentVideo = videos[currentIndex] || videos[0];
  const isCurrentComplete = completed.includes(currentIndex);
  const progressPercent =
    videos.length === 0
      ? 0
      : Math.round((completed.length / videos.length) * 100);
  const hasPlaylistQueue = videos.length > 1;
  const watchedPercent = isCurrentComplete
    ? 100
    : videoWatchProgress.duration > 0
      ? Math.min(100, Math.round((videoWatchProgress.watchedSeconds / videoWatchProgress.duration) * 100))
      : 0;

  function selectVideo(index) {
    setCurrentIndex(index);
    setSearchParams(
      playlistId ? { playlist: playlistId, index: String(index) } : { index: String(index) },
    );
  }

  function toggleComplete() {
    const isBecomingComplete = !isCurrentComplete;
    const nextCompleted = isCurrentComplete
      ? completed.filter((index) => index !== currentIndex)
      : [...completed, currentIndex];
    setCompletedData(setCompletedForPlaylist(playlistId, nextCompleted));
    const progress = setVideoProgress(
      activeVideoId,
      isBecomingComplete ? videoWatchProgress.duration : 0,
      videoWatchProgress.duration,
      {
        replace: true,
        markComplete: isBecomingComplete,
        markIncomplete: !isBecomingComplete,
        flush: true,
      },
    );
    setVideoWatchProgress(progress);
  }

  function handleDoubtSubmit() {
    const question = doubtText.trim();
    if (!question) {
      setDoubtResponse({ tone: "error", message: "Type a question first." });
      return;
    }
    setDoubtResponse({
      tone: "success",
      message: `Your question has been noted: "${question}"`,
    });
    setDoubtText("");
  }

  function handleNoteSave(nextHtml) {
    setNoteForVideo(playlistId, currentIndex, typeof nextHtml === "string" ? nextHtml : noteText);
  }

  function getLiveLectureSeconds() {
    const liveSeconds = Number(playerHandleRef.current?.getCurrentTime?.());
    return Number.isFinite(liveSeconds) && liveSeconds >= 0
      ? liveSeconds
      : videoWatchProgress.lastPosition || videoWatchProgress.watchedSeconds || 0;
  }

  function seekPlayerTo(seconds) {
    try {
      playerHandleRef.current?.seekTo?.(seconds, true);
      playerHandleRef.current?.playVideo?.();
    } catch {
      // Ignore if iframe isn't ready yet
    }
  }

  function handleAddBookmark(timeSeconds, customLabel) {
    if (!activeVideoId) return;
    const label = (customLabel ?? bookmarkLabel).trim() || `Pin @ ${formatClockSeconds(timeSeconds)}`;
    const next = addVideoBookmark(activeVideoId, { time: timeSeconds, label });
    setBookmarks(next);
    if (!customLabel) setBookmarkLabel("");
  }

  function handleRemoveBookmark(bookmarkId) {
    if (!activeVideoId) return;
    setBookmarks(removeVideoBookmark(activeVideoId, bookmarkId));
  }

  function togglePomodoro() {
    if (pomoSecondsLeft === 0) {
      setPomoSecondsLeft(pomoMinutes * 60);
      setPomoRunning(true);
      return;
    }
    setPomoRunning((r) => !r);
  }

  function cyclePomodoroLength() {
    const nextMins = pomoMinutes === 25 ? 50 : 25;
    setPomoRunning(false);
    setPomoMinutes(nextMins);
    setPomoSecondsLeft(nextMins * 60);
  }

  function handlePlaybackEnded() {
    if (!isCurrentComplete) {
      const nextCompleted = [...completed, currentIndex];
      setCompletedData(setCompletedForPlaylist(playlistId, nextCompleted));
      setVideoProgress(
        activeVideoId,
        videoWatchProgress.duration,
        videoWatchProgress.duration,
        { replace: true, markComplete: true, flush: true },
      );
    }
    if (autoAdvance && currentIndex + 1 < videos.length) {
      selectVideo(currentIndex + 1);
    }
  }

  function handleVideoProgress(currentTime, duration, meta = {}) {
    if (meta.event === "ready") {
      const progress = setVideoProgress(
        activeVideoId,
        isCurrentComplete ? duration : Math.max(getVideoProgress(activeVideoId).watchedSeconds, currentTime),
        duration,
        { replace: isCurrentComplete },
      );
      setVideoWatchProgress(progress);
      return;
    }
    const progress = recordStudySessionTick(activeVideoId, {
      playlistId,
      currentTime,
      duration,
      deltaSeconds: meta.deltaSeconds || 0,
      isComplete: isCurrentComplete,
      flush: Boolean(meta.flush),
    });
    setVideoWatchProgress(progress);
  }

  function closePlayer() {
    window.close();
    window.setTimeout(() => navigate("/"), 150);
  }

  return (
    <div
      className={cx(
        "player-shell",
        activePanel && !isZen && "has-side-drawer",
        isDimmed && "is-dimmed",
        isFocusSplit && "is-focus-split",
        isZen && "is-zen",
        isResizingDrawer && "is-resizing",
      )}
    >
      {isDimmed && (
        <button
          type="button"
          className="cinema-dim-backdrop"
          onClick={() => setDimMode("off")}
          aria-label="Restore workspace lights"
        />
      )}

      {(isZen || isFocusSplit) && (
        <button
          type="button"
          className="zen-exit-pill"
          onClick={() => setDimMode("off")}
          title={isZen ? "Exit Zen Mode (Esc or Z)" : "Exit Focus Mode (Esc or F)"}
          aria-label={isZen ? "Exit Zen Mode" : "Exit Focus Mode"}
        >
          <Minimize2 size={14} />
          {isZen ? "Exit Zen" : "Exit Focus"}
        </button>
      )}

      {/* Persistent Compact Icon-Only Side Panel Rail on Left */}
      <nav className="player-side-rail" aria-label="Study workspace side panel">
        <button
          type="button"
          className={cx("side-rail-btn", activePanel === "lectures" && "is-active")}
          onClick={() => handleTogglePanel("lectures")}
          title={`Lectures (${videos.length})`}
          aria-label={`Lectures (${videos.length})`}
          aria-expanded={activePanel === "lectures"}
        >
          <ListVideo size={20} />
        </button>
        <button
          type="button"
          className={cx("side-rail-btn", activePanel === "notes" && "is-active")}
          onClick={() => handleTogglePanel("notes")}
          title="Lecture Notes"
          aria-label="Lecture Notes"
          aria-expanded={activePanel === "notes"}
        >
          <NotebookPen size={20} />
        </button>
        <button
          type="button"
          className={cx("side-rail-btn", activePanel === "bookmarks" && "is-active")}
          onClick={() => handleTogglePanel("bookmarks")}
          title={`Pinned Moments (${bookmarks.length})`}
          aria-label={`Pinned Moments (${bookmarks.length})`}
          aria-expanded={activePanel === "bookmarks"}
        >
          <Bookmark size={20} />
        </button>
        <button
          type="button"
          className={cx("side-rail-btn", activePanel === "questions" && "is-active")}
          onClick={() => handleTogglePanel("questions")}
          title="Ask / Track a Question"
          aria-label="Ask / Track a Question"
          aria-expanded={activePanel === "questions"}
        >
          <CircleHelp size={20} />
        </button>
      </nav>

      {/* Collapsible Side Panel Drawer (Lectures | Notes | Pinned Moments | Questions) */}
      {activePanel && (
        <aside
          className={cx(
            "player-side-drawer",
            activePanel === "lectures" ? "is-lectures" : "is-notes",
            isFocusSplit && "is-spotlight",
          )}
          style={{ width: `${drawerWidth}px` }}
        >
          <div className="side-drawer-head">
            <div>
              <p className="section-eyebrow">
                {activePanel === "lectures"
                  ? "COURSE QUEUE"
                  : activePanel === "notes"
                    ? "LECTURE NOTES"
                    : activePanel === "bookmarks"
                      ? "TIMELINE BOOKMARKS"
                      : "DOUBT TRACKER"}
              </p>
              <h3>
                {activePanel === "lectures"
                  ? playlistData.playlistTitle
                  : activePanel === "notes"
                    ? `Lecture ${String(currentIndex + 1).padStart(2, "0")} Notes`
                    : activePanel === "bookmarks"
                      ? `Pinned Moments (${bookmarks.length})`
                      : "Ask / Track a Question"}
              </h3>
            </div>
            <button
              type="button"
              className="icon-button"
              onClick={() => {
                setActivePanel(null);
                if (isFocusSplit) setDimMode("off");
              }}
              aria-label="Collapse side panel"
              title="Close panel"
            >
              <X size={16} />
            </button>
          </div>

          {activePanel === "lectures" && (
            <>
              <div className="player-progress">
                <div className="progress-copy">
                  <span>Course progress</span>
                  <strong>{progressPercent}%</strong>
                </div>
                <div className="progress-bar">
                  <div
                    className="progress-bar-fill"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              </div>
              <div className="player-list">
                {videos.map((video, index) => {
                  const isActive = index === currentIndex;
                  const isDone = completed.includes(index);
                  return (
                    <button
                      key={`${video.videoId}-${index}`}
                      type="button"
                      onClick={() => selectVideo(index)}
                      className={cx("player-lecture", isActive && "is-active")}
                    >
                      <span className="player-lecture-number">
                        {isDone ? (
                          <Check size={14} />
                        ) : (
                          String(index + 1).padStart(2, "0")
                        )}
                      </span>
                      <span className="player-lecture-title">{video.title}</span>
                      {videoDurations[video.videoId] ? (
                        <span className="player-lecture-duration">
                          {formatDuration(videoDurations[video.videoId])}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {activePanel === "notes" && (
            <div className="side-drawer-notes-body">
              {/* Rich Notes Editor */}
              <section className="note-area drawer-section">
                <RichNotesEditor
                  value={noteText}
                  resetKey={`${playlistId}-${currentIndex}`}
                  onChange={setNoteText}
                  onSave={handleNoteSave}
                  onGetCurrentTime={getLiveLectureSeconds}
                  onSeekTimestamp={seekPlayerTo}
                  exportFilename={`lecture-${String(currentIndex + 1).padStart(2, "0")}-notes.md`}
                  compact
                />
              </section>
            </div>
          )}

          {activePanel === "bookmarks" && (
            <div className="side-drawer-notes-body">
              {/* Pinned Lecture Bookmarks */}
              <section className="bookmarks-strip-card drawer-section">
                <div className="bookmarks-strip-head">
                  <div className="note-area-header">
                    <Bookmark size={15} />
                    <strong>Pinned Moments ({bookmarks.length})</strong>
                  </div>
                </div>
                <form
                  className="bookmark-add-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const cur = Number(playerHandleRef.current?.getCurrentTime?.()) || videoWatchProgress.lastPosition || 0;
                    handleAddBookmark(cur, bookmarkLabel);
                  }}
                >
                  <input
                    type="text"
                    value={bookmarkLabel}
                    onChange={(e) => setBookmarkLabel(e.target.value)}
                    placeholder="Label this timestamp..."
                    aria-label="Bookmark label"
                  />
                  <button type="submit" className="btn btn-secondary btn-compact">
                    <Plus size={12} /> Pin
                  </button>
                </form>
                {bookmarks.length > 0 ? (
                  <div className="bookmarks-chip-list">
                    {bookmarks.map((bm) => (
                      <div key={bm.id} className="bookmark-chip">
                        <button
                          type="button"
                          className="bookmark-chip-jump"
                          onClick={() => seekPlayerTo(bm.time)}
                        >
                          <span>{formatClockSeconds(bm.time)}</span>
                          <strong>{bm.label}</strong>
                        </button>
                        <button
                          type="button"
                          className="bookmark-chip-del"
                          onClick={() => handleRemoveBookmark(bm.id)}
                          aria-label={`Remove bookmark ${bm.label}`}
                        >
                          <X size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="bookmarks-empty-hint">
                    Press <kbd>P</kbd> while watching to pin moments onto the timeline.
                  </p>
                )}
              </section>
            </div>
          )}

          {activePanel === "questions" && (
            <div className="side-drawer-notes-body">
              {/* Ask / Track a Question */}
              <section className="doubt-area drawer-section">
                <div className="doubt-panel-intro">
                  <CircleHelp size={16} />
                  <div>
                    <strong>Ask / Track a Question</strong>
                    <small>Keep a doubt to revisit later</small>
                  </div>
                </div>
                <div className="doubt-form">
                  <label htmlFor="doubt">Your question</label>
                  <textarea
                    id="doubt"
                    value={doubtText}
                    onChange={(event) => setDoubtText(event.target.value)}
                    placeholder="What would you like to revisit?"
                  />
                  <button
                    type="button"
                    onClick={handleDoubtSubmit}
                    className="btn btn-primary"
                  >
                    <Send size={14} /> Save question
                  </button>
                  {doubtResponse.message && <StatusMessage status={doubtResponse} />}
                </div>
              </section>
            </div>
          )}
        </aside>
      )}

      {/* Draggable Split Resizer between Side Drawer and Video Stage */}
      {activePanel && (
        <div
          className={cx("player-split-resizer", isFocusSplit && "is-spotlight")}
          onPointerDown={startDrawerResize}
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize side panel and video player"
          title="Drag to resize side panel & video player"
        >
          <GripVertical size={14} />
        </div>
      )}

      <main className="player-main">
        <header className="player-topbar">
          <div className="player-topbar-left">
            <button
              type="button"
              className="player-icon-btn"
              onClick={closePlayer}
              data-tooltip="Back to Library"
              data-tooltip-align="start"
              aria-label="Back to Library"
            >
              <ArrowLeft size={16} />
            </button>
            {hasPlaylistQueue && (
              <div className="player-nav-group">
                <button
                  type="button"
                  className="player-icon-btn"
                  onClick={() => selectVideo(Math.max(0, currentIndex - 1))}
                  disabled={currentIndex === 0}
                  data-tooltip="Previous lecture"
                  data-tooltip-align="start"
                  aria-label="Previous lecture"
                >
                  <SkipBack size={15} />
                </button>
                <button
                  type="button"
                  className="player-icon-btn"
                  onClick={() => selectVideo(Math.min(videos.length - 1, currentIndex + 1))}
                  disabled={currentIndex >= videos.length - 1}
                  data-tooltip="Next lecture"
                  aria-label="Next lecture"
                >
                  <SkipForward size={15} />
                </button>
              </div>
            )}
          </div>

          <div className="player-actions">
            {/* Player Size / Resize Control */}
            <div
              className="player-resize-control"
              data-tooltip={`Player size: ${playerScale}%`}
            >
              <input
                type="range"
                min="50"
                max="100"
                step="5"
                value={playerScale}
                onChange={(e) => updatePlayerScale(e.target.value)}
                aria-label="Video player size percentage"
                className="player-size-slider"
              />
              <span className="resize-pct">{playerScale}%</span>
            </div>

            {/* Pomodoro Focus Timer */}
            <div className="player-pomo-pill">
              <button
                type="button"
                className={cx("pomo-toggle-btn", pomoRunning && "is-running")}
                onClick={togglePomodoro}
                data-tooltip={pomoRunning ? "Pause focus timer" : "Start focus timer"}
                aria-label={pomoRunning ? "Pause focus timer" : "Start focus timer"}
              >
                <Timer size={13} />
                <span>{formatClockSeconds(pomoSecondsLeft)}</span>
              </button>
              <button
                type="button"
                className="pomo-preset-btn"
                onClick={cyclePomodoroLength}
                data-tooltip="Switch 25m / 50m timer"
                aria-label="Switch 25m or 50m timer"
              >
                {pomoMinutes}m
              </button>
            </div>

            {hasPlaylistQueue && (
              <button
                type="button"
                className={cx("player-icon-btn", autoAdvance && "is-toggled")}
                onClick={() => setAutoAdvance((v) => !v)}
                data-tooltip={autoAdvance ? "Auto-next: On" : "Auto-next: Off"}
                aria-label={autoAdvance ? "Auto-next: On" : "Auto-next: Off"}
              >
                <FastForward size={15} />
              </button>
            )}

            <button
              type="button"
              className={cx("player-icon-btn", dimMode === "focus" && "is-toggled")}
              onClick={toggleFocusDim}
              data-tooltip={dimMode === "focus" ? "Exit Focus Mode (F)" : "Focus: Player & active panel (F)"}
              aria-label={dimMode === "focus" ? "Exit Focus Mode" : "Focus Mode"}
            >
              <Lightbulb size={15} />
            </button>

            <button
              type="button"
              className={cx("player-icon-btn", isZen && "is-toggled")}
              onClick={toggleZenDim}
              data-tooltip={isZen ? "Exit Zen Mode (Z)" : "Zen: Center player & dim all (Z)"}
              aria-label={isZen ? "Exit Zen Mode" : "Zen Mode"}
            >
              {isZen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
            </button>

            <button
              type="button"
              className="player-icon-btn"
              onClick={() => navigate(`/stats/${encodeURIComponent(playlistId)}?lecture=${currentIndex}`)}
              data-tooltip="Playlist & lecture stats"
              data-tooltip-align="end"
              aria-label="Playlist and lecture stats"
            >
              <BarChart3 size={15} />
            </button>

            <button
              type="button"
              onClick={toggleComplete}
              className={cx(
                "player-icon-btn",
                "player-complete-btn",
                isCurrentComplete ? "is-done" : "is-pending",
              )}
              data-tooltip={isCurrentComplete ? "Completed (click to undo)" : "Mark lecture complete"}
              data-tooltip-align="end"
              aria-label={isCurrentComplete ? "Completed (click to undo)" : "Mark lecture complete"}
            >
              <Check size={16} />
            </button>

            <ThemeToggle theme={theme} onToggle={onToggleTheme} />

            <button
              type="button"
              onClick={closePlayer}
              className="player-icon-btn"
              data-tooltip="Close player"
              data-tooltip-align="end"
              aria-label="Close player"
            >
              <X size={16} />
            </button>
          </div>
        </header>

        <section className="watch-area">
          <div className="watch-heading">
            <div className="watch-title-block">
              <p className="section-eyebrow">
                {playlistData.playlistTitle} · LECTURE {String(currentIndex + 1).padStart(2, "0")} OF {String(videos.length).padStart(2, "0")}
              </p>
              <div
                className="watch-title-wrap"
                data-full-title={currentVideo?.title || ""}
              >
                <h2>{currentVideo?.title || "Loading…"}</h2>
              </div>
            </div>
            <div className="video-watch-progress" aria-label={`Video progress: ${watchedPercent}% watched`}>
              <div className="video-watch-copy">
                <span>Watch progress</span>
                <strong>{formatWatchTime(videoWatchProgress.watchedSeconds)} / {formatWatchTime(videoWatchProgress.duration)}</strong>
              </div>
              <div className="video-watch-track">
                <div className="video-watch-fill" style={{ width: `${watchedPercent}%` }} />
              </div>
              <span className="video-watch-percent">{watchedPercent}% watched</span>
            </div>
          </div>

          <div
            className="video-stage-wrap"
            style={{ maxWidth: `${playerScale}%` }}
          >
            <div className="video-frame-studio">
              {currentVideo && (
                <StudioVideoPlayer
                  video={currentVideo}
                  lectureNumberLabel={`LECTURE ${String(currentIndex + 1).padStart(2, "0")}`}
                  startSeconds={initialStartSeconds}
                  playbackRate={playbackRate}
                  onPlaybackRateChange={setPlaybackRate}
                  onProgress={handleVideoProgress}
                  onEnded={handlePlaybackEnded}
                  bookmarks={bookmarks}
                  noteTimestamps={noteTimestamps}
                  onAddBookmark={(sec) => handleAddBookmark(sec)}
                  playerHandleRef={playerHandleRef}
                />
              )}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}

function EmptyPlayerState({ onBack, theme, onToggleTheme }) {
  return (
    <div className="empty-player">
      <div className="empty-player-bar">
        <a className="sidebar-brand" href="/">
          <BrandMark size={28} />
          <span>StudyShelf</span>
        </a>
        <ThemeToggle theme={theme} onToggle={onToggleTheme} />
      </div>
      <div className="empty-card">
        <Home size={25} />
        <h1>No playlist loaded</h1>
        <p>
          Choose a playlist from your library or add a new one to start
          studying.
        </p>
        <button type="button" onClick={onBack} className="btn btn-primary">
          <ArrowLeft size={16} />
          Back to library
        </button>
      </div>
    </div>
  );
}

export default App;
