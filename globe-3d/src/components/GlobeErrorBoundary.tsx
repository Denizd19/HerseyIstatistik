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
