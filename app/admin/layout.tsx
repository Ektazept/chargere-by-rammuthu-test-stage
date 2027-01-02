import { AdminShell } from "@/components/admin-nav";
import { adminViewer } from "@/lib/admin-viewer";
import { modules } from "@/lib/modules";
import { label } from "@/lib/common";
import "./admin.css";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await adminViewer();
  if (!user) return children;
  const pages = {
    overview: "Overview",
    ...Object.fromEntries(
      Object.entries(modules)
        .filter(([, m]) => user.can(m.area))
        .map(([key, m]) => [key, m.title || label(key)]),
    ),
  };
  return <AdminShell pages={pages}>{children}</AdminShell>;
}
