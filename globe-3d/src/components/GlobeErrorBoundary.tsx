'use client';

import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface GlobeErrorBoundaryProps {
  children: React.ReactNode;
}

interface GlobeErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export default class GlobeErrorBoundary extends React.Component<
  GlobeErrorBoundaryProps,
  GlobeErrorBoundaryState
> {
  constructor(props: GlobeErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): GlobeErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || '3D sahne yüklenirken beklenmeyen bir hata oluştu.',
    };
  }

  override componentDidCatch(error: Error) {
    console.error('[GlobeErrorBoundary]', error);
  }

  handleReset = () => {
    this.setState({ hasError: false, message: '' });
  };

  override render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#030712] p-6">
          <div className="glass-hud max-w-md rounded-2xl border border-rose-500/40 p-6 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-400">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h2 className="mt-3 text-base font-bold text-white">
              3D Sahne Geçici Olarak Durduruldu
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
              {this.state.message}
            </p>
            <div className="mt-4 flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={this.handleReset}
                className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/45 bg-cyan-500/20 px-4 py-2 text-xs font-semibold text-cyan-100 hover:bg-cyan-500/30"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Yeniden Dene</span>
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10"
              >
                Sayfayı Yenile
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

interface SectionErrorBoundaryProps {
  children: React.ReactNode;
  resetKey?: string | number;
  label?: string;
}

interface SectionErrorBoundaryState {
  hasError: boolean;
}

/**
 * Lightweight section-level boundary so a malformed payload in a single drawer tab
 * never crashes the entire HUD or 3D/2D map.
 */
export class SectionErrorBoundary extends React.Component<
  SectionErrorBoundaryProps,
  SectionErrorBoundaryState
> {
  constructor(props: SectionErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): SectionErrorBoundaryState {
    return { hasError: true };
  }

  override componentDidUpdate(prevProps: SectionErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false });
    }
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-center text-xs text-rose-200">
          <div className="font-semibold">
            {this.props.label ?? 'Bu sekme'} geçici olarak görüntülenemedi.
          </div>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false })}
            className="mt-2 inline-flex items-center gap-1 rounded-lg border border-rose-400/40 bg-rose-500/20 px-2.5 py-1 text-[11px] font-semibold text-rose-100 hover:bg-rose-500/30"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Sekmeyi Sıfırla</span>
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
