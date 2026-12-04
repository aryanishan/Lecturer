export function formatClockSeconds(seconds) {
  const safe = Math.max(0, Math.floor(Number(seconds) || 0));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function formatDateTime(timestamp) {
  if (!timestamp) return "Never";
  return new Date(timestamp).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatTimeOnly(timestamp) {
  if (!timestamp) return "";
  return new Date(timestamp).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatDayHeading(timestamp) {
  const date = new Date(timestamp);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfTarget = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const dayDiff = Math.round((startOfToday - startOfTarget) / (24 * 60 * 60 * 1000));
  if (dayDiff === 0) return "Today";
  if (dayDiff === 1) return "Yesterday";
  return date.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function getLocalDayKey(timestamp) {
  const d = new Date(timestamp);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function getCourseLabel(playlist) {
  const courseText = [
    playlist?.playlistTitle,
    ...(playlist?.videos || []).slice(0, 12).map((video) => video?.title),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  const courseLabels = [
    ["DSA", /\bdsa\b|data structures?|algorithms?/],
    ["DBMS", /\bdbms\b|database management|databases?/],
    ["SQL", /\bsql\b|mysql|postgresql|oracle sql/],
    ["OS", /operating systems?|\bos\b/],
    ["CN", /computer networks?|networking|\bcn\b/],
    ["OOPS", /object[ -]?oriented|\boops?\b|\bc\+\+\b/],
    ["WEB DEV", /web development|\bhtml\b|\bcss\b|react\b|angular\b|vue\b/],
    ["AI / ML", /artificial intelligence|machine learning|deep learning|\bai\b|\bml\b/],
    ["PYTHON", /\bpython\b/],
    ["JAVA", /\bjava\b/],
    ["JS", /javascript|typescript|\bnode\.?js\b/],
    ["C", /\bc programming\b|\bc language\b/],
  ];

  return courseLabels.find(([, pattern]) => pattern.test(courseText))?.[0] || "COURSE";
}
