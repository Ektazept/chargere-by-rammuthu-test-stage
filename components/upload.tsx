"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
export function Copy({ url }: { url: string }) {
  const [text, set] = useState("Copy URL");
  return (
    <button
      type="button"
      onClick={() =>
        navigator.clipboard.writeText(url).then(
          () => set("Copied"),
          () => set("Copy unavailable"),
        )
      }
    >
      {text}
    </button>
  );
}
export function Upload({ initial = "products" }: { initial?: string }) {
  const [folder, setFolder] = useState(initial);
  const [message, set] = useState(""),
    [busy, toggle] = useState(false),
    router = useRouter();
  return (
    <div className="stack">
      <label>
        Save images in
        <select
          value={folder}
          disabled={busy}
          onChange={(e) => setFolder(e.target.value)}
        >
          <option value="products">Products</option>
          <option value="banners">Homepage banners</option>
          <option value="branches">Branches</option>
          <option value="gallery">Gallery</option>
        </select>
      </label>
      <label>
        Upload public images · JPEG, PNG or WebP, 4 MB each
        <input
          type="file"
          disabled={busy}
          accept="image/png,image/jpeg,image/webp"
          multiple
          onChange={async (e) => {
            const files = Array.from(e.target.files || []);
            toggle(true);
            let done = 0;
            try {
              for (const file of files) {
                set("Uploading " + (done + 1) + " of " + files.length);
                const body = new FormData();
                body.set("image", file);
                body.set("folder", folder);
                if (
                  file.size > 4000000 ||
                  !(await fetch("/api/media", { method: "POST", body })).ok
                )
                  throw Error();
                done++;
              }
              set(done + " uploaded");
            } catch {
              set(
                done +
                  " uploaded. Upload failed on file " +
                  (done + 1) +
                  ". Check size, type and permissions.",
              );
            } finally {
              toggle(false);
              router.refresh();
            }
          }}
        />
        <span role="status">{message}</span>
      </label>
    </div>
  );
}
