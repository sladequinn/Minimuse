import { motion } from "motion/react";
import { User } from "../firebase";
import { LogOut, User as UserIcon } from "lucide-react";

interface HeaderProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  isAdminLoggedIn: boolean;
  onLogoutAdmin: () => void;
  user: User | null;
  onLogoutGoogle: () => void;
}

export default function Header({ 
  activeTab, 
  setActiveTab, 
  isAdminLoggedIn, 
  onLogoutAdmin,
  user,
  onLogoutGoogle
}: HeaderProps) {
  const isAdminEmail = (email: string | null | undefined) => {
    if (!email) return false;
    const lower = email.toLowerCase();
    return lower === "sladebquinn@gmail.com" || lower === "minimusexo@gmail.com";
  };

  const tabs = [
    { id: "intro", label: "home" },
    { id: "booking", label: "booking" },
    { id: "arcade", label: "arcade 🥷" },
  ];

  if (user && isAdminEmail(user.email)) {
    tabs.push({ id: "admin", label: "admin" });
  }

  return (
    <header className={`fixed top-0 left-0 w-full z-50 px-4 transition-all duration-300 flex justify-between items-center backdrop-blur-md bg-black/40 border-b border-white/5 ${
      activeTab === "arcade" ? "py-2.5 sm:py-3 md:py-3.5 sm:px-6 md:px-12" : "py-3 sm:py-5 md:py-6 sm:px-6 md:px-12"
    }`}>
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 1.5, ease: [0.22, 1, 0.36, 1] }}
        className="cursor-pointer"
        onClick={() => setActiveTab("intro")}
      >
        <span className="font-sans text-sm sm:text-base md:text-lg tracking-[0.25em] sm:tracking-[0.4em] font-light text-zinc-300 hover:text-white transition-colors duration-500">
          minimuse<span className="text-[#ff2a85] font-bold drop-shadow-[0_0_4px_#ff2a85]">.</span>
        </span>
      </motion.div>

      <nav className="flex items-center space-x-3 sm:space-x-6 md:space-x-8">
        <div className="flex space-x-3 sm:space-x-6 md:space-x-10">
          {tabs.map((tab, idx) => (
            <motion.button
              key={tab.id}
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 1.5, delay: idx * 0.1, ease: [0.22, 1, 0.36, 1] }}
              onClick={() => setActiveTab(tab.id)}
              className="relative py-1 font-sans text-[10px] sm:text-xs md:text-sm tracking-[0.12em] sm:tracking-[0.2em] font-light transition-colors duration-500 focus:outline-none"
            >
              <span className={activeTab === tab.id ? "text-white" : "text-zinc-500 hover:text-zinc-300"}>
                {tab.label}
              </span>
              {activeTab === tab.id && (
                <motion.div
                  layoutId="activeTabUnderline"
                  className="absolute bottom-0 left-0 w-full h-[1px] bg-[#ff2a85] shadow-[0_0_8px_#ff2a85]"
                  transition={{ type: "spring", stiffness: 300, damping: 30 }}
                />
              )}
            </motion.button>
          ))}
        </div>

        {user ? (
          <div className="flex items-center space-x-3 border-l border-zinc-800/80 pl-4 sm:pl-6">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName || "User"}
                className="w-5 h-5 sm:w-6 sm:h-6 rounded-full border border-zinc-800 object-cover"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full border border-zinc-800 bg-zinc-950 flex items-center justify-center text-zinc-500">
                <UserIcon className="w-2.5 h-2.5 stroke-[1px]" />
              </div>
            )}
            <motion.button
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.7 }}
              whileHover={{ opacity: 1 }}
              onClick={onLogoutGoogle}
              className="text-[9px] sm:text-[10px] tracking-[0.1em] sm:tracking-[0.2em] text-zinc-500 hover:text-zinc-200 font-sans font-light focus:outline-none transition-colors flex items-center gap-1 uppercase"
              title="Sign Out Google Account"
            >
              <LogOut className="w-2.5 h-2.5 stroke-[1.25px]" />
              <span className="hidden sm:inline">signout</span>
            </motion.button>
          </div>
        ) : isAdminLoggedIn ? (
          <motion.button
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            onClick={onLogoutAdmin}
            className="text-[9px] sm:text-[10px] tracking-[0.1em] sm:tracking-[0.2em] text-zinc-500 hover:text-zinc-300 font-sans font-light focus:outline-none transition-colors"
          >
            logout
          </motion.button>
        ) : (
          <motion.button
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.6 }}
            whileHover={{ opacity: 1 }}
            onClick={() => setActiveTab("admin")}
            className="text-[9px] sm:text-[10px] tracking-[0.1em] sm:tracking-[0.2em] text-zinc-600 hover:text-zinc-300 font-sans font-light focus:outline-none transition-colors"
          >
            admin
          </motion.button>
        )}
      </nav>
    </header>
  );
}
