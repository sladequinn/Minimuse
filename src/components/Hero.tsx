import React from "react";

interface HeroProps {
  onEnter: () => void;
  onPlayMinigame?: () => void;
}

export default function Hero({
  onEnter,
  onPlayMinigame,
}: HeroProps) {
  return (
    <div className="relative flex-1 flex flex-col items-center justify-center px-6 text-center md:px-12 select-none min-h-[75vh]">
      
      {/* Massive typography */}
      <h1 className="font-sans text-5xl sm:text-7xl lg:text-8xl tracking-[0.35em] pl-[0.35em] font-light text-white uppercase select-none drop-shadow-[0_4px_15px_rgba(0,0,0,0.9)]">
        MINIMUSE
      </h1>

      {/* Action CTA Buttons */}
      <div className="mt-10 flex flex-col items-center justify-center gap-4 w-full max-w-xs">
        <button
          onClick={onEnter}
          className="group relative px-8 py-3 w-full text-xs tracking-[0.3em] font-light text-black bg-zinc-200 hover:bg-white hover:shadow-[0_0_20px_rgba(255,42,133,0.45)] transition-all duration-500 overflow-hidden rounded-sm border border-transparent hover:border-[#ff2a85]/50 uppercase"
        >
          <span className="relative z-10">BOOK SESSION</span>
        </button>

        {onPlayMinigame && (
          <button
            onClick={onPlayMinigame}
            className="group relative px-8 py-3 w-full text-xs tracking-[0.25em] font-light text-zinc-300 hover:text-white bg-zinc-950/60 hover:bg-zinc-900 transition-all duration-500 rounded-sm border border-zinc-800 hover:border-[#ff2a85] flex items-center justify-center gap-2 uppercase shadow-[0_0_15px_rgba(255,42,133,0.15)]"
          >
            <span>PLAY NINJA GAME 🥷</span>
          </button>
        )}
      </div>

    </div>
  );
}


