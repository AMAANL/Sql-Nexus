import { BarChart3, Database, Filter, Layers3, PlayCircle } from "lucide-react";

const navItems = [
  { label: "Schema Explorer", icon: Database },
  { label: "Field Builder", icon: Layers3 },
  { label: "Filters & Logic", icon: Filter },
  { label: "Run Analysis", icon: PlayCircle },
  { label: "Results", icon: BarChart3 },
];

export default function Sidebar() {
  return (
    <aside className="panel flex h-full flex-col justify-between p-5">
      <div className="space-y-10">
        <div>
          <p className="text-xs uppercase tracking-[0.3em] text-brand-300">Analytics Engine</p>
          <h2 className="mt-3 font-display text-2xl font-semibold text-white">Dynamic Report Builder</h2>
          <p className="mt-3 text-sm leading-6 text-slate-400">
            Metadata-driven reporting for teams that need fast answers without hand-written SQL.
          </p>
        </div>

        <nav className="space-y-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.label}
                className="flex items-center gap-3 rounded-2xl border border-white/5 bg-white/[0.03] px-4 py-3 text-sm text-slate-300"
              >
                <Icon size={16} className="text-brand-300" />
                <span>{item.label}</span>
              </div>
            );
          })}
        </nav>
      </div>

      <div className="rounded-3xl border border-brand-400/20 bg-brand-500/10 p-4 text-sm text-slate-200">
        Risk analysis highlights large scans, missing filters, and wide join paths before execution.
      </div>
    </aside>
  );
}
