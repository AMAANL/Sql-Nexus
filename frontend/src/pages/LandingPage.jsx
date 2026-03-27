import { motion } from "framer-motion";
import { ArrowRight, DatabaseZap, GitBranchPlus, ShieldCheck } from "lucide-react";

import Button from "../components/Button";

const features = [
  {
    title: "Metadata-driven query generation",
    body: "Schema introspection, automatic joins, and SQLAlchemy Core keep report building safe and adaptable.",
    icon: DatabaseZap,
  },
  {
    title: "Relationship-aware analytics engine",
    body: "Foreign keys become a graph so analysts can move across tables without knowing the database topology.",
    icon: GitBranchPlus,
  },
  {
    title: "Built-in query risk controls",
    body: "Join depth, missing filters, and scan risk are surfaced before heavy queries hit production data.",
    icon: ShieldCheck,
  },
];

export default function LandingPage({ onGetStarted }) {
  return (
    <section className="relative overflow-hidden border-b border-white/10">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,_rgba(19,135,245,0.22),_transparent_35%),radial-gradient(circle_at_80%_20%,_rgba(16,185,129,0.16),_transparent_26%),linear-gradient(135deg,_#020617_0%,_#0f172a_50%,_#111827_100%)]" />
      <div className="absolute inset-0 bg-grid bg-[size:34px_34px] opacity-30" />
      <div className="relative mx-auto grid min-h-[92vh] max-w-7xl gap-12 px-6 py-12 lg:grid-cols-[1.05fr_0.95fr] lg:px-10">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7 }}
          className="flex flex-col justify-center"
        >
          <p className="text-sm uppercase tracking-[0.4em] text-brand-300">Production Analytics Workspace</p>
          <h1 className="mt-6 max-w-3xl font-display text-5xl font-semibold leading-tight text-white md:text-7xl">
            Build dynamic reports with the control of SQL and none of the manual query writing.
          </h1>
          <p className="mt-6 max-w-2xl text-lg leading-8 text-slate-300">
            Dynamic Report Builder & Analytics Engine turns live database metadata into a governed reporting
            workspace for analysts, operations teams, and internal platforms.
          </p>
          <div className="mt-10 flex flex-wrap gap-4">
            <Button className="gap-2 px-6 py-3 text-base" onClick={onGetStarted}>
              Get Started
              <ArrowRight size={16} />
            </Button>
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] px-5 py-3 text-sm text-slate-300">
              FastAPI + SQLAlchemy Core + PostgreSQL + React
            </div>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, scale: 0.94 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.9, delay: 0.15 }}
          className="flex items-center"
        >
          <div className="w-full rounded-[2rem] border border-white/10 bg-slate-950/70 p-6 shadow-ambient backdrop-blur-xl">
            <div className="grid gap-5 sm:grid-cols-3">
              {features.map((feature) => {
                const Icon = feature.icon;
                return (
                  <div key={feature.title} className="rounded-3xl border border-white/10 bg-white/[0.03] p-5">
                    <Icon className="text-brand-300" size={20} />
                    <h3 className="mt-6 text-base font-semibold text-white">{feature.title}</h3>
                    <p className="mt-3 text-sm leading-6 text-slate-400">{feature.body}</p>
                  </div>
                );
              })}
            </div>

            <div className="mt-6 rounded-[1.75rem] border border-brand-400/15 bg-gradient-to-br from-brand-500/12 via-transparent to-emerald-400/10 p-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs uppercase tracking-[0.3em] text-brand-300">Execution Overview</p>
                  <h3 className="mt-3 text-2xl font-semibold text-white">Schema-aware query orchestration</h3>
                </div>
                <div className="rounded-full border border-emerald-400/20 bg-emerald-500/10 px-3 py-1 text-xs text-emerald-300">
                  Risk Monitored
                </div>
              </div>
              <div className="mt-8 grid gap-3 text-sm text-slate-300">
                <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3">
                  <span>Auto-join path resolution</span>
                  <span>Enabled</span>
                </div>
                <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3">
                  <span>Parameterized SQL generation</span>
                  <span>Safe</span>
                </div>
                <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3">
                  <span>Streaming export engine</span>
                  <span>CSV / Excel</span>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
