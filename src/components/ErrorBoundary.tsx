import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'An unexpected application error occurred.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FAF7F2] text-[#111111] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-black/10 rounded-xl p-8 text-center shadow-sm">
            <p className="text-xs uppercase tracking-[0.2em] text-[#B68D40] font-semibold mb-2">
              PARIS THE FASHION ZONE
            </p>
            <h1 className="font-display text-3xl font-semibold mb-3">
              Something interrupted your session
            </h1>
            <p className="text-sm text-[#55524C] mb-6 break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-6 py-2.5 rounded-lg bg-[#111111] text-[#FAF7F2] text-sm font-medium hover:bg-[#2A2825] transition-colors cursor-pointer"
            >
              Reload Storefront
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
