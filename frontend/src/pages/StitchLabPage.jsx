import { useState, useEffect } from "react";
import StitchShell from "../components/StitchShell";
import { fetchSchema } from "../services/api";

export default function StitchLabPage({ onNavigate }) {
  const [schema, setSchema] = useState({ tables: [], foreign_keys: [] });
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("explorer");

  useEffect(() => {
    async function load() {
      try {
        const data = await fetchSchema();
        setSchema(data);
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  return (
    <StitchShell currentPage="lab" onNavigate={onNavigate}>
      <main className="flex-1 overflow-y-auto p-4 md:p-10 bg-transparent min-w-0">
        <div className="max-w-7xl mx-auto space-y-10">
          <div className="flex flex-col md:flex-row justify-between items-end gap-6">
            <div className="space-y-1">
              <h1 className="text-4xl font-black tracking-tighter text-white uppercase italic">Research Lab</h1>
              <p className="text-zinc-500 text-sm font-medium tracking-wide">Experimental schema analysis and relational mapping.</p>
            </div>
            <div className="flex gap-2 bg-white/5 p-1 rounded-2xl border border-white/10">
              <button 
                onClick={() => setActiveTab("explorer")}
                className={`px-6 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${activeTab === "explorer" ? "bg-blue-600 text-white shadow-lg shadow-blue-600/20" : "text-zinc-500 hover:text-white"}`}
              >
                Schema Explorer
              </button>
              <button 
                onClick={() => setActiveTab("graph")}
                className={`px-6 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${activeTab === "graph" ? "bg-violet-600 text-white shadow-lg shadow-violet-600/20" : "text-zinc-500 hover:text-white"}`}
              >
                Relational Graph
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
            <div className="lg:col-span-1 space-y-6">
              <div className="glass-card rounded-3xl p-6 border-white/5">
                <h3 className="text-[10px] font-black text-zinc-500 uppercase tracking-[0.2em] mb-4">Lab Stats</h3>
                <div className="space-y-4">
                  <div className="flex justify-between items-center">
                    <span className="text-[11px] font-bold text-zinc-400">Physical Tables</span>
                    <span className="text-sm font-black text-blue-400">{schema.tables.length}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-[11px] font-bold text-zinc-400">Total Sockets (FKs)</span>
                    <span className="text-sm font-black text-violet-400">{schema.foreign_keys.length}</span>
                  </div>
                </div>
              </div>

              <div className="glass-card rounded-3xl p-6 border-white/5 bg-blue-500/[0.02]">
                <h3 className="text-[10px] font-black text-blue-400 uppercase tracking-[0.2em] mb-4">Researcher Notes</h3>
                <p className="text-[11px] text-zinc-400 leading-relaxed font-medium">
                  Use the explorer to audit data types and primary key constraints. The graph view visualizes how tables stitch together via foreign key relationships.
                </p>
              </div>
            </div>

            <div className="lg:col-span-3 space-y-8">
              {activeTab === "explorer" ? (
                <div className="space-y-6">
                  {schema.tables.map((table) => (
                    <div key={`${table.table_schema}.${table.table_name}`} className="glass-card rounded-3xl overflow-hidden border-white/5 group hover:border-blue-500/20 transition-all">
                      <div className="px-8 py-6 bg-white/[0.02] border-b border-white/5 flex justify-between items-center">
                        <div className="flex items-center gap-4">
                          <div className="p-2.5 bg-blue-500/10 text-blue-400 rounded-xl">
                            <span className="material-symbols-outlined text-[20px]">table_rows</span>
                          </div>
                          <div>
                            <h4 className="text-sm font-black text-white uppercase tracking-tight">{table.table_name}</h4>
                            <p className="text-[9px] font-bold text-zinc-500 uppercase tracking-widest">{table.table_schema}</p>
                          </div>
                        </div>
                        <div className="text-[10px] font-black text-zinc-600 uppercase tracking-widest">
                          {table.columns.length} Fields
                        </div>
                      </div>
                      <div className="p-0 overflow-x-auto min-w-0">
                        <table className="w-full text-left min-w-[600px]">
                          <thead>
                            <tr className="border-b border-white/5">
                              <th className="px-8 py-4 text-[9px] font-black text-zinc-500 uppercase tracking-widest">Field Name</th>
                              <th className="px-8 py-4 text-[9px] font-black text-zinc-500 uppercase tracking-widest">Data Type</th>
                              <th className="px-8 py-4 text-[9px] font-black text-zinc-500 uppercase tracking-widest text-right">Constraint</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-white/[0.01]">
                            {table.columns.map((col) => (
                              <tr key={col.column_name} className="hover:bg-white/[0.01] transition-colors">
                                <td className="px-8 py-4 text-[11px] font-bold text-zinc-300">{col.column_name}</td>
                                <td className="px-8 py-4">
                                  <span className="text-[9px] font-black px-2 py-0.5 rounded bg-white/5 text-zinc-500 uppercase tracking-widest">
                                    {col.udt_name}
                                  </span>
                                </td>
                                <td className="px-8 py-4 text-right">
                                  {col.is_nullable ? (
                                    <span className="text-[9px] font-bold text-zinc-600 uppercase tracking-widest">Nullable</span>
                                  ) : (
                                    <span className="text-[9px] font-black text-blue-500/50 uppercase tracking-widest">Required</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="glass-card rounded-3xl p-10 border-white/5 min-h-[500px] flex flex-col items-center justify-center text-center space-y-6">
                  <div className="w-20 h-20 rounded-full bg-violet-600/10 flex items-center justify-center relative">
                    <span className="material-symbols-outlined text-violet-400 text-4xl animate-pulse">hub</span>
                    <div className="absolute inset-0 rounded-full border border-violet-600/20 blur-xl"></div>
                  </div>
                  <div className="space-y-2 max-w-sm">
                    <h3 className="text-lg font-black text-white uppercase italic tracking-tighter">Relational Logic Map</h3>
                    <p className="text-xs text-zinc-500 font-medium leading-relaxed uppercase tracking-widest">
                      Visualizing {schema.foreign_keys.length} foreign key connections across the network.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full max-w-2xl text-left">
                    {schema.foreign_keys.map((fk) => (
                      <div key={fk.constraint_name} className="p-4 bg-white/5 border border-white/5 rounded-2xl space-y-3">
                        <div className="flex items-center gap-2">
                           <span className="text-[10px] font-black text-zinc-500 uppercase tracking-widest">{fk.source_table}</span>
                           <span className="material-symbols-outlined text-sm text-blue-400 italic">arrow_forward</span>
                           <span className="text-[10px] font-black text-zinc-500 uppercase tracking-widest">{fk.target_table}</span>
                        </div>
                        <div className="text-[9px] font-bold text-blue-400 bg-blue-400/10 px-2 py-1 rounded inline-block uppercase tracking-widest">
                          {fk.source_column} ➜ {fk.target_column}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </StitchShell>
  );
}
