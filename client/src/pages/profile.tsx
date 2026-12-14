import Head from "next/head";
import { useRouter } from "next/router";
import { useEffect, useState } from "react";
import { logout, refreshSession, Session } from "@/lib/auth";

const ROLE_LABELS = {
  EMPLOYEE: "Employé",
  MANAGER: "Manager",
  ADMIN: "Administrateur",
} as const;

export default function ProfilePage() {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);

  useEffect(() => {
    refreshSession()
      .then(setSession)
      .catch(() => router.replace("/login/"));
  }, [router]);

  async function onLogout() {
    await logout().catch(() => undefined);
    await router.replace("/login/");
  }

  return (
    <>
      <Head>
        <title>Mon profil · Time Manager</title>
      </Head>
      <main className="flex min-h-screen items-center justify-center bg-zinc-50 px-4">
        <div className="w-full max-w-sm rounded-2xl bg-white p-8 shadow-sm ring-1 ring-zinc-200">
          {!session ? (
            <p role="status" className="text-zinc-600">
              Chargement de la session…
            </p>
          ) : (
            <>
              <h1 className="mb-1 text-2xl font-semibold text-zinc-900">
                {session.user.firstName} {session.user.lastName}
              </h1>
              <p className="mb-6 text-zinc-600">{session.user.email}</p>

              <dl className="mb-8 space-y-2 text-sm">
                <div className="flex justify-between">
                  <dt className="text-zinc-600">Rôle</dt>
                  <dd className="font-medium text-zinc-900">
                    {ROLE_LABELS[session.user.role]}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-zinc-600">Session</dt>
                  <dd className="font-medium text-zinc-900">
                    Access token valable {Math.round(session.expiresIn / 60)}{" "}
                    min
                  </dd>
                </div>
              </dl>

              <button
                type="button"
                onClick={onLogout}
                className="w-full rounded-lg bg-zinc-900 px-4 py-2 font-medium text-white hover:bg-zinc-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-blue-500"
              >
                Se déconnecter
              </button>
            </>
          )}
        </div>
      </main>
    </>
  );
}
