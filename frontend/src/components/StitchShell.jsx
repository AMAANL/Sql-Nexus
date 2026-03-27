import { useState } from "react";

export default function StitchShell({ currentPage, onNavigate, topActions, children }) {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const navItems = [
    { key: "dashboard", label: "Dashboard", icon: "dashboard" },
    { key: "builder", label: "Create Report", icon: "add_chart" },
    { key: "lab", label: "Research Lab", icon: "science" },
  ];

  return (
    <div className="flex h-screen overflow-hidden bg-[#09090b] text-white font-sans">
      {/* Mobile Backdrop */}
      {isMobileMenuOpen && (
        <div 
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[60] md:hidden"
          onClick={() => setIsMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside className={`
        fixed inset-y-0 left-0 z-[70] w-64 bg-[#0c0c0e] border-r border-white/10 shrink-0 transition-transform duration-300 md:relative md:translate-x-0
        ${isMobileMenuOpen ? "translate-x-0" : "-translate-x-full"}
      `}>
        <div className="p-8 flex justify-between items-center">
          <div>
            <div className="text-2xl font-black accent-gradient-text tracking-tighter mb-1">Nexus</div>
            <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-500">Enterprise AI</div>
          </div>
          <button className="md:hidden text-zinc-500" onClick={() => setIsMobileMenuOpen(false)}>
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>
        <nav className="flex-1 px-4 space-y-2 overflow-y-auto scrollbar-hide">
          {navItems.map((item) => (
            <button
              key={item.key}
              onClick={() => {
                onNavigate(item.key);
                setIsMobileMenuOpen(false);
              }}
              className={`flex w-full items-center gap-3 px-4 py-3 rounded-xl transition-all duration-300 ${
                currentPage === item.key
                  ? "bg-white/10 text-white shadow-[0_0_20px_rgba(255,255,255,0.05)] border border-white/5"
                  : "text-zinc-500 hover:bg-white/5 hover:text-zinc-300 border border-transparent"
              }`}
            >
              <span className={`material-symbols-outlined text-[20px] ${currentPage === item.key ? "text-blue-400" : ""}`}>{item.icon}</span>
              <span className="text-xs font-bold uppercase tracking-widest">{item.label}</span>
            </button>
          ))}

        </nav>
        <div className="mt-auto p-6 border-t border-white/5">
          <button
            className="w-full bg-gradient-to-br from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white py-3 rounded-xl text-[11px] font-bold uppercase tracking-widest shadow-xl shadow-blue-500/10 transition-all active:scale-[0.98]"
            onClick={() => {
              onNavigate("builder");
              setIsMobileMenuOpen(false);
            }}
          >
            New Dashboard
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <header className="flex justify-between items-center w-full px-6 md:px-8 py-4 z-50 bg-white/[0.01] border-b border-white/5 h-20 shrink-0 backdrop-blur-md">
          <div className="flex items-center gap-4 md:gap-10">
            <button className="md:hidden p-2 text-zinc-400 hover:text-white" onClick={() => setIsMobileMenuOpen(true)}>
              <span className="material-symbols-outlined">menu</span>
            </button>
            <div className="text-sm font-bold tracking-widest text-zinc-400 uppercase truncate">Operational Console</div>
            <nav className="hidden md:flex items-center gap-8">
              <button
                className={`text-xs font-bold uppercase tracking-widest transition-colors ${currentPage === "dashboard" ? "text-blue-400" : "text-zinc-500 hover:text-zinc-300"}`}
                onClick={() => onNavigate("dashboard")}
              >
                Reports
              </button>
              <button
                className={`text-xs font-bold uppercase tracking-widest transition-colors ${currentPage === "builder" ? "text-blue-400" : "text-zinc-500 hover:text-zinc-300"}`}
                onClick={() => onNavigate("builder")}
              >
                Builder
              </button>
              <button 
                className={`text-xs font-bold uppercase tracking-widest transition-colors ${currentPage === "lab" ? "text-blue-400" : "text-zinc-500 hover:text-zinc-300"}`}
                onClick={() => onNavigate("lab")}
              >
                Research
              </button>
            </nav>
          </div>
          <div className="flex items-center gap-3 md:gap-6">{topActions}</div>
        </header>
        {children}
      </div>
    </div>
  );
}
