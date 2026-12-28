import Link from "next/link";
export default function Missing() {
  return (
    <main className="wrap">
      <h1>404 · Page not found</h1>
      <Link className="btn" href="/">
        Back to home
      </Link>
    </main>
  );
}
