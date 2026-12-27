import { X } from 'lucide-react';
import { useEffect } from 'react';

interface ImageLightboxModalProps {
  src: string | null;
  alt: string;
  caption?: string;
  onClose: () => void;
}

export function ImageLightboxModal({ src, alt, caption, onClose }: ImageLightboxModalProps) {
  useEffect(() => {
    if (!src) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [src, onClose]);

  if (!src) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/90 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label={alt}
      onClick={onClose}
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="ছবি বন্ধ করুন"
        className="absolute top-4 right-4 rounded-full border border-slate-600 bg-slate-900/90 p-2.5 text-slate-100 hover:bg-slate-800 transition-colors cursor-pointer"
      >
        <X className="w-5 h-5" aria-hidden="true" />
      </button>

      <div
        className="max-w-4xl max-h-[88vh] flex flex-col items-center gap-3"
        onClick={(e) => e.stopPropagation()}
      >
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          className="max-h-[80vh] max-w-full rounded-xl object-contain border border-slate-700/80 shadow-2xl"
        />
        {caption && <p className="text-sm text-slate-200 text-center">{caption}</p>}
      </div>
    </div>
  );
}
