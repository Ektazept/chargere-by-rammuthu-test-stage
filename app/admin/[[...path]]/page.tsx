import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { storeReady, ready, type Query } from "@/lib/db";
import { access } from "@/lib/access";
import { authenticate } from "@/lib/auth";
import { modules } from "@/lib/modules";
import { label } from "@/lib/common";
import { Logo } from "@/components/interactive";
import { Manager, Overview } from "@/components/dashboard";
export const metadata = {
  title: "Store management",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";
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
  const configured = key === "login" && (await storeReady());
  if (key === "login")
    return (
      <main className="login">
        <Logo />
        <form className="panel stack" action={authenticate}>
          <h1>Staff sign in</h1>
          {!configured && (
            <p role="status">
              {ready
                ? "Supabase is connected. Run the store migration and seed before signing in."
                : "Supabase setup required."}
            </p>
          )}
          {q.error && (
            <p role="alert">
              Unable to authenticate. Check your credentials and account access.
            </p>
          )}
          {q.sent && <p>Check your email for a recovery link.</p>}
          <label>
            Email
            <input type="email" name="email" required />
          </label>
          <label>
            Password
            <input type="password" name="password" />
          </label>
          <button disabled={!configured}>Sign in</button>
          <button
            className="plain"
            disabled={!configured}
            name="action"
            value="recover"
          >
            Reset password
          </button>
        </form>
      </main>
    );
  const user = await access();
  if (!user) redirect("/admin/login");
  if (key === "reset")
    return (
      <form className="login stack" action={authenticate}>
        <h1>Change password</h1>
        {q.error && <p>Unable to update password.</p>}
        <label>
          New password
          <input type="password" required minLength={12} name="password" />
        </label>
        <button name="action" value="update">
          Update password
        </button>
      </form>
    );
  if (
    path.length > 2 ||
    (key && (!Object.hasOwn(modules, key) || !user.can(modules[key].area)))
  )
    notFound();
  const newCount = user.can("repairs")
    ? (
        await user.db
          .from("repairs")
          .select("id", { head: true, count: "exact" })
          .eq("status", "New")
          .throwOnError()
      ).count
    : 0;
  const title = key ? modules[key].title || label(key) : "Overview";
  return (
    <div className="admin">
      <aside>
        <Logo />
        <Link href="/admin">Overview</Link>
        {Object.entries(modules)
          .filter(([, m]) => user.can(m.area))
          .map(([k, m]) => (
            <Link
              key={k}
              aria-current={key === k ? "page" : undefined}
              href={"/admin/" + k}
            >
              {m.title || label(k)}
            </Link>
          ))}
      </aside>
      <main>
        <div className="between">
          <Link href="/admin">Admin / {title}</Link>
          {!!newCount && (
            <Link className="accent" href="/admin/repairs?status=New">
              {newCount} new repair {newCount === 1 ? "enquiry" : "enquiries"}
            </Link>
          )}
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
        {q.saved && <p role="status">Changes saved.</p>}
        {q.error && (
          <p className="accent" role="alert">
            {q.error === "cleanup"
              ? "Metadata deleted. Storage cleanup failed."
              : q.error === "invalid"
                ? "Check required fields, links, JSON and numeric values."
                : "Unable to save. Check references, duplicates, permissions or concurrent changes."}
          </p>
        )}
        {key ? (
          <Manager section={key} id={id} q={q} canUpload={user.can("media")} />
        ) : (
          <Overview can={user.can} />
        )}
      </main>
    </div>
  );
}
