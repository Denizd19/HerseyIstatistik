'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ExternalLink,
  GripHorizontal,
  Loader2,
  RotateCcw,
  SkipForward,
  X,
} from 'lucide-react';
import type Hls from 'hls.js';
import { PUBLIC_WEBCAMS } from '@/services/webcamService';
import { useGlobeStore } from '@/store/useGlobeStore';

type PlayerState = 'loading' | 'playing' | 'error';

const LOAD_TIMEOUT_MS = 10_000;

export default function WebcamPreviewModal() {
  const activeWebcam = useGlobeStore((s) => s.activeWebcam);
  const openWebcam = useGlobeStore((s) => s.openWebcam);
  const closeWebcam = useGlobeStore((s) => s.closeWebcam);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const [playerState, setPlayerState] = useState<PlayerState>('loading');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [retryKey, setRetryKey] = useState(0);

  const [pos, setPos] = useState({ x: 24, y: 120 });
  const dragRef = useRef<{ active: boolean; dx: number; dy: number }>({
    active: false,
    dx: 0,
    dy: 0,
  });

  const switchToNextCamera = () => {
    if (!activeWebcam || PUBLIC_WEBCAMS.length === 0) return;
    const idx = PUBLIC_WEBCAMS.findIndex((c) => c.id === activeWebcam.id);
    const next = PUBLIC_WEBCAMS[(idx + 1) % PUBLIC_WEBCAMS.length]!;
    openWebcam(next);
  };

  useEffect(() => {
    if (!activeWebcam || !videoRef.current) return;
    const video = videoRef.current;
    let cancelled = false;

    setPlayerState('loading');
    setErrorMsg('');

    const timeoutId = setTimeout(() => {
      if (!cancelled) {
        setPlayerState((prev) => {
          if (prev === 'loading') {
            setErrorMsg('Yayın zaman aşımına uğradı. Sıradaki aktif kameraya geçebilirsiniz.');
            return 'error';
          }
          return prev;
        });
      }
    }, LOAD_TIMEOUT_MS);

    const onPlaying = () => {
      if (cancelled) return;
      clearTimeout(timeoutId);
      setPlayerState('playing');
    };

    const onVideoError = () => {
      if (cancelled) return;
      clearTimeout(timeoutId);
      setPlayerState('error');
      setErrorMsg('HLS video akışı şu an oynatılamıyor veya CORS engeline takıldı.');
    };

    video.addEventListener('playing', onPlaying);
    video.addEventListener('canplay', onPlaying);
    video.addEventListener('error', onVideoError);

    const initHls = async () => {
      const streamUrl = activeWebcam.streamUrl;

      // Native HLS (Safari / iOS)
      if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = streamUrl;
        void video.play().catch(() => {});
        return;
      }

      try {
        const HlsMod = (await import('hls.js')).default;
        if (cancelled) return;

        if (!HlsMod.isSupported()) {
          setPlayerState('error');
          setErrorMsg('Bu tarayıcıda HLS (.m3u8) oynatma desteklenmiyor.');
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
          setPlayerState('error');
          setErrorMsg('Canlı yayın akışına ulaşılamadı (sunucu çevrimdışı veya ağ hatası).');
        });

        hls.loadSource(streamUrl);
        hls.attachMedia(video);
        hls.on(HlsMod.Events.MANIFEST_PARSED, () => {
          if (!cancelled) void video.play().catch(() => {});
        });
      } catch {
        if (!cancelled) {
          clearTimeout(timeoutId);
          setPlayerState('error');
          setErrorMsg('HLS oynatıcı başlatılamadı.');
        }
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

  return (
    <div
      style={{ left: pos.x, top: pos.y }}
      className="glass-hud fixed z-40 w-[352px] max-w-[92vw] overflow-hidden rounded-2xl border border-rose-500/40 shadow-2xl"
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
            <div className="truncate text-xs font-bold text-white">
              {activeWebcam.title}
            </div>
            <div className="truncate text-[10px] text-rose-300">
              ● HLS CANLI • {activeWebcam.city}, {activeWebcam.country}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={closeWebcam}
          aria-label="Canlı kamerayı kapat"
          className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="relative aspect-video w-full bg-black">
        <video
          ref={videoRef}
          className="h-full w-full object-cover"
          playsInline
          muted
          autoPlay
          controls
        />

        {playerState === 'loading' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#030712]/80 text-xs text-slate-200">
            <Loader2 className="h-6 w-6 animate-spin text-cyan-400" />
            <span className="mt-2">HLS yayını bağlanıyor...</span>
          </div>
        )}

        {playerState === 'error' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-[#030712]/92 p-4 text-center">
            <AlertCircle className="h-6 w-6 text-rose-400" />
            <p className="text-[11px] leading-snug text-slate-200">{errorMsg}</p>
            <div className="flex items-center gap-2">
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
          className="inline-flex items-center gap-1 text-[10px] text-cyan-300 hover:text-cyan-200"
        >
          <span>{activeWebcam.provider ?? 'Kaynağı Aç'}</span>
          <ExternalLink className="h-3 w-3" />
        </a>
      </div>
    </div>
  );
}
