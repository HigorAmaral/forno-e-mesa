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
    <div data-surface="admin" className="grid min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] lg:grid-cols-2">
      {/* Left Brand Panel (Desktop) */}
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-[#14161A] p-10 text-white lg:flex">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/hero/forno-mesa-hero.jpg"
          alt={storeName}
          className="absolute inset-0 h-full w-full object-cover opacity-50"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0D0F12]/95 via-[#14161A]/55 to-[#14161A]/45" />

        <div className="relative z-10">
          <BrandLogo storeName={storeName} subtitle="Operação & Gestão" light />
        </div>

        <div className="relative z-10 max-w-md space-y-3">
          <h2 className="text-3xl font-bold leading-tight tracking-tight">
            Gestão integrada de Delivery, Salão, KDS e Financeiro.
          </h2>
          <p className="text-sm text-zinc-300">
            Acompanhe pedidos em tempo real, controle produção de forno, estoque e fechamento de caixa em um só painel.
          </p>
        </div>
      </aside>

      {/* Right Auth Column */}
      <div className="flex flex-col bg-[var(--bg-surface)]">
        <header className="flex h-14 items-center justify-between border-b border-[var(--border-warm)] px-4 sm:px-8">
          <Link href="/" className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
            <ArrowLeft className="h-4 w-4" />
            Voltar para a Loja
          </Link>
          <ThemeToggle />
        </header>

        <main className="flex flex-1 items-center justify-center px-6 py-10">
          <div className="w-full max-w-sm space-y-6">
            <div className="space-y-1.5">
              <div className="mb-4 lg:hidden">
                <BrandLogo storeName={storeName} subtitle="Operação & Gestão" compact />
              </div>
              <h1 className="text-2xl font-bold tracking-tight">Acesso da Equipe</h1>
              <p className="text-sm text-[var(--text-secondary)]">
                Entre com seu e-mail corporativo ou PIN individual de operador.
              </p>
            </div>

            {authNotice && (
              <div className="flex items-center gap-2 rounded-lg border border-[var(--accent-warning)]/40 bg-[var(--accent-warning-soft)] px-3.5 py-2.5 text-xs font-medium text-[var(--accent-warning)]">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                {authNotice}
              </div>
            )}

            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-1 rounded-lg border border-[var(--border-warm)] bg-[var(--bg-elevated)] p-0.5">
                <button
                  type="button"
                  onClick={() => setMode("CREDENTIALS")}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-semibold transition-colors ${
                    mode === "CREDENTIALS"
                      ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                      : "text-[var(--text-secondary)]"
                  }`}
                >
                  <Mail className="h-3.5 w-3.5" />
                  E-mail &amp; Senha
                </button>
                <button
                  type="button"
                  onClick={() => setMode("PIN")}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-semibold transition-colors ${
                    mode === "PIN"
                      ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                      : "text-[var(--text-secondary)]"
                  }`}
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  PIN de Operador
                </button>
              </div>

              {error && (
                <div role="alert" className="rounded-lg border border-[var(--accent-danger)]/30 bg-[var(--accent-danger-soft)] px-3.5 py-2.5 text-xs font-medium text-[var(--accent-danger)]">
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
                      className="input-field font-normal"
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
                      className="input-field font-normal"
                    />
                  </label>
                  <button type="submit" disabled={busy} className="btn-primary h-10 w-full text-sm">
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
                      className="input-field font-mono text-center text-xl tracking-[0.4em]"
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
                        className="btn-secondary font-mono-num h-11 text-sm"
                      >
                        {key}
                      </button>
                    ))}
                  </div>
                  <button type="submit" disabled={busy || pin.length < 4} className="btn-primary h-10 w-full text-sm">
                    {busy ? "Validando..." : "Acessar com PIN"}
                  </button>
                </form>
              )}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
