import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';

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
    return { hasError: true, message: error?.message || '未知錯誤' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[ErrorBoundary]', error, info);
  }

  private handleReset = () => {
    try {
      localStorage.removeItem('ms-custom-pick-v1');
      localStorage.removeItem('ms-saved-tickets-v1');
    } catch {}
    window.location.href = window.location.pathname;
  };

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="loading" role="alert" style={{ padding: 24, textAlign: 'center' }}>
        <h2 style={{ fontSize: 18, fontWeight: 700 }}>畫面載入發生異常</h2>
        <p style={{ fontSize: 13, maxWidth: 420 }}>{this.state.message}</p>
        <button type="button" className="gen-btn" onClick={this.handleReset}>
          清除暫存並重新載入
        </button>
      </div>
    );
  }
}
