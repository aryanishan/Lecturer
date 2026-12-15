import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Heart,
  History,
  ListVideo,
  LogOut,
  NotebookPen,
  Play,
  Search,
  Settings,
} from "lucide-react";
import {
  fetchVideoDurations,
  formatHumanDuration,
  getCachedVideoDurations,
} from "../services/youtube";
import {
  countAllNotes,
  getAllNotes,
  getAllVideoProgress,
  getCompletedDataSafe,
  getPlaylistStudyStats,
} from "../utils/storage";
import {
  formatClockSeconds,
  formatDateTime,
  formatDayHeading,
  formatTimeOnly,
  getCourseLabel,
  getLocalDayKey,
} from "../utils/formatters";

const STATUS_FILTERS = [
  { id: "all", label: "All" },
  { id: "completed", label: "Completed" },
  { id: "in-progress", label: "In Progress" },
  { id: "not-started", label: "Not Started" },
];

export default function ProfileView({
  user,
  playlists,
  favorites,
  onOpenPlaylist,
  onOpenLecture,
  onOpenStats,
  onGoSettings,
  onLogout,
}) {
  const [activeTab, setActiveTab] = useState("playlists");
  const [lectureSearch, setLectureSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [cachedDurations, setCachedDurations] = useState(() => getCachedVideoDurations());

  // Fetch missing video durations so remaining/total runtime across all playlists is accurate
  useEffect(() => {
    const allVideoIds = playlists.flatMap((pl) =>
      (pl.videos || []).map((video) => video.videoId),
    );
    if (allVideoIds.length === 0) return;
    let cancelled = false;
    fetchVideoDurations(allVideoIds).then((durations) => {
      if (!cancelled) setCachedDurations(durations);
    });
    return () => {
      cancelled = true;
    };
  }, [playlists]);

  const profileSummary = useMemo(() => {
    const completedData = getCompletedDataSafe();
    const allProgress = getAllVideoProgress();
    const allNotes = getAllNotes();
    const activeDayKeys = new Set();

    const playlistStatsList = playlists.map((playlist) =>
      getPlaylistStudyStats(playlist, {
        completedData,
        allProgress,
        notesMap: allNotes[playlist.playlistId] || {},
        cachedDurations,
      }),
    );

    let totalLectures = 0;
    let completedLectures = 0;
    let inProgressLectures = 0;
    let totalTimeSpentSeconds = 0;
    let totalDurationSeconds = 0;
    let watchedDurationSeconds = 0;
    let lastStudiedAt = null;
    const allLectures = [];
    const allSessions = [];

    for (const stats of playlistStatsList) {
      if (!stats) continue;
      totalLectures += stats.totalLectures;
      completedLectures += stats.completedCount;
      inProgressLectures += stats.inProgressCount;
      totalTimeSpentSeconds += stats.totalTimeSpentSeconds;
      totalDurationSeconds += stats.totalDurationSeconds;
      watchedDurationSeconds += stats.watchedDurationSeconds;

      if (stats.lastStudiedAt && (!lastStudiedAt || stats.lastStudiedAt > lastStudiedAt)) {
        lastStudiedAt = stats.lastStudiedAt;
      }

      for (const lecture of stats.lectures) {
        allLectures.push({
          ...lecture,
          playlistId: stats.playlist.playlistId,
          playlistTitle: stats.playlist.playlistTitle,
          playlist: stats.playlist,
          courseLabel: getCourseLabel(stats.playlist),
        });
      }

      for (const session of stats.sessions) {
        activeDayKeys.add(getLocalDayKey(session.startedAt));
        allSessions.push({
          ...session,
          playlistId: stats.playlist.playlistId,
          playlistTitle: stats.playlist.playlistTitle,
        });
      }
    }

    allSessions.sort((a, b) => b.startedAt - a.startedAt);
    const remainingDurationSeconds = Math.max(0, totalDurationSeconds - watchedDurationSeconds);
    const overallCompletionPercent =
      totalLectures === 0 ? 0 : Math.round((completedLectures / totalLectures) * 100);
    const playlistCount = playlists.filter((p) => p.sourceType !== "video").length;
    const singleVideoCount = playlists.filter((p) => p.sourceType === "video").length;

    return {
      playlistStatsList,
      allLectures,
      allSessions,
      totalCourses: playlists.length,
      playlistCount,
      singleVideoCount,
      totalLectures,
      completedLectures,
      inProgressLectures,
      overallCompletionPercent,
      totalTimeSpentSeconds,
      totalDurationSeconds,
      watchedDurationSeconds,
      remainingDurationSeconds,
      totalSessions: allSessions.length,
      activeStudyDays: activeDayKeys.size,
      totalNotes: countAllNotes(),
      lastStudiedAt,
    };
  }, [playlists, cachedDurations]);

  const filteredLectures = useMemo(() => {
    const query = lectureSearch.trim().toLowerCase();
    return profileSummary.allLectures.filter((lecture) => {
      if (statusFilter !== "all" && lecture.status !== statusFilter) return false;
      if (!query) return true;
      return (
        lecture.title.toLowerCase().includes(query) ||
        lecture.playlistTitle.toLowerCase().includes(query) ||
        lecture.courseLabel.toLowerCase().includes(query)
      );
    });
  }, [profileSummary.allLectures, lectureSearch, statusFilter]);

  const groupedSessions = useMemo(() => {
    const groups = [];
    let currentGroup = null;
    for (const session of profileSummary.allSessions) {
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
  }, [profileSummary.allSessions]);

  const avatarInitial = (user?.email?.[0] || "S").toUpperCase();
  const displayName = user?.email ? user.email.split("@")[0] : "Learner";

  return (
    <div className="view-container profile-view">
      {/* ── Profile Identity Banner ── */}
      <section className="profile-hero-card">
        <div className="profile-identity">
          <div className="profile-avatar-lg" aria-hidden="true">
            {avatarInitial}
          </div>
          <div className="profile-identity-copy">
            <div className="profile-badges-row">
              <span className="profile-tag tag-yellow">LEARNER PROFILE</span>
              <span className="profile-tag tag-green">CLOUD SYNCED</span>
            </div>
            <h1>{displayName}</h1>
            <p className="profile-email">{user?.email || "StudyShelf Account"}</p>
            <p className="profile-last-active">
              <Clock size={14} />
              <span>
                Last studied:{" "}
                <strong>
                  {profileSummary.lastStudiedAt
                    ? formatDateTime(profileSummary.lastStudiedAt)
                    : "No watch activity yet"}
                </strong>
              </span>
            </p>
          </div>
        </div>
        <div className="profile-hero-actions">
          <button type="button" className="btn btn-secondary" onClick={onGoSettings}>
            <Settings size={15} /> Settings
          </button>
          <button type="button" className="btn btn-danger" onClick={onLogout}>
            <LogOut size={15} /> Sign out
          </button>
        </div>
      </section>

      {/* ── Lifetime Overview Metrics ── */}
      <section className="profile-metrics-grid" aria-label="Profile overview statistics">
        <div className="profile-metric-card accent-vermilion">
          <span className="metric-label">Saved Courses</span>
          <strong className="metric-value">{profileSummary.totalCourses}</strong>
          <span className="metric-sub">
            {profileSummary.playlistCount} playlists · {profileSummary.singleVideoCount} videos
          </span>
        </div>
        <div className="profile-metric-card accent-green">
          <span className="metric-label">Lectures Done</span>
          <strong className="metric-value">
            {profileSummary.completedLectures}/{profileSummary.totalLectures}
          </strong>
          <span className="metric-sub">
            {profileSummary.overallCompletionPercent}% complete · {profileSummary.inProgressLectures} active
          </span>
        </div>
        <div className="profile-metric-card accent-amber">
          <span className="metric-label">Time Taken</span>
          <strong className="metric-value">
            {formatHumanDuration(profileSummary.totalTimeSpentSeconds)}
          </strong>
          <span className="metric-sub">
            {profileSummary.totalSessions} study sessions
          </span>
        </div>
        <div className="profile-metric-card accent-graphite">
          <span className="metric-label">Time Left</span>
          <strong className="metric-value">
            {profileSummary.totalDurationSeconds > 0
              ? formatHumanDuration(profileSummary.remainingDurationSeconds)
              : "—"}
          </strong>
          <span className="metric-sub">
            {profileSummary.totalDurationSeconds > 0
              ? `of ${formatHumanDuration(profileSummary.totalDurationSeconds)} total`
              : "Open stats to load durations"}
          </span>
        </div>
        <div className="profile-metric-card accent-vermilion">
          <span className="metric-label">Active Days</span>
          <strong className="metric-value">{profileSummary.activeStudyDays}</strong>
          <span className="metric-sub">
            {profileSummary.totalNotes} notes · {favorites.length} favorites
          </span>
        </div>
      </section>

      {/* ── Profile Section Tabs ── */}
      <div className="profile-tabs" role="tablist" aria-label="Profile content sections">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "playlists"}
          className={`profile-tab-btn ${activeTab === "playlists" ? "is-active" : ""}`}
          onClick={() => setActiveTab("playlists")}
        >
          <ListVideo size={16} />
          <span>My Playlists & Courses ({profileSummary.playlistStatsList.length})</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "lectures"}
          className={`profile-tab-btn ${activeTab === "lectures" ? "is-active" : ""}`}
          onClick={() => setActiveTab("lectures")}
        >
          <BookOpen size={16} />
          <span>All Lectures ({profileSummary.allLectures.length})</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "timeline"}
          className={`profile-tab-btn ${activeTab === "timeline" ? "is-active" : ""}`}
          onClick={() => setActiveTab("timeline")}
        >
          <History size={16} />
          <span>Study Activity ({profileSummary.allSessions.length})</span>
        </button>
      </div>

      {/* ── Tab 1: Playlists & Courses ── */}
      {activeTab === "playlists" && (
        <section className="profile-courses-section">
          {profileSummary.playlistStatsList.length === 0 ? (
            <div className="empty-state">
              <ListVideo size={40} />
              <h3>No playlists in your profile yet</h3>
              <p>Add and save a YouTube playlist or lecture from Home to see detailed stats here.</p>
            </div>
          ) : (
            <div className="profile-course-list">
              {profileSummary.playlistStatsList.map((stats) => {
                const { playlist } = stats;
                const isFav = favorites.includes(playlist.playlistId);
                const courseLabel = getCourseLabel(playlist);
                return (
                  <article key={playlist.playlistId} className="profile-course-card">
                    <div className="profile-course-head">
                      <div className="profile-course-badges">
                        <span className="course-pill">{courseLabel}</span>
                        {playlist.sourceType === "video" && (
                          <span className="course-pill pill-muted">SINGLE LECTURE</span>
                        )}
                        {isFav && (
                          <span className="course-pill pill-fav">
                            <Heart size={12} fill="currentColor" /> Favorite
                          </span>
                        )}
                      </div>
                      <span className="profile-course-pct">{stats.completionPercent}% DONE</span>
                    </div>

                    <h2 className="profile-course-title">{playlist.playlistTitle}</h2>
                    <p className="profile-course-channel">
                      {playlist.channelTitle || "YouTube Creator"} ·{" "}
                      {stats.completedCount}/{stats.totalLectures} lectures completed
                      {stats.inProgressCount > 0 ? ` · ${stats.inProgressCount} in progress` : ""}
                    </p>

                    <div className="progress-bar profile-course-bar">
                      <div
                        className="progress-bar-fill"
                        style={{ width: `${stats.completionPercent}%` }}
                      />
                    </div>

                    <div className="profile-course-stats-row">
                      <span>
                        <Clock size={13} /> Taken:{" "}
                        <strong>{formatHumanDuration(stats.watchedDurationSeconds)}</strong>
                      </span>
                      <span>
                        Left:{" "}
                        <strong>
                          {stats.totalDurationSeconds > 0
                            ? formatHumanDuration(stats.remainingDurationSeconds)
                            : "—"}
                        </strong>
                      </span>
                      <span>
                        <History size={13} /> Sessions: <strong>{stats.totalSessions}</strong>
                      </span>
                      <span>
                        <NotebookPen size={13} /> Notes: <strong>{stats.notesCount}</strong>
                      </span>
                      <span>
                        <Calendar size={13} /> Last:{" "}
                        <strong>
                          {stats.lastStudiedAt ? formatDateTime(stats.lastStudiedAt) : "Not started"}
                        </strong>
                      </span>
                    </div>

                    <div className="profile-course-actions">
                      <button
                        type="button"
                        className="btn btn-3d-yellow"
                        onClick={() => onOpenStats(playlist.playlistId)}
                      >
                        <BarChart3 size={15} /> View Stats <ArrowUpRight size={14} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => onOpenPlaylist(playlist)}
                      >
                        <Play size={14} fill="currentColor" /> Resume Course
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* ── Tab 2: All Lectures Across Library ── */}
      {activeTab === "lectures" && (
        <section className="profile-lectures-section">
          <div className="profile-filter-bar">
            <div className="profile-search-box">
              <Search size={15} />
              <input
                type="text"
                value={lectureSearch}
                onChange={(e) => setLectureSearch(e.target.value)}
                placeholder="Search any lecture or playlist..."
                aria-label="Search lectures"
              />
            </div>
            <div className="profile-status-pills">
              {STATUS_FILTERS.map((filter) => (
                <button
                  key={filter.id}
                  type="button"
                  className={`filter-pill-btn ${statusFilter === filter.id ? "is-active" : ""}`}
                  onClick={() => setStatusFilter(filter.id)}
                >
                  {filter.label}
                </button>
              ))}
            </div>
          </div>

          {filteredLectures.length === 0 ? (
            <div className="empty-state">
              <BookOpen size={38} />
              <h3>No matching lectures</h3>
              <p>Try clearing your filter or save a playlist from Home.</p>
            </div>
          ) : (
            <div className="profile-lecture-list">
              {filteredLectures.map((lecture) => (
                <div
                  key={`${lecture.playlistId}-${lecture.videoId}-${lecture.index}`}
                  className="profile-lecture-row"
                >
                  <div className="profile-lecture-main">
                    <div className="profile-lecture-meta">
                      <span className="course-pill">{lecture.courseLabel}</span>
                      <span className="lecture-playlist-name">{lecture.playlistTitle}</span>
                      <span className={`lecture-status-badge status-${lecture.status}`}>
                        {lecture.status === "completed" ? (
                          <>
                            <CheckCircle2 size={12} /> Completed
                          </>
                        ) : lecture.status === "in-progress" ? (
                          "In Progress"
                        ) : (
                          "Not Started"
                        )}
                      </span>
                    </div>
                    <h3 className="profile-lecture-title">
                      {String(lecture.index + 1).padStart(2, "0")}. {lecture.title}
                    </h3>
                    <div className="profile-lecture-numbers">
                      <span>
                        Taken: <strong>{formatClockSeconds(lecture.watchedSeconds)}</strong>
                      </span>
                      <span>
                        Left:{" "}
                        <strong>
                          {lecture.duration > 0
                            ? formatClockSeconds(lecture.remainingSeconds)
                            : "—"}
                        </strong>
                      </span>
                      <span>
                        Duration:{" "}
                        <strong>
                          {lecture.duration > 0 ? formatClockSeconds(lecture.duration) : "—"}
                        </strong>
                      </span>
                      <span>
                        Progress: <strong>{lecture.percent}%</strong>
                      </span>
                      <span>
                        Sessions: <strong>{lecture.sessionCount}</strong>
                      </span>
                      <span>
                        Last taken:{" "}
                        <strong>
                          {lecture.lastWatchedAt ? formatDateTime(lecture.lastWatchedAt) : "Never"}
                        </strong>
                      </span>
                    </div>
                  </div>
                  <div className="profile-lecture-actions">
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => onOpenStats(lecture.playlistId, lecture.index)}
                    >
                      <BarChart3 size={14} /> Stats
                    </button>
                    <button
                      type="button"
                      className="btn btn-3d-blue"
                      onClick={() => onOpenLecture(lecture.playlist, lecture.index)}
                    >
                      <Play size={14} fill="currentColor" /> Watch
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ── Tab 3: Study Activity Timeline ── */}
      {activeTab === "timeline" && (
        <section className="profile-timeline-section">
          {groupedSessions.length === 0 ? (
            <div className="empty-state">
              <History size={40} />
              <h3>No timed study sessions recorded yet</h3>
              <p>
                Watch any lecture in the player to automatically log when you studied, how long you
                watched, and where you paused.
              </p>
            </div>
          ) : (
            <div className="timeline-days-list">
              {groupedSessions.map((group) => (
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
                            <span className="timeline-playlist-pill">{session.playlistTitle}</span>
                            <span className="timeline-duration-pill">
                              +{formatHumanDuration(session.secondsSpent)}
                            </span>
                          </div>
                          <h4>
                            Lecture {String(session.videoIndex + 1).padStart(2, "0")}:{" "}
                            {session.videoTitle}
                          </h4>
                          <p>
                            Segment watched:{" "}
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
                          onClick={() => onOpenStats(session.playlistId, session.videoIndex)}
                        >
                          <BarChart3 size={14} /> Stats
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
