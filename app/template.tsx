"use client";
import { usePathname } from "next/navigation";
import { MotionConfig, motion } from "framer-motion";
export default function Template({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  if (path === "/admin" || path.startsWith("/admin/")) return children;
  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        initial={{ opacity: 0.94 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.18 }}
      >
        {children}
      </motion.div>
    </MotionConfig>
  );
}
