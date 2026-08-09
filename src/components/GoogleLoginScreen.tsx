import { useState } from "react";
import { motion } from "motion/react";
import { LogIn, AlertCircle } from "lucide-react";
import { loginWithGoogle, User } from "../firebase";

interface GoogleLoginScreenProps {
  onLoginSuccess: (user: User) => void;
}

export default function GoogleLoginScreen({ onLoginSuccess }: GoogleLoginScreenProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSignIn = async () => {
    setLoading(true);
    setError(null);
    try {
      const user = await loginWithGoogle();
      onLoginSuccess(user);
    } catch (err: any) {
      console.error("Google sign-in error:", err);
      setError("Failed to sign in. Please allow popups and try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-[75vh] md:min-h-[80vh] flex flex-col justify-center items-center px-6 bg-transparent text-zinc-100 overflow-hidden">
      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1, duration: 1.0, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 w-full max-w-md bg-zinc-950/40 border border-zinc-900 focus-within:border-[#ff2a85]/30 backdrop-blur-md p-10 rounded-lg text-center space-y-8 shadow-[0_10px_40px_rgba(0,0,0,0.6)] hover:shadow-[0_0_30px_rgba(255,42,133,0.03)] transition-all duration-700"
      >
        <div className="space-y-3">
          <div className="w-12 h-12 rounded-full border border-zinc-900 bg-zinc-950/60 flex items-center justify-center mx-auto text-zinc-400">
            <LogIn className="w-5 h-5 stroke-[1.25px] text-[#ff2a85]" />
          </div>
          <p className="text-[10px] tracking-[0.3em] text-zinc-500 uppercase">welcome to minimuse</p>
          <h3 className="text-xl font-sans font-light tracking-[0.2em] text-zinc-200">
            SIGN-IN
          </h3>
          <p className="text-xs text-zinc-500 font-light tracking-wide max-w-xs mx-auto leading-relaxed">
            Sign in with your Google account to access, view, and schedule your session bookings.
          </p>
        </div>

        <div className="space-y-4 pt-2">
          {error && (
            <motion.div
              initial={{ opacity: 0, y: -5 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex items-center space-x-2 text-xs text-red-400 bg-red-950/10 p-3 border border-red-900/30 rounded"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </motion.div>
          )}

          <button
            onClick={handleSignIn}
            disabled={loading}
            className="w-full py-3.5 px-6 border border-zinc-800 hover:border-[#ff2a85]/50 hover:bg-zinc-900/20 text-xs tracking-[0.2em] font-light text-zinc-200 hover:text-white transition-all duration-500 rounded flex items-center justify-center gap-3 disabled:opacity-55 disabled:cursor-not-allowed hover:shadow-[0_0_20px_rgba(255,42,133,0.1)]"
          >
            {loading ? (
              <span className="inline-block w-4 h-4 border border-zinc-600 border-t-zinc-200 rounded-full animate-spin"></span>
            ) : (
              <>
                <LogIn className="w-3.5 h-3.5 stroke-[1.5px]" />
                SIGN IN WITH GOOGLE
              </>
            )}
          </button>
        </div>


      </motion.div>
    </div>
  );
}
