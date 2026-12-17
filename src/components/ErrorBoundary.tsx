import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  fallback?: (error: Error, reset: () => void) => ReactNode;
  label?: string;
}

interface State {
  error: Error | null;
}

/** Catches render errors in a subtree so one broken page or preset never blanks the whole app. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // Kept in the console for diagnostics; never sent anywhere.
    console.error(`[MOTIONVERSE] ${this.props.label ?? 'UI'} error`, error, info.componentStack);
  }

  reset = (): void => {
    this.setState({ error: null });
  };

  render(): ReactNode {
    const { error } = this.state;
    if (!error) return this.props.children;
    if (this.props.fallback) return this.props.fallback(error, this.reset);
    return (
      <div className="error-panel" role="alert">
        <p className="eyebrow">Something went wrong</p>
        <h2>This part of MOTIONVERSE stopped unexpectedly.</h2>
        <p className="muted">The rest of the app still works. Try again, or return to the library.</p>
        <pre className="error-detail">{error.message}</pre>
        <div className="row gap-sm wrap">
          <button type="button" className="btn btn-primary" onClick={this.reset}>Try again</button>
          <a className="btn btn-ghost" href="#/explore">Back to library</a>
        </div>
      </div>
    );
  }
}
