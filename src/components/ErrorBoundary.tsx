import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'অপ্রত্যাশিত একটি সমস্যা হয়েছে।',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Uncaught app error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#070a10] text-slate-100 flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-2xl border border-rose-500/30 bg-[#0d121d] p-7 text-center">
            <AlertTriangle className="w-9 h-9 text-rose-400 mx-auto mb-4" aria-hidden="true" />
            <h1 className="text-xl font-semibold text-white mb-2">একটি সমস্যা দেখা দিয়েছে</h1>
            <p className="text-sm text-slate-300 leading-relaxed mb-6">
              ডাটা লোড করতে গিয়ে সাময়িক ত্রুটি হয়েছে। অনুগ্রহ করে পেজটি পুনরায় লোড করুন।
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-sm px-5 py-2.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              পুনরায় লোড করুন
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
