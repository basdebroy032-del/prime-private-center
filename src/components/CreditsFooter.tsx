import { CENTER_NAME } from '../data/subjects';

export function CreditsFooter() {
  return (
    <footer className="mt-16 border-t border-slate-800/80 bg-[#05070c]">
      <div className="mx-auto max-w-4xl px-4 sm:px-6 pt-8 pb-10 text-center">
        <p className="text-sm font-medium text-slate-400">
          {CENTER_NAME} · পরিচালক:{' '}
          <span className="font-semibold text-cyan-300">মো আরমান হোসেন</span>
        </p>

        <div className="mt-7">
          <h2 className="font-latin text-xl sm:text-2xl font-bold tracking-[0.06em] text-white pb-5 border-b border-slate-800/90">
            OUR CREATIVE TEAM
          </h2>

          <div className="py-6 border-b border-slate-800/90 flex flex-col items-center gap-2.5">
            <span className="font-latin inline-block rounded-full bg-violet-500/18 border border-violet-400/25 px-4 py-1 text-xs font-semibold tracking-[0.08em] text-violet-300">
              UI/UX DESIGNER
            </span>
            <p className="font-latin text-xl sm:text-2xl font-bold text-white tracking-tight">
              Md. Hanif Islam
            </p>
          </div>

          <div className="pt-6 flex flex-col items-center gap-2.5">
            <span className="font-latin inline-block rounded-full bg-emerald-500/18 border border-emerald-400/25 px-4 py-1 text-xs font-semibold tracking-[0.08em] text-emerald-400">
              WEB DEVELOPER
            </span>
            <p className="font-latin text-xl sm:text-2xl font-bold text-white tracking-tight">
              Basudeb Fluxco
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}
