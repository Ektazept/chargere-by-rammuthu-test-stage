import "server-only";
import { createServerClient } from "@supabase/ssr";
import type { cookies } from "next/headers";
import { supabaseUrl, supabaseKey } from "./config";
export function createClient(
  jar: Awaited<ReturnType<typeof cookies>>,
  write = false,
) {
  return createServerClient(supabaseUrl!, supabaseKey!, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (items) => {
        if (write)
          for (const { name, value, options } of items)
            jar.set(name, value, {
              ...options,
              httpOnly: true,
              sameSite: "lax",
            });
      },
    },
  });
}
