import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Bookmark,
  Captions,
  HelpCircle,
  Keyboard,
  Maximize,
  Minimize,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
} from "lucide-react";
import { formatClockSeconds } from "../utils/formatters";
import { formatHumanDuration } from "../services/youtube";

let youTubeApiPromise;

function loadYouTubeApi() {
  if (typeof window !== "undefined" && window.YT?.Player) {
    return Promise.resolve(window.YT);
  }
  if (youTubeApiPromise) return youTubeApiPromise;

  youTubeApiPromise = new Promise((resolve, reject) => {
    const existingScript = document.querySelector('script[data-studyshelf-youtube-api]');
    const previousReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previousReady?.();
      resolve(window.YT);
    };

    if (existingScript) return;
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.async = true;
    script.dataset.studyshelfYoutubeApi = "true";
    script.onerror = () => reject(new Error("Unable to load the YouTube player."));
    document.head.appendChild(script);
  });

  return youTubeApiPromise;
}

const DEFAULT_SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

export default function StudioVideoPlayer({
  video,
  lectureNumberLabel,
  startSeconds = 0,
  playbackRate = 1,
  onPlaybackRateChange,
  onProgress,
  onEnded,
  bookmarks = [],
  noteTimestamps = [],
  onAddBookmark,
  playerHandleRef,
}) {
  const containerRef = useRef(null);
  const mountRef = useRef(null);
  const scrubberRef = useRef(null);
  const playerRef = useRef(null);
  const onProgressRef = useRef(onProgress);
  const onEndedRef = useRef(onEnded);
  const playbackRateRef = useRef(playbackRate);
  const loopRef = useRef({ a: null, b: null });

  onProgressRef.current = onProgress;
  onEndedRef.current = onEnded;
  playbackRateRef.current = playbackRate;

  const [isReady, setIsReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  const [currentTime, setCurrentTime] = useState(startSeconds || 0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(100);
  const [isMuted, setIsMuted] = useState(false);
  const [availableRates, setAvailableRates] = useState(DEFAULT_SPEEDS);
  const [captionsOn, setCaptionsOn] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [hoverTime, setHoverTime] = useState(null);
  const [hoverPercent, setHoverPercent] = useState(0);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [loopA, setLoopA] = useState(null);
  const [loopB, setLoopB] = useState(null);
  const [activePopover, setActivePopover] = useState(null); // "speed" | "shortcuts" | null
  const [seekFeedback, setSeekFeedback] = useState(null); // { label, side }
  const [playerError, setPlayerError] = useState("");
  const feedbackTimerRef = useRef(null);

  const normalRates = useMemo(() => {
    const filtered = availableRates.filter((r) => r > 0 && r <= 2);
    return filtered.length > 0 ? filtered : DEFAULT_SPEEDS;
  }, [availableRates]);

  loopRef.current = { a: loopA, b: loopB };

  function showFeedback(label, side = "center") {
    window.clearTimeout(feedbackTimerRef.current);
    setSeekFeedback({ label, side });
    feedbackTimerRef.current = window.setTimeout(() => setSeekFeedback(null), 650);
  }

  // Sync playback rate changes to YT player
  useEffect(() => {
    try {
      playerRef.current?.setPlaybackRate?.(playbackRate);
    } catch {
      // Ignore before ready
    }
  }, [playbackRate]);

  // Listen to fullscreen changes
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  // Reset per-video transient state when video changes
  useEffect(() => {
    setIsReady(false);
    setIsPlaying(false);
    setHasStarted(false);
    setCurrentTime(startSeconds || 0);
    setDuration(0);
    setLoopA(null);
    setLoopB(null);
    setActivePopover(null);
    setPlayerError("");
  }, [video.videoId]);

  // Initialize YouTube IFrame Player (chromeless: controls=0)
  useEffect(() => {
    let player;
    let pollInterval;
    let isDisposed = false;
    let playingFlag = false;
    let lastTickAt = 0;

    const getSnap = () => ({
      dur: Number(player?.getDuration?.()) || 0,
      cur: Number(player?.getCurrentTime?.()) || 0,
    });

    const applyIframeReferrer = (targetPlayer) => {
      try {
        const iframe = targetPlayer?.getIframe?.();
        if (iframe) {
          iframe.referrerPolicy = "strict-origin-when-cross-origin";
          iframe.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
        }
      } catch {
        // Ignore cross-origin frame quirks
      }
    };

    const handleReady = () => {
      if (isDisposed) return;
      applyIframeReferrer(player);
      setIsReady(true);
      setPlayerError("");
      try {
        const rates = player?.getAvailablePlaybackRates?.();
        if (Array.isArray(rates) && rates.length > 0) {
          setAvailableRates(rates);
        }
        player?.setPlaybackRate?.(playbackRateRef.current);
        const vol = Number(player?.getVolume?.());
        if (Number.isFinite(vol)) setVolume(vol);
        setIsMuted(Boolean(player?.isMuted?.()));
      } catch {
        // Ignore API quirks
      }
      const { dur, cur } = getSnap();
      if (dur > 0) {
        setDuration(dur);
        setCurrentTime(cur);
        onProgressRef.current(cur, dur, { event: "ready", deltaSeconds: 0, flush: false });
      }
    };

    const tick = (flush = false) => {
      const now = Date.now();
      const deltaSeconds = playingFlag && lastTickAt > 0
        ? Math.max(0, Math.min(3, (now - lastTickAt) / 1000))
        : 0;
      if (playingFlag) lastTickAt = now;
      const { dur, cur } = getSnap();

      // Check A-B Loop bounds
      const { a, b } = loopRef.current;
      if (playingFlag && a !== null && b !== null && b > a && cur >= b) {
        try {
          player?.seekTo?.(a, true);
          setCurrentTime(a);
          return;
        } catch {
          // Ignore seek errors
        }
      }

      if (dur > 0) {
        setDuration(dur);
        setCurrentTime(cur);
        onProgressRef.current(cur, dur, {
          event: flush ? "flush" : "tick",
          deltaSeconds,
          flush,
        });
      }
    };

    const startLoop = () => {
      window.clearInterval(pollInterval);
      playingFlag = true;
      setIsPlaying(true);
      setHasStarted(true);
      lastTickAt = Date.now();
      try {
        player?.setPlaybackRate?.(playbackRateRef.current);
      } catch {
        // Ignore
      }
      pollInterval = window.setInterval(() => tick(false), 350);
    };

    const stopLoop = () => {
      tick(true);
      playingFlag = false;
      setIsPlaying(false);
      lastTickAt = 0;
      window.clearInterval(pollInterval);
    };

    const handlePageHide = () => {
      if (playingFlag) stopLoop();
    };
    window.addEventListener("pagehide", handlePageHide);

    loadYouTubeApi()
      .then((YT) => {
        if (isDisposed || !mountRef.current) return;
        const safeStart =
          Number.isFinite(startSeconds) && startSeconds >= 1 ? Math.floor(startSeconds) : undefined;
        player = new YT.Player(mountRef.current, {
          videoId: video.videoId,
          host: "https://www.youtube.com",
          playerVars: {
            autoplay: 1,
            controls: 0,
            disablekb: 1,
            enablejsapi: 1,
            origin: window.location.origin,
            modestbranding: 1,
            iv_load_policy: 3,
            rel: 0,
            fs: 0,
            playsinline: 1,
            start: safeStart,
          },
          events: {
            onReady: handleReady,
            onError: (event) => {
              const code = Number(event?.data);
              if (code === 153) {
                setPlayerError("YouTube blocked embed playback (Error 153: missing site referrer).");
              } else if (code === 101 || code === 150) {
                setPlayerError("The video owner disabled embedded playback on external websites.");
              } else if (code === 100) {
                setPlayerError("This lecture video is unavailable or private on YouTube.");
              } else {
                setPlayerError(`YouTube player failed to load (Error ${code || "unknown"}).`);
              }
            },
            onStateChange: (event) => {
              if (event.data === YT.PlayerState.PLAYING) startLoop();
              if (event.data === YT.PlayerState.PAUSED) stopLoop();
              if (event.data === YT.PlayerState.ENDED) {
                stopLoop();
                onEndedRef.current?.();
              }
            },
          },
        });
        applyIframeReferrer(player);
        playerRef.current = player;
        if (playerHandleRef) playerHandleRef.current = player;
      })
      .catch(() => {
        if (!isDisposed) {
          setPlayerError("Unable to load the YouTube player script. Check ad blockers or network access.");
        }
      });

    return () => {
      window.removeEventListener("pagehide", handlePageHide);
      if (playingFlag) stopLoop();
      isDisposed = true;
      window.clearInterval(pollInterval);
      window.clearTimeout(feedbackTimerRef.current);
      if (playerHandleRef) playerHandleRef.current = null;
      playerRef.current = null;
      player?.destroy?.();
    };
  }, [video.videoId]);

  // Transport Actions
  function togglePlayPause() {
    const player = playerRef.current;
    if (!player) return;
    try {
      if (isPlaying) {
        player.pauseVideo();
        showFeedback("Paused", "center");
      } else {
        player.playVideo();
        showFeedback("Playing", "center");
      }
    } catch {
      // Ignore before ready
    }
  }

  function seekTo(seconds, feedbackLabel = null, side = "center") {
    const player = playerRef.current;
    if (!player) return;
    const clamped = duration > 0 ? Math.max(0, Math.min(duration - 0.5, seconds)) : Math.max(0, seconds);
    try {
      player.seekTo(clamped, true);
      setCurrentTime(clamped);
      if (feedbackLabel) showFeedback(feedbackLabel, side);
    } catch {
      // Ignore
    }
  }

  function skipBy(delta) {
    const cur = Number(playerRef.current?.getCurrentTime?.()) || currentTime;
    seekTo(cur + delta, delta > 0 ? `+${delta}s` : `${delta}s`, delta > 0 ? "right" : "left");
  }

  function handleVolumeChange(nextVol) {
    const v = Math.max(0, Math.min(100, Number(nextVol)));
    setVolume(v);
    try {
      playerRef.current?.setVolume?.(v);
      if (v === 0) {
        playerRef.current?.mute?.();
        setIsMuted(true);
      } else {
        if (isMuted) playerRef.current?.unMute?.();
        setIsMuted(false);
      }
    } catch {
      // Ignore
    }
  }

  function toggleMute() {
    try {
      if (isMuted) {
        playerRef.current?.unMute?.();
        setIsMuted(false);
        if (volume === 0) {
          playerRef.current?.setVolume?.(70);
          setVolume(70);
        }
      } else {
        playerRef.current?.mute?.();
        setIsMuted(true);
      }
    } catch {
      // Ignore
    }
  }

  function toggleCaptions() {
    const next = !captionsOn;
    setCaptionsOn(next);
    try {
      if (next) {
        playerRef.current?.loadModule?.("captions");
        playerRef.current?.setOption?.("captions", "reload", true);
      } else {
        playerRef.current?.unloadModule?.("captions");
      }
    } catch {
      // Captions may not be available on every video
    }
  }

  function toggleFullscreen() {
    const target = containerRef.current;
    if (!target) return;
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    } else {
      target.requestFullscreen?.().catch(() => {});
    }
  }

  function handleLoopAction() {
    const cur = Number(playerRef.current?.getCurrentTime?.()) || currentTime;
    if (loopA === null) {
      setLoopA(cur);
      setLoopB(null);
      showFeedback(`Loop A: ${formatClockSeconds(cur)}`, "center");
    } else if (loopB === null) {
      const start = Math.min(loopA, cur);
      const end = Math.max(loopA, cur);
      if (end - start < 2) {
        setLoopA(null);
        setLoopB(null);
        return;
      }
      setLoopA(start);
      setLoopB(end);
      seekTo(start, `Looping ${formatClockSeconds(start)}–${formatClockSeconds(end)}`, "center");
    } else {
      setLoopA(null);
      setLoopB(null);
      showFeedback("Loop cleared", "center");
    }
  }

  function handlePinBookmark() {
    const cur = Math.floor(Number(playerRef.current?.getCurrentTime?.()) || currentTime);
    onAddBookmark?.(cur);
    showFeedback(`Pinned @ ${formatClockSeconds(cur)}`, "center");
  }

  function applyPlaybackSpeed(rate, { closePopover = false } = {}) {
    onPlaybackRateChange?.(rate);
    showFeedback(`${rate}x speed`, "center");
    if (closePopover) setActivePopover(null);
  }

  function stepSpeed(direction) {
    const idx = normalRates.indexOf(playbackRate);
    const currentIdx = idx >= 0 ? idx : normalRates.findIndex((r) => r >= playbackRate);
    const nextIdx = Math.max(0, Math.min(normalRates.length - 1, (currentIdx >= 0 ? currentIdx : 3) + direction));
    applyPlaybackSpeed(normalRates[nextIdx]);
  }

  // Player Keyboard Shortcuts
  useEffect(() => {
    const isEditableElement = (el) => {
      if (!el || typeof el !== "object") return false;
      const tag = el.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
      if (el.isContentEditable) return true;
      return Boolean(
        el.closest?.('[contenteditable="true"], [contenteditable=""], [contenteditable="plaintext-only"]')
      );
    };

    const onKeyDown = (e) => {
      if (isEditableElement(e.target) || isEditableElement(document.activeElement)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const key = e.key.toLowerCase();

      if (key === " " || key === "k") {
        e.preventDefault();
        togglePlayPause();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        skipBy(e.shiftKey ? -30 : -5);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        skipBy(e.shiftKey ? 30 : 5);
      } else if (key === "j") {
        e.preventDefault();
        skipBy(-10);
      } else if (key === "l") {
        e.preventDefault();
        skipBy(10);
      } else if (e.key === ">" || e.key === ".") {
        e.preventDefault();
        stepSpeed(1);
      } else if (e.key === "<" || e.key === ",") {
        e.preventDefault();
        stepSpeed(-1);
      } else if (key === "p") {
        e.preventDefault();
        handlePinBookmark();
      } else if (key === "c") {
        e.preventDefault();
        toggleFullscreen();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  // Scrubber Geometry & Dragging
  function getTimeFromPointer(clientX) {
    const rect = scrubberRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || duration <= 0) return { pct: 0, time: 0 };
    const pct = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return { pct: pct * 100, time: pct * duration };
  }

  function handleScrubPointerDown(e) {
    e.preventDefault();
    setIsScrubbing(true);
    const { time } = getTimeFromPointer(e.clientX);
    seekTo(time);

    const onMove = (moveEvt) => {
      const { pct, time: t } = getTimeFromPointer(moveEvt.clientX);
      setHoverPercent(pct);
      setHoverTime(t);
      setCurrentTime(t);
    };
    const onUp = (upEvt) => {
      const { time: t } = getTimeFromPointer(upEvt.clientX);
      seekTo(t);
      setIsScrubbing(false);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  function handleSurfaceClick(e) {
    // Allow direct click inside iframe only if autoplay didn't start yet
    if (e.detail === 2) {
      const rect = e.currentTarget.getBoundingClientRect();
      const relX = (e.clientX - rect.left) / rect.width;
      if (relX < 0.3) skipBy(-10);
      else if (relX > 0.7) skipBy(10);
      else toggleFullscreen();
      return;
    }
    togglePlayPause();
  }

  const playedPercent = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const remainingRealSeconds = duration > 0 ? Math.max(0, (duration - currentTime) / (playbackRate || 1)) : 0;

  const loopStartPct = duration > 0 && loopA !== null ? (loopA / duration) * 100 : null;
  const loopEndPct = duration > 0 && loopB !== null ? (loopB / duration) * 100 : null;

  const combinedPins = useMemo(() => {
    if (duration <= 0) return [];
    const list = [
      ...bookmarks.map((b) => ({
        key: b.id,
        time: b.time,
        pct: Math.min(100, (b.time / duration) * 100),
        label: b.label,
        kind: "bookmark",
      })),
      ...noteTimestamps.map((n) => ({
        key: `note-${n.seconds}`,
        time: n.seconds,
        pct: Math.min(100, (n.seconds / duration) * 100),
        label: `Note @ ${n.label}`,
        kind: "note",
      })),
    ];
    return list;
  }, [bookmarks, noteTimestamps, duration]);

  return (
    <div
      ref={containerRef}
      className={`studio-player-shell ${isFullscreen ? "is-fullscreen" : ""} ${isPlaying ? "is-playing" : "is-paused"}`}
    >
      {/* Video Viewport */}
      <div className="studio-viewport">
        <div ref={mountRef} className="youtube-player-host" title={video.title} />

        {playerError && (
          <div className="studio-error-banner" role="alert">
            <p>{playerError}</p>
            <a
              href={`https://www.youtube.com/watch?v=${video.videoId}`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-primary btn-compact"
            >
              Watch on YouTube
            </a>
          </div>
        )}

        {/* Interactive Overlay Layer — shields YouTube's default pause clutter once started */}
        <div
          className={`studio-click-layer ${!hasStarted ? "is-prestart" : ""}`}
          onClick={handleSurfaceClick}
          role="presentation"
        >
          {/* Top Subtle Telemetry HUD — keep left side clear when paused so YouTube's title stays readable */}
          <div className="studio-hud-top" onClick={(e) => e.stopPropagation()}>
            {(isPlaying || isFullscreen) ? (
              <div className="studio-hud-title-group">
                <span className="studio-hud-badge">{lectureNumberLabel}</span>
                <span className="studio-hud-title">{video.title}</span>
              </div>
            ) : <span />}
            <div className="studio-hud-pills">
              {playbackRate !== 1 && (
                <span className="studio-hud-chip is-vermilion">{playbackRate}x</span>
              )}
              {loopA !== null && (
                <span className="studio-hud-chip is-amber">
                  {loopB !== null
                    ? `LOOP ${formatClockSeconds(loopA)}–${formatClockSeconds(loopB)}`
                    : `LOOP A: ${formatClockSeconds(loopA)}`}
                </span>
              )}
            </div>
          </div>

          {/* Center Transient Feedback (only on seek/speed/play toggle) */}
          {seekFeedback && (
            <div className={`studio-feedback-pill side-${seekFeedback.side}`}>
              {seekFeedback.label}
            </div>
          )}

          {/* Clean Corner Paused Indicator — keeps center whiteboard unobstructed */}
          {hasStarted && !isPlaying && (
            <button
              type="button"
              className="studio-paused-pill"
              onClick={(e) => {
                e.stopPropagation();
                togglePlayPause();
              }}
            >
              <Play size={13} fill="currentColor" />
              <span>PAUSED · {formatClockSeconds(currentTime)} · Click to resume</span>
            </button>
          )}
        </div>
      </div>

      {/* Custom Studio Control Deck */}
      <div className="studio-control-deck" onClick={(e) => e.stopPropagation()}>
        {/* Interactive Timeline Scrubber */}
        <div
          ref={scrubberRef}
          className={`studio-scrubber ${isScrubbing ? "is-scrubbing" : ""}`}
          onPointerDown={handleScrubPointerDown}
          onPointerMove={(e) => {
            const { pct, time } = getTimeFromPointer(e.clientX);
            setHoverPercent(pct);
            setHoverTime(time);
          }}
          onPointerLeave={() => setHoverTime(null)}
          role="slider"
          aria-label="Seek lecture timeline"
          aria-valuemin={0}
          aria-valuemax={Math.floor(duration)}
          aria-valuenow={Math.floor(currentTime)}
        >
          <div className="studio-scrubber-track">
            {loopStartPct !== null && loopEndPct !== null && (
              <div
                className="studio-scrubber-loop"
                style={{ left: `${loopStartPct}%`, width: `${Math.max(0.5, loopEndPct - loopStartPct)}%` }}
              />
            )}
            <div className="studio-scrubber-fill" style={{ width: `${playedPercent}%` }} />
          </div>

          {/* Bookmarks & Note Timestamp Pins */}
          {combinedPins.map((pin) => (
            <button
              key={pin.key}
              type="button"
              className={`studio-scrubber-pin kind-${pin.kind}`}
              style={{ left: `${pin.pct}%` }}
              title={`${pin.label} (${formatClockSeconds(pin.time)})`}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                seekTo(pin.time, pin.label);
              }}
            />
          ))}

          <div className="studio-scrubber-thumb" style={{ left: `${playedPercent}%` }} />

          {hoverTime !== null && duration > 0 && (
            <div className="studio-hover-tooltip" style={{ left: `${hoverPercent}%` }}>
              {formatClockSeconds(hoverTime)}
            </div>
          )}
        </div>

        {/* Transport & Power Controls Row */}
        <div className="studio-controls-row">
          <div className="studio-controls-left">
            <button
              type="button"
              className="deck-play-btn"
              onClick={togglePlayPause}
              title={isPlaying ? "Pause (Space)" : "Play (Space)"}
              aria-label={isPlaying ? "Pause" : "Play"}
            >
              {isPlaying ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
            </button>

            <div className="deck-skip-group">
              <button
                type="button"
                className="deck-btn"
                onClick={() => skipBy(-30)}
                title="Rewind 30 seconds (Shift+Left)"
              >
                -30s
              </button>
              <button
                type="button"
                className="deck-btn"
                onClick={() => skipBy(-10)}
                title="Rewind 10 seconds (J)"
              >
                <RotateCcw size={13} /> 10s
              </button>
              <button
                type="button"
                className="deck-btn"
                onClick={() => skipBy(10)}
                title="Forward 10 seconds (L)"
              >
                10s <RotateCw size={13} />
              </button>
              <button
                type="button"
                className="deck-btn"
                onClick={() => skipBy(30)}
                title="Forward 30 seconds (Shift+Right)"
              >
                +30s
              </button>
            </div>

            <div className="deck-volume-group">
              <button
                type="button"
                className="deck-icon-btn"
                onClick={toggleMute}
                title={isMuted ? "Unmute" : "Mute"}
                aria-label={isMuted ? "Unmute" : "Mute"}
              >
                {isMuted || volume === 0 ? <VolumeX size={15} /> : <Volume2 size={15} />}
              </button>
              <input
                type="range"
                min="0"
                max="100"
                value={isMuted ? 0 : volume}
                onChange={(e) => handleVolumeChange(e.target.value)}
                className="deck-volume-slider"
                aria-label="Volume"
              />
            </div>

            <div className="deck-time-readout">
              <strong>{formatClockSeconds(currentTime)}</strong>
              <span>/</span>
              <span>{duration > 0 ? formatClockSeconds(duration) : "0:00"}</span>
              {duration > 0 && remainingRealSeconds > 5 && (
                <em className="deck-eta-pill" title="Remaining watch time at current playback speed">
                  {formatHumanDuration(remainingRealSeconds)} left{playbackRate !== 1 ? ` @ ${playbackRate}x` : ""}
                </em>
              )}
            </div>
          </div>

          <div className="studio-controls-right">
            {/* Speed Selector */}
            <div className="deck-popover-anchor">
              <button
                type="button"
                className={`deck-btn ${playbackRate !== 1 ? "is-accent" : ""}`}
                onClick={() => setActivePopover((p) => (p === "speed" ? null : "speed"))}
                title="Playback Speed (< / >)"
              >
                {playbackRate}x Speed
              </button>
              {activePopover === "speed" && (
                <div className="deck-popover speed-popover">
                  <div className="deck-popover-head">
                    <span>PLAYBACK SPEED</span>
                    <div className="speed-step-btns">
                      <button type="button" onClick={() => stepSpeed(-1)} title="Slower (<)">−</button>
                      <button type="button" onClick={() => stepSpeed(1)} title="Faster (>)">+</button>
                    </div>
                  </div>
                  <div className="speed-grid">
                    {normalRates.map((rate) => (
                      <button
                        key={rate}
                        type="button"
                        className={`speed-grid-btn ${playbackRate === rate ? "is-active" : ""}`}
                        onClick={() => applyPlaybackSpeed(rate, { closePopover: true })}
                      >
                        {rate}x
                      </button>
                    ))}
                  </div>
                  {duration > 0 && (
                    <p className="speed-popover-eta">
                      Finishes in {formatHumanDuration(remainingRealSeconds)} at {playbackRate}x
                    </p>
                  )}
                  <p className="speed-custom-note">
                    YouTube embeds support 0.25x–2x natively.
                  </p>
                </div>
              )}
            </div>

            {/* A-B Loop */}
            <button
              type="button"
              className={`deck-btn ${loopA !== null ? "is-amber" : ""}`}
              onClick={handleLoopAction}
              title={
                loopA === null
                  ? "Set Loop Start (A)"
                  : loopB === null
                    ? "Set Loop End (B)"
                    : "Clear A-B Loop"
              }
            >
              <Repeat size={13} />
              {loopA === null ? "A-B Loop" : loopB === null ? "Set B" : "Clear Loop"}
            </button>

            {/* Quick Pin Bookmark */}
            <button
              type="button"
              className="deck-btn"
              onClick={handlePinBookmark}
              title="Pin bookmark at current timestamp (P)"
            >
              <Bookmark size={13} /> Pin
            </button>

            {/* Captions */}
            <button
              type="button"
              className={`deck-icon-btn ${captionsOn ? "is-active" : ""}`}
              onClick={toggleCaptions}
              title="Toggle Captions (CC)"
              aria-label="Toggle captions"
            >
              <Captions size={15} />
            </button>

            {/* Keyboard Shortcuts Popover */}
            <div className="deck-popover-anchor">
              <button
                type="button"
                className={`deck-icon-btn ${activePopover === "shortcuts" ? "is-active" : ""}`}
                onClick={() => setActivePopover((p) => (p === "shortcuts" ? null : "shortcuts"))}
                title="Player Keyboard Shortcuts"
                aria-label="Keyboard shortcuts"
              >
                <Keyboard size={15} />
              </button>
              {activePopover === "shortcuts" && (
                <div className="deck-popover shortcuts-popover">
                  <div className="deck-popover-head">
                    <span><HelpCircle size={12} /> SHORTCUTS</span>
                  </div>
                  <ul className="shortcuts-list">
                    <li><span>Play / Pause</span><kbd>Space / K</kbd></li>
                    <li><span>Seek ±5s / ±30s</span><kbd>← → / Shift</kbd></li>
                    <li><span>Seek ±10s</span><kbd>J / L</kbd></li>
                    <li><span>Speed − / +</span><kbd>&lt; / &gt;</kbd></li>
                    <li><span>Pin Bookmark</span><kbd>P</kbd></li>
                    <li><span>Focus Mode</span><kbd>F</kbd></li>
                    <li><span>Zen Mode</span><kbd>Z</kbd></li>
                    <li><span>Fullscreen</span><kbd>C</kbd></li>
                  </ul>
                </div>
              )}
            </div>

            {/* Fullscreen */}
            <button
              type="button"
              className="deck-icon-btn"
              onClick={toggleFullscreen}
              title="Fullscreen Studio Player (C)"
              aria-label="Toggle fullscreen"
            >
              {isFullscreen ? <Minimize size={15} /> : <Maximize size={15} />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
