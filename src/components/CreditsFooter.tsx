import { CENTER_NAME, FIXED_CREATIVE_TEAM, FIXED_DIRECTOR } from '../data/subjects';

interface CreditsFooterProps {
  onZoomPhoto: (src: string, alt: string, caption?: string) => void;
}

export function CreditsFooter({ onZoomPhoto }: CreditsFooterProps) {
  return (
    <footer className="mt-16 border-t border-slate-800/80 bg-[#05070c]">
      <div className="mx-auto max-w-5xl px-4 sm:px-6 pt-10 pb-12 text-center">
        {/* Director Highlight (Fixed, non-editable) */}
        <div className="flex flex-col items-center pb-10 border-b border-slate-800/90">
          <p className="text-xs font-medium text-slate-400 mb-3">
            {CENTER_NAME} · পরিচালক
          </p>
          <button
            type="button"
            onClick={() =>
              onZoomPhoto(
                FIXED_DIRECTOR.imagePath,
                FIXED_DIRECTOR.name,
                `পরিচালক · ${FIXED_DIRECTOR.name}`,
              )
            }
            className={`group w-full max-w-[230px] overflow-hidden rounded-2xl border ${FIXED_DIRECTOR.borderClass} bg-[#0b101b] shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 cursor-zoom-in`}
          >
            <img
              src={FIXED_DIRECTOR.imagePath}
              alt={`${FIXED_DIRECTOR.name} — পরিচালক`}
              referrerPolicy="no-referrer"
              className="aspect-square w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
            />
          </button>
          <p className="mt-3 text-base font-semibold text-cyan-300">{FIXED_DIRECTOR.name}</p>
        </div>

        {/* OUR CREATIVE TEAM Section (Fixed, non-editable portraits) */}
        <div className="pt-10">
          <h2 className="font-latin text-xl sm:text-2xl font-bold tracking-[0.06em] text-white mb-8">
            OUR CREATIVE TEAM
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-8 max-w-2xl mx-auto">
            {FIXED_CREATIVE_TEAM.map((member) => (
              <div key={member.id} className="flex flex-col items-center">
                <button
                  type="button"
                  onClick={() =>
                    onZoomPhoto(
                      member.imagePath,
                      member.name,
                      `${member.roleLabel} · ${member.name}`,
                    )
                  }
                  className={`group w-full max-w-[230px] overflow-hidden rounded-2xl border ${member.borderClass} bg-[#0b101b] shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 cursor-zoom-in`}
                >
                  <img
                    src={member.imagePath}
                    alt={`${member.name} — ${member.roleLabel}`}
                    referrerPolicy="no-referrer"
                    className="aspect-square w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                  />
                </button>
                <span
                  className={`font-latin mt-4 inline-block rounded-full px-4 py-1 text-xs font-semibold tracking-[0.08em] ${member.badgeClass}`}
                >
                  {member.roleLabel}
                </span>
                <p className="font-latin mt-2 text-lg sm:text-xl font-bold text-white tracking-tight">
                  {member.name}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
