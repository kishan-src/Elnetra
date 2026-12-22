import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Uncaught application error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#f1f5fa] text-[#16191f] p-8">
          <div className="max-w-md w-full bg-white border border-[#e6ebf0] p-8 space-y-4">
            <h1 className="wide text-sm tracking-[0.16em]">Something went wrong</h1>
            <p className="text-sm text-[#737b86] leading-relaxed">
              {this.state.message || 'An unexpected error interrupted this view.'}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="wide text-xs tracking-[0.14em] px-5 py-2.5 bg-[#16191f] text-white"
            >
              Reload
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
