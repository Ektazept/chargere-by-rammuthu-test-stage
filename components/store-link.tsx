import Link from "next/link";
import type { ComponentProps } from "react";

export default function StoreLink({
  href,
  ...props
}: ComponentProps<typeof Link>) {
  if (typeof href === "string" && /^(https?:)?\/\//i.test(href))
    return (
      <Link {...props} href={href} target="_blank" rel="noopener noreferrer" />
    );
  return <Link {...props} href={href} />;
}
