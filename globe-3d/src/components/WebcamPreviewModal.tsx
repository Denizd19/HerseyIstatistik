'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ExternalLink,
  GripHorizontal,
  Loader2,
  RefreshCw,
  RotateCcw,
  SkipForward,
  X,
} from 'lucide-react';
import type Hls from 'hls.js';
import { formatSyncAge } from '@/lib/liveRefresh';
import type { LiveWebcamItem } from '@/services/types';
import { PUBLIC_WEBCAMS } from '@/services/webcamService';
import { useGlobeStore } from '@/store/useGlobeStore';

type PlayerState = 'loading' | 'playing' | 'fallback_still' | 'error';

const LOAD_TIMEOUT_MS = 10_000;
const STILL_REFRESH_SEC = 6;
const HLS_STALL_MS = 8_000;

interface WebcamPreviewModalProps {
  cameras?: LiveWebcamItem[];
}

export default function WebcamPreviewModal({
  cameras = PUBLIC_WEBCAMS,
}: WebcamPreviewModalProps) {
  const activeWebcam = useGlobeStore((s) => s.activeWebcam);
  const openWebcam = useGlobeStore((s) => s.openWebcam);
  const closeWebcam = useGlobeStore((s) => s.closeWebcam);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const [playerState, setPlayerState] = useState<PlayerState>('loading');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [retryKey, setRetryKey] = useState(0);
  const [stillTick, setStillTick] = useState(() => Date.now());
  const [countdown, setCountdown] = useState(STILL_REFRESH_SEC);
  const [nowTs, setNowTs] = useState(() => Date.now());
  const [displayedFrame, setDisplayedFrame] = useState<{
    camId: string;
    url: string;
    loadedAt: number;
  } | null>(null);
  const [frameFailed, setFrameFailed] = useState(false);
  const playerStateRef = useRef<PlayerState>('loading');
  playerStateRef.current = playerState;
  const displayedFrameRef = useRef(displayedFrame);
  displayedFrameRef.current = displayedFrame;

  const [pos, setPos] = useState({ x: 24, y: 120 });
  const dragRef = useRef<{ active: boolean; dx: number; dy: number }>({
    active: false,
    dx: 0,
    dy: 0,
  });

  const pool = cameras.length > 0 ? cameras : PUBLIC_WEBCAMS;

  const switchToNextCamera = () => {
    if (!activeWebcam || pool.length === 0) return;
    const idx = pool.findIndex((c) => c.id === activeWebcam.id);
    const next = pool[(idx + 1) % pool.length]!;
    openWebcam(next);
  };

  // Auto-refresh timer for still cameras (and HLS fallback stills)
  useEffect(() => {
    if (!activeWebcam) return;
    const isStillMode =
      activeWebcam.streamType === 'still' || playerState === 'fallback_still';
    if (!isStillMode) return;

    setCountdown(STILL_REFRESH_SEC);
    const timer = setInterval(() => {
      setNowTs(Date.now());
      setCountdown((prev) => {
        if (prev <= 1) {
          setStillTick(Date.now());
          return STILL_REFRESH_SEC;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [activeWebcam, playerState]);

  // Still-frame pipeline: preload the next frame into memory with `new Image()`
  // and only swap it in once decoded — zero white flicker between refreshes.
  const isFallbackStill = playerState === 'fallback_still';
  useEffect(() => {
    if (!activeWebcam) return;
    const isStillMode = activeWebcam.streamType === 'still' || isFallbackStill;
    if (!isStillMode) return;

    let cancelled = false;
    const url = `/api/cameras/frame?id=${encodeURIComponent(activeWebcam.id)}&t=${stillTick}`;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      setDisplayedFrame({ camId: activeWebcam.id, url, loadedAt: Date.now() });
      setFrameFailed(false);
      if (activeWebcam.streamType === 'still') setPlayerState('playing');
    };
    img.onerror = () => {
      // Keep the previous frame on screen; the next tick retries automatically.
      if (cancelled) return;
      setFrameFailed(true);
      const hasFrame = displayedFrameRef.current?.camId === activeWebcam.id;
      if (activeWebcam.streamType === 'still' && !hasFrame) {
        setPlayerState('error');
        setErrorMsg(
          'Kamera görüntüsü şu an erişilemiyor (UNAVAILABLE). Operatör kaynağından kontrol edebilirsiniz.'
        );
      }
    };
    img.src = url;
    return () => {
      cancelled = true;
    };
  }, [activeWebcam, isFallbackStill, stillTick, retryKey]);

  // HLS stall watchdog: if currentTime freezes while playing, nudge the player
  // and escalate to a full stream reload after repeated stalls.
  useEffect(() => {
    if (
      !activeWebcam ||
      activeWebcam.streamType !== 'hls' ||
      playerState !== 'playing'
    ) {
      return;
    }
    const video = videoRef.current;
    if (!video) return;

    let lastTime = video.currentTime;
    let lastAdvanceAt = Date.now();
    let stallCount = 0;
    const iv = setInterval(() => {
      if (video.paused || video.ended || video.seeking) return;
      if (video.currentTime !== lastTime) {
        lastTime = video.currentTime;
        lastAdvanceAt = Date.now();
        stallCount = 0;
        return;
      }
      if (Date.now() - lastAdvanceAt < HLS_STALL_MS) return;
      lastAdvanceAt = Date.now();
      stallCount += 1;
      const hls = hlsRef.current;
      if (hls) {
        try {
          hls.startLoad();
        } catch {
          // ignore
        }
        try {
          hls.recoverMediaError();
        } catch {
          // ignore
        }
      }
      void video.play().catch(() => {});
      if (stallCount >= 3) {
        stallCount = 0;
        setRetryKey((k) => k + 1);
      }
    }, 2000);
    return () => clearInterval(iv);
  }, [activeWebcam, playerState, retryKey]);

  // HLS video loader (only when streamType === 'hls')
  useEffect(() => {
    if (!activeWebcam) return;

    if (activeWebcam.streamType === 'still') {
      setPlayerState('loading');
      setErrorMsg('');
      setStillTick(Date.now());
      return;
    }

    if (activeWebcam.streamType === 'embed') {
      const isYoutubeEmbed = activeWebcam.streamUrl.includes('youtube-nocookie.com/embed/');
      setPlayerState(isYoutubeEmbed ? 'playing' : 'error');
      setErrorMsg(
        isYoutubeEmbed
          ? ''
          : 'Bu belediye/şehir kamerası harici portalda yayınlanıyor; aşağıdaki kaynak bağlantısından açabilirsiniz.'
      );
      return;
    }

    if (!videoRef.current) return;
    const video = videoRef.current;
    let cancelled = false;

    setPlayerState('loading');
    setErrorMsg('');

    const failToStillOrError = (reason: string) => {
      if (cancelled) return;
      if (activeWebcam.previewUrl) {
        setPlayerState('fallback_still');
        setStillTick(Date.now());
        setErrorMsg('');
      } else {
        setPlayerState('error');
        setErrorMsg(reason);
      }
    };

    const timeoutId = setTimeout(() => {
      if (!cancelled) {
        failToStillOrError('HLS yayını zaman aşımına uğradı.');
      }
    }, LOAD_TIMEOUT_MS);

    const onPlaying = () => {
      if (cancelled) return;
      clearTimeout(timeoutId);
      setPlayerState('playing');
    };

    const onVideoError = () => {
      clearTimeout(timeoutId);
      failToStillOrError('HLS video akışı şu an oynatılamıyor.');
    };

    video.addEventListener('playing', onPlaying);
    video.addEventListener('canplay', onPlaying);
    video.addEventListener('error', onVideoError);

    const initHls = async () => {
      const streamUrl = activeWebcam.streamUrl;
      if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = streamUrl;
        void video.play().catch(() => {});
        return;
      }

      try {
        const HlsMod = (await import('hls.js')).default;
        if (cancelled) return;

        if (!HlsMod.isSupported()) {
          clearTimeout(timeoutId);
          failToStillOrError('Bu tarayıcıda HLS (.m3u8) oynatma desteklenmiyor.');
          return;
        }

        const hls = new HlsMod({
          enableWorker: true,
          lowLatencyMode: true,
          manifestLoadingTimeOut: 8000,
          fragLoadingTimeOut: 8000,
        });
        hlsRef.current = hls;

        hls.on(HlsMod.Events.ERROR, (_evt, data) => {
          if (!data.fatal || cancelled) return;
          clearTimeout(timeoutId);
          hls.destroy();
          hlsRef.current = null;
          failToStillOrError('Canlı HLS akışına ulaşılamadı.');
        });

        hls.loadSource(streamUrl);
        hls.attachMedia(video);
        hls.on(HlsMod.Events.MANIFEST_PARSED, () => {
          if (!cancelled) void video.play().catch(() => {});
        });
      } catch {
        clearTimeout(timeoutId);
        failToStillOrError('HLS oynatıcı başlatılamadı.');
      }
    };

    void initHls();

    return () => {
      cancelled = true;
      clearTimeout(timeoutId);
      video.removeEventListener('playing', onPlaying);
      video.removeEventListener('canplay', onPlaying);
      video.removeEventListener('error', onVideoError);
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
      video.removeAttribute('src');
      video.load();
    };
  }, [activeWebcam, retryKey]);

  if (!activeWebcam) return null;

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragRef.current = {
      active: true,
      dx: e.clientX - pos.x,
      dy: e.clientY - pos.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    setPos({
      x: Math.max(8, Math.min(window.innerWidth - 360, e.clientX - dragRef.current.dx)),
      y: Math.max(68, Math.min(window.innerHeight - 260, e.clientY - dragRef.current.dy)),
    });
  };

  const onPointerUp = () => {
    dragRef.current.active = false;
  };

  const isStillVisible =
    activeWebcam.streamType === 'still' || playerState === 'fallback_still';
  const isYoutubeEmbed =
    activeWebcam.streamType === 'embed' &&
    activeWebcam.streamUrl.includes('youtube-nocookie.com/embed/');

  const modeLabel =
    activeWebcam.streamType === 'hls' && playerState !== 'fallback_still'
      ? 'HLS CANLI'
      : isStillVisible
      ? `ANLIK KARE (${countdown}s)`
      : '24/7 ŞEHİR';

  const currentFrame =
    displayedFrame && displayedFrame.camId === activeWebcam.id
      ? displayedFrame
      : null;
  const frameAgeSec = currentFrame
    ? Math.max(0, (nowTs - currentFrame.loadedAt) / 1000)
    : null;

  return (
    <div
      style={{ left: pos.x, top: pos.y }}
      className="glass-hud fixed z-40 w-[368px] max-w-[92vw] overflow-hidden rounded-2xl border border-rose-500/40 shadow-2xl"
    >
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        className="flex cursor-grab items-center justify-between gap-2 border-b border-white/10 bg-white/[0.04] px-3 py-2 active:cursor-grabbing"
      >
        <div className="flex min-w-0 items-center gap-2">
          <GripHorizontal className="h-4 w-4 shrink-0 text-slate-400" />
          <div className="min-w-0">
            <div className="truncate text-xs font-bold text-white">{activeWebcam.title}</div>
            <div className="truncate text-[10px] text-rose-300">
              ● {modeLabel} • {activeWebcam.city}, {activeWebcam.countryName}
            </div>
          </div>
        </div>
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            closeWebcam();
          }}
          aria-label="Canlı kamerayı kapat"
          className="relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="relative aspect-video w-full bg-black">
        {activeWebcam.streamType === 'hls' && playerState !== 'fallback_still' && (
          <video
            ref={videoRef}
            className="h-full w-full object-cover"
            playsInline
            muted
            autoPlay
            controls
          />
        )}

        {isStillVisible && playerState !== 'error' && (
          <>
            {currentFrame ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={currentFrame.url}
                alt={activeWebcam.title}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="absolute inset-0 flex items-center justify-center bg-[#030712]/60">
                {frameFailed ? (
                  <span className="text-[10px] text-amber-300">Kare yenileniyor…</span>
                ) : (
                  <Loader2 className="h-5 w-5 animate-spin text-cyan-400" />
                )}
              </div>
            )}
            {frameAgeSec != null && (
              <div className="absolute left-2 top-2 rounded-lg bg-black/70 px-2 py-1 font-mono text-[10px] text-emerald-200">
                Son kare: {formatSyncAge(frameAgeSec)}
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                setStillTick(Date.now());
                setCountdown(STILL_REFRESH_SEC);
              }}
              className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-lg bg-black/70 px-2 py-1 font-mono text-[10px] text-cyan-200 hover:bg-black/90"
              title="Kareyi Şimdi Yenile"
            >
              <RefreshCw className="h-3 w-3" /> {countdown}s
            </button>
          </>
        )}

        {isYoutubeEmbed && (
          <iframe
            src={activeWebcam.streamUrl}
            title={activeWebcam.title}
            allow="autoplay; encrypted-media; picture-in-picture"
            referrerPolicy="strict-origin-when-cross-origin"
            className="h-full w-full border-0"
          />
        )}

        {playerState === 'loading' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#030712]/80 text-xs text-slate-200">
            <Loader2 className="h-6 w-6 animate-spin text-cyan-400" />
            <span className="mt-2">Canlı kamera görüntüsü yükleniyor...</span>
          </div>
        )}

        {playerState === 'error' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#030712]/94 p-4 text-center">
            <div className="inline-flex items-center gap-1 rounded border border-rose-400/40 bg-rose-500/15 px-2 py-0.5 font-mono text-[9px] font-bold text-rose-300">
              <AlertCircle className="h-3 w-3" /> UNAVAILABLE
            </div>
            <p className="text-[11px] leading-snug text-slate-200">{errorMsg}</p>
            <div className="text-[10px] text-slate-400">
              Operatör: {activeWebcam.provider} ({activeWebcam.attribution})
            </div>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setRetryKey((k) => k + 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/10 px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-white/15"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Tekrar Dene</span>
              </button>
              <button
                type="button"
                onClick={switchToNextCamera}
                className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/45 bg-cyan-500/20 px-2.5 py-1 text-[10px] font-semibold text-cyan-100 hover:bg-cyan-500/30"
              >
                <SkipForward className="h-3 w-3" />
                <span>Sıradaki Kamera</span>
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 px-3 py-2 text-[11px] text-slate-400">
        <button
          type="button"
          onClick={switchToNextCamera}
          className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-[10px] font-semibold text-slate-200 hover:border-cyan-400/40 hover:text-cyan-200"
        >
          <SkipForward className="h-3 w-3" />
          <span>Sonraki Kamera</span>
        </button>

        <a
          href={activeWebcam.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 truncate text-[10px] text-cyan-300 hover:text-cyan-200"
          title={activeWebcam.attribution}
        >
          <span className="truncate">{activeWebcam.provider}</span>
          <ExternalLink className="h-3 w-3 shrink-0" />
        </a>
      </div>
    </div>
  );
}
