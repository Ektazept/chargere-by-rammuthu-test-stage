import { cache } from "react";
import { access } from "./access";

// Only reuse the session lookup within one server render. Each page checks its own permissions.
export const adminViewer = cache(access);
