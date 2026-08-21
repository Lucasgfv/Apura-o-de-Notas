"use client";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="fatal-state">
      <h1>Não foi possível abrir a apuração</h1>
      <p>O erro foi isolado e nenhuma decisão fiscal foi aplicada.</p>
      <button className="primary-button" type="button" onClick={reset}>Tentar novamente</button>
    </main>
  );
}

