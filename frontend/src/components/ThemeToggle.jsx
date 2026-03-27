import { MoonStar, SunMedium } from "lucide-react";

import Button from "./Button";

export default function ThemeToggle({ theme, onToggle }) {
  return (
    <Button variant="secondary" className="gap-2" onClick={onToggle}>
      {theme === "dark" ? <SunMedium size={16} /> : <MoonStar size={16} />}
      {theme === "dark" ? "Light Mode" : "Dark Mode"}
    </Button>
  );
}
