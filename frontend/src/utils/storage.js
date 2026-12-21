import { getAuthToken, saveAccountData } from "../services/api";
import { noteToPlainText, sanitizeNoteHtml } from "./noteFormat";

const CURRENT_PLAYLIST_KEY = "ytPlaylistData";
const SAVED_PLAYLISTS_KEY = "savedPlaylists";
const COMPLETED_VIDEOS_KEY = "completedVideos";
const FAVORITES_KEY = "studyshelf-favorites";
const NOTES_KEY = "studyshelf-notes";
const NOTES_META_KEY = "studyshelf-notes-meta";
const VIDEO_PROGRESS_KEY = "studyshelf-video-progress";
const LEARNING_LADDER_KEY = "studyshelf-learning-ladder";
const DAILY_GOAL_KEY = "studyshelf-daily-goal";

function canUseStorage() { return typeof window !== "undefined" && Boolean(window.localStorage); }
function readJson(key, fallback) { try { const raw = canUseStorage() && window.localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; } catch { return fallback; } }
function writeJson(key, value) { if (canUseStorage()) window.localStorage.setItem(key, JSON.stringify(value)); }
function normalizePlaylist(data) {
  if (!data || typeof data !== "object" || !data.playlistId || !Array.isArray(data.videos)) return null;
  return {
    playlistId: String(data.playlistId),
    playlistTitle: data.playlistTitle || `Playlist - ${data.playlistId}`,
    channelTitle: data.channelTitle || "YouTube Creator",
    code: data.code || null,
    sourceType: data.sourceType === "video" ? "video" : "playlist",
    videos: data.videos.map((video) => ({ title: video?.title || "Untitled lecture", videoId: video?.videoId })).filter((video) => Boolean(video.videoId)),
    addedAt: data.addedAt || Date.now()
  };
}
let saveQueue = Promise.resolve();
let lastSyncAt = 0;
function syncAccountData() {
  if (!getAuthToken()) return;
  lastSyncAt = Date.now();
  saveQueue = saveQueue.catch(() => {}).then(() => saveAccountData(getLocalData()));
}
export function flushAccountSync() {
  syncAccountData();
}

export function getCurrentPlaylist() { return normalizePlaylist(readJson(CURRENT_PLAYLIST_KEY, null)); }
export function setCurrentPlaylist(playlist) { writeJson(CURRENT_PLAYLIST_KEY, playlist); syncAccountData(); }
export function getSavedPlaylists() {
  const saved = readJson(SAVED_PLAYLISTS_KEY, null);
  if (saved === null) return [];
  return Array.isArray(saved) ? saved.map(normalizePlaylist).filter(Boolean) : [];
}
export function setSavedPlaylists(playlists) { writeJson(SAVED_PLAYLISTS_KEY, playlists); syncAccountData(); }
export function getCompletedDataSafe() {
  const parsed = readJson(COMPLETED_VIDEOS_KEY, null);
  if (parsed === null) return {};
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
  return Object.fromEntries(Object.entries(parsed).map(([playlistId, values]) => [playlistId, Array.isArray(values) ? [...new Set(values.filter((value) => Number.isInteger(value)))] : []]));
}
export function setCompletedForPlaylist(playlistId, completedIndices) {
  const completedData = getCompletedDataSafe();
  completedData[playlistId] = [...new Set(completedIndices.filter((value) => Number.isInteger(value)))].sort((a, b) => a - b);
  writeJson(COMPLETED_VIDEOS_KEY, completedData); syncAccountData(); return completedData;
}
export function getPlaylistProgress(playlist) { const completed = getCompletedDataSafe()[playlist.playlistId] || []; const total = playlist.videos.length; const done = completed.length; return { done, total, percent: total === 0 ? 0 : Math.round((done / total) * 100) }; }

/* ─── Favorites ─── */
export function getFavorites() { return readJson(FAVORITES_KEY, []); }
export function setFavorites(favorites) { writeJson(FAVORITES_KEY, favorites); syncAccountData(); }
export function toggleFavorite(playlistId) {
  const favs = getFavorites();
  const index = favs.indexOf(playlistId);
  if (index >= 0) favs.splice(index, 1); else favs.push(playlistId);
  setFavorites(favs);
  return favs;
}
export function isFavorite(playlistId) { return getFavorites().includes(playlistId); }

