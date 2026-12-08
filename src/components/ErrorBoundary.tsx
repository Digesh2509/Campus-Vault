import React from 'react';
import { RefreshCw, ShieldAlert } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected interface error occurred.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('[CampusVault] Uncaught UI error:', error);
  }

  handleRecover = () => {
    this.setState({ hasError: false, message: '' });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0B0F19] text-slate-100 flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-2xl bg-[#111827] border border-white/10 p-7 text-center space-y-5 shadow-2xl">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/15 border border-rose-400/30 flex items-center justify-center mx-auto">
              <ShieldAlert className="w-6 h-6 text-rose-400" />
            </div>
            <div>
              <h1 className="font-display text-lg font-bold text-white">
                CampusVault hit an unexpected hiccup
              </h1>
              <p className="mt-2 text-sm text-slate-400 leading-relaxed">
                Your encrypted messages and saved materials remain safe in local storage.
              </p>
            </div>
            <button
              type="button"
              onClick={this.handleRecover}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white text-sm font-medium px-4 py-2.5 transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              Reload CampusVault
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
