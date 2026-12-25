"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

interface SessionData {
  user?: {
    id: string;
    email?: string;
    name?: string;
    displayName?: string;
  };
}

export function AccountIsland() {
  const router = useRouter();
  const [user, setUser] = useState<SessionData["user"] | null>(null);
  const [loading, setLoading] = useState(true);
  const [phrase, setPhrase] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/get-session", { credentials: "include" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Could not load your account.");
        return (await response.json()) as SessionData;
      })
      .then((data) => {
        if (active) setUser(data.user ?? null);
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : "Could not load your account.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function signOut() {
    setBusy(true);
    try {
      const response = await fetch("/api/auth/sign-out", { method: "POST", credentials: "include" });
      if (!response.ok) throw new Error("Sign-out failed.");
      router.replace("/");
      router.refresh();
    } catch (signOutError) {
      setError(signOutError instanceof Error ? signOutError.message : "Sign-out failed.");
    } finally {
      setBusy(false);
    }
  }

  async function eraseAccount(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/user/account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ confirmPhrase: phrase }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Account erasure failed.");
      setNotice("Account erased. Your reviews remain with personal identity removed.");
      window.location.assign("/signin?erased=1");
    } catch (eraseError) {
      setError(eraseError instanceof Error ? eraseError.message : "Account erasure failed.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <p className="text-sm text-slate-500">Loading account...</p>;
  if (!user) {
    return (
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h1 className="text-xl font-bold">Your KHUJI account</h1>
        <p className="mt-2 text-sm text-slate-600">You are not signed in.</p>
        <a href="/signin" className="mt-4 inline-block font-semibold text-brand-700 underline">Sign in</a>
        {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
      </section>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900">Account & data rights</h1>
            <p className="mt-2 text-sm text-slate-700">{user.displayName ?? user.name ?? "KHUJI member"}</p>
            {user.email && <p className="text-sm text-slate-500">{user.email}</p>}
          </div>
          <button
            type="button"
            onClick={() => void signOut()}
            disabled={busy}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700"
          >
            Sign out
          </button>
        </div>
      </section>
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="text-lg font-bold text-slate-900">PDPA 2026 data rights</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          You may request account erasure. Account identity, sessions, and consents are deleted. Published reviews may remain to preserve community rating integrity, but will no longer identify you.
        </p>
      </section>
      <form onSubmit={eraseAccount} className="space-y-3 rounded-2xl border border-red-200 bg-white p-6">
        <h2 className="text-lg font-bold text-red-800">Erase my account</h2>
        <p className="text-sm text-slate-600">
          This action cannot be undone. Enter <code>DELETE_MY_KHUJI_ACCOUNT</code> exactly to confirm.
        </p>
        <input
          value={phrase}
          onChange={(event) => setPhrase(event.target.value)}
          aria-label="Account erasure confirmation phrase"
          className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
        />
        <button
          type="submit"
          disabled={busy || phrase !== "DELETE_MY_KHUJI_ACCOUNT"}
          className="rounded-lg bg-red-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
        >
          Permanently erase account
        </button>
        {notice && <p role="status" className="text-sm text-emerald-700">{notice}</p>}
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      </form>
    </div>
  );
}