/* ─── Learning ladder ─── */
export function getLearningLadder() {
  const ladder = readJson(LEARNING_LADDER_KEY, []);
  return Array.isArray(ladder)
    ? [...new Set(ladder.filter((playlistId) => typeof playlistId === "string"))]
    : [];
}
export function setLearningLadder(playlistIds) {
  const ladder = Array.isArray(playlistIds)
    ? [...new Set(playlistIds.filter((playlistId) => typeof playlistId === "string"))]
    : [];
  writeJson(LEARNING_LADDER_KEY, ladder);
  syncAccountData();
  return ladder;
}

/* ─── Notes ─── */
export function getAllNotes() { return readJson(NOTES_KEY, {}); }
export function getAllNoteTimestamps() { return readJson(NOTES_META_KEY, {}); }
export function setAllNotes(notes) { writeJson(NOTES_KEY, notes); syncAccountData(); }
export function getNotesForPlaylist(playlistId) { return getAllNotes()[playlistId] || {}; }
export function setNoteForVideo(playlistId, videoIndex, text) {
  const all = getAllNotes();
  const meta = getAllNoteTimestamps();
  if (!all[playlistId]) all[playlistId] = {};
  if (!meta[playlistId] || typeof meta[playlistId] !== "object") meta[playlistId] = {};
  const plain = noteToPlainText(text).trim();
  if (plain) {
    all[playlistId][videoIndex] = sanitizeNoteHtml(text);
    meta[playlistId][videoIndex] = Date.now();
  } else {
    delete all[playlistId][videoIndex];
    delete meta[playlistId][videoIndex];
  }
  writeJson(NOTES_META_KEY, meta);
  setAllNotes(all);
  return all;
}
export function countAllNotes() {
  const all = getAllNotes();
  return Object.values(all).reduce((sum, playlist) => sum + Object.keys(playlist).length, 0);
}

/* ─── Per-video watch progress & study history ─── */
const SESSION_COALESCE_MS = 5 * 60 * 1000;
const MAX_SESSIONS_PER_VIDEO = 50;
const PERIODIC_SYNC_INTERVAL_MS = 15 * 1000;

