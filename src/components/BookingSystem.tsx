import { useState, FormEvent, useEffect } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "motion/react";
import { Booking } from "../types";
import { Calendar, Clock, Sparkles, Check, User as UserIcon, Mail, AlignLeft, AlertCircle, Users, ChevronLeft, ChevronRight, Phone, Lock, Sun, Moon, Sunset, CloudSun } from "lucide-react";
import { User } from "../firebase";

interface BookingSystemProps {
  bookings: Booking[];
  onBookSlot: (bookingId: string, name: string, email: string, phone?: string, note?: string, customDuration?: string) => void;
  activeDates: string[];
  groupDates: string[];
  user: User | null;
}

export const ALL_HALF_HOUR_SLOTS = (() => {
  const slots = [];
  for (let h = 0; h < 24; h++) {
    for (const m of ["00", "30"]) {
      const hh = String(h).padStart(2, "0");
      const period = h >= 12 ? "PM" : "AM";
      let displayHour = h % 12;
      if (displayHour === 0) displayHour = 12;
      const label = `${displayHour}:${m} ${period}`;
      slots.push({ time: `${hh}:${m}`, label });
    }
  }
  return slots;
})();

export const TIME_SECTIONS = [
  {
    key: "morning" as const,
    title: "Morning",
    range: "6:00 AM – 11:30 AM",
    icon: Sun,
    filterFn: (hr: number) => hr >= 6 && hr < 12,
  },
  {
    key: "afternoon" as const,
    title: "Afternoon",
    range: "12:00 PM – 4:30 PM",
    icon: CloudSun,
    filterFn: (hr: number) => hr >= 12 && hr < 17,
  },
  {
    key: "evening" as const,
    title: "Evening",
    range: "5:00 PM – 8:30 PM",
    icon: Sunset,
    filterFn: (hr: number) => hr >= 17 && hr < 21,
  },
  {
    key: "night" as const,
    title: "Night & Early Morning",
    range: "9:00 PM – 5:30 AM",
    icon: Moon,
    filterFn: (hr: number) => hr >= 21 || hr < 6,
  },
];

export const DURATION_OPTIONS = [
  { value: "30 min", label: "30 Min", mins: 30 },
  { value: "1 hour", label: "1.0 Hour", mins: 60 },
  { value: "1.5 hours", label: "1.5 Hours", mins: 90 },
  { value: "2 hours", label: "2.0 Hours", mins: 120 },
  { value: "2.5 hours", label: "2.5 Hours", mins: 150 },
  { value: "3 hours", label: "3.0 Hours", mins: 180 },
  { value: "3.5 hours", label: "3.5 Hours", mins: 210 },
  { value: "4 hours", label: "4.0 Hours", mins: 240 },
  { value: "4.5 hours", label: "4.5 Hours", mins: 270 },
  { value: "5 hours", label: "5.0 Hours", mins: 300 },
  { value: "5.5 hours", label: "5.5 Hours", mins: 330 },
  { value: "6 hours", label: "6.0 Hours", mins: 360 },
  { value: "Full Day", label: "Full Day", mins: 720 },
];

export const parseTimeToMinutes = (timeStr: string): number => {
  const [hours, minutes] = timeStr.split(":").map(Number);
  return hours * 60 + minutes;
};

export const parseDurationToMinutes = (durationStr: string): number => {
  if (!durationStr) return 30;
  const normalized = durationStr.toLowerCase().trim();
  
  if (normalized.includes("full day")) {
    return 720; 
  }
  
  const match = normalized.match(/(\d+(?:\.\d+)?)\s*(min|hour|hr|h)/);
  if (match) {
    const value = parseFloat(match[1]);
    const unit = match[2];
    if (unit.startsWith("hour") || unit.startsWith("hr") || unit === "h") {
      return value * 60;
    }
    return value;
  }
  
  return 30;
};

export const calculatePrice = (duration: string): number => {
  if (duration === "Full Day") return 1000;
  const mins = parseDurationToMinutes(duration);
  return (mins / 30) * 100;
};


// Simplified status checker
const getSlotStatus = (
  dateStr: string,
  slotTime: string,
  bookings: Booking[],
  isDayGroup: boolean
): { isBooked: boolean; isGroup: boolean; booking: Booking | null } => {
  const existing = bookings.find(b => b.date === dateStr && b.time === slotTime);
  
  if (existing) {
    if (existing.isGroup) {
      return { isBooked: false, isGroup: true, booking: existing };
    } else {
      return { isBooked: !existing.available, isGroup: false, booking: existing };
    }
  }
  
  if (isDayGroup) {
    return { isBooked: false, isGroup: true, booking: null };
  }
  
  return { isBooked: false, isGroup: false, booking: null };
};

