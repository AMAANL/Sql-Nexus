import { classNames } from "../lib/utils";

export default function Button({ variant = "primary", className, children, ...props }) {
  const variants = {
    primary:
      "bg-brand-500 text-white hover:bg-brand-400 shadow-lg shadow-brand-500/20",
    secondary:
      "bg-white/10 text-slate-100 hover:bg-white/15 border border-white/10",
    ghost:
      "bg-transparent text-slate-300 hover:bg-white/10 border border-white/10",
  };

  return (
    <button
      className={classNames(
        "inline-flex items-center justify-center rounded-2xl px-4 py-2.5 text-sm font-semibold transition duration-200 disabled:cursor-not-allowed disabled:opacity-50",
        variants[variant],
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}
