import { Suspense } from "react";
import { AdminLoading } from "@/components/admin-loading";
import { AdminNav } from "@/components/admin-nav";
import { Inventory } from "@/components/inventory";
import "./admin.css";
import Link from "@/components/admin-link";
import { notFound, redirect } from "next/navigation";
import { ready, type Query } from "@/lib/db";
import { access } from "@/lib/access";
import { authenticate } from "@/lib/auth";
import { modules } from "@/lib/modules";
import { label } from "@/lib/common";
import { Logo } from "@/components/interactive";
import { Manager, Overview } from "@/components/dashboard";
const loginMessages: Record<string, string> = {
  email: "Enter a valid email address.",
  password: "Enter your password (up to 128 characters).",
  credentials:
    "Email or password incorrect. Check your store login or reset your password.",
  limited: "Too many attempts. Try again in 15 minutes.",
  expired: "This password reset link is invalid or expired.",
  mail: "Email recovery is not configured. Contact the store owner.",
};
export const metadata = {
  title: "Store management",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";
async function RepairNotice({
  user,
}: {
  user: Awaited<ReturnType<typeof access>>;
}) {
  if (!user?.can("repairs")) return null;
  const count = await user.db
    .collection("repairs")
    .countDocuments({ status: "New" });
  return count ? (
    <Link className="accent" href="/admin/repairs?status=New">
      {count} new repair {count === 1 ? "enquiry" : "enquiries"}
    </Link>
  ) : null;
}
export default async function Admin({
  params,
  searchParams,
}: {
  params: Promise<{ path?: string[] }>;
  searchParams: Promise<Query>;
}) {
  const path = (await params).path || [],
    [key, id] = path,
    q = await searchParams;
  const configured = ready;
  if (key === "login")
    return (
      <main className="login">
        <Logo />
        <form className="panel stack" action={authenticate}>
          <h1>Staff sign in</h1>
          {!configured && (
            <p role="status">
              Set MONGODB_URI and initialize the store to sign in.
            </p>
          )}
          {q.error && (
            <p role="alert">
              {Object.hasOwn(loginMessages, q.error)
                ? loginMessages[q.error]
                : "Unable to complete authentication. Please try again."}
            </p>
          )}
          {q.changed && <p>Password updated. Sign in again.</p>}
          {q.sent && (
            <p>
              If your account is active, check your email for a recovery link.
            </p>
          )}
          <label>
            Email
            <input type="email" name="email" required />
          </label>
          <label>
            Password
            <input
              type="password"
              name="password"
              required
              autoComplete="current-password"
            />
          </label>
          <button disabled={!configured}>Sign in</button>
          <button
            className="plain"
            disabled={!configured}
            name="action"
            formNoValidate
            value="recover"
          >
            Reset password
          </button>
        </form>
      </main>
    );
  const resetToken = typeof q.token === "string" ? q.token : "";
  const user = await access();
  if (key === "reset" && (user || resetToken))
    return (
      <form className="login stack" action={authenticate}>
        <h1>Change password</h1>
        <input type="hidden" name="token" value={resetToken} />
        {q.error && <p>Unable to update password.</p>}
        <label>
          New password
          <input
            type="password"
            required
            minLength={12}
            maxLength={128}
            name="password"
          />
        </label>
        <button name="action" value="update">
          Update password
        </button>
      </form>
    );
  if (!user) redirect("/admin/login");
  if (
    path.length > 2 ||
    (key && (!Object.hasOwn(modules, key) || !user.can(modules[key].area)))
  )
    notFound();
  const title = key ? modules[key].title || label(key) : "Overview";
  return (
    <div className="admin">
      <AdminNav
        current={key || "overview"}
        pages={{
          overview: "Overview",
          ...Object.fromEntries(
            Object.entries(modules)
              .filter(([, m]) => user.can(m.area))
              .map(([k, m]) => [k, m.title || label(k)]),
          ),
        }}
      />
      <main>
        <div className="between">
          <Link href="/admin">Admin / {title}</Link>
          <Suspense fallback={null}>
            <RepairNotice user={user} />
          </Suspense>
          <details>
            <summary>
              {user.profile.name} · {user.profile.role}
            </summary>
            <form className="row" action={authenticate}>
              <Link href="/admin/reset">Change password</Link>
              <button name="action" value="logout">
                Sign out
              </button>
            </form>
          </details>
        </div>
        <h1>{title}</h1>
        {q.saved && (
          <div className="info" role="status">
            Changes saved.
          </div>
        )}
        {q.error && (
          <p className="accent" role="alert">
            {q.error === "cleanup"
              ? "Metadata deleted. Storage cleanup failed."
              : q.error === "invalid"
                ? "Check required fields, links, JSON and numeric values."
                : "Unable to save. Check references, duplicates, permissions or concurrent changes."}
          </p>
        )}
        <Suspense
          key={JSON.stringify([path, q])}
          fallback={<AdminLoading title={title} editor={!!id} />}
        >
          <div className="admin-content">
            {key === "inventory" ? (
              <Inventory id={id} q={q} />
            ) : key ? (
              <Manager
                section={key}
                id={id}
                q={q}
                canUpload={user.can("media")}
              />
            ) : (
              <Overview can={user.can} />
            )}
          </div>
        </Suspense>
      </main>
    </div>
  );
}
