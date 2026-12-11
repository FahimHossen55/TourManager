"use client";
import { Moon, Sun } from "lucide-react";
import { useEffect } from "react";
export default function ThemeToggle() {
  useEffect(() => {
    const media = matchMedia("(prefers-color-scheme: dark)");
    const sync = () =>
      document.documentElement.classList.toggle(
        "dark",
        localStorage.getItem("theme")
          ? localStorage.getItem("theme") === "dark"
          : media.matches,
      );
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  return (
    <button
      className="icon-button theme"
      aria-label="Switch color theme"
      title="Switch color theme"
      onClick={() => {
        const dark = document.documentElement.classList.toggle("dark");
        localStorage.setItem("theme", dark ? "dark" : "light");
      }}
    >
      <Moon size={18} className="moon" />
      <Sun size={18} className="sun" />
    </button>
  );
}
