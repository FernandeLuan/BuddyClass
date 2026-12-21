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
          <p>O aplicativo encontrou uma falha e precisou interromper esta tela. Recarregue para tentar novamente. Não é necessário reenviar respostas ou senhas.</p>
          <button type="button" className="ui-button ui-button--primary" onClick={() => window.location.reload()}>
            Recarregar aplicativo
          </button>
        </section>
      </main>
    );
  }
}
