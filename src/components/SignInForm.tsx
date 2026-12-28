"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { TurnstileWidget } from "@/components/TurnstileWidget";

async function recordTermsConsent(): Promise<void> {
  const response = await fetch("/api/user/consents", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ consentType: "tos", policyVersion: "2026.1" }),
  });
  const payload = (await response.json()) as { error?: string };
  if (!response.ok) throw new Error(payload.error ?? "Could not record your consent.");
}

export function SignInForm() {
  const router = useRouter();
  const [step, setStep] = useState<"request" | "verify">("request");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [consented, setConsented] = useState(false);
  const [verified, setVerified] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("completeConsent") !== "2026.1" ||
      window.sessionStorage.getItem("khuji_pending_tos_2026.1") !== "1") return;

    let active = true;
    setBusy(true);
    fetch("/api/auth/get-session", { credentials: "include" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Could not verify your signed-in session.");
        const payload = (await response.json()) as { user?: { id?: string } };
        if (!payload.user?.id) throw new Error("Google sign-in did not create a session.");
        await recordTermsConsent();
        window.sessionStorage.removeItem("khuji_pending_tos_2026.1");
        if (active) {
          router.replace("/");
          router.refresh();
        }
      })
      .catch((oauthError: unknown) => {
        if (active) setError(oauthError instanceof Error ? oauthError.message : "Could not record consent.");
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [router]);

  async function recordConsentAndContinue() {
    setBusy(true);
    setError(null);
    try {
      await recordTermsConsent();
      router.replace("/");
      router.refresh();
    } catch (consentError) {
      setError(consentError instanceof Error ? consentError.message : "Could not record your consent.");
    } finally {
      setBusy(false);
    }
  }

  async function requestCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/auth/otp/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, turnstileToken: turnstileToken || undefined }),
      });
      const payload = (await response.json()) as { error?: string; devOtpCode?: string };
      if (!response.ok) throw new Error(payload.error ?? "Could not send a sign-in code.");
      if (payload.devOtpCode) {
        setDevOtpHint(payload.devOtpCode);
        setCode(payload.devOtpCode);
      }
      setStep("verify");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not send a sign-in code.");
    } finally {
      setBusy(false);
    }
  }

  async function verifyCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!consented) {
      setError("Please accept the 2026.1 Terms and Privacy Policy to continue.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const verifyResponse = await fetch("/api/auth/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code, displayName: displayName || undefined }),
      });
      const verifyPayload = (await verifyResponse.json()) as { error?: string };
      if (!verifyResponse.ok) throw new Error(verifyPayload.error ?? "The code could not be verified.");
      setVerified(true);
      await recordConsentAndContinue();
    } catch (verifyError) {
      setError(verifyError instanceof Error ? verifyError.message : "Sign-in failed.");
    } finally {
      setBusy(false);
    }
  }

  async function continueWithGoogle() {
    if (!consented) {
      setError("Please accept the 2026.1 Terms and Privacy Policy to continue.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      window.sessionStorage.setItem("khuji_pending_tos_2026.1", "1");
      const response = await fetch("/api/auth/signin/google", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      const payload = (await response.json()) as { url?: string; error?: string };
      if (!response.ok || !payload.url) {
        throw new Error(payload.error ?? "Google sign-in is unavailable.");
      }
      window.location.assign(payload.url);
    } catch (oauthError) {
      window.sessionStorage.removeItem("khuji_pending_tos_2026.1");
      setError(oauthError instanceof Error ? oauthError.message : "Google sign-in is unavailable.");
      setBusy(false);
    }
  }

  async function demoSignIn(role: "consumer" | "merchant") {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/demo-merchant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ role }),
      });
      const payload = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(payload.error ?? "Demo sign-in failed.");
      window.location.assign(role === "merchant" ? "/dashboard" : "/wallet");
    } catch (demoErr) {
      setError(demoErr instanceof Error ? demoErr.message : "Demo sign-in failed.");
      setBusy(false);
    }
  }

  return (
    <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">Sign in to KHUJI</h1>
        <p className="mt-1 text-sm text-slate-600">
          Google is the quickest option. Email codes are available as a fallback.
        </p>
      </div>
      {verified ? (
        <div className="space-y-3 rounded-lg bg-emerald-50 p-4">
          <p className="text-sm text-emerald-800">Your code was verified. Complete the consent record to finish signing in.</p>
          <button
            type="button"
            onClick={() => void recordConsentAndContinue()}
            disabled={busy}
            className="w-full rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            {busy ? "Recording consent..." : "Record consent and continue"}
          </button>
        </div>
      ) : (
        <>
          <label className="flex items-start gap-2 text-xs leading-5 text-slate-600">
            <input
              type="checkbox"
              checked={consented}
              onChange={(event) => setConsented(event.target.checked)}
              className="mt-1"
              required
            />
            <span>
              I agree to the <a href="/legal/terms" className="font-semibold text-brand-700 underline">Terms of Service</a>
              {" "}and <a href="/legal/privacy" className="font-semibold text-brand-700 underline">Privacy Policy</a> (version 2026.1).
            </span>
          </label>
          <button
            type="button"
            onClick={() => void continueWithGoogle()}
            disabled={busy || !consented}
            className="w-full rounded-xl bg-slate-900 px-4 py-3 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            Continue with Google
          </button>
          <div className="flex items-center gap-3 text-xs text-slate-400">
            <span className="h-px flex-1 bg-slate-200" />
            or use email
            <span className="h-px flex-1 bg-slate-200" />
          </div>
          {step === "request" ? (
            <form onSubmit={requestCode} className="space-y-3">
              <label className="block text-sm font-medium text-slate-700">
                Email
                <input
                  type="email"
                  autoComplete="email"
                  required
                  maxLength={180}
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </label>
              <TurnstileWidget onToken={setTurnstileToken} />
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-lg border border-brand-600 px-4 py-2.5 text-sm font-semibold text-brand-700 disabled:opacity-50"
              >
                {busy ? "Sending..." : "Send 6-digit email code"}
              </button>
            </form>
          ) : (
            <form onSubmit={verifyCode} className="space-y-3">
              <p className="text-sm text-slate-600">Enter the six-digit code sent to {email}.</p>
              {devOtpHint && (
                <p className="rounded-lg bg-sage p-2.5 text-xs font-semibold text-pine">
                  Local Dev Mode — Verification code: <code>{devOtpHint}</code>
                </p>
              )}
              <label className="block text-sm font-medium text-slate-700">
                Display name (optional)
                <input
                  value={displayName}
                  maxLength={80}
                  onChange={(event) => setDisplayName(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </label>
              <input
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                required
                value={code}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                aria-label="6-digit verification code"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-center text-xl tracking-[0.4em]"
              />
              <button
                type="submit"
                disabled={busy || !consented}
                className="w-full rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
              >
                {busy ? "Verifying..." : "Verify code and continue"}
              </button>
              <button
                type="button"
                onClick={() => setStep("request")}
                className="w-full text-xs font-medium text-slate-600 underline"
              >
                Use a different email
              </button>
            </form>
          )}
        </>
      )}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="border-t border-slate-200 pt-4">
        <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
          Quick Local Preview Accounts
        </p>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void demoSignIn("consumer")}
            className="rounded-lg border border-slate-300 bg-cream px-3 py-2 text-xs font-semibold text-pine hover:bg-sage"
          >
            Demo Consumer (Wallet)
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void demoSignIn("merchant")}
            className="rounded-lg bg-pine px-3 py-2 text-xs font-semibold text-white hover:bg-brand-700"
          >
            Demo Merchant (Portal)
          </button>
        </div>
      </div>
    </section>
  );
}
