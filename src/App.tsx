import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Booking } from "./types";
import { PRE_SEEDED_BOOKINGS, ADMIN_PASSWORD } from "./data";
import Header from "./components/Header";
import Hero from "./components/Hero";
import BookingSystem, { parseTimeToMinutes as parseTimeToMins, parseDurationToMinutes as parseDurationToMins } from "./components/BookingSystem";
import AdminPanel from "./components/AdminPanel";
import GoogleLoginScreen from "./components/GoogleLoginScreen";
import NinjaMinigame from "./components/NinjaMinigame";
import { auth, db, onAuthStateChanged, logoutUser, User, handleFirestoreError, OperationType } from "./firebase";
import { collection, getDocs, doc, setDoc, deleteDoc, onSnapshot, writeBatch } from "firebase/firestore";

import { ShieldAlert } from "lucide-react";
import { VIDEO_CONFIG } from "./videoConfig";

export default function App() {
  const [activeTab, setActiveTab] = useState<string>("intro");
  const [isVideoPlaying, setIsVideoPlaying] = useState<boolean>(false);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [isAdminLoggedIn, setIsAdminLoggedIn] = useState<boolean>(false);
  const [user, setUser] = useState<User | null>(null);
  const [loadingAuth, setLoadingAuth] = useState<boolean>(true);

  // Track tab history to detect straight jump from intro/home to admin
  const [previousTab, setPreviousTab] = useState<string>("intro");
  const [jumpedFromHomeToAdmin, setJumpedFromHomeToAdmin] = useState<boolean>(false);

  useEffect(() => {
    if (activeTab === "admin" && previousTab === "intro") {
      setJumpedFromHomeToAdmin(true);
    } else if (activeTab !== "admin") {
      setJumpedFromHomeToAdmin(false);
    }
    setPreviousTab(activeTab);
  }, [activeTab]);

  const mainVideoRef = useRef<HTMLVideoElement>(null);
  const adminVideoRef = useRef<HTMLVideoElement>(null);
  const jumpVideoRef = useRef<HTMLVideoElement>(null);

  const [visibleVideo, setVisibleVideo] = useState<"main" | "admin" | "jump">("main");
  const [videoDirection, setVideoDirection] = useState<"forward" | "reverse">("forward");

  const prevTabRef = useRef<string>("intro");

  useEffect(() => {
    const prevTab = prevTabRef.current;
    prevTabRef.current = activeTab;

    if (prevTab === activeTab) return;

    if (prevTab === "intro" && activeTab === "booking") {
      setVisibleVideo("main");
      setVideoDirection("forward");
    } else if (prevTab === "booking" && activeTab === "intro") {
      setVisibleVideo("main");
      setVideoDirection("reverse");
    } else if (prevTab === "booking" && activeTab === "admin") {
      setVisibleVideo("admin");
      setVideoDirection("forward");
    } else if (prevTab === "admin" && activeTab === "booking") {
      setVisibleVideo("admin");
      setVideoDirection("reverse");
    } else if (prevTab === "intro" && activeTab === "admin") {
      setVisibleVideo("jump");
      setVideoDirection("forward");
    } else if (prevTab === "admin" && activeTab === "intro") {
      setVisibleVideo("jump");
      setVideoDirection("reverse");
    }
  }, [activeTab]);

  // Work days of the week (0 = Sunday, 1 = Monday, ..., 6 = Saturday)
  // Default to weekends as requested: Sunday (0) and Saturday (6)
  const [workDays, setWorkDays] = useState<number[]>(() => {
    const saved = localStorage.getItem("minimuse_work_days");
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        return [0, 6];
      }
    }
    return [0, 6];
  });

  // Full calendar active work dates (YYYY-MM-DD format)
  const [activeDates, setActiveDates] = useState<string[]>(() => {
    const saved = localStorage.getItem("minimuse_active_dates");
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        return [];
      }
    }
    // Seed the first 90 days with weekend active dates
    const initial: string[] = [];
    const today = new Date();
    for (let i = -15; i < 90; i++) {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
      const dayOfWeek = d.getDay();
      if (dayOfWeek === 0 || dayOfWeek === 6) {
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, "0");
        const day = String(d.getDate()).padStart(2, "0");
        initial.push(`${y}-${m}-${day}`);
      }
    }
    return initial;
  });

  // Full calendar active group dates (YYYY-MM-DD format)
  const [groupDates, setGroupDates] = useState<string[]>(() => {
    const saved = localStorage.getItem("minimuse_group_dates");
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        return [];
      }
    }
    return [];
  });

  // Monitor Firebase Auth State
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      if (currentUser && currentUser.email) {
        const emailLower = currentUser.email.toLowerCase();
        if (emailLower === "sladebquinn@gmail.com" || emailLower === "minimusexo@gmail.com") {
          setIsAdminLoggedIn(true);
        } else {
          setIsAdminLoggedIn(false);
        }
      } else {
        setIsAdminLoggedIn(false);
      }
      setLoadingAuth(false);
    });
    return () => unsubscribe();
  }, []);

  // Real-time synchronization of bookings and settings from Firestore
  useEffect(() => {
    if (loadingAuth || !user) {
      return;
    }

    // 1. Listen to real-time changes in "bookings" collection
    const unsubBookings = onSnapshot(
      collection(db, "bookings"),
      (snapshot) => {
        const list: Booking[] = [];
        snapshot.forEach((doc) => {
          list.push(doc.data() as Booking);
        });
        if (list.length > 0) {
          setBookings(list);
          localStorage.setItem("minimuse_bookings_v3", JSON.stringify(list));
        } else {
          // If Firestore collection is empty, load pre-seeds or local storage
          const saved = localStorage.getItem("minimuse_bookings_v3");
          if (saved) {
            try {
              setBookings(JSON.parse(saved));
            } catch (e) {
              setBookings(PRE_SEEDED_BOOKINGS);
            }
          } else {
            setBookings(PRE_SEEDED_BOOKINGS);
          }
        }
      },
      (err) => {
        console.error("Firestore bookings snapshot error:", err);
        const saved = localStorage.getItem("minimuse_bookings_v3");
        if (saved) {
          try {
            setBookings(JSON.parse(saved));
          } catch (e) {
            setBookings(PRE_SEEDED_BOOKINGS);
          }
        } else {
          setBookings(PRE_SEEDED_BOOKINGS);
        }
      }
    );

    // 2. Listen to real-time changes in "settings" collection
    const unsubSettings = onSnapshot(
      collection(db, "settings"),
      (snapshot) => {
        snapshot.forEach((doc) => {
          if (doc.id === "activeDates") {
            const val = doc.data().value || [];
            setActiveDates(val);
            localStorage.setItem("minimuse_active_dates", JSON.stringify(val));
          } else if (doc.id === "groupDates") {
            const val = doc.data().value || [];
            setGroupDates(val);
            localStorage.setItem("minimuse_group_dates", JSON.stringify(val));
          } else if (doc.id === "workDays") {
            const val = doc.data().value || [0, 6];
            setWorkDays(val);
            localStorage.setItem("minimuse_work_days", JSON.stringify(val));
          }
        });
      },
      (err) => {
        console.error("Firestore settings snapshot error:", err);
      }
    );

    return () => {
      unsubBookings();
      unsubSettings();
    };
  }, [user, loadingAuth]);


  // Monitor activeTab and selection to control individual video play/pause states seamlessly
  useEffect(() => {
    const mainVideo = mainVideoRef.current;
    const adminVideo = adminVideoRef.current;
    const jumpVideo = jumpVideoRef.current;

    const getActiveVideoEl = () => {
      if (visibleVideo === "main") return mainVideo;
      if (visibleVideo === "admin") return adminVideo;
      return jumpVideo;
    };

    const activeEl = getActiveVideoEl();
    if (!activeEl) return;

    // Set standard playback rates
    if (mainVideo) mainVideo.playbackRate = 2.0;
    if (adminVideo) adminVideo.playbackRate = 2.0;
    if (jumpVideo) jumpVideo.playbackRate = 2.0;

    let rafId: number | null = null;

    const runForwardPlayback = () => {
      if (visibleVideo === "main" && activeTab === "intro") {
        activeEl.pause();
        activeEl.currentTime = 0;
      } else {
        const duration = activeEl.duration;
        const isValidDuration = !isNaN(duration) && duration > 0;

        if (isValidDuration && activeEl.currentTime >= (duration - 0.2)) {
          activeEl.currentTime = 0;
        }

        activeEl.play().catch(() => {});

        const checkEnd = () => {
          const d = activeEl.duration;
          if (!isNaN(d) && d > 0 && activeEl.currentTime >= (d - 0.1)) {
            activeEl.pause();
            activeEl.currentTime = d - 0.05;
          } else {
            rafId = requestAnimationFrame(checkEnd);
          }
        };
        rafId = requestAnimationFrame(checkEnd);
      }
    };

    const runReversePlayback = () => {
      activeEl.pause();

      if ((activeEl as any).__cleanupRewind) {
        (activeEl as any).__cleanupRewind();
      }

      let active = true;
      let lastTime = performance.now();
      const rewindSpeed = 2.0;

      const onSeeked = () => {
        if (!active) return;
        const now = performance.now();
        const elapsed = (now - lastTime) / 1000;
        lastTime = now;

        // Ensure we step back at least 0.04s to avoid getting stuck, but proportional to elapsed time
        const step = Math.max(elapsed * rewindSpeed, 0.04);
        const nextTime = activeEl.currentTime - step;

        if (nextTime > 0.05) {
          activeEl.currentTime = nextTime;
        } else {
          activeEl.currentTime = 0;
          cleanupAndFinish();
        }
      };

      const cleanupAndFinish = () => {
        active = false;
        activeEl.removeEventListener("seeked", onSeeked);
        (activeEl as any).__cleanupRewind = null;

        // Trigger transition completed
        if (visibleVideo === "admin") {
          setVisibleVideo("main");
          setVideoDirection("forward");
          if (mainVideo) {
            const d = mainVideo.duration;
            if (!isNaN(d) && d > 0) {
              mainVideo.currentTime = d - 0.05;
            } else {
              const onLoad = () => {
                mainVideo.currentTime = mainVideo.duration - 0.05;
                mainVideo.removeEventListener("loadedmetadata", onLoad);
              };
              mainVideo.addEventListener("loadedmetadata", onLoad);
            }
          }
        } else if (visibleVideo === "jump") {
          setVisibleVideo("main");
          setVideoDirection("forward");
          if (mainVideo) {
            mainVideo.currentTime = 0;
          }
        } else if (visibleVideo === "main") {
          setVideoDirection("forward");
        }
      };

      activeEl.addEventListener("seeked", onSeeked);
      (activeEl as any).__cleanupRewind = () => {
        active = false;
        activeEl.removeEventListener("seeked", onSeeked);
        (activeEl as any).__cleanupRewind = null;
      };

      // Kick off the first seek
      lastTime = performance.now();
      activeEl.currentTime = Math.max(0, activeEl.currentTime - 0.04);
    };

    if (videoDirection === "forward") {
      const d = activeEl.duration;
      if (isNaN(d) || d === 0) {
        const onLoadedMetadata = () => {
          runForwardPlayback();
          activeEl.removeEventListener("loadedmetadata", onLoadedMetadata);
        };
        activeEl.addEventListener("loadedmetadata", onLoadedMetadata);
      } else {
        runForwardPlayback();
      }
    } else {
      runReversePlayback();
    }

    return () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
      }
      if ((mainVideo as any).__cleanupRewind) (mainVideo as any).__cleanupRewind();
      if ((adminVideo as any).__cleanupRewind) (adminVideo as any).__cleanupRewind();
      if ((jumpVideo as any).__cleanupRewind) (jumpVideo as any).__cleanupRewind();
    };
  }, [visibleVideo, videoDirection, activeTab]);

  // Sync bookings state to localStorage and Firestore with proper diffing & deletion
  const syncBookingsToFirestoreAndLocal = async (updatedBookings: Booking[], oldBookings: Booking[]) => {
    localStorage.setItem("minimuse_bookings_v3", JSON.stringify(updatedBookings));

    // Find added or modified bookings
    const changed = updatedBookings.filter(bNew => {
      const bOld = oldBookings.find(b => b.id === bNew.id);
      if (!bOld) return true; // New booking
      return JSON.stringify(bOld) !== JSON.stringify(bNew); // Modified booking
    });

    // Find deleted bookings
    const deleted = oldBookings.filter(bOld => !updatedBookings.some(bNew => bNew.id === bOld.id));

    if (changed.length === 0 && deleted.length === 0) return;

    try {
      const batch = writeBatch(db);
      for (const b of changed) {
        batch.set(doc(db, "bookings", b.id), b);
      }
      for (const d of deleted) {
        batch.delete(doc(db, "bookings", d.id));
      }
      await batch.commit();
    } catch (err) {
      console.error("Error syncing bookings to Firestore:", err);
      handleFirestoreError(err, OperationType.WRITE, "bookings");
    }
  };

  const handleUpdateWorkDays = async (newWorkDays: number[]) => {
    setWorkDays(newWorkDays);
    localStorage.setItem("minimuse_work_days", JSON.stringify(newWorkDays));
    try {
      await setDoc(doc(db, "settings", "workDays"), { value: newWorkDays });
    } catch (err) {
      console.error("Error saving work days to Firestore:", err);
      handleFirestoreError(err, OperationType.WRITE, "settings/workDays");
    }
  };

  const handleUpdateActiveDates = async (newActiveDates: string[]) => {
    setActiveDates(newActiveDates);
    localStorage.setItem("minimuse_active_dates", JSON.stringify(newActiveDates));
    try {
      await setDoc(doc(db, "settings", "activeDates"), { value: newActiveDates });
    } catch (err) {
      console.error("Error saving active dates to Firestore:", err);
      handleFirestoreError(err, OperationType.WRITE, "settings/activeDates");
    }
  };

  const handleToggleDayState = async (dateStr: string) => {
    let updatedActive = [...activeDates];
    let updatedGroup = [...groupDates];

    const isActive = activeDates.includes(dateStr);
    const isGroup = groupDates.includes(dateStr);

    if (!isActive && !isGroup) {
      // Transition: Closed -> Work Day
      updatedActive.push(dateStr);
      updatedActive.sort();
    } else if (isActive) {
      // Transition: Work Day -> Group Day
      updatedActive = updatedActive.filter(d => d !== dateStr);
      updatedGroup.push(dateStr);
      updatedGroup.sort();
    } else {
      // Transition: Group Day -> Closed
      updatedGroup = updatedGroup.filter(d => d !== dateStr);
    }

    // Save activeDates
    setActiveDates(updatedActive);
    localStorage.setItem("minimuse_active_dates", JSON.stringify(updatedActive));

    // Save groupDates
    setGroupDates(updatedGroup);
    localStorage.setItem("minimuse_group_dates", JSON.stringify(updatedGroup));

    try {
      await setDoc(doc(db, "settings", "activeDates"), { value: updatedActive });
      await setDoc(doc(db, "settings", "groupDates"), { value: updatedGroup });
    } catch (err) {
      console.error("Error saving day states to Firestore:", err);
      handleFirestoreError(err, OperationType.WRITE, "settings/dayStates");
    }
  };

  // Client books a slot
  const handleBookSlot = (bookingId: string, name: string, email: string, phone?: string, note?: string, customDuration?: string) => {
    setBookings(prev => {
      const exists = prev.some((b) => b.id === bookingId);
      let updated: Booking[];
      
      if (exists) {
        updated = prev.map((b) => {
          if (b.id === bookingId) {
            if (b.isGroup) {
              const currentGroup = b.groupBookings || [];
              return {
                ...b,
                duration: customDuration || b.duration,
                groupBookings: [...currentGroup, { name, email, phone, note }],
                available: true,
              };
            } else {
              return {
                ...b,
                available: false,
                duration: customDuration || b.duration,
                bookedBy: {
                  name,
                  email,
                  phone,
                  note,
                },
              };
            }
          }
          return b;
        });
      } else {
        const match = bookingId.match(/^slot-(.+)-(\d{2}:\d{2})$/);
        const bookingDate = match ? match[1] : new Date().toISOString().split("T")[0];
        const bookingTime = match ? match[2] : "15:00";
        
        const newBooking: Booking = {
          id: bookingId,
          date: bookingDate,
          time: bookingTime,
          title: "Booking Session",
          duration: customDuration || "30 min",
          description: "",
          available: false,
          bookedBy: {
            name,
            email,
            phone,
            note,
          },
        };
        updated = [...prev, newBooking];
      }
      
      syncBookingsToFirestoreAndLocal(updated, prev);
      return updated;
    });
  };

  // Admin adds/replaces a slot
  const handleAddSlot = (newSlot: Omit<Booking, "id">) => {
    setBookings(prev => {
      const filtered = prev.filter(b => !(b.date === newSlot.date && b.time === newSlot.time));
      const slot: Booking = {
        ...newSlot,
        id: `b_${newSlot.date}_${newSlot.time.replace(":", "")}_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      };
      const updated = [...filtered, slot];
      syncBookingsToFirestoreAndLocal(updated, prev);
      return updated;
    });
  };

  // Admin updates an existing booking
  const handleUpdateBooking = (updatedBooking: Booking) => {
    setBookings(prev => {
      const updated = prev.map(b => b.id === updatedBooking.id ? updatedBooking : b);
      syncBookingsToFirestoreAndLocal(updated, prev);
      return updated;
    });
  };

  // Admin batch modifies slots
  const handleBatchModifySlots = (
    dateStr: string,
    targetTimeSlots: string[],
    type: "group" | "reserved" | "closed" | "delete"
  ) => {
    setBookings(prevBookings => {
      const targetSet = new Set(targetTimeSlots);
      const targetMinutes = targetTimeSlots.map(t => parseTimeToMins(t));

      // Remove ANY existing booking on dateStr that matches targetSet OR overlaps with targetTimeSlots
      const remainingBookings = prevBookings.filter(b => {
        if (b.date !== dateStr) return true;
        if (targetSet.has(b.time)) return false;
        if (b.time === "Full Day") return false;

        const bStart = parseTimeToMins(b.time);
        const bDur = parseDurationToMins(b.duration);
        const bEnd = bStart + bDur;

        for (const tm of targetMinutes) {
          if (tm >= bStart && tm < bEnd) return false;
        }

        return true;
      });

      let finalBookings = remainingBookings;

      if (type !== "delete") {
        const newSlots: Booking[] = targetTimeSlots.map((time) => {
          const slotId = `slot-${dateStr}-${time.replace(":", "")}`;
          if (type === "group") {
            return {
              id: slotId,
              title: "Group Session",
              date: dateStr,
              time,
              duration: "30 min",
              description: "Group session open for multiple attendees.",
              available: true,
              isGroup: true,
              groupBookings: [],
            };
          } else if (type === "reserved") {
            return {
              id: slotId,
              title: "Reserved",
              date: dateStr,
              time,
              duration: "30 min",
              description: "Reserved slot.",
              available: false,
              isGroup: false,
              bookedBy: {
                name: "Curator Reserved",
                email: "admin@minimuse.com",
                note: "Reserved by curator.",
              },
            };
          } else {
            return {
              id: slotId,
              title: "Closed",
              date: dateStr,
              time,
              duration: "30 min",
              description: "Closed slot.",
              available: false,
              isGroup: false,
              bookedBy: {
                name: "Closed",
                email: "admin@minimuse.com",
                note: "Closed by curator.",
              },
            };
          }
        });
        finalBookings = [...remainingBookings, ...newSlots];
      } else if (groupDates.includes(dateStr)) {
        // Explicit Vacant marker on Group Days so it overrides the default Group status
        const vacantSlots: Booking[] = targetTimeSlots.map((time) => ({
          id: `slot-${dateStr}-${time.replace(":", "")}`,
          title: "Vacant",
          date: dateStr,
          time,
          duration: "30 min",
          description: "",
          available: true,
          isGroup: false,
        }));
        finalBookings = [...remainingBookings, ...vacantSlots];
      }

      syncBookingsToFirestoreAndLocal(finalBookings, prevBookings);
      return finalBookings;
    });
  };

  // Admin toggles availability
  const handleToggleAvailability = (bookingId: string) => {
    setBookings(prev => {
      const updated = prev.map((b) => {
        if (b.id === bookingId) {
          const nextAvailable = !b.available;
          return {
            ...b,
            available: nextAvailable,
            bookedBy: nextAvailable
              ? undefined
              : b.bookedBy || { name: "Manual Block", email: "admin@minimuse.com", note: "Blocked by administrator." },
          };
        }
        return b;
      });
      syncBookingsToFirestoreAndLocal(updated, prev);
      return updated;
    });
  };

  // Admin deletes slot
  const handleDeleteSlot = (bookingId: string) => {
    setBookings(prev => {
      const updated = prev.filter((b) => b.id !== bookingId);
      syncBookingsToFirestoreAndLocal(updated, prev);
      return updated;
    });
  };

  // Reset to original pre-seeded schedule
  const handleResetPreseeds = () => {
    if (window.confirm("Are you sure you want to reset the schedule to the original available hours?")) {
      setBookings(prev => {
        syncBookingsToFirestoreAndLocal(PRE_SEEDED_BOOKINGS, prev);
        return PRE_SEEDED_BOOKINGS;
      });
    }
  };

  const handleLogoutAdmin = () => {
    setIsAdminLoggedIn(false);
    setActiveTab("intro");
  };

  return (
    <div
      className={`relative min-h-screen ${activeTab === "intro" ? "h-screen overflow-hidden" : ""} flex flex-col bg-zinc-950 text-zinc-100 font-sans selection:bg-zinc-200 selection:text-black overflow-x-hidden transition-colors duration-500`}
    >
      {/* Absolute master grain noise overlay */}
      <div 
         className="fixed inset-0 pointer-events-none opacity-[0.02] z-50 mix-blend-overlay"
         style={{
           backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noise'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.8' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noise)'/%3E%3C/svg%3E")`
         }}
      />

      {/* Global Background Video (Multi-layer crossfade to eliminate black flash/lag) */}
      <div className="fixed inset-0 w-full h-full z-0 pointer-events-none">
        {/* 1. Main Background Video */}
        <video
          ref={mainVideoRef}
          src={VIDEO_CONFIG.MAIN_BACKGROUND_URL}
          preload="auto"
          muted
          playsInline
          className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-1000 ease-in-out ${
            visibleVideo === "main" ? "opacity-60 md:opacity-70" : "opacity-0"
          }`}
        />

        {/* 2. Admin Panel Active Video */}
        <video
          ref={adminVideoRef}
          src={VIDEO_CONFIG.ADMIN_PANEL_URL}
          preload="auto"
          muted
          playsInline
          className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-1000 ease-in-out ${
            visibleVideo === "admin" ? "opacity-60 md:opacity-70" : "opacity-0"
          }`}
        />

        {/* 3. Direct Home-to-Admin Transition Video */}
        <video
          ref={jumpVideoRef}
          src={VIDEO_CONFIG.HOME_TO_ADMIN_JUMP_URL}
          preload="auto"
          muted
          playsInline
          className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-1000 ease-in-out ${
            visibleVideo === "jump" ? "opacity-60 md:opacity-70" : "opacity-0"
          }`}
        />

        {/* Custom vignette styling to keep the deep ambient look */}
        <div className="absolute inset-0 bg-radial-gradient from-transparent via-zinc-950/70 to-zinc-950" />
        <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-transparent to-zinc-950/50" />
      </div>

      <Header
        activeTab={activeTab}
        setActiveTab={(tab) => {
          setActiveTab(tab);
        }}
        isAdminLoggedIn={isAdminLoggedIn}
        onLogoutAdmin={handleLogoutAdmin}
        user={user}
        onLogoutGoogle={logoutUser}
      />

      <main className="relative z-10 flex-1 flex flex-col justify-center">
        <AnimatePresence mode="wait">
          {activeTab === "intro" && (
            <motion.div
              key="intro-section"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 1.05, filter: "blur(12px)" }}
              transition={{ duration: 1.0, ease: [0.22, 1, 0.36, 1] }}
              className="w-full flex-1 flex flex-col justify-center"
            >
              <Hero
                onEnter={() => {
                  setActiveTab("booking");
                }}
                onPlayMinigame={() => {
                  setActiveTab("arcade");
                }}
              />
            </motion.div>
          )}

          {activeTab === "booking" && (
            <motion.div
              key="booking-section"
              initial={{ opacity: 0, scale: 0.95, filter: "blur(12px)" }}
              animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
              exit={{ opacity: 0, scale: 1.05, filter: "blur(12px)" }}
              transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }}
              className="w-full px-4 pt-24 sm:pt-28 pb-8"
            >
              <div id="booking" className="border-t border-zinc-900/10 bg-transparent py-4">
                {loadingAuth ? (
                  <div className="min-h-[60vh] flex items-center justify-center">
                    <span className="inline-block w-6 h-6 border-2 border-zinc-800 border-t-zinc-200 rounded-full animate-spin"></span>
                  </div>
                ) : !user ? (
                  <GoogleLoginScreen onLoginSuccess={(u) => setUser(u)} />
                ) : (
                  <BookingSystem bookings={bookings} onBookSlot={handleBookSlot} activeDates={activeDates} groupDates={groupDates} user={user} />
                )}
              </div>
            </motion.div>
          )}

          {activeTab === "admin" && (
            <motion.div
              key="admin-section"
              initial={{ opacity: 0, scale: 0.95, filter: "blur(12px)" }}
              animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
              exit={{ opacity: 0, scale: 1.05, filter: "blur(12px)" }}
              transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }}
              className="w-full px-4 pt-24 sm:pt-28 pb-8"
            >
              <div id="admin" className="border-t border-zinc-900/10 bg-transparent py-4">
                {loadingAuth ? (
                  <div className="min-h-[60vh] flex items-center justify-center">
                    <span className="inline-block w-6 h-6 border-2 border-zinc-800 border-t-zinc-200 rounded-full animate-spin"></span>
                  </div>
                ) : !user ? (
                  <GoogleLoginScreen onLoginSuccess={(u) => setUser(u)} />
                ) : (!user.email || (user.email.toLowerCase() !== "sladebquinn@gmail.com" && user.email.toLowerCase() !== "minimusexo@gmail.com")) ? (
                  <div className="max-w-md mx-auto py-12 px-6 bg-zinc-950/40 border border-red-950/30 backdrop-blur-md rounded-lg text-center space-y-6 shadow-xl">
                    <div className="w-12 h-12 rounded-full border border-red-950/40 bg-zinc-950/60 flex items-center justify-center text-red-400 mx-auto">
                      <ShieldAlert className="w-5 h-5 stroke-[1px]" />
                    </div>
                    <div className="space-y-2">
                      <h3 className="text-lg font-sans font-light tracking-[0.15em] text-zinc-200">ACCESS DENIED</h3>
                      <p className="text-xs text-zinc-400 leading-relaxed">
                        The Google account <span className="text-zinc-200 font-mono font-medium">{user.email}</span> is not registered as an administrator.
                      </p>
                      <p className="text-[10px] text-zinc-500 italic">
                        Please sign in with <span className="font-mono text-zinc-400">SladeBQuinn@gmail.com</span> or <span className="font-mono text-zinc-400">minimusexo@gmail.com</span>.
                      </p>
                    </div>
                    <button
                      onClick={logoutUser}
                      className="px-6 py-2 border border-zinc-800 text-[10px] tracking-[0.2em] font-light text-zinc-400 hover:text-white hover:border-[#ff2a85] transition-all duration-300 rounded"
                    >
                      SWITCH GOOGLE ACCOUNT
                    </button>
                  </div>
                ) : (
                  <AdminPanel
                    bookings={bookings}
                    onAddSlot={handleAddSlot}
                    onUpdateBooking={handleUpdateBooking}
                    onBatchModifySlots={handleBatchModifySlots}
                    onToggleAvailability={handleToggleAvailability}
                    onDeleteSlot={handleDeleteSlot}
                    onResetPreseeds={handleResetPreseeds}
                    activeDates={activeDates}
                    groupDates={groupDates}
                    onToggleDayState={handleToggleDayState}
                  />
                )}
              </div>
            </motion.div>
          )}

          {activeTab === "arcade" && (
            <motion.div
              key="arcade-section"
              initial={{ opacity: 0, scale: 0.95, filter: "blur(12px)" }}
              animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
              exit={{ opacity: 0, scale: 1.05, filter: "blur(12px)" }}
              transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }}
              className="w-full"
            >
              <NinjaMinigame user={user} onBackToHome={() => setActiveTab("intro")} />
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}
