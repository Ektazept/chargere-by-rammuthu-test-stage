const positions: Record<string, number> = {
  iphones: 0,
  android: 24.5,
  accessories: 47.8,
  audio: 73,
  tablets: 99,
};
export function CategoryArt({
  slug,
  illustration = false,
}: {
  slug: string;
  illustration?: boolean;
}) {
  if (!Object.hasOwn(positions, slug)) return null;
  const art = (
    <span
      className="category-art"
      style={{ backgroundPosition: positions[slug] + "% center" }}
      aria-hidden="true"
    />
  );
  return illustration ? (
    <figure className="category-preview">
      <div className="illustration-frame">{art}</div>
      <figcaption>Category illustration</figcaption>
    </figure>
  ) : (
    art
  );
}
