import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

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

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : 'An unexpected error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="relative flex min-h-dvh items-center justify-center px-4">
          <div className="campus-backdrop" aria-hidden="true">
            <div className="campus-blob campus-blob-sky" />
            <div className="campus-blob campus-blob-blue" />
          </div>
          <div className="clay-card relative z-10 max-w-md p-6 text-center">
            <AlertCircle className="mx-auto h-8 w-8 text-red-600" />
            <h1 className="mt-3 text-lg font-semibold text-slate-900">Something went wrong</h1>
            <p className="mt-1.5 text-sm text-slate-600">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="clay-btn-lost mt-5 inline-flex min-h-[44px] items-center gap-2 px-5 text-sm font-semibold"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Reload page</span>
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
