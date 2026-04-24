"use client";

import Image from "next/image";
import { motion } from "framer-motion";

type LogoVariant = "standard" | "icon";
type LogoBackground = "transparent" | "white";

type LogoProps = {
  variant?: LogoVariant;
  background?: LogoBackground;
  className?: string;
  priority?: boolean;
};

const JIGGLE_TRANSITION = {
  duration: 0.42,
  ease: "easeInOut" as const,
};

export default function Logo({
  variant = "standard",
  background = "transparent",
  className = "",
  priority = false,
}: LogoProps) {
  const backgroundClass = background === "white" ? "bg-white" : "bg-transparent";

  if (variant === "icon") {
    return (
      <motion.div
        whileHover={{ rotate: [0, -2.2, 1.6, -1, 0], y: [0, -1, 0.5, 0] }}
        transition={JIGGLE_TRANSITION}
        className={`relative h-12 w-12 shrink-0 rounded-lg ${backgroundClass} ${className}`}
      >
        <Image
          src="/logo.png"
          alt="Venture Discovery icon"
          fill
          priority={priority}
          sizes="48px"
          className="object-contain object-center p-0.5"
        />
      </motion.div>
    );
  }

  return (
    <motion.div
      whileHover={{ rotate: [0, -1.4, 1.1, -0.6, 0], y: [0, -1, 0] }}
      transition={JIGGLE_TRANSITION}
      className={`relative h-12 min-h-[3rem] w-[176px] min-w-0 ${backgroundClass} ${className}`}
    >
      <Image
        src="/logo.png"
        alt="Venture Discovery"
        fill
        priority={priority}
        sizes="(max-width: 640px) 160px, 176px"
        className="object-contain object-left"
      />
    </motion.div>
  );
}
