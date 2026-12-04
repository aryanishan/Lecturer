const API_KEY =
  import.meta.env.VITE_YOUTUBE_API_KEY ||
  "AIzaSyDvCqcPf09hiBeXscXkFLTpe86HPvttVFo";

export function extractPlaylistId(input) {
  const raw = input.trim();
  if (!raw) return null;

  try {
    const url = new URL(raw);
    const id = url.searchParams.get("list");
    if (id) return id;
  } catch {
    if (raw.includes("list=")) {
      return raw.split("list=")[1]?.split("&")[0] || null;
    }
  }

  return raw.length > 10 ? raw : null;
}

export function extractVideoId(input) {
  const raw = input.trim();
  if (!raw) return null;

  try {
    const url = new URL(raw);
    const host = url.hostname.replace(/^www\./, "");
    if (host === "youtu.be") return url.pathname.split("/").filter(Boolean)[0] || null;
    if (host.endsWith("youtube.com")) {
      const watchId = url.searchParams.get("v");
      if (watchId) return watchId;
      const parts = url.pathname.split("/").filter(Boolean);
      if (["shorts", "embed", "live"].includes(parts[0])) return parts[1] || null;
    }
  } catch {
    // A bare YouTube video id is also a convenient input format.
  }

  return /^[A-Za-z0-9_-]{11}$/.test(raw) ? raw : null;
}

async function requestJson(url) {
  const response = await fetch(url);
  const data = await response.json();

  if (!response.ok || data.error) {
    throw new Error(data.error?.message || "YouTube API request failed");
  }

  return data;
}

export async function fetchPlaylistVideos(playlistId) {
  const videos = [];
  let nextPageToken = "";

  do {
    const params = new URLSearchParams({
      part: "snippet",
      maxResults: "50",
      playlistId,
      key: API_KEY,
    });

    if (nextPageToken) params.set("pageToken", nextPageToken);

    const data = await requestJson(
      `https://www.googleapis.com/youtube/v3/playlistItems?${params}`,
    );

    if (!Array.isArray(data.items)) {
      throw new Error("Invalid playlist response");
    }

    videos.push(
      ...data.items
        .map((item) => ({
          title: item.snippet?.title || "Untitled lecture",
          videoId: item.snippet?.resourceId?.videoId,
        }))
        .filter((video) => Boolean(video.videoId)),
    );

    nextPageToken = data.nextPageToken || "";
  } while (nextPageToken);

  return videos;
}

export async function fetchPlaylistTitle(playlistId) {
  const params = new URLSearchParams({
    part: "snippet",
    id: playlistId,
    key: API_KEY,
  });

  try {
    const data = await requestJson(
      `https://www.googleapis.com/youtube/v3/playlists?${params}`,
    );
    return data.items?.[0]?.snippet?.title || `Playlist - ${playlistId}`;
  } catch {
    return `Playlist - ${playlistId}`;
  }
}

export async function fetchVideoDetails(videoId) {
  const params = new URLSearchParams({
    part: "snippet",
    id: videoId,
    key: API_KEY,
  });
  const data = await requestJson(
    `https://www.googleapis.com/youtube/v3/videos?${params}`,
  );
  const snippet = data.items?.[0]?.snippet;
  if (!snippet) throw new Error("Video was not found");
  return {
    title: snippet.title || "Untitled video",
    channelTitle: snippet.channelTitle || "YouTube Creator",
  };
}

/* ─── Video durations ─── */

const DURATION_CACHE_KEY = "studyshelf-video-durations";

export function getCachedVideoDurations() {
  try {
    if (typeof window === "undefined" || !window.localStorage) return {};
    const raw = window.localStorage.getItem(DURATION_CACHE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function writeCachedVideoDurations(durations) {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem(DURATION_CACHE_KEY, JSON.stringify(durations));
    }
  } catch {
    // Ignore storage quota errors for non-critical cache
  }
}

function parseISO8601Duration(iso) {
  const match = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return 0;
  const hours = parseInt(match[1] || "0", 10);
  const minutes = parseInt(match[2] || "0", 10);
  const seconds = parseInt(match[3] || "0", 10);
  return hours * 3600 + minutes * 60 + seconds;
}

export function formatDuration(totalSeconds) {
  if (!totalSeconds || totalSeconds <= 0) return "";
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = Math.floor(totalSeconds % 60);
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function formatHumanDuration(totalSeconds) {
  const safe = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  if (safe === 0) return "0m";
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) return m > 0 ? `${h}h ${m}m` : `${h}h`;
  if (m > 0) return s > 0 && m < 10 ? `${m}m ${s}s` : `${m}m`;
  return `${s}s`;
}

export async function fetchVideoDurations(videoIds) {
  const cached = getCachedVideoDurations();
  const durations = { ...cached };
  if (!videoIds || videoIds.length === 0) return durations;

  const missingIds = [...new Set(videoIds.filter((id) => Boolean(id) && !(Number(cached[id]) > 0)))];
  if (missingIds.length === 0) return durations;

  const batchSize = 50;
  let updated = false;

  for (let i = 0; i < missingIds.length; i += batchSize) {
    const batch = missingIds.slice(i, i + batchSize);
    const params = new URLSearchParams({
      part: "contentDetails",
      id: batch.join(","),
      key: API_KEY,
    });

    try {
      const data = await requestJson(
        `https://www.googleapis.com/youtube/v3/videos?${params}`,
      );
      if (Array.isArray(data.items)) {
        for (const item of data.items) {
          const dur = item.contentDetails?.duration;
          if (dur) {
            durations[item.id] = parseISO8601Duration(dur);
            updated = true;
          }
        }
      }
    } catch {
      // If a batch fails, skip it — durations are non-critical
    }
  }

  if (updated) writeCachedVideoDurations(durations);

  return durations;
}
