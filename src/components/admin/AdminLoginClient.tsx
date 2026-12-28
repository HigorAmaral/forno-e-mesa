"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, KeyRound, Mail, ShieldCheck } from "lucide-react";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { ThemeToggle } from "@/components/ui/ThemeToggle";

export function AdminLoginClient({
  nextPath,
  authNotice,
  storeName,
}: {
  nextPath: string;
  authNotice: string | null;
  storeName: string;
}) {
  const [mode, setMode] = useState<"CREDENTIALS" | "PIN">("CREDENTIALS");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(payload: { email?: string; password?: string; pin?: string }) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/operator", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Credenciais inválidas.");
        return;
      }
      const target =
        nextPath && nextPath.startsWith("/") && !nextPath.startsWith("//") && nextPath !== "/admin/login"
          ? nextPath
          : "/admin";
      window.location.href = target;
    } catch {
      setError("Erro de conexão ao validar acesso.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-4">
        <Link href="/" className="inline-flex items-center gap-2 text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
          <ArrowLeft className="h-4 w-4" />
          Voltar para a Loja
        </Link>
        <ThemeToggle />
      </header>

      <main className="flex flex-1 items-center justify-center px-4 pb-16">
        <div className="w-full max-w-md space-y-6">
          <div className="flex flex-col items-center text-center">
            <BrandLogo storeName={storeName} subtitle="Painel Operacional & Gestão" />
            <h1 className="font-display mt-5 text-3xl font-bold">Acesso da Equipe</h1>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Entre com seu e-mail corporativo ou PIN individual de operador.
            </p>
          </div>

          {authNotice && (
            <div className="flex items-center gap-2 rounded-xl border border-[var(--accent-warning)]/40 bg-[var(--accent-warning-soft)] px-4 py-3 text-xs font-semibold text-[var(--accent-warning)]">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              {authNotice}
            </div>
          )}

          <div className="surface-card space-y-5 p-6">
            <div className="grid grid-cols-2 gap-1 rounded-xl border border-[var(--border-warm)] bg-[var(--bg-elevated)] p-1">
              <button
                type="button"
                onClick={() => setMode("CREDENTIALS")}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
                  mode === "CREDENTIALS"
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm"
                    : "text-[var(--text-secondary)]"
                }`}
              >
                <Mail className="h-3.5 w-3.5" />
                E-mail &amp; Senha
              </button>
              <button
                type="button"
                onClick={() => setMode("PIN")}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
                  mode === "PIN"
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm"
                    : "text-[var(--text-secondary)]"
                }`}
              >
                <KeyRound className="h-3.5 w-3.5" />
                PIN de Operador
              </button>
            </div>

            {error && (
              <div role="alert" className="rounded-xl bg-[var(--accent-danger-soft)] px-3.5 py-2.5 text-xs font-semibold text-[var(--accent-danger)]">
                {error}
              </div>
            )}

            {mode === "CREDENTIALS" ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void submit({ email: email.trim(), password });
                }}
                className="space-y-4"
              >
                <label className="field-label">
                  E-mail
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="voce@fornoemesa.com"
                    className="input-field normal-case tracking-normal font-normal"
                  />
                </label>
                <label className="field-label">
                  Senha
                  <input
                    type="password"
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Sua senha"
                    className="input-field normal-case tracking-normal font-normal"
                  />
                </label>
                <button type="submit" disabled={busy} className="btn-primary h-11 w-full text-sm">
                  {busy ? "Validando..." : "Entrar no Painel"}
                </button>
              </form>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void submit({ pin: pin.trim() });
                }}
                className="space-y-4"
              >
                <label className="field-label">
                  PIN de Acesso
                  <input
                    type="password"
                    inputMode="numeric"
                    required
                    minLength={4}
                    maxLength={12}
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    placeholder="••••"
                    className="input-field font-mono-num text-center text-xl tracking-[0.4em]"
                  />
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {["1", "2", "3", "4", "5", "6", "7", "8", "9", "Limpar", "0", "⌫"].map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        if (key === "Limpar") setPin("");
                        else if (key === "⌫") setPin((p) => p.slice(0, -1));
                        else if (pin.length < 10) setPin((p) => p + key);
                      }}
                      className="btn-secondary h-11 font-mono-num text-sm"
                    >
                      {key}
                    </button>
                  ))}
                </div>
                <button type="submit" disabled={busy || pin.length < 4} className="btn-primary h-11 w-full text-sm">
                  {busy ? "Validando..." : "Acessar com PIN"}
                </button>
              </form>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