export default function BookingSystem({ bookings, onBookSlot, activeDates, groupDates, user }: BookingSystemProps) {
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [selectedDuration, setSelectedDuration] = useState("30 min");
  const [timeOfDayFilter, setTimeOfDayFilter] = useState<"all" | "morning" | "afternoon" | "evening" | "night">("all");
  const [clientName, setClientName] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [clientNote, setClientNote] = useState("");
  const [formError, setFormError] = useState("");
  const [bookingSuccess, setBookingSuccess] = useState(false);

  // Sync client details with signed-in Google account
  useEffect(() => {
    if (user) {
      setClientName(user.displayName || "");
      setClientEmail(user.email || "");
    }
  }, [user, selectedBooking]);

  // Calendar specific state
  const [viewDate, setViewDate] = useState<Date>(() => new Date());

  const isWorkDay = (dateStr: string) => {
    if (!dateStr) return false;
    return activeDates.includes(dateStr);
  };

  const isGroupDay = (dateStr: string) => {
    if (!dateStr) return false;
    return groupDates.includes(dateStr);
  };

  const isDayAvailable = (dateStr: string) => {
    return isWorkDay(dateStr) || isGroupDay(dateStr);
  };

  const [selectedDateStr, setSelectedDateStr] = useState<string>(() => {
    const today = new Date();
    const py = today.getFullYear();
    const pm = String(today.getMonth() + 1).padStart(2, "0");
    const pd = String(today.getDate()).padStart(2, "0");
    const formattedToday = `${py}-${pm}-${pd}`;
    
    const futureActive = [...activeDates, ...groupDates]
      .filter((d) => d >= formattedToday)
      .sort();

    if (futureActive.length > 0) {
      return futureActive[0];
    }
    return activeDates[0] || groupDates[0] || "";
  });

  const [selectedTimeSlot, setSelectedTimeSlot] = useState<string>("");

  useEffect(() => {
    setSelectedTimeSlot("");
  }, [selectedDateStr]);

  const handlePrevMonth = () => {
    setViewDate(new Date(viewDate.getFullYear(), viewDate.getMonth() - 1, 1));
  };

  const handleNextMonth = () => {
    setViewDate(new Date(viewDate.getFullYear(), viewDate.getMonth() + 1, 1));
  };

  const getBookingForSlot = (dateStr: string, slotTime: string) => {
    return bookings.find((b) => b.date === dateStr && b.time === slotTime);
  };

  // Dynamically get all slots for the selected date: standard slots plus any bespoke/custom slots
  const getSlotsForSelectedDate = () => {
    if (!selectedDateStr) return [];

    const dayIsGroup = isGroupDay(selectedDateStr);
    const customBookingsForDay = bookings.filter(b => b.date === selectedDateStr);

    const allSlots: { 
      id: string; 
      time: string; 
      label: string; 
      title: string; 
      duration: string; 
      description: string; 
      isGroup: boolean; 
      available: boolean; 
      isBreak?: boolean;
      breakType?: "before" | "after";
      bookingObj?: Booking 
    }[] = [];

    ALL_HALF_HOUR_SLOTS.forEach(stdSlot => {
      const S_mins = parseTimeToMinutes(stdSlot.time);

      // Check if there's an exact booking starting at S_mins
      const exactBooking = customBookingsForDay.find(b => b.time === stdSlot.time);

      if (exactBooking) {
        allSlots.push({
          id: exactBooking.id,
          time: exactBooking.time,
          label: stdSlot.label,
          title: exactBooking.title || "Booking Session",
          duration: exactBooking.duration || "30 min",
          description: exactBooking.description || "",
          isGroup: exactBooking.isGroup || false,
          available: exactBooking.available,
          bookingObj: exactBooking
        });
        return;
      }

      // Check if S_mins is covered by any existing booking's duration
      let isCovered = false;
      let coveringBooking: Booking | undefined;
      let isBreak = false;
      let breakType: "before" | "after" | undefined;

      for (const b of customBookingsForDay) {
        if (b.time === "Full Day") {
          isCovered = true;
          coveringBooking = b;
          break;
        }
        const b_start = parseTimeToMinutes(b.time);
        const b_dur = parseDurationToMinutes(b.duration);
        
        if (S_mins >= b_start && S_mins < b_start + b_dur) {
          isCovered = true;
          coveringBooking = b;
          break;
        }

        // Check 30-minute break buffers
        if (S_mins === b_start - 30) {
          isBreak = true;
          breakType = "before";
        } else if (S_mins === b_start + b_dur) {
          isBreak = true;
          breakType = "after";
        }
      }

      if (isCovered && coveringBooking) {
        allSlots.push({
          id: coveringBooking.id,
          time: stdSlot.time,
          label: stdSlot.label,
          title: coveringBooking.title || "Booking Session",
          duration: coveringBooking.duration || "30 min",
          description: coveringBooking.description || "",
          isGroup: !!coveringBooking.isGroup,
          available: false, // Covered slot is not available
          bookingObj: coveringBooking
        });
      } else if (isBreak) {
        allSlots.push({
          id: `break-${selectedDateStr}-${stdSlot.time}`,
          time: stdSlot.time,
          label: stdSlot.label,
          title: "Dynamic Client Break",
          duration: "30 min",
          description: "Required dynamic rest and sanitization period in between sessions.",
          isGroup: false,
          available: false, // Breaks are not bookable
          isBreak: true,
          breakType
        });
      } else {
        // Fully available vacant slot!
        allSlots.push({
          id: `slot-${selectedDateStr}-${stdSlot.time}`,
          time: stdSlot.time,
          label: stdSlot.label,
          title: "Booking Session",
          duration: "30 min",
          description: "",
          isGroup: dayIsGroup,
          available: true,
          isBreak: false
        });
      }
    });

    return allSlots.sort((a, b) => a.time.localeCompare(b.time));
  };

  // Generate calendar days
  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const firstDayIndex = new Date(year, month, 1).getDay();
  const totalDaysInMonth = new Date(year, month + 1, 0).getDate();
  const totalDaysInPrevMonth = new Date(year, month, 0).getDate();

  const daysArray: Array<{ dayNum: number; isCurrentMonth: boolean; dateStr: string }> = [];

  // Previous month padding
  for (let i = firstDayIndex - 1; i >= 0; i--) {
    daysArray.push({
      dayNum: totalDaysInPrevMonth - i,
      isCurrentMonth: false,
      dateStr: "",
    });
  }

  // Current month days
  for (let d = 1; d <= totalDaysInMonth; d++) {
    const paddedMonth = String(month + 1).padStart(2, "0");
    const paddedDay = String(d).padStart(2, "0");
    const dateStr = `${year}-${paddedMonth}-${paddedDay}`;
    daysArray.push({
      dayNum: d,
      isCurrentMonth: true,
      dateStr,
    });
  }

  // Next month padding to keep grid consistent (6 rows = 42 cells)
  const remaining = 42 - daysArray.length;
  for (let i = 1; i <= remaining; i++) {
    daysArray.push({
      dayNum: i,
      isCurrentMonth: false,
      dateStr: "",
    });
  }

  const handleOpenForm = (booking: Booking) => {
    setSelectedBooking(booking);
    setSelectedDuration(booking.duration || "30 min");
    setClientName(user?.displayName || "");
    setClientEmail(user?.email || "");
    setClientPhone("");
    setClientNote("");
    setFormError("");
    setBookingSuccess(false);
  };

  const getAvailableDurationsForSlot = (timeStr: string) => {
    if (!selectedBooking) return [];
    const startMins = parseTimeToMinutes(timeStr);
    const customBookingsForDay = bookings.filter(b => b.date === selectedBooking.date && b.id !== selectedBooking.id);

    return DURATION_OPTIONS.filter(opt => {
      if (opt.value === "Full Day") {
        return customBookingsForDay.length === 0;
      }

      for (const b of customBookingsForDay) {
        if (b.time === "Full Day") return false;
        const b_start = parseTimeToMinutes(b.time);
        const b_dur = parseDurationToMinutes(b.duration);

        if (b_start > startMins) {
          if (startMins + opt.mins + 30 > b_start) {
            return false;
          }
        } else {
          if (b_start + b_dur + 30 > startMins) {
            return false;
          }
        }
      }

      if (startMins + opt.mins > 1320) {
        return false;
      }

      return true;
    });
  };

  const handleSubmitBooking = (e: FormEvent) => {
    e.preventDefault();
    if (!clientName || !clientEmail || !clientPhone) {
      setFormError("Name, email and phone number are required.");
      return;
    }
    setFormError("");
    onBookSlot(
      selectedBooking!.id,
      clientName,
      clientEmail,
      clientPhone,
      clientNote,
      selectedDuration
    );
    setBookingSuccess(true);
  };

  const formatDateHeader = (dateStr: string) => {
    const options: Intl.DateTimeFormatOptions = { weekday: "long", month: "short", day: "numeric" };
    return new Date(dateStr + "T00:00:00").toLocaleDateString("en-US", options);
  };

  const viewMonthName = viewDate.toLocaleDateString("en-US", { month: "long", year: "numeric" });

  return (
    <div className="relative min-h-screen py-10 px-4 sm:px-6 md:px-12 bg-transparent text-zinc-100 flex flex-col items-center">
      <div className="relative z-10 max-w-5xl w-full space-y-12">
        
        {/* Header Title Block */}
        <div className="text-center space-y-2 max-w-2xl mx-auto">
          <h2 className="text-3xl md:text-4xl font-sans tracking-[0.3em] font-light uppercase">
            SCHEDULE
          </h2>
        </div>

        {/* Available Bookings Calendar Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: The Calendar Grid */}
          <div className="lg:col-span-7 bg-zinc-950/40 border border-zinc-900 rounded-lg p-6 space-y-6 hover:border-zinc-800 transition-colors duration-500">
            <div className="flex items-center justify-between pb-2">
              <h3 className="text-sm font-sans font-light tracking-[0.2em] text-zinc-300 uppercase flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#ff2a85] stroke-[1.5px]" />
                {viewMonthName}
              </h3>
              <div className="flex items-center space-x-2">
                <button
                  onClick={handlePrevMonth}
                  className="p-1.5 rounded border border-zinc-900 hover:border-[#ff2a85]/50 hover:text-white text-zinc-400 transition-colors"
                  title="Previous Month"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  onClick={handleNextMonth}
                  className="p-1.5 rounded border border-zinc-900 hover:border-[#ff2a85]/50 hover:text-white text-zinc-400 transition-colors"
                  title="Next Month"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Days of week header */}
            <div className="grid grid-cols-7 gap-1 text-center border-b border-zinc-900 pb-3">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
                <span key={day} className="text-[10px] font-mono tracking-wider text-zinc-600 uppercase">
                  {day}
                </span>
              ))}
            </div>

            {/* Calendar Days Grid */}
            <div className="grid grid-cols-7 gap-1.5 text-center">
              {daysArray.map((cell, idx) => {
                const dayIsWorkDay = isWorkDay(cell.dateStr);
                const dayIsGroupDay = isGroupDay(cell.dateStr);
                const dayIsAvailable = dayIsWorkDay || dayIsGroupDay;
                const isSelected = selectedDateStr === cell.dateStr;

                return (
                  <div
                    key={idx}
                    onClick={() => {
                      if (cell.isCurrentMonth && cell.dateStr && dayIsAvailable) {
                        setSelectedDateStr(cell.dateStr);
                      }
                    }}
                    className={`relative aspect-square flex flex-col items-center justify-center rounded border text-xs transition-all duration-300 select-none ${
                      !cell.isCurrentMonth
                        ? "border-transparent text-zinc-800 pointer-events-none"
                        : !dayIsAvailable
                        ? "border-zinc-950/40 bg-zinc-950/20 text-zinc-700/40 cursor-not-allowed opacity-30"
                        : isSelected
                        ? "border-[#fbbf24] bg-[#fbbf24]/10 text-[#fbbf24] font-medium shadow-[0_0_15px_rgba(251,191,36,0.35)] cursor-pointer"
                        : dayIsGroupDay
                        ? "border-[#00f0ff]/30 bg-[#00f0ff]/[0.03] hover:bg-[#00f0ff]/10 hover:border-[#00f0ff]/60 text-zinc-200 cursor-pointer"
                        : "border-[#ff2a85]/30 bg-[#ff2a85]/[0.02] hover:bg-[#ff2a85]/10 hover:border-[#ff2a85]/60 text-zinc-200 cursor-pointer"
                    }`}
                  >
                    <span className="relative z-10">{cell.dayNum}</span>
                  </div>
                );
              })}
            </div>

            {/* Legend */}
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-4 border-t border-zinc-900/60 text-[10px] text-zinc-500 font-mono">
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded bg-[#ff2a85]/5 border border-[#ff2a85]/30" />
                <span className="text-[#ff2a85]">Work Day (Pink)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded border border-[#fbbf24] bg-[#fbbf24]/10 shadow-[0_0_6px_rgba(251,191,36,0.2)]" />
                <span className="text-[#fbbf24]">Selected Day (Gold)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded bg-[#00f0ff]/10 border border-[#00f0ff]/40 shadow-[0_0_6px_rgba(0,240,255,0.15)]" />
                <span className="text-[#00f0ff]">Group Day (Blue)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded bg-zinc-950/20 border border-transparent opacity-30" />
                <span>Closed Day</span>
              </div>
            </div>
          </div>

          {/* Right Column: Sessions for selected date (Concise slot display) */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-zinc-950/40 border border-zinc-900 rounded-lg p-6 space-y-6 hover:border-zinc-800 transition-colors duration-500">
              <div className="border-b border-zinc-900 pb-4 space-y-1">
                <span className="text-[9px] font-mono tracking-[0.25em] text-[#ff2a85] uppercase">
                  selected chamber date
                </span>
                <h3 className="text-md font-sans font-light tracking-wider text-zinc-100">
                  {selectedDateStr ? formatDateHeader(selectedDateStr) : "No Date Selected"}
                </h3>
              </div>

              {selectedDateStr && isDayAvailable(selectedDateStr) ? (
                <div className="space-y-5">
                  <div className="text-[10px] tracking-widest text-zinc-400 font-mono uppercase pb-1 border-b border-zinc-900/40 flex justify-between items-center">
                    <span>CHOOSE SESSION HOUR</span>
                    <span className="text-[9px] text-zinc-500 capitalize font-sans font-light">Segmented by daily cycle</span>
                  </div>

                  {/* Time of Day Filter Segmented Control */}
                  <div className="grid grid-cols-5 gap-1.5 p-1 bg-zinc-950 border border-zinc-900 rounded-lg text-center shadow-inner">
                    {(["all", "morning", "afternoon", "evening", "night"] as const).map((filter) => {
                      const slotsInFilter = getSlotsForSelectedDate().filter(slot => {
                        if (filter === "all") return true;
                        const hr = parseInt(slot.time.split(":")[0], 10);
                        if (filter === "morning") return hr >= 6 && hr < 12;
                        if (filter === "afternoon") return hr >= 12 && hr < 17;
                        if (filter === "evening") return hr >= 17 && hr < 21;
                        return hr >= 21 || hr < 6;
                      });

                      const availableCount = slotsInFilter.filter(s => s.available && !s.isBreak).length;
                      const isActive = timeOfDayFilter === filter;

                      let IconComponent = Clock;
                      if (filter === "morning") IconComponent = Sun;
                      if (filter === "afternoon") IconComponent = CloudSun;
                      if (filter === "evening") IconComponent = Sunset;
                      if (filter === "night") IconComponent = Moon;

                      return (
                        <button
                          key={filter}
                          type="button"
                          onClick={() => setTimeOfDayFilter(filter)}
                          className={`py-2 px-1 rounded flex flex-col items-center justify-center gap-1 transition-all duration-200 relative ${
                            isActive
                              ? "bg-zinc-900 text-white border border-[#ff2a85]/40 shadow-[0_0_12px_rgba(255,42,133,0.1)] font-medium"
                              : "text-zinc-500 hover:text-zinc-300 hover:bg-zinc-900/30 border border-transparent"
                          }`}
                        >
                          <div className="flex items-center gap-1">
                            <IconComponent className={`w-3.5 h-3.5 ${isActive ? "text-[#ff2a85]" : "text-zinc-600"}`} />
                            <span className="text-[9px] font-mono tracking-wider font-light uppercase hidden sm:inline">
                              {filter}
                            </span>
                            <span className="text-[8px] sm:hidden font-mono uppercase">
                              {filter === "all" ? "ALL" : filter === "morning" ? "AM" : filter === "afternoon" ? "PM" : filter === "evening" ? "EVE" : "NITE"}
                            </span>
                          </div>
                          <span className={`text-[8px] font-mono ${availableCount > 0 ? "text-emerald-400 font-medium" : "text-zinc-600"}`}>
                            {availableCount > 0 ? `${availableCount} open` : "0 open"}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Section Item Blocks Container for Patron View */}
                  <AnimatePresence mode="wait">
                    <motion.div 
                      key={`${selectedDateStr}-${timeOfDayFilter}`}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.2 }}
                      className="max-h-[460px] overflow-y-auto pr-1 scrollbar-thin scrollbar-thumb-zinc-900 space-y-4"
                    >
                      {TIME_SECTIONS.filter(sec => timeOfDayFilter === "all" || timeOfDayFilter === sec.key).map((sec, secIdx) => {
                        const allDateSlots = getSlotsForSelectedDate();
                        const sectionSlots = allDateSlots.filter(s => {
                          const hr = parseInt(s.time.split(":")[0], 10);
                          return sec.filterFn(hr);
                        });

                        const availableInSec = sectionSlots.filter(s => s.available && !s.isBreak).length;
                        const IconComp = sec.icon;

                        return (
                          <motion.div 
                            key={sec.key}
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.35, delay: secIdx * 0.05, ease: [0.22, 1, 0.36, 1] }}
                            className="bg-zinc-950/70 border border-zinc-900/80 rounded-xl p-3.5 space-y-3"
                          >
                            {/* Section Header */}
                            <div className="flex items-center justify-between border-b border-zinc-900/60 pb-2">
                              <div className="flex items-center gap-2">
                                <div className="p-1 rounded bg-zinc-900 text-[#ff2a85] border border-zinc-800">
                                  <IconComp className="w-3.5 h-3.5" />
                                </div>
                                <span className="text-xs font-mono font-medium tracking-wider text-zinc-100 uppercase">
                                  {sec.title}
                                </span>
                                <span className="text-[9px] font-mono text-zinc-500">
                                  ({sec.range})
                                </span>
                              </div>
                              <span className={`text-[9px] font-mono px-2 py-0.5 rounded border ${
                                availableInSec > 0 
                                  ? "bg-emerald-950/40 text-emerald-400 border-emerald-900/50 font-medium" 
                                  : "bg-zinc-900/60 text-zinc-500 border-zinc-800"
                              }`}>
                                {availableInSec} available
                              </span>
                            </div>

                            {/* Section Slots Grid */}
                            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-1.5">
                              {sectionSlots.map((slot, slotIdx) => {
                                const isBooked = !slot.available && !slot.isBreak;
                                const isGroup = slot.isGroup;

                                let statusLabel = "AVAILABLE";
                                let bgStyle = "border-[#ff2a85]/30 bg-[#ff2a85]/[0.03] hover:bg-[#ff2a85]/15 hover:border-[#ff2a85]/70 text-zinc-100 cursor-pointer shadow-[0_0_8px_rgba(255,42,133,0.05)]";

                                if (slot.isBreak || isBooked) {
                                  statusLabel = "UNAVAILABLE";
                                  bgStyle = "border-zinc-900/80 bg-zinc-950/40 text-zinc-600 cursor-not-allowed opacity-40";
                                } else if (isGroup) {
                                  statusLabel = "GROUP OPEN";
                                  bgStyle = "border-[#00f0ff]/40 bg-[#00f0ff]/10 hover:bg-[#00f0ff]/20 text-[#00f0ff] font-medium shadow-[0_0_12px_rgba(0,240,255,0.08)] cursor-pointer";
                                }

                                const slotDelay = (secIdx * 0.04) + (slotIdx * 0.015);

                                return (
                                  <motion.button
                                    key={slot.id}
                                    initial={{ opacity: 0, y: 10, scale: 0.92, filter: "blur(4px)" }}
                                    animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
                                    transition={{ 
                                      duration: 0.35, 
                                      delay: slotDelay, 
                                      ease: [0.16, 1, 0.3, 1] 
                                    }}
                                    whileHover={{ scale: isBooked || slot.isBreak ? 1 : 1.04 }}
                                    whileTap={{ scale: isBooked || slot.isBreak ? 1 : 0.96 }}
                                    disabled={isBooked || slot.isBreak}
                                    onClick={() => {
                                      const bookingObj: Booking = slot.bookingObj || {
                                        id: slot.id,
                                        date: selectedDateStr,
                                        time: slot.time,
                                        title: slot.title,
                                        duration: slot.duration,
                                        description: slot.description,
                                        available: true,
                                        isGroup: slot.isGroup,
                                        groupBookings: slot.isGroup ? [] : undefined
                                      };
                                      handleOpenForm(bookingObj);
                                    }}
                                    className={`h-11 flex flex-col items-center justify-center p-1 rounded-lg border text-center transition-all duration-200 ${bgStyle}`}
                                  >
                                    <span className="text-[11px] font-mono tracking-tight font-medium">{slot.label}</span>
                                    <span className="text-[8px] font-mono tracking-wider font-light mt-0.5 uppercase opacity-80 flex items-center gap-1">
                                      {isGroup && <span className="w-1 h-1 rounded-full bg-[#00f0ff] animate-pulse" />}
                                      {statusLabel}
                                    </span>
                                  </motion.button>
                                );
                              })}
                            </div>
                          </motion.div>
                        );
                      })}
                    </motion.div>
                  </AnimatePresence>
                </div>
              ) : (
                <div className="py-8 text-center space-y-3">
                  <div className="w-8 h-8 rounded-full border border-zinc-900 flex items-center justify-center mx-auto text-zinc-600">
                    <Clock className="w-3.5 h-3.5 text-zinc-500" />
                  </div>
                  <p className="text-xs text-zinc-500 font-light tracking-wide max-w-xs mx-auto italic leading-relaxed">
                    This day is closed. Please select an active work day or group day to book sessions.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Booking Form Overlay / Modal */}
      {createPortal(
        <AnimatePresence>
          {selectedBooking && (
            <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 overflow-y-auto">
              {/* Backdrop */}
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setSelectedBooking(null)}
                className="fixed inset-0 bg-black/85 backdrop-blur-sm"
              />

              {/* Modal Box */}
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 15 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 15 }}
                transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                className="relative w-full max-w-lg bg-zinc-950 border border-zinc-800/80 p-8 rounded-lg overflow-hidden z-10 shadow-[0_0_50px_rgba(255,42,133,0.12)] my-auto"
              >
                <button
                  onClick={() => setSelectedBooking(null)}
                  className="absolute top-4 right-4 text-zinc-500 hover:text-white transition-colors duration-300"
                >
                  <span className="text-xs tracking-widest font-light hover:text-[#ff2a85] transition-colors">CLOSE</span>
                </button>

                {!bookingSuccess ? (
                  <form onSubmit={handleSubmitBooking} className="space-y-6">
                    <div className="space-y-1.5 border-b border-zinc-900 pb-4">
                      <span className="text-[9px] tracking-[0.3em] text-zinc-500 uppercase flex items-center gap-1.5">
                        booking <span className="inline-block w-1 h-1 rounded-full bg-[#ff2a85] animate-pulse"></span>
                      </span>
                      <h4 className="text-lg font-sans font-light tracking-widest text-zinc-200">
                        {selectedBooking.title}
                      </h4>
                      <p className="text-[11px] font-mono text-zinc-400">
                        {formatDateHeader(selectedBooking.date)} @ {selectedBooking.time} ({selectedDuration}) • <span className="text-emerald-400 font-medium font-mono">${calculatePrice(selectedDuration)}</span>
                      </p>
                    </div>

                    {selectedBooking.isGroup && (
                      <div className="p-3 bg-[#00f0ff]/5 border border-[#00f0ff]/20 text-[10px] text-zinc-300 font-light rounded space-y-1 leading-normal shadow-[0_0_10px_rgba(0,240,255,0.05)]">
                        <span className="text-[#00f0ff] font-mono font-medium block uppercase tracking-wider flex items-center gap-1">
                          <Users className="w-3 h-3" /> GROUP SESSION
                        </span>
                        This session is open to multiple patrons. By requesting presence, you acknowledge other individuals may be present or join during your time.
                      </div>
                    )}

                    <div className="space-y-4">
                       {/* Simplified Booking Identity Section */}
                       <div className="p-3 bg-zinc-900/30 border border-zinc-900 rounded-md flex items-center justify-between text-left">
                         <div className="flex items-center gap-2">
                           {user?.photoURL ? (
                             <img 
                               src={user.photoURL} 
                               alt={user.displayName || "User"} 
                               className="w-6 h-6 rounded-full border border-zinc-800 object-cover"
                               referrerPolicy="no-referrer"
                             />
                           ) : (
                             <div className="w-6 h-6 rounded-full border border-zinc-800 bg-zinc-900 flex items-center justify-center text-zinc-500">
                               <UserIcon className="w-3 h-3 stroke-[1px]" />
                             </div>
                           )}
                           <div className="text-left">
                             <p className="text-[10px] text-zinc-500 font-mono">BOOKING AS</p>
                             <p className="text-xs font-sans font-light text-zinc-300">{clientEmail || "your-google-email@gmail.com"}</p>
                           </div>
                         </div>
                       </div>

                      {/* Session Duration Selector */}
                      {!selectedBooking.isGroup && (
                        <div className="space-y-1">
                          <label className="text-[9px] tracking-widest text-zinc-500 uppercase flex items-center gap-1.5">
                            <Clock className="w-3 h-3 text-[#ff2a85] stroke-[1px]" /> Select Duration
                          </label>
                          <select
                            value={selectedDuration}
                            onChange={(e) => setSelectedDuration(e.target.value)}
                            className="w-full bg-zinc-900/60 border border-zinc-800 text-xs text-zinc-200 py-2.5 px-3 rounded focus:outline-none focus:border-[#ff2a85]/60 focus:shadow-[0_0_8px_rgba(255,42,133,0.15)] transition-all font-light"
                          >
                            {getAvailableDurationsForSlot(selectedBooking.time).map((opt) => (
                              <option key={opt.value} value={opt.value} className="bg-zinc-950 text-zinc-200">
                                {opt.label} (${calculatePrice(opt.value)})
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      {/* Phone Input */}
                      <div className="space-y-1">
                        <label className="text-[9px] tracking-widest text-zinc-500 uppercase flex items-center gap-1.5">
                          <Phone className="w-3 h-3 stroke-[1px]" /> Phone Number
                        </label>
                        <input
                          type="tel"
                          required
                          value={clientPhone}
                          onChange={(e) => setClientPhone(e.target.value)}
                          placeholder="e.g. +1 (555) 019-2834"
                          className="w-full bg-zinc-900/60 border border-zinc-800 focus:border-[#ff2a85]/60 focus:shadow-[0_0_8px_rgba(255,42,133,0.15)] focus:outline-none px-3 py-2 text-xs text-zinc-200 tracking-wider font-light placeholder-zinc-700 transition-all duration-300"
                        />
                      </div>

                      {/* Personal Desire / Note input */}
                      <div className="space-y-1">
                        <label className="text-[9px] tracking-widest text-zinc-500 uppercase flex items-center gap-1.5">
                          <AlignLeft className="w-3 h-3 stroke-[1px]" /> Notes (Optional)
                        </label>
                        <textarea
                          rows={3}
                          value={clientNote}
                          onChange={(e) => setClientNote(e.target.value)}
                          placeholder="Any specific notes..."
                          className="w-full bg-zinc-900/60 border border-zinc-800 focus:border-[#ff2a85]/60 focus:shadow-[0_0_8px_rgba(255,42,133,0.15)] focus:outline-none p-3 text-xs text-zinc-200 tracking-wider font-light placeholder-zinc-700 transition-all duration-300 resize-none"
                        />
                      </div>

                      {formError && (
                        <div className="flex items-center space-x-2 text-xs text-red-400 bg-red-950/20 p-2.5 border border-red-900/40 rounded">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>{formError}</span>
                        </div>
                      )}
                    </div>

                    <div className="pt-4 border-t border-zinc-900">
                      <button
                        type="submit"
                        className="w-full py-3 text-xs tracking-[0.25em] font-light text-black bg-white hover:bg-zinc-200 border border-transparent hover:border-[#ff2a85]/50 transition-all duration-300 uppercase shadow-[0_4px_12px_rgba(0,0,0,0.5)]"
                      >
                        REQUEST BOOKING
                      </button>
                      <p className="text-[8px] text-zinc-600 tracking-wide text-center mt-3">
                        No payment is required immediately.
                      </p>
                    </div>
                  </form>
                ) : (
                  <div className="text-center py-6 space-y-6">
                    <div className="w-12 h-12 rounded-full border border-zinc-700 flex items-center justify-center mx-auto text-zinc-400">
                      <Check className="w-5 h-5 animate-pulse" />
                    </div>

                    <div className="space-y-2">
                      <p className="text-[9px] tracking-[0.3em] text-zinc-500 uppercase">confirmed</p>
                      <h4 className="text-lg font-sans font-light tracking-widest text-zinc-200">
                        Slot Reserved
                      </h4>
                      <p className="text-xs text-zinc-400 font-light leading-relaxed max-w-sm mx-auto">
                        Thank you. Your slot has been reserved. You will receive an email shortly.
                      </p>
                    </div>

                    <div className="p-3 bg-zinc-900/80 border border-zinc-800 text-[10px] font-mono text-zinc-500 tracking-wider">
                      ID: MM-{selectedBooking.id.toUpperCase()}
                    </div>

                    <button
                      onClick={() => {
                        setSelectedBooking(null);
                        setBookingSuccess(false);
                      }}
                      className="px-6 py-2 border border-zinc-800 text-[10px] tracking-widest font-light text-zinc-400 hover:text-white hover:border-zinc-600 transition-all duration-300"
                    >
                      DONE
                    </button>
                  </div>
                )}
              </motion.div>
            </div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </div>
  );
}
