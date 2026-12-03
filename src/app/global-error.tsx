"use client";

import { useEffect } from "react";
import * as Sentry from "@sentry/nextjs";

// Replaces the root layout when it fails, so it cannot rely on the site CSS or
// next/image: plain inline styles only. Reporting is a no-op without a DSN.
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
    console.error(error);
  }, [error]);

  return (
    <html lang="pt-BR">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          padding: "4rem 1.5rem",
          textAlign: "center",
          background: "#070707",
          color: "#f6f1e7",
          fontFamily: "system-ui, sans-serif",
        }}
      >
        <main style={{ maxWidth: "36rem" }}>
          <p
            style={{
              color: "#d7aa42",
              letterSpacing: ".2em",
              textTransform: "uppercase",
              fontSize: ".75rem",
            }}
          >
            Pausa inesperada
          </p>
          <h1 style={{ fontSize: "2.5rem", margin: "1rem 0" }}>
            Vamos recuperar o caminho.
          </h1>
          <p style={{ lineHeight: 1.7, color: "#b9b2a3" }}>
            Algo interrompeu esta página, mas nenhum pedido é confirmado por
            aqui. Tente novamente ou volte ao início da loja.
          </p>
          <div
            style={{
              marginTop: "2rem",
              display: "flex",
              gap: ".75rem",
              justifyContent: "center",
              flexWrap: "wrap",
            }}
          >
            <button
              type="button"
              onClick={reset}
              style={{
                background: "#d7aa42",
                color: "#070707",
                border: 0,
                borderRadius: 999,
                padding: ".75rem 1.5rem",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Tentar novamente
            </button>
            {/* Plain anchor: the router may be broken at this point. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a
              href="/"
              style={{
                border: "1px solid rgba(215,170,66,.5)",
                color: "#d7aa42",
                borderRadius: 999,
                padding: ".75rem 1.5rem",
                fontWeight: 600,
                textDecoration: "none",
              }}
            >
              Voltar ao início
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
