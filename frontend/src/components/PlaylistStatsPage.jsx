import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  BarChart3,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Heart,
  History,
  Moon,
  NotebookPen,
  Play,
  Save,
  Sun,
} from "lucide-react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  fetchVideoDurations,
  formatHumanDuration,
  getCachedVideoDurations,
} from "../services/youtube";
import {
  getAllNotes,
  getAllVideoProgress,
  getCompletedDataSafe,
  getCurrentPlaylist,
  getFavorites,
  getPlaylistStudyStats,
  getSavedPlaylists,
  getVideoProgress,
  setCompletedForPlaylist,
  setCurrentPlaylist,
  setNoteForVideo,
  setVideoProgress,
} from "../utils/storage";
import {
  formatClockSeconds,
  formatDateTime,
  formatDayHeading,
  formatTimeOnly,
  getCourseLabel,
  getLocalDayKey,
} from "../utils/formatters";

export default function PlaylistStatsPage({ theme, onToggleTheme }) {
  const { playlistId: rawPlaylistId } = useParams();
  const playlistId = decodeURIComponent(rawPlaylistId || "");
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const playlist = useMemo(() => {
    const saved = getSavedPlaylists();
    const match = saved.find((item) => item.playlistId === playlistId);
    if (match) return match;
    const current = getCurrentPlaylist();
    if (current && current.playlistId === playlistId) return current;
    return null;
  }, [playlistId]);

  const [selectedIndex, setSelectedIndex] = useState(() => {
    const raw = Number.parseInt(searchParams.get("lecture") || "0", 10);
    return Number.isInteger(raw) && raw >= 0 ? raw : 0;
  });
  const [lectureFilter, setLectureFilter] = useState("all");
  const [cachedDurations, setCachedDurations] = useState(() => getCachedVideoDurations());
  const [completedData, setCompletedData] = useState(() => getCompletedDataSafe());
  const [allProgress, setAllProgress] = useState(() => getAllVideoProgress());
  const [allNotes, setAllNotes] = useState(() => getAllNotes());
  const [noteDraft, setNoteDraft] = useState("");
  const [noteSavedMsg, setNoteSavedMsg] = useState("");
  const favorites = useMemo(() => getFavorites(), [playlistId]);

  // Refresh state when returning from the player tab
  useEffect(() => {
    const refresh = () => {
      setCompletedData(getCompletedDataSafe());
      setAllProgress(getAllVideoProgress());
      setAllNotes(getAllNotes());
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  // Fetch any missing video durations for accurate taken/left time calculations
  useEffect(() => {
    if (!playlist?.videos?.length) return;
    let cancelled = false;
    fetchVideoDurations(playlist.videos.map((v) => v.videoId)).then((durations) => {
      if (!cancelled) setCachedDurations(durations);
    });
    return () => {
      cancelled = true;
    };
  }, [playlist]);

  const stats = useMemo(() => {
    if (!playlist) return null;
    return getPlaylistStudyStats(playlist, {
      completedData,
      allProgress,
      notesMap: allNotes[playlist.playlistId] || {},
      cachedDurations,
    });
  }, [playlist, completedData, allProgress, allNotes, cachedDurations]);

  useEffect(() => {
    if (!stats) return;
    if (selectedIndex >= stats.lectures.length) {
      setSelectedIndex(0);
    }
  }, [stats, selectedIndex]);

  const selectedLecture = stats?.lectures?.[selectedIndex] || stats?.lectures?.[0] || null;

  useEffect(() => {
    if (selectedLecture) {
      setNoteDraft(selectedLecture.note || "");
      setNoteSavedMsg("");
    }
  }, [selectedLecture?.index, playlistId]);

  const filteredLectures = useMemo(() => {
    if (!stats) return [];
    if (lectureFilter === "all") return stats.lectures;
    return stats.lectures.filter((lec) => lec.status === lectureFilter);
  }, [stats, lectureFilter]);

  const playlistTimelineGroups = useMemo(() => {
    if (!stats) return [];
    const groups = [];
    let currentGroup = null;
    for (const session of stats.sessions) {
      const dayKey = getLocalDayKey(session.startedAt);
      if (!currentGroup || currentGroup.dayKey !== dayKey) {
        currentGroup = {
          dayKey,
          heading: formatDayHeading(session.startedAt),
          totalSeconds: 0,
          items: [],
        };
        groups.push(currentGroup);
      }
      currentGroup.totalSeconds += session.secondsSpent;
      currentGroup.items.push(session);
    }
    return groups;
  }, [stats]);

  if (!playlist || !stats) {
    return (
      <div className="stats-page">
        <header className="stats-topbar">
          <button
            type="button"
            className="back-link"
            onClick={() => navigate("/?tab=profile")}
          >
            <ArrowLeft size={17} /> Back to Profile
          </button>
          <button
            type="button"
            className="theme-toggle-btn"
            onClick={onToggleTheme}
            aria-label="Toggle theme"
          >
            {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
          </button>
        </header>
        <div className="stats-empty-wrap">
          <div className="empty-state">
            <BarChart3 size={42} />
            <h3>Playlist stats not found</h3>
            <p>This playlist may have been removed from your library.</p>
            <button
              type="button"
              className="btn btn-3d-yellow"
              onClick={() => navigate("/?tab=profile")}
            >
              <ArrowLeft size={16} /> Go to Profile
            </button>
          </div>
        </div>
      </div>
    );
  }

  const isFav = favorites.includes(playlist.playlistId);
  const courseLabel = getCourseLabel(playlist);

  // Determine resume index for the course
  const resumeIndex = (() => {
    const partial = stats.lectures.find((l) => !l.isDone && l.watchedSeconds > 0);
    if (partial) return partial.index;
    const firstIncomplete = stats.lectures.find((l) => !l.isDone);
    return firstIncomplete ? firstIncomplete.index : 0;
  })();

  function selectLecture(index) {
    setSelectedIndex(index);
    setSearchParams({ lecture: String(index) }, { replace: true });
  }

  function openInPlayer(index) {
    setCurrentPlaylist(playlist);
    window.open(`/player?index=${index}`, "_blank", "noopener,noreferrer");
  }

  function handleToggleLectureComplete(lecture) {
    const completed = completedData[playlist.playlistId] || [];
    const isBecomingComplete = !lecture.isDone;
    const nextCompleted = isBecomingComplete
      ? [...completed, lecture.index]
      : completed.filter((idx) => idx !== lecture.index);
    setCompletedData(setCompletedForPlaylist(playlist.playlistId, nextCompleted));
    const currentProg = getVideoProgress(lecture.videoId);
    const targetDuration = lecture.duration || currentProg.duration || 0;
    setVideoProgress(
      lecture.videoId,
      isBecomingComplete ? targetDuration : 0,
      targetDuration,
      {
        replace: true,
        markComplete: isBecomingComplete,
        markIncomplete: !isBecomingComplete,
        flush: true,
      },
    );
    setAllProgress(getAllVideoProgress());
  }

  function handleSaveLectureNote() {
    if (!selectedLecture) return;
    const updated = setNoteForVideo(playlist.playlistId, selectedLecture.index, noteDraft);
    setAllNotes(updated);
    setNoteSavedMsg("Note saved!");
    window.setTimeout(() => setNoteSavedMsg(""), 2000);
  }

  return (
    <div className="stats-page">
      {/* ── Top Bar ── */}
      <header className="stats-topbar">
        <div className="stats-topbar-left">
          <button
            type="button"
            className="back-link"
            onClick={() => navigate("/?tab=profile")}
          >
            <ArrowLeft size={17} /> Back to Profile
          </button>
          <a className="topbar-logo" href="/">
            <div className="logo-play-box">
              <Play size={15} fill="#000" color="#000" />
            </div>
            <span className="logo-text">StudyShelf</span>
          </a>
        </div>
        <div className="stats-topbar-actions">
          <button
            type="button"
            className="theme-toggle-btn"
            onClick={onToggleTheme}
            aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
          >
            {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
          </button>
          <button
            type="button"
            className="btn btn-3d-yellow"
            onClick={() => openInPlayer(resumeIndex)}
          >
            <Play size={15} fill="currentColor" /> Resume Course
          </button>
        </div>
      </header>

      <main className="stats-container">
        {/* ── Playlist Header ── */}
        <section className="stats-hero-card">
          <div className="stats-hero-badges">
            <span className="course-pill">{courseLabel}</span>
            <span className="course-pill pill-muted">
              {stats.totalLectures} {stats.totalLectures === 1 ? "LECTURE" : "LECTURES"}
            </span>
            {isFav && (
              <span className="course-pill pill-fav">
                <Heart size={12} fill="currentColor" /> Favorite
              </span>
            )}
          </div>
          <h1>{playlist.playlistTitle}</h1>
          <p className="stats-channel">
            {playlist.channelTitle || "YouTube Creator"} ·{" "}
            {stats.firstStudiedAt
              ? `Started ${formatDateTime(stats.firstStudiedAt)}`
              : "Not started yet"}
          </p>

          {/* 4-Card Summary Grid */}
          <div className="stats-summary-grid">
            <div className="stats-summary-card accent-green">
              <span className="metric-label">Completion</span>
              <strong className="metric-value">{stats.completionPercent}%</strong>
              <span className="metric-sub">
                {stats.completedCount} done · {stats.inProgressCount} active ·{" "}
                {stats.notStartedCount} left
              </span>
            </div>

            <div className="stats-summary-card accent-yellow">
              <span className="metric-label">Duration Taken vs Left</span>
              <strong className="metric-value">
                {formatHumanDuration(stats.watchedDurationSeconds)}
                <small> / {stats.totalDurationSeconds > 0 ? formatHumanDuration(stats.totalDurationSeconds) : "—"}</small>
              </strong>
              <span className="metric-sub">
                {stats.totalDurationSeconds > 0
                  ? `${formatHumanDuration(stats.remainingDurationSeconds)} left (${100 - stats.durationPercent}%)`
                  : "Fetching durations…"}
              </span>
            </div>

            <div className="stats-summary-card accent-blue">
              <span className="metric-label">Study Sessions</span>
              <strong className="metric-value">{stats.totalSessions}</strong>
              <span className="metric-sub">
                Across {stats.activeStudyDays} active {stats.activeStudyDays === 1 ? "day" : "days"}
              </span>
            </div>

            <div className="stats-summary-card accent-purple">
              <span className="metric-label">Total Study Time</span>
              <strong className="metric-value">
                {formatHumanDuration(stats.totalTimeSpentSeconds)}
              </strong>
              <span className="metric-sub">
                {stats.notesCount} lecture {stats.notesCount === 1 ? "note" : "notes"} saved
              </span>
            </div>
          </div>

          <div className="stats-overall-bar-wrap">
            <div className="stats-overall-bar-copy">
              <span>Course Runtime Progress</span>
              <strong>
                {formatClockSeconds(stats.watchedDurationSeconds)} taken ·{" "}
                {stats.totalDurationSeconds > 0
                  ? `${formatClockSeconds(stats.remainingDurationSeconds)} left`
                  : "calculating…"}
              </strong>
            </div>
            <div className="progress-bar">
              <div
                className="progress-bar-fill"
                style={{ width: `${stats.durationPercent}%` }}
              />
            </div>
          </div>
        </section>

        {/* ── Lectures List + Lecture Detail Inspector ── */}
        <section className="stats-workbench">
          {/* Left: Lecture Selector */}
          <aside className="stats-lectures-panel">
            <div className="stats-panel-head">
              <h2>All Lectures ({stats.lectures.length})</h2>
              <div className="stats-mini-filters">
                {[
                  { id: "all", label: "All" },
                  { id: "completed", label: "Done" },
                  { id: "in-progress", label: "Active" },
                  { id: "not-started", label: "Left" },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    className={`filter-pill-btn ${lectureFilter === f.id ? "is-active" : ""}`}
                    onClick={() => setLectureFilter(f.id)}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="stats-lecture-items">
              {filteredLectures.length === 0 ? (
                <p className="stats-list-empty">No lectures match this filter.</p>
              ) : (
                filteredLectures.map((lecture) => {
                  const isSelected = selectedLecture?.index === lecture.index;
                  return (
                    <button
                      key={`${lecture.videoId}-${lecture.index}`}
                      type="button"
                      className={`stats-lecture-item ${isSelected ? "is-selected" : ""}`}
                      onClick={() => selectLecture(lecture.index)}
                    >
                      <div className="stats-lecture-item-top">
                        <span className="stats-lecture-num">
                          {lecture.isDone ? (
                            <Check size={13} />
                          ) : (
                            String(lecture.index + 1).padStart(2, "0")
                          )}
                        </span>
                        <span className="stats-lecture-item-title">{lecture.title}</span>
                        <span className={`lecture-status-badge status-${lecture.status}`}>
                          {lecture.percent}%
                        </span>
                      </div>
                      <div className="stats-lecture-item-bar">
                        <div
                          className="stats-lecture-item-bar-fill"
                          style={{ width: `${lecture.percent}%` }}
                        />
                      </div>
                      <div className="stats-lecture-item-meta">
                        <span>Taken: {formatClockSeconds(lecture.watchedSeconds)}</span>
                        <span>
                          Left:{" "}
                          {lecture.duration > 0
                            ? formatClockSeconds(lecture.remainingSeconds)
                            : "—"}
                        </span>
                        <span>{lecture.sessionCount} sessions</span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          {/* Right: Selected Lecture Deep-Dive */}
          {selectedLecture && (
            <div className="stats-detail-panel">
              <div className="stats-detail-header">
                <div>
                  <div className="stats-detail-eyebrow-row">
                    <span className="section-eyebrow">
                      LECTURE {String(selectedLecture.index + 1).padStart(2, "0")} DETAILS
                    </span>
                    <span className={`lecture-status-badge status-${selectedLecture.status}`}>
                      {selectedLecture.status === "completed" ? (
                        <>
                          <CheckCircle2 size={12} /> Completed
                        </>
                      ) : selectedLecture.status === "in-progress" ? (
                        "In Progress"
                      ) : (
                        "Not Started"
                      )}
                    </span>
                  </div>
                  <h2>{selectedLecture.title}</h2>
                  <p className="stats-video-id">YouTube ID: {selectedLecture.videoId}</p>
                </div>

                <div className="stats-detail-actions">
                  <button
                    type="button"
                    className={`btn ${selectedLecture.isDone ? "btn-ghost is-done" : "btn-3d-green"}`}
                    onClick={() => handleToggleLectureComplete(selectedLecture)}
                  >
                    <Check size={15} />
                    {selectedLecture.isDone ? "Mark Incomplete" : "Mark Complete"}
                  </button>
                  <button
                    type="button"
                    className="btn btn-3d-blue"
                    onClick={() => openInPlayer(selectedLecture.index)}
                  >
                    <Play size={15} fill="currentColor" />
                    {selectedLecture.watchedSeconds > 0 && !selectedLecture.isDone
                      ? `Resume (${formatClockSeconds(selectedLecture.lastPosition || selectedLecture.watchedSeconds)})`
                      : "Watch Lecture"}
                  </button>
                </div>
              </div>

              {/* Lecture Watch Progress Bar */}
              <div className="stats-detail-progress-box">
                <div className="stats-overall-bar-copy">
                  <span>Lecture Completion</span>
                  <strong>
                    {selectedLecture.percent}% taken · {100 - selectedLecture.percent}% left
                  </strong>
                </div>
                <div className="progress-bar">
                  <div
                    className="progress-bar-fill"
                    style={{ width: `${selectedLecture.percent}%` }}
                  />
                </div>
              </div>

              {/* Everything About That Lecture Grid */}
              <div className="lecture-facts-grid">
                <div className="lecture-fact-box">
                  <span>Total Duration</span>
                  <strong>
                    {selectedLecture.duration > 0
                      ? formatClockSeconds(selectedLecture.duration)
                      : "Unknown"}
                  </strong>
                </div>
                <div className="lecture-fact-box fact-green">
                  <span>How Much Taken</span>
                  <strong>{formatClockSeconds(selectedLecture.watchedSeconds)}</strong>
                  <small>{selectedLecture.percent}% of lecture</small>
                </div>
                <div className="lecture-fact-box fact-pink">
                  <span>How Much Left</span>
                  <strong>
                    {selectedLecture.duration > 0
                      ? formatClockSeconds(selectedLecture.remainingSeconds)
                      : "—"}
                  </strong>
                  <small>
                    {selectedLecture.duration > 0
                      ? `${100 - selectedLecture.percent}% remaining`
                      : "Duration unavailable"}
                  </small>
                </div>
                <div className="lecture-fact-box fact-yellow">
                  <span>Total Time Spent</span>
                  <strong>{formatHumanDuration(selectedLecture.totalTimeSpent)}</strong>
                  <small>Across {selectedLecture.sessionCount} sessions</small>
                </div>
                <div className="lecture-fact-box">
                  <span>First Taken</span>
                  <strong>
                    {selectedLecture.firstWatchedAt
                      ? formatDateTime(selectedLecture.firstWatchedAt)
                      : "Not started"}
                  </strong>
                </div>
                <div className="lecture-fact-box">
                  <span>Last Taken</span>
                  <strong>
                    {selectedLecture.lastWatchedAt
                      ? formatDateTime(selectedLecture.lastWatchedAt)
                      : selectedLecture.completedAt
                        ? formatDateTime(selectedLecture.completedAt)
                        : "Never"}
                  </strong>
                </div>
              </div>

              {/* When-When User Took This Lecture */}
              <div className="lecture-sessions-section">
                <div className="lecture-subhead">
                  <h3>
                    <Calendar size={16} /> When You Took This Lecture (
                    {selectedLecture.sessions.length})
                  </h3>
                </div>

                {selectedLecture.sessions.length === 0 ? (
                  <div className="lecture-sessions-empty">
                    <History size={22} />
                    <div>
                      <strong>
                        {selectedLecture.watchedSeconds > 0 || selectedLecture.isDone
                          ? "No timestamped sitting logs yet"
                          : "You haven't watched this lecture yet"}
                      </strong>
                      <p>
                        {selectedLecture.watchedSeconds > 0 || selectedLecture.isDone
                          ? `Progress recorded: ${formatClockSeconds(selectedLecture.watchedSeconds)} taken${selectedLecture.duration > 0 ? `, ${formatClockSeconds(selectedLecture.remainingSeconds)} left` : ""}. Future playback sessions will log exact dates & times here.`
                          : "Play this lecture to start recording every date, time, and segment you study."}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="lecture-sessions-table-wrap">
                    <table className="lecture-sessions-table">
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th>Time Window</th>
                          <th>Watched Segment</th>
                          <th>Time Spent</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedLecture.sessions.map((session) => (
                          <tr key={session.id}>
                            <td>
                              <strong>{formatDayHeading(session.startedAt)}</strong>
                              <small>
                                {new Date(session.startedAt).toLocaleDateString(undefined, {
                                  month: "short",
                                  day: "numeric",
                                  year: "numeric",
                                })}
                              </small>
                            </td>
                            <td>
                              {formatTimeOnly(session.startedAt)} –{" "}
                              {formatTimeOnly(session.endedAt)}
                            </td>
                            <td>
                              {formatClockSeconds(session.watchedFrom)} →{" "}
                              {formatClockSeconds(session.watchedTo)}
                            </td>
                            <td>
                              <span className="timeline-duration-pill">
                                {formatHumanDuration(session.secondsSpent)}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Lecture Notes Section */}
              <div className="lecture-notes-section">
                <div className="lecture-subhead">
                  <h3>
                    <NotebookPen size={16} /> Lecture Notes
                  </h3>
                  {noteSavedMsg && <span className="note-saved-badge">{noteSavedMsg}</span>}
                </div>
                <textarea
                  className="note-textarea"
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  placeholder="Write or update your notes for this lecture..."
                />
                <button
                  type="button"
                  className="btn btn-3d-yellow"
                  onClick={handleSaveLectureNote}
                >
                  <Save size={15} /> Save Note
                </button>
              </div>
            </div>
          )}
        </section>

        {/* ── Full Playlist Study Timeline (When-When Taken Across All Lectures) ── */}
        <section className="stats-playlist-timeline">
          <div className="stats-timeline-header">
            <div>
              <p className="section-eyebrow">COMPLETE COURSE LOG</p>
              <h2>When You Studied This Playlist</h2>
            </div>
            <span className="course-pill">
              <Clock size={12} /> {stats.totalSessions} total sessions
            </span>
          </div>

          {playlistTimelineGroups.length === 0 ? (
            <div className="empty-state">
              <History size={36} />
              <h3>No timed study sessions yet</h3>
              <p>
                Every time you watch a lecture from this course, your date, time window, and
                watched duration will appear here.
              </p>
            </div>
          ) : (
            <div className="timeline-days-list">
              {playlistTimelineGroups.map((group) => (
                <div key={group.dayKey} className="timeline-day-group">
                  <div className="timeline-day-header">
                    <h3>{group.heading}</h3>
                    <span>{formatHumanDuration(group.totalSeconds)} studied</span>
                  </div>
                  <div className="timeline-day-items">
                    {group.items.map((session) => (
                      <div key={session.id} className="timeline-session-card">
                        <div className="timeline-session-time">
                          <strong>{formatTimeOnly(session.startedAt)}</strong>
                          <span>to {formatTimeOnly(session.endedAt)}</span>
                        </div>
                        <div className="timeline-session-body">
                          <div className="timeline-session-top">
                            <span className="timeline-playlist-pill">
                              Lecture {String(session.videoIndex + 1).padStart(2, "0")}
                            </span>
                            <span className="timeline-duration-pill">
                              +{formatHumanDuration(session.secondsSpent)}
                            </span>
                          </div>
                          <h4>{session.videoTitle}</h4>
                          <p>
                            Segment:{" "}
                            <strong>
                              {formatClockSeconds(session.watchedFrom)} →{" "}
                              {formatClockSeconds(session.watchedTo)}
                            </strong>
                            {session.videoDuration > 0
                              ? ` of ${formatClockSeconds(session.videoDuration)}`
                              : ""}
                          </p>
                        </div>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          onClick={() => {
                            selectLecture(session.videoIndex);
                            window.scrollTo({ top: 0, behavior: "smooth" });
                          }}
                        >
                          Inspect
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
