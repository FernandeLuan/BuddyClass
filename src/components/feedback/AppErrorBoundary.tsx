import { Component, type ErrorInfo, type ReactNode } from "react";
import { reportApplicationError } from "../../lib/errorMonitoring";

type Props = { children: ReactNode };
type State = { hasError: boolean };

export class AppErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, _info: ErrorInfo) {
    reportApplicationError(error, "react-root");
  }

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <main className="auth-screen">
        <section className="access-card" role="alert">
          <h1>O Buddy Class encontrou um problema</h1>
          <p>O erro foi registrado sem enviar respostas, senhas ou dados pessoais. Recarregue o aplicativo para tentar novamente.</p>
          <button type="button" className="ui-button ui-button--primary" onClick={() => window.location.reload()}>
            Recarregar aplicativo
          </button>
        </section>
      </main>
    );
  }
}