function isSameLocalDay(aMs, bMs) {
  const a = new Date(aMs);
  const b = new Date(bMs);
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function normalizeSession(session) {
  if (!session || typeof session !== "object") return null;
  const startedAt = Number(session.startedAt);
  const endedAt = Number(session.endedAt);
  if (!Number.isFinite(startedAt) || startedAt <= 0) return null;
  return {
    id: String(session.id || startedAt),
    playlistId: session.playlistId ? String(session.playlistId) : null,
    startedAt,
    endedAt: Number.isFinite(endedAt) && endedAt >= startedAt ? endedAt : startedAt,
    watchedFrom: Number.isFinite(session.watchedFrom) ? Math.max(0, session.watchedFrom) : 0,
    watchedTo: Number.isFinite(session.watchedTo) ? Math.max(0, session.watchedTo) : 0,
    secondsSpent: Number.isFinite(session.secondsSpent) ? Math.max(0, session.secondsSpent) : 0,
  };
}

function normalizeBookmark(bookmark) {
  if (!bookmark || typeof bookmark !== "object") return null;
  const time = Number(bookmark.time);
  if (!Number.isFinite(time) || time < 0) return null;
  return {
    id: String(bookmark.id || `${Math.round(time)}-${Date.now()}`),
    time: Math.floor(time),
    label: String(bookmark.label || "Bookmark").trim().slice(0, 80) || "Bookmark",
    createdAt: Number.isFinite(bookmark.createdAt) ? bookmark.createdAt : Date.now(),
  };
}

export function normalizeVideoProgress(progress) {
  const watchedSeconds = Number.isFinite(progress?.watchedSeconds)
    ? Math.max(0, progress.watchedSeconds)
    : 0;
  const duration = Number.isFinite(progress?.duration)
    ? Math.max(0, progress.duration)
    : 0;
  const lastPosition = Number.isFinite(progress?.lastPosition)
    ? Math.max(0, progress.lastPosition)
    : watchedSeconds;
  const totalTimeSpent = Number.isFinite(progress?.totalTimeSpent)
    ? Math.max(0, progress.totalTimeSpent)
    : watchedSeconds;
  const sessions = Array.isArray(progress?.sessions)
    ? progress.sessions.map(normalizeSession).filter(Boolean)
    : [];
  const bookmarks = Array.isArray(progress?.bookmarks)
    ? progress.bookmarks.map(normalizeBookmark).filter(Boolean).sort((a, b) => a.time - b.time)
    : [];
  const firstWatchedAt = Number.isFinite(progress?.firstWatchedAt)
    ? progress.firstWatchedAt
    : sessions[0]?.startedAt || null;
  const lastWatchedAt = Number.isFinite(progress?.lastWatchedAt)
    ? progress.lastWatchedAt
    : sessions[sessions.length - 1]?.endedAt || null;
  const completedAt = Number.isFinite(progress?.completedAt)
    ? progress.completedAt
    : null;

  return {
    watchedSeconds,
    lastPosition,
    duration,
    totalTimeSpent,
    firstWatchedAt,
    lastWatchedAt,
    completedAt,
    sessions,
    bookmarks,
  };
}

export function addVideoBookmark(videoId, { time, label }) {
  if (!videoId) return [];
  const allProgress = readJson(VIDEO_PROGRESS_KEY, {});
  const previous = normalizeVideoProgress(allProgress?.[videoId]);
  const nextBookmark = normalizeBookmark({
    id: `bm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    time,
    label,
    createdAt: Date.now(),
  });
  if (!nextBookmark) return previous.bookmarks;
  const nextBookmarks = [...previous.bookmarks, nextBookmark]
    .sort((a, b) => a.time - b.time)
    .slice(0, 40);
  writeJson(VIDEO_PROGRESS_KEY, {
    ...allProgress,
    [videoId]: { ...previous, bookmarks: nextBookmarks },
  });
  syncAccountData();
  return nextBookmarks;
}

export function removeVideoBookmark(videoId, bookmarkId) {
  if (!videoId) return [];
  const allProgress = readJson(VIDEO_PROGRESS_KEY, {});
  const previous = normalizeVideoProgress(allProgress?.[videoId]);
  const nextBookmarks = previous.bookmarks.filter((b) => b.id !== bookmarkId);
  writeJson(VIDEO_PROGRESS_KEY, {
    ...allProgress,
    [videoId]: { ...previous, bookmarks: nextBookmarks },
  });
  syncAccountData();
  return nextBookmarks;
}

export function getAllVideoProgress() {
  const raw = readJson(VIDEO_PROGRESS_KEY, {});
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  return Object.fromEntries(
    Object.entries(raw).map(([videoId, progress]) => [videoId, normalizeVideoProgress(progress)]),
  );
}

export function getVideoProgress(videoId) {
  const allProgress = readJson(VIDEO_PROGRESS_KEY, {});
  return normalizeVideoProgress(allProgress?.[videoId]);
}

export function setVideoProgress(
  videoId,
  watchedSeconds,
  duration,
  { replace = false, markComplete = false, markIncomplete = false, flush = false } = {},
) {
  if (!videoId) return normalizeVideoProgress(null);
  const allProgress = readJson(VIDEO_PROGRESS_KEY, {});
  const previous = normalizeVideoProgress(allProgress?.[videoId]);
  const safeDuration = Number.isFinite(duration) && duration > 0 ? Math.max(0, duration) : previous.duration;
  const safeSeconds = Number.isFinite(watchedSeconds) ? Math.max(0, watchedSeconds) : previous.watchedSeconds;
  const now = Date.now();
  const next = {
    ...previous,
    watchedSeconds: Math.min(
      replace ? safeSeconds : Math.max(previous.watchedSeconds, safeSeconds),
      safeDuration || Infinity,
    ),
    lastPosition: safeDuration > 0 ? Math.min(safeSeconds, safeDuration) : safeSeconds,
    duration: safeDuration,
    completedAt: markComplete ? now : markIncomplete ? null : previous.completedAt,
    lastWatchedAt: markComplete ? (previous.lastWatchedAt || now) : previous.lastWatchedAt,
  };
  writeJson(VIDEO_PROGRESS_KEY, { ...allProgress, [videoId]: next });
  if (flush || markComplete || markIncomplete) syncAccountData();
  return next;
}

export function recordStudySessionTick(
  videoId,
  { playlistId = null, currentTime = 0, duration = 0, deltaSeconds = 0, isComplete = false, flush = false } = {},
) {
  if (!videoId) return normalizeVideoProgress(null);
  const allProgress = readJson(VIDEO_PROGRESS_KEY, {});
  const previous = normalizeVideoProgress(allProgress?.[videoId]);
  const safeDuration = Number.isFinite(duration) && duration > 0 ? Math.max(0, duration) : previous.duration;
  const safeTime = Number.isFinite(currentTime) ? Math.max(0, currentTime) : previous.lastPosition;
  const clampedTime = safeDuration > 0 ? Math.min(safeTime, safeDuration) : safeTime;
  const safeDelta = Number.isFinite(deltaSeconds) && deltaSeconds > 0 ? Math.min(deltaSeconds, 5) : 0;
  const now = Date.now();

  const nextSessions = [...previous.sessions];
  if (safeDelta > 0) {
    const lastSession = nextSessions[nextSessions.length - 1];
    const canCoalesce =
      lastSession &&
      (lastSession.playlistId || null) === (playlistId || null) &&
      now - lastSession.endedAt <= SESSION_COALESCE_MS &&
      isSameLocalDay(lastSession.endedAt, now);

    if (canCoalesce) {
      nextSessions[nextSessions.length - 1] = {
        ...lastSession,
        endedAt: now,
        watchedTo: clampedTime,
        secondsSpent: lastSession.secondsSpent + safeDelta,
      };
    } else {
      nextSessions.push({
        id: `${now}-${Math.random().toString(36).slice(2, 6)}`,
        playlistId: playlistId || null,
        startedAt: Math.max(0, now - Math.round(safeDelta * 1000)),
        endedAt: now,
        watchedFrom: Math.max(0, clampedTime - safeDelta),
        watchedTo: clampedTime,
        secondsSpent: safeDelta,
      });
    }
  }

  const trimmedSessions =
    nextSessions.length > MAX_SESSIONS_PER_VIDEO
      ? nextSessions.slice(nextSessions.length - MAX_SESSIONS_PER_VIDEO)
      : nextSessions;

  const next = {
    ...previous,
    watchedSeconds: isComplete && safeDuration > 0
      ? safeDuration
      : Math.min(Math.max(previous.watchedSeconds, clampedTime), safeDuration || Infinity),
    lastPosition: clampedTime,
    duration: safeDuration,
    totalTimeSpent: previous.totalTimeSpent + safeDelta,
    firstWatchedAt: safeDelta > 0 ? (previous.firstWatchedAt || now) : previous.firstWatchedAt,
    lastWatchedAt: safeDelta > 0 ? now : previous.lastWatchedAt,
    sessions: trimmedSessions,
  };

  writeJson(VIDEO_PROGRESS_KEY, { ...allProgress, [videoId]: next });
  if (flush || (safeDelta > 0 && now - lastSyncAt >= PERIODIC_SYNC_INTERVAL_MS)) {
    syncAccountData();
  }
  return next;
}

export function getPlaylistStudyStats(
  playlist,
  { completedData, allProgress, notesMap, cachedDurations } = {},
) {
  if (!playlist) return null;
  const resolvedCompletedData = completedData || getCompletedDataSafe();
  const resolvedProgress = allProgress || getAllVideoProgress();
  const resolvedNotes = notesMap || getNotesForPlaylist(playlist.playlistId);
  const resolvedDurations = cachedDurations || {};
  const completedIndices = new Set(resolvedCompletedData[playlist.playlistId] || []);

  let totalDurationSeconds = 0;
  let watchedDurationSeconds = 0;
  let totalTimeSpentSeconds = 0;
  let completedCount = 0;
  let inProgressCount = 0;
  let notStartedCount = 0;
  let knownDurationCount = 0;
  let firstStudiedAt = null;
  let lastStudiedAt = null;
  const activeDayKeys = new Set();
  const allSessions = [];

  const lectures = (playlist.videos || []).map((video, index) => {
    const progress = normalizeVideoProgress(resolvedProgress[video.videoId]);
    const duration = progress.duration > 0
      ? progress.duration
      : Number(resolvedDurations[video.videoId]) > 0
        ? Number(resolvedDurations[video.videoId])
        : 0;
    const isDone = completedIndices.has(index);
    const watchedSeconds = isDone && duration > 0
      ? duration
      : duration > 0
        ? Math.min(progress.watchedSeconds, duration)
        : progress.watchedSeconds;
    const remainingSeconds = isDone
      ? 0
      : duration > 0
        ? Math.max(0, duration - watchedSeconds)
        : 0;
    const percent = isDone
      ? 100
      : duration > 0
        ? Math.min(100, Math.round((watchedSeconds / duration) * 100))
        : 0;
    const status = isDone
      ? "completed"
      : watchedSeconds > 0 || progress.totalTimeSpent > 0 || progress.sessions.length > 0
        ? "in-progress"
        : "not-started";

    if (status === "completed") completedCount += 1;
    else if (status === "in-progress") inProgressCount += 1;
    else notStartedCount += 1;

    if (duration > 0) {
      knownDurationCount += 1;
      totalDurationSeconds += duration;
      watchedDurationSeconds += Math.min(watchedSeconds, duration);
    } else {
      watchedDurationSeconds += watchedSeconds;
    }

    const effectiveTimeSpent = Math.max(progress.totalTimeSpent, watchedSeconds);
    totalTimeSpentSeconds += effectiveTimeSpent;

    if (progress.firstWatchedAt && (!firstStudiedAt || progress.firstWatchedAt < firstStudiedAt)) {
      firstStudiedAt = progress.firstWatchedAt;
    }
    const latestActivity = progress.lastWatchedAt || progress.completedAt;
    if (latestActivity && (!lastStudiedAt || latestActivity > lastStudiedAt)) {
      lastStudiedAt = latestActivity;
    }

    for (const session of progress.sessions) {
      const d = new Date(session.startedAt);
      activeDayKeys.add(`${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`);
      allSessions.push({
        ...session,
        videoIndex: index,
        videoId: video.videoId,
        videoTitle: video.title,
        videoDuration: duration,
      });
    }

    return {
      index,
      videoId: video.videoId,
      title: video.title,
      status,
      isDone,
      watchedSeconds,
      lastPosition: progress.lastPosition,
      remainingSeconds,
      duration,
      percent,
      totalTimeSpent: effectiveTimeSpent,
      firstWatchedAt: progress.firstWatchedAt,
      lastWatchedAt: progress.lastWatchedAt,
      completedAt: progress.completedAt,
      sessionCount: progress.sessions.length,
      sessions: [...progress.sessions].sort((a, b) => b.startedAt - a.startedAt),
      note: resolvedNotes[index] || "",
    };
  });

  allSessions.sort((a, b) => b.startedAt - a.startedAt);
  const totalLectures = lectures.length;
  const completionPercent = totalLectures === 0 ? 0 : Math.round((completedCount / totalLectures) * 100);
  const remainingDurationSeconds = Math.max(0, totalDurationSeconds - watchedDurationSeconds);
  const durationPercent = totalDurationSeconds > 0
    ? Math.min(100, Math.round((watchedDurationSeconds / totalDurationSeconds) * 100))
    : completionPercent;
  const notesCount = lectures.filter((lecture) => Boolean(noteToPlainText(lecture.note).trim())).length;

  return {
    playlist,
    totalLectures,
    completedCount,
    inProgressCount,
    notStartedCount,
    completionPercent,
    knownDurationCount,
    totalDurationSeconds,
    watchedDurationSeconds,
    remainingDurationSeconds,
    durationPercent,
    totalTimeSpentSeconds,
    firstStudiedAt,
    lastStudiedAt,
    totalSessions: allSessions.length,
    activeStudyDays: activeDayKeys.size,
    notesCount,
    sessions: allSessions,
    lectures,
  };
}

/* ─── Daily Study Goal & Streak Telemetry ─── */
export function getDailyGoalMinutes() {
  const value = Number(readJson(DAILY_GOAL_KEY, 45));
  return Number.isFinite(value) && value >= 5 && value <= 480 ? Math.round(value) : 45;
}

export function setDailyGoalMinutes(minutes) {
  const safe = Number.isFinite(Number(minutes))
    ? Math.max(5, Math.min(480, Math.round(Number(minutes))))
    : 45;
  writeJson(DAILY_GOAL_KEY, safe);
  syncAccountData();
  return safe;
}

function localDayStartMs(ms) {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

export function getStudyTelemetry(playlists = []) {
  const allProgress = getAllVideoProgress();
  const completedData = getCompletedDataSafe();
  const todayStart = localDayStartMs(Date.now());
  const oneDayMs = 24 * 60 * 60 * 1000;
  const activeDayStarts = new Set();
  let todaySeconds = 0;

  for (const prog of Object.values(allProgress)) {
    for (const session of prog.sessions || []) {
      const dayStart = localDayStartMs(session.startedAt);
      activeDayStarts.add(dayStart);
      if (dayStart === todayStart) {
        todaySeconds += session.secondsSpent || 0;
      }
    }
  }

  let streakDays = 0;
  let cursor = activeDayStarts.has(todayStart)
    ? todayStart
    : activeDayStarts.has(todayStart - oneDayMs)
      ? todayStart - oneDayMs
      : null;

  while (cursor !== null && activeDayStarts.has(cursor)) {
    streakDays += 1;
    cursor -= oneDayMs;
  }

  let lastWatched = null;
  let latestTimestamp = 0;
  for (const playlist of playlists) {
    const completedSet = new Set(completedData[playlist.playlistId] || []);
    (playlist.videos || []).forEach((video, index) => {
      const prog = allProgress[video.videoId];
      if (!prog) return;
      const activityTs = prog.lastWatchedAt || 0;
      if (activityTs > latestTimestamp && !completedSet.has(index)) {
        latestTimestamp = activityTs;
        lastWatched = { playlist, videoIndex: index, video, progress: prog };
      }
    });
  }

  // Fallback to most recently watched even if completed, or first playlist's first incomplete
  if (!lastWatched && playlists.length > 0) {
    for (const playlist of playlists) {
      const completedSet = new Set(completedData[playlist.playlistId] || []);
      const idx = (playlist.videos || []).findIndex((_, i) => !completedSet.has(i));
      if (idx >= 0) {
        const video = playlist.videos[idx];
        lastWatched = {
          playlist,
          videoIndex: idx,
          video,
          progress: allProgress[video.videoId] || normalizeVideoProgress(null),
        };
        break;
      }
    }
  }

  return {
    todaySeconds: Math.round(todaySeconds),
    streakDays,
    activeDaysTotal: activeDayStarts.size,
    dailyGoalMinutes: getDailyGoalMinutes(),
    lastWatched,
  };
}

/* ─── Data sync ─── */
export function getLocalData() { return { currentPlaylist: getCurrentPlaylist(), savedPlaylists: getSavedPlaylists(), completedVideos: getCompletedDataSafe(), favorites: getFavorites(), notes: getAllNotes(), videoProgress: readJson(VIDEO_PROGRESS_KEY, {}), learningLadder: getLearningLadder(), dailyGoalMinutes: getDailyGoalMinutes() }; }
export function hasLocalData(data) { return Boolean(data?.currentPlaylist || data?.savedPlaylists?.length || Object.keys(data?.completedVideos || {}).length); }
export function hydrateLocalData(data, options = {}) {
  const preserveCurrent = options?.preserveCurrentPlaylist && Boolean(getCurrentPlaylist());
  if (!preserveCurrent) {
    writeJson(CURRENT_PLAYLIST_KEY, data?.currentPlaylist || null);
  }
  if (Array.isArray(data?.savedPlaylists)) writeJson(SAVED_PLAYLISTS_KEY, data.savedPlaylists);
  writeJson(COMPLETED_VIDEOS_KEY, data?.completedVideos || {});
  if (data?.favorites) writeJson(FAVORITES_KEY, data.favorites);
  if (data?.notes) writeJson(NOTES_KEY, data.notes);
  if (data?.videoProgress) writeJson(VIDEO_PROGRESS_KEY, data.videoProgress);
  if (data?.learningLadder) writeJson(LEARNING_LADDER_KEY, data.learningLadder);
  if (Number.isFinite(Number(data?.dailyGoalMinutes))) writeJson(DAILY_GOAL_KEY, Number(data.dailyGoalMinutes));
}
