import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  BarChart3,
  BookOpen,
  Compass,
  Heart,
  Home,
  ListVideo,
  Moon,
  NotebookPen,
  Play,
  Search,
  Settings,
  Sun,
  User,
  X,
} from "lucide-react";
import { getAllNotes } from "../utils/storage";
import { getCourseLabel } from "../utils/formatters";
import { noteToPlainText } from "../utils/noteFormat";

export default function CommandPalette({
  isOpen,
  onClose,
  playlists,
  theme,
  onToggleTheme,
  onNavigateTab,
  onOpenPlaylist,
  onOpenLecture,
  onOpenStats,
  lastWatched,
}) {
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      setQuery("");
      setActiveIdx(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [isOpen]);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const results = [];

    if (lastWatched) {
      const resumeTitle = `Resume: ${lastWatched.video.title}`;
      const resumeMeta = lastWatched.playlist.playlistTitle;
      if (!q || resumeTitle.toLowerCase().includes(q) || resumeMeta.toLowerCase().includes(q)) {
        results.push({
          id: "action-resume",
          group: "Quick Actions",
          title: resumeTitle,
          meta: `${resumeMeta} · Lecture ${lastWatched.videoIndex + 1}`,
          badge: "CONTINUE",
          icon: Play,
          run: () => onOpenLecture(lastWatched.playlist, lastWatched.videoIndex),
        });
      }
    }

    const navActions = [
      { id: "nav-home", title: "Go to Home Studio", meta: "Import & Continue", icon: Home, tab: "home" },
      { id: "nav-playlists", title: "Go to My Playlists", meta: `${playlists.length} saved courses`, icon: ListVideo, tab: "playlists" },
      { id: "nav-profile", title: "Go to Learner Profile", meta: "Courses, lectures & timeline", icon: User, tab: "profile" },
      { id: "nav-ladder", title: "Go to Learning Ladder", meta: "Drag-and-drop study roadmap", icon: Compass, tab: "learning-ladder" },
      { id: "nav-favorites", title: "Go to Favorites", meta: "Starred courses", icon: Heart, tab: "favorites" },
      { id: "nav-notes", title: "Go to Notes Notebook", meta: "All lecture notes", icon: NotebookPen, tab: "notes" },
      { id: "nav-progress", title: "Go to Progress Analytics", meta: "Overall completion", icon: BarChart3, tab: "progress" },
      { id: "nav-settings", title: "Go to Settings", meta: "Account, daily goal & theme", icon: Settings, tab: "settings" },
    ];

    for (const nav of navActions) {
      if (!q || nav.title.toLowerCase().includes(q) || nav.meta.toLowerCase().includes(q)) {
        results.push({
          id: nav.id,
          group: "Navigation",
          title: nav.title,
          meta: nav.meta,
          badge: "VIEW",
          icon: nav.icon,
          run: () => onNavigateTab(nav.tab),
        });
      }
    }

    const themeTitle = `Switch to ${theme === "dark" ? "Warm Paper Light" : "Obsidian Dark"} Theme`;
    if (!q || themeTitle.toLowerCase().includes(q) || "theme dark light".includes(q)) {
      results.push({
        id: "action-theme",
        group: "Preferences",
        title: themeTitle,
        meta: "Toggle visual mode",
        badge: "THEME",
        icon: theme === "dark" ? Sun : Moon,
        run: () => onToggleTheme(),
      });
    }

    // Saved playlists
    for (const pl of playlists) {
      const label = getCourseLabel(pl);
      if (
        !q ||
        pl.playlistTitle.toLowerCase().includes(q) ||
        label.toLowerCase().includes(q) ||
        (pl.channelTitle || "").toLowerCase().includes(q)
      ) {
        results.push({
          id: `pl-play-${pl.playlistId}`,
          group: "Courses",
          title: pl.playlistTitle,
          meta: `${pl.videos.length} lectures · ${pl.channelTitle || "YouTube"}`,
          badge: label,
          icon: Play,
          run: () => onOpenPlaylist(pl),
        });
        if (q) {
          results.push({
            id: `pl-stats-${pl.playlistId}`,
            group: "Course Stats",
            title: `Stats: ${pl.playlistTitle}`,
            meta: "Session history, taken & left breakdown",
            badge: "STATS",
            icon: BarChart3,
            run: () => onOpenStats(pl.playlistId),
          });
        }
      }
    }

    // Lecture search when user types >= 2 chars (or top few lectures)
    if (q.length >= 2) {
      let lectureHits = 0;
      for (const pl of playlists) {
        for (let i = 0; i < (pl.videos || []).length; i++) {
          const video = pl.videos[i];
          if (video.title.toLowerCase().includes(q)) {
            results.push({
              id: `lec-${pl.playlistId}-${i}`,
              group: "Lectures",
              title: video.title,
              meta: `${pl.playlistTitle} · Lecture ${String(i + 1).padStart(2, "0")}`,
              badge: `L${i + 1}`,
              icon: BookOpen,
              run: () => onOpenLecture(pl, i),
            });
            lectureHits += 1;
            if (lectureHits >= 12) break;
          }
        }
        if (lectureHits >= 12) break;
      }

      // Notes search
      const allNotes = getAllNotes();
      let noteHits = 0;
      for (const pl of playlists) {
        const plNotes = allNotes[pl.playlistId] || {};
        for (const [idxStr, text] of Object.entries(plNotes)) {
          const plain = noteToPlainText(text);
          if (plain.toLowerCase().includes(q)) {
            const idx = Number(idxStr);
            results.push({
              id: `note-${pl.playlistId}-${idx}`,
              group: "Notes",
              title: plain.slice(0, 72) + (plain.length > 72 ? "…" : ""),
              meta: `${pl.playlistTitle} · ${pl.videos?.[idx]?.title || `Lecture ${idx + 1}`}`,
              badge: "NOTE",
              icon: NotebookPen,
              run: () => onOpenStats(pl.playlistId, idx),
            });
            noteHits += 1;
            if (noteHits >= 6) break;
          }
        }
        if (noteHits >= 6) break;
      }
    }

    return results.slice(0, 18);
  }, [query, playlists, theme, lastWatched]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  if (!isOpen) return null;

  function handleKeyDown(e) {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIdx((prev) => (items.length ? (prev + 1) % items.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((prev) => (items.length ? (prev - 1 + items.length) % items.length : 0));
    } else if (e.key === "Enter" && items[activeIdx]) {
      e.preventDefault();
      items[activeIdx].run();
      onClose();
    }
  }

  return (
    <div
      className="cmd-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      onClick={onClose}
    >
      <div className="cmd-dialog" onClick={(e) => e.stopPropagation()} onKeyDown={handleKeyDown}>
        <div className="cmd-input-row">
          <Search size={17} className="cmd-search-icon" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to a course, lecture, note, or action..."
            aria-label="Command search"
          />
          <button type="button" className="cmd-close-btn" onClick={onClose} aria-label="Close">
            <X size={15} />
          </button>
        </div>

        <div className="cmd-results">
          {items.length === 0 ? (
            <div className="cmd-empty">
              <p>No matching courses, lectures, or actions for "{query}".</p>
            </div>
          ) : (
            items.map((item, idx) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`cmd-item ${idx === activeIdx ? "is-active" : ""}`}
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() => {
                    item.run();
                    onClose();
                  }}
                >
                  <span className="cmd-item-icon">
                    <Icon size={15} />
                  </span>
                  <span className="cmd-item-copy">
                    <strong>{item.title}</strong>
                    <small>{item.meta}</small>
                  </span>
                  <span className="cmd-item-badge">{item.badge}</span>
                </button>
              );
            })
          )}
        </div>

        <div className="cmd-footer">
          <span><kbd>↑</kbd><kbd>↓</kbd> Navigate</span>
          <span><kbd>↵</kbd> Open</span>
          <span><kbd>Esc</kbd> Close</span>
        </div>
      </div>
    </div>
  );
}
