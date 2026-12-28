"use client";

import { FormEvent, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import styles from "./login.module.css";

export default function AdminLoginPage() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [token, setToken] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function login(code: string) {
    if (loading) return;
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: code }),
      });

      if (response.ok) {
        router.replace("/admin");
        router.refresh();
        return; // stay in the loading state until the page changes
      }

      const data = await response.json().catch(() => null);
      setError(data?.error || "Login failed. Try the next code.");
    } catch {
      setError("Unable to connect to the server. Please try again.");
    }

    setToken("");
    setLoading(false);
    inputRef.current?.focus();
  }

  function handleChange(value: string) {
    const code = value.replace(/\D/g, "").slice(0, 6);
    setToken(code);
    if (code) setError("");
    if (code.length === 6) void login(code);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (token.length === 6) void login(token);
  }

  return (
    <main className={styles.page}>
      <form className={styles.card} onSubmit={handleSubmit}>
        <h1>Admin Login</h1>
        <p id="code-hint">Enter the six-digit code from your authenticator app.</p>

        <div className={styles.code} data-error={Boolean(error)}>
          <input
            ref={inputRef}
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            aria-label="Authenticator code"
            aria-describedby="code-hint"
            aria-invalid={Boolean(error)}
            maxLength={6}
            value={token}
            readOnly={loading}
            autoFocus
            onChange={(event) => handleChange(event.target.value)}
          />
          {Array.from({ length: 6 }, (_, index) => (
            <span
              key={index}
              aria-hidden="true"
              data-active={index === Math.min(token.length, 5)}
            >
              {token[index] ?? ""}
            </span>
          ))}
        </div>

        <p role="alert" className={styles.error}>{error}</p>

        <button type="submit" disabled={loading || token.length !== 6}>
          {loading ? "VERIFYING..." : "VERIFY AND LOG IN"}
        </button>
      </form>
    </main>
  );
}