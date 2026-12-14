import Head from "next/head";
import { useRouter } from "next/router";
import { FormEvent, useState } from "react";
import {
  ApiError,
  login,
  MICROSOFT_SIGN_IN_URL,
  SIGN_IN_ERRORS,
} from "@/lib/auth";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const code = typeof router.query.error === "string" ? router.query.error : null;
  const error =
    formError ??
    (code ? (SIGN_IN_ERRORS[code] ?? "La connexion a échoué.") : null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setFormError(null);

    try {
      await login(email, password);
      await router.push("/profile/");
    } catch (caught) {
      setFormError(
        caught instanceof ApiError && caught.status === 429
          ? "Trop de tentatives. Réessayez dans 15 minutes."
          : "Email ou mot de passe incorrect.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <Head>
        <title>Connexion · Time Manager</title>
      </Head>
      <main className="flex min-h-screen items-center justify-center bg-zinc-50 px-4">
        <div className="w-full max-w-sm rounded-2xl bg-white p-8 shadow-sm ring-1 ring-zinc-200">
          <h1 className="mb-6 text-2xl font-semibold text-zinc-900">
            Connexion
          </h1>

          {error && (
            <p
              role="alert"
              className="mb-6 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800 ring-1 ring-red-200"
            >
              {error}
            </p>
          )}

          <a
            href={MICROSOFT_SIGN_IN_URL}
            className="flex w-full items-center justify-center gap-3 rounded-lg bg-zinc-900 px-4 py-3 font-medium text-white hover:bg-zinc-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-blue-500"
          >
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 21 21">
              <rect x="1" y="1" width="9" height="9" fill="#f25022" />
              <rect x="11" y="1" width="9" height="9" fill="#7fba00" />
              <rect x="1" y="11" width="9" height="9" fill="#00a4ef" />
              <rect x="11" y="11" width="9" height="9" fill="#ffb900" />
            </svg>
            Se connecter avec Microsoft
          </a>

          <div className="my-6 flex items-center gap-3 text-sm text-zinc-500">
            <span className="h-px flex-1 bg-zinc-200" />
            ou
            <span className="h-px flex-1 bg-zinc-200" />
          </div>

          <form onSubmit={onSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="email"
                className="mb-1 block text-sm font-medium text-zinc-800"
              >
                Email
              </label>
              <input
                id="email"
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-zinc-900 focus:outline-none focus-visible:ring-4 focus-visible:ring-blue-500"
              />
            </div>
            <div>
              <label
                htmlFor="password"
                className="mb-1 block text-sm font-medium text-zinc-800"
              >
                Mot de passe
              </label>
              <input
                id="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-zinc-900 focus:outline-none focus-visible:ring-4 focus-visible:ring-blue-500"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg border border-zinc-900 px-4 py-2 font-medium text-zinc-900 hover:bg-zinc-100 disabled:opacity-60 focus:outline-none focus-visible:ring-4 focus-visible:ring-blue-500"
            >
              {submitting ? "Connexion…" : "Se connecter"}
            </button>
          </form>
        </div>
      </main>
    </>
  );
}
