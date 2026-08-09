import React, { useState, FormEvent, useRef } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "motion/react";
import { Booking } from "../types";
import { 
  Calendar, Clock, Plus, Trash2, Eye, EyeOff, UserCheck, ShieldAlert, 
  Sparkles, RefreshCcw, Users, Check, AlertCircle, ChevronLeft, ChevronRight, HelpCircle, User,
  Sun, CloudSun, Sunset, Moon, Search, X, UserPlus, Phone, Mail, FileText, Lock, Slash
} from "lucide-react";

interface AdminPanelProps {
  bookings: Booking[];
  onAddSlot: (newBooking: Omit<Booking, "id">) => void;
  onUpdateBooking?: (updatedBooking: Booking) => void;
  onBatchModifySlots?: (dateStr: string, targetTimeSlots: string[], type: "group" | "reserved" | "closed" | "delete") => void;
  onToggleAvailability: (bookingId: string) => void;
  onDeleteSlot: (bookingId: string) => void;
  onResetPreseeds: () => void;
  activeDates: string[];
  groupDates: string[];
  onToggleDayState: (dateStr: string) => void;
}

import { 
  ALL_HALF_HOUR_SLOTS, 
  parseTimeToMinutes, 
  parseDurationToMinutes, 
  calculatePrice 
} from "./BookingSystem";

const TIME_SECTIONS = [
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


export default function AdminPanel({
  bookings,
  onAddSlot,
  onUpdateBooking,
  onBatchModifySlots,
  onToggleAvailability,
  onDeleteSlot,
  onResetPreseeds,
  activeDates,
  groupDates,
  onToggleDayState,
}: AdminPanelProps) {
  // Manual Patron Booking Modal State
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [manualDate, setManualDate] = useState("");
  const [manualTime, setManualTime] = useState("14:00");
  const [manualTitle, setManualTitle] = useState("Booking Session");
  const [manualDuration, setManualDuration] = useState("30 min");
  const [manualName, setManualName] = useState("");
  const [manualEmail, setManualEmail] = useState("");
  const [manualPhone, setManualPhone] = useState("");
  const [manualNote, setManualNote] = useState("");

  // Group Session Attendee Modal State
  const [groupAttendeeModalOpen, setGroupAttendeeModalOpen] = useState(false);
  const [targetGroupBooking, setTargetGroupBooking] = useState<Booking | null>(null);
  const [groupPatronName, setGroupPatronName] = useState("");
  const [groupPatronEmail, setGroupPatronEmail] = useState("");
  const [groupPatronPhone, setGroupPatronPhone] = useState("");
  const [groupPatronNote, setGroupPatronNote] = useState("");

  // Quick Popover Action for Slot Cards
  const [activeSlotActionTime, setActiveSlotActionTime] = useState<string | null>(null);

  // Notifications Toast
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Chronicle Search & Filter
  const [chronicleSearch, setChronicleSearch] = useState("");
  const [chronicleFilter, setChronicleFilter] = useState<"all" | "patron" | "group" | "reserved" | "closed">("all");

  // Calendar State
  const [viewDate, setViewDate] = useState<Date>(() => new Date());
  const [selectedDateStr, setSelectedDateStr] = useState<string>(() => {
    const today = new Date();
    const py = today.getFullYear();
    const pm = String(today.getMonth() + 1).padStart(2, "0");
    const pd = String(today.getDate()).padStart(2, "0");
    return `${py}-${pm}-${pd}`;
  });

  // Drag states for calendar days
  const [isDraggingCalendar, setIsDraggingCalendar] = useState(false);
  const [draggedDates, setDraggedDates] = useState<string[]>([]);
  const [dragActionType, setDragActionType] = useState<"activate" | "group" | "close" | null>(null);

  // Drag & Click refs for time slots
  const [selectedSlots, setSelectedSlots] = useState<string[]>([]);
  const [isDraggingSlots, setIsDraggingSlots] = useState(false);
  const [timeOfDayFilter, setTimeOfDayFilter] = useState<"all" | "morning" | "afternoon" | "evening" | "night">("all");

  const slotMouseDownRef = useRef(false);
  const slotDragMovedRef = useRef(false);
  const slotDragStartRef = useRef<string | null>(null);

  const setDayToState = (dateStr: string, target: "activate" | "group" | "close") => {
    const isActive = activeDates.includes(dateStr);
    const isGroup = groupDates.includes(dateStr);
    const current = isActive ? "activate" : isGroup ? "group" : "close";
    if (current === target) return;

    if (target === "activate") {
      if (current === "close") onToggleDayState(dateStr);
      else if (current === "group") { onToggleDayState(dateStr); onToggleDayState(dateStr); }
    } else if (target === "group") {
      if (current === "activate") onToggleDayState(dateStr);
      else if (current === "close") { onToggleDayState(dateStr); onToggleDayState(dateStr); }
    } else if (target === "close") {
      if (current === "group") onToggleDayState(dateStr);
      else if (current === "activate") { onToggleDayState(dateStr); onToggleDayState(dateStr); }
    }
  };

  const handleCalendarDragStart = (dateStr: string, e: React.MouseEvent) => {
    e.preventDefault();
    setIsDraggingCalendar(true);
    setDraggedDates([dateStr]);
    
    const isActive = activeDates.includes(dateStr);
    const isGroup = groupDates.includes(dateStr);
    
    const target: "activate" | "group" | "close" = isActive 
      ? "group" 
      : isGroup 
      ? "close" 
      : "activate";
      
    setDragActionType(target);
    setDayToState(dateStr, target);
  };

  const handleCalendarDragEnter = (dateStr: string) => {
    if (!isDraggingCalendar || !dragActionType) return;
    if (draggedDates.includes(dateStr)) return;

    setDraggedDates(prev => [...prev, dateStr]);
    setDayToState(dateStr, dragActionType);
  };

  const handleCalendarDragEnd = () => {
    setIsDraggingCalendar(false);
    setDragActionType(null);
    setDraggedDates([]);
  };

  const openManualBookingModal = (dateStr?: string, timeStr?: string) => {
    setManualDate(dateStr || selectedDateStr);
    setManualTime(timeStr || "14:00");
    setManualTitle("Booking Session");
    setManualDuration("30 min");
    setManualName("");
    setManualEmail("");
    setManualPhone("");
    setManualNote("");
    setManualModalOpen(true);
    setActiveSlotActionTime(null);
  };

  const openAddGroupAttendeeModal = (b: Booking) => {
    setTargetGroupBooking(b);
    setGroupPatronName("");
    setGroupPatronEmail("");
    setGroupPatronPhone("");
    setGroupPatronNote("");
    setGroupAttendeeModalOpen(true);
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  const handleManualBookingSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualName.trim() || !manualEmail.trim()) return;

    const desc = manualNote.trim() || `Manual patron reservation created by curator for ${manualName}.`;

    onAddSlot({
      title: manualTitle.trim() || "Booking Session",
      date: manualDate,
      time: manualTime,
      duration: manualDuration,
      description: desc,
      available: false,
      isGroup: false,
      bookedBy: {
        name: manualName.trim(),
        email: manualEmail.trim(),
        phone: manualPhone.trim() || undefined,
        note: manualNote.trim() || undefined,
      },
    });

    setManualModalOpen(false);
    showToast(`Patron booking created for ${manualName} on ${manualDate} at ${manualTime}`);
  };

  const handleAddGroupAttendeeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetGroupBooking || !groupPatronName.trim() || !groupPatronEmail.trim()) return;

    const newAttendee = {
      name: groupPatronName.trim(),
      email: groupPatronEmail.trim(),
      phone: groupPatronPhone.trim() || undefined,
      note: groupPatronNote.trim() || undefined,
    };

    const updatedGroupBookings = [...(targetGroupBooking.groupBookings || []), newAttendee];
    const updatedBooking: Booking = {
      ...targetGroupBooking,
      groupBookings: updatedGroupBookings,
    };

    if (onUpdateBooking) {
      onUpdateBooking(updatedBooking);
    } else {
      onAddSlot({
        title: targetGroupBooking.title,
        date: targetGroupBooking.date,
        time: targetGroupBooking.time,
        duration: targetGroupBooking.duration,
        description: targetGroupBooking.description,
        available: true,
        isGroup: true,
        groupBookings: updatedGroupBookings,
      });
    }

    setGroupAttendeeModalOpen(false);
    setTargetGroupBooking(null);
    showToast(`Added ${groupPatronName} to Group Session on ${targetGroupBooking.date}`);
  };

  const handleSlotMouseDown = (timeStr: string, e: React.MouseEvent) => {
    if (e.button !== 0) return;
    slotMouseDownRef.current = true;
    slotDragMovedRef.current = false;
    slotDragStartRef.current = timeStr;
  };

  const handleSlotMouseEnter = (timeStr: string) => {
    if (!slotMouseDownRef.current) return;
    
    // User pressed mouse and moved onto another card -> this is a drag operation!
    slotDragMovedRef.current = true;
    setIsDraggingSlots(true);

    setSelectedSlots(prev => {
      let next = [...prev];
      if (slotDragStartRef.current && !next.includes(slotDragStartRef.current)) {
        next.push(slotDragStartRef.current);
      }
      if (!next.includes(timeStr)) {
        next.push(timeStr);
      }
      return next;
    });
  };

  const handleSlotMouseUp = () => {
    slotMouseDownRef.current = false;
    setIsDraggingSlots(false);
  };

  const handleSlotClick = (timeStr: string) => {
    // If mouse was dragged across multiple cards, don't trigger single-click!
    if (slotDragMovedRef.current) {
      slotDragMovedRef.current = false;
      return;
    }

    // Reset multi-select selection state on single click & toggle popover
    setSelectedSlots([]);
    setActiveSlotActionTime(prev => prev === timeStr ? null : timeStr);
  };

  const createInstantSlot = (time: string, type: "group" | "reserved" | "closed") => {
    if (type === "group") {
      onAddSlot({
        title: "Group Session",
        date: selectedDateStr,
        time,
        duration: "30 min",
        description: "Group session open for multiple attendees.",
        available: true,
        isGroup: true,
        groupBookings: [],
      });
    } else if (type === "reserved") {
      onAddSlot({
        title: "Reserved",
        date: selectedDateStr,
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
      });
    } else if (type === "closed") {
      onAddSlot({
        title: "Closed",
        date: selectedDateStr,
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
      });
    }
  };

  const handleBatchAction = (type: "group" | "reserved" | "closed" | "delete") => {
    if (selectedSlots.length === 0) return;
    if (onBatchModifySlots) {
      onBatchModifySlots(selectedDateStr, selectedSlots, type);
    } else {
      selectedSlots.forEach(time => {
        const status = getSlotStatus(selectedDateStr, time);
        const existing = status.booking;

        if (type === "delete") {
          if (existing) onDeleteSlot(existing.id);
        } else {
          if (existing) onDeleteSlot(existing.id);
          createInstantSlot(time, type);
        }
      });
    }
    setSelectedSlots([]);
  };

  const handleTimePeriodBatch = (filter: "all" | "morning" | "afternoon" | "evening" | "night", type: "group" | "reserved" | "closed" | "delete") => {
    let targetSlots = ALL_HALF_HOUR_SLOTS;

    if (filter !== "all") {
      const targetSection = TIME_SECTIONS.find(s => s.key === filter);
      if (!targetSection) return;
      targetSlots = ALL_HALF_HOUR_SLOTS.filter(slot => {
        const hr = parseInt(slot.time.split(":")[0], 10);
        return targetSection.filterFn(hr);
      });
    }

    const times = targetSlots.map(s => s.time);

    if (onBatchModifySlots) {
      onBatchModifySlots(selectedDateStr, times, type);
    } else {
      targetSlots.forEach(s => {
        const status = getSlotStatus(selectedDateStr, s.time);
        const existing = status.booking;
        if (type === "delete") {
          if (existing) onDeleteSlot(existing.id);
        } else {
          if (existing) onDeleteSlot(existing.id);
          createInstantSlot(s.time, type);
        }
      });
    }
  };

  const handlePrevMonth = () => {
    setViewDate(new Date(viewDate.getFullYear(), viewDate.getMonth() - 1, 1));
  };

  const handleNextMonth = () => {
    setViewDate(new Date(viewDate.getFullYear(), viewDate.getMonth() + 1, 1));
  };

  const isFullDayGroupSession = (dateStr: string) => {
    return groupDates.includes(dateStr);
  };

  const dayHasGroupSession = (dateStr: string) => {
    return groupDates.includes(dateStr) || bookings.some(b => b.date === dateStr && b.isGroup);
  };

  const dayHasBookings = (dateStr: string) => {
    return bookings.some(b => b.date === dateStr);
  };

  const formatDateHeader = (dateStr: string) => {
    const options: Intl.DateTimeFormatOptions = { weekday: "long", month: "short", day: "numeric" };
    return new Date(dateStr + "T00:00:00").toLocaleDateString("en-US", options);
  };

  const getSlotStatus = (
    dateStr: string,
    slotTime: string
  ): { isBooked: boolean; isGroup: boolean; booking: Booking | null } => {
    const customBookingsForDay = bookings.filter(b => b.date === dateStr);
    const S_mins = parseTimeToMinutes(slotTime);

    // First check exact match
    const exact = customBookingsForDay.find(b => b.time === slotTime);
    if (exact) {
      if (exact.title === "Vacant") {
        return { isBooked: false, isGroup: false, booking: exact };
      }
      if (exact.isGroup) {
        return { isBooked: false, isGroup: true, booking: exact };
      } else {
        return { isBooked: !exact.available, isGroup: false, booking: exact };
      }
    }

    // Check if covered by any booking
    for (const b of customBookingsForDay) {
      if (b.time === "Full Day") {
        return { isBooked: true, isGroup: false, booking: b };
      }
      const b_start = parseTimeToMinutes(b.time);
      const b_dur = parseDurationToMinutes(b.duration);
      if (S_mins >= b_start && S_mins < b_start + b_dur) {
        return { isBooked: !b.available, isGroup: !!b.isGroup, booking: b };
      }
    }

    // Default group day check
    if (groupDates.includes(dateStr)) {
      return { isBooked: false, isGroup: true, booking: null };
    }

    return { isBooked: false, isGroup: false, booking: null };
  };

  // Generate calendar days
  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const firstDayIndex = new Date(year, month, 1).getDay();
  const totalDaysInMonth = new Date(year, month + 1, 0).getDate();
  const totalDaysInPrevMonth = new Date(year, month, 0).getDate();

  const daysArray: Array<{ dayNum: number; isCurrentMonth: boolean; dateStr: string }> = [];

  for (let i = firstDayIndex - 1; i >= 0; i--) {
    daysArray.push({
      dayNum: totalDaysInPrevMonth - i,
      isCurrentMonth: false,
      dateStr: "",
    });
  }

  for (let d = 1; d <= totalDaysInMonth; d++) {
    const paddedMonth = String(month + 1).padStart(2, "0");
    const paddedDay = String(d).padStart(2, "0");
    daysArray.push({
      dayNum: d,
      isCurrentMonth: true,
      dateStr: `${year}-${paddedMonth}-${paddedDay}`,
    });
  }

  const remaining = 42 - daysArray.length;
  for (let i = 1; i <= remaining; i++) {
    daysArray.push({
      dayNum: i,
      isCurrentMonth: false,
      dateStr: "",
    });
  }

  const viewMonthName = viewDate.toLocaleDateString("en-US", { month: "long", year: "numeric" });
  const selectedDateIsWorkDay = activeDates.includes(selectedDateStr);
  const selectedDateIsGroupDay = isFullDayGroupSession(selectedDateStr);

  return (
    <div className="relative min-h-screen py-10 px-4 sm:px-6 md:px-12 bg-transparent text-zinc-100 flex flex-col items-center">
      <div className="relative z-10 max-w-5xl w-full space-y-12">
        
        {/* Admin Header */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 border-b border-zinc-900 pb-8">
          <div className="space-y-2">
            <div className="flex items-center space-x-2 text-zinc-400">
              <ShieldAlert className="w-4 h-4 stroke-[1.5px] text-[#ff2a85]" />
              <span className="text-[10px] tracking-[0.3em] uppercase">Control Panel</span>
            </div>
            <h2 className="text-2xl font-sans tracking-[0.2em] font-light text-zinc-100">
              ADMINISTRATION
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => openManualBookingModal(selectedDateStr)}
              className="py-2.5 px-5 bg-gradient-to-r from-[#ff2a85] via-pink-600 to-[#fbbf24] text-black font-semibold text-xs tracking-wider font-mono rounded-lg hover:brightness-110 transition-all shadow-[0_0_20px_rgba(255,42,133,0.35)] flex items-center gap-2"
            >
              <UserCheck className="w-4 h-4" />
              + QUICK BOOK PATRON
            </button>

            <button
              onClick={onResetPreseeds}
              className="px-3 py-2.5 text-[10px] tracking-wider text-zinc-400 hover:text-zinc-200 border border-zinc-900 bg-zinc-950/40 hover:bg-zinc-900/40 rounded transition-all duration-300 flex items-center gap-1.5"
              title="Reset schedule to factory settings"
            >
              <RefreshCcw className="w-3 h-3" />
              RESET PRESEEDS
            </button>
          </div>
        </div>

        {/* Toast Notification Banner */}
        <AnimatePresence>
          {toastMessage && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="p-3 bg-emerald-950/90 border border-emerald-500/40 rounded-lg text-emerald-300 text-xs font-mono flex items-center justify-between shadow-[0_0_20px_rgba(16,185,129,0.2)]"
            >
              <div className="flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-400" />
                <span>{toastMessage}</span>
              </div>
              <button onClick={() => setToastMessage(null)} className="text-emerald-500 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Master Double-Column Scheduler Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          
          {/* LEFT COLUMN: Calendar Picker for work dates */}
          <div className="lg:col-span-7 bg-zinc-950/40 border border-zinc-900 rounded-lg p-6 space-y-6 hover:border-zinc-850 transition-colors duration-500">
            <div className="space-y-1.5">
              <h3 className="text-sm font-sans font-light tracking-widest text-zinc-300 uppercase flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#ff2a85]" />
                Calendar scheduler
              </h3>
              <p className="text-[11px] text-zinc-500 font-light font-sans leading-relaxed">
                Click any day to select it. Click day cells directly to toggle Active Work Day status instantly, or manage specific slots in the sidebar!
              </p>
            </div>

            <div className="flex items-center justify-between border-t border-zinc-900 pt-4 pb-1">
              <span className="text-xs font-mono tracking-wider uppercase text-zinc-400">{viewMonthName}</span>
              <div className="flex items-center space-x-2">
                <button
                  onClick={handlePrevMonth}
                  className="p-1.5 rounded border border-zinc-900 hover:border-[#ff2a85]/50 text-zinc-400 hover:text-white transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  onClick={handleNextMonth}
                  className="p-1.5 rounded border border-zinc-900 hover:border-[#ff2a85]/50 text-zinc-400 hover:text-white transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Days of week */}
            <div className="grid grid-cols-7 gap-1 text-center border-b border-zinc-900 pb-3">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
                <span key={day} className="text-[10px] font-mono tracking-wider text-zinc-650 uppercase">
                  {day}
                </span>
              ))}
            </div>

            {/* Calendar Days Grid */}
            <div 
              className="grid grid-cols-7 gap-1.5 text-center"
              onMouseLeave={handleCalendarDragEnd}
              onMouseUp={handleCalendarDragEnd}
            >
              {daysArray.map((cell, idx) => {
                const dayIsActive = activeDates.includes(cell.dateStr);
                const dayIsGroupDay = groupDates.includes(cell.dateStr);
                const isSelected = selectedDateStr === cell.dateStr;
                const isDragged = draggedDates.includes(cell.dateStr);

                // Slot level indicators for this cell date
                const dayBookings = cell.dateStr ? bookings.filter(b => b.date === cell.dateStr) : [];
                const dayHasGroupSlots = dayIsGroupDay || dayBookings.some(b => b.isGroup);
                const dayHasReservedSlots = dayBookings.some(b => !b.available && (
                  b.title === "Reserved" || b.title === "Hold" || b.title === "Maintenance Hold" ||
                  (b.bookedBy && (b.bookedBy.name === "Curator Reserved" || b.bookedBy.name === "Curator Hold" || b.bookedBy.name === "Manual Block"))
                ));
                const dayHasClosedSlots = dayBookings.some(b => !b.available && (
                  b.title === "Closed" || (b.bookedBy && b.bookedBy.name === "Closed")
                ));
                const dayHasPatronBookings = dayBookings.some(b => !b.available && b.bookedBy && 
                  b.bookedBy.name !== "Curator Reserved" && b.bookedBy.name !== "Curator Hold" && 
                  b.bookedBy.name !== "Manual Block" && b.bookedBy.name !== "Closed"
                );

                return (
                  <div
                    key={idx}
                    onMouseDown={(e) => {
                      if (cell.isCurrentMonth && cell.dateStr) {
                        handleCalendarDragStart(cell.dateStr, e);
                      }
                    }}
                    onMouseEnter={() => {
                      if (cell.isCurrentMonth && cell.dateStr) {
                        handleCalendarDragEnter(cell.dateStr);
                      }
                    }}
                    onClick={() => {
                      if (cell.isCurrentMonth && cell.dateStr && !isDraggingCalendar) {
                        if (selectedDateStr === cell.dateStr) {
                          onToggleDayState(cell.dateStr);
                        } else {
                          setSelectedDateStr(cell.dateStr);
                        }
                      }
                    }}
                    className={`relative aspect-square flex flex-col items-center justify-center rounded border text-xs transition-all duration-300 select-none cursor-pointer ${
                      !cell.isCurrentMonth
                        ? "border-transparent text-zinc-800 pointer-events-none"
                        : isSelected
                        ? `border-[#fbbf24] shadow-[0_0_15px_rgba(251,191,36,0.35)] ${
                            dayIsActive 
                              ? "bg-[#ff2a85]/15 text-white" 
                              : dayIsGroupDay 
                              ? "bg-[#00f0ff]/15 text-white" 
                              : "bg-zinc-900 text-zinc-300"
                          }`
                        : isDragged
                        ? "border-[#ff2a85]/70 bg-[#ff2a85]/20 text-white scale-95 shadow-[0_0_12px_rgba(255,42,133,0.25)]"
                        : dayIsActive
                        ? "border-[#ff2a85]/35 bg-[#ff2a85]/5 hover:bg-[#ff2a85]/10 text-zinc-200"
                        : dayIsGroupDay
                        ? "border-[#00f0ff]/35 bg-[#00f0ff]/5 hover:bg-[#00f0ff]/10 text-zinc-200"
                        : "border-zinc-900 bg-zinc-950/20 text-zinc-600 hover:border-zinc-800"
                    }`}
                  >
                    <span>{cell.dayNum}</span>
                  </div>
                );
              })}
            </div>

            {/* Legend info */}
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pt-4 border-t border-zinc-900/60 text-[10px] font-mono">
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded border border-[#ff2a85]/50 bg-[#ff2a85]/20" />
                  <span className="text-zinc-300">Active Day</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded border border-[#00f0ff]/50 bg-[#00f0ff]/20" />
                  <span className="text-zinc-300">Group Day</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded bg-zinc-950 border border-zinc-800" />
                  <span className="text-zinc-500">Closed Day</span>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#00f0ff] shadow-[0_0_4px_#00f0ff]" />
                  <span className="text-[#00f0ff]">Group Slots</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_4px_#10b981]" />
                  <span className="text-emerald-400">Patron Booked</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#fbbf24] shadow-[0_0_4px_#fbbf24]" />
                  <span className="text-[#fbbf24]">Reserved/Closed</span>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: Operations Panel for Selected Date */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-zinc-950/40 border border-[#ff2a85]/10 rounded-lg p-6 space-y-6 hover:border-[#ff2a85]/25 transition-all duration-500 shadow-[0_4px_20px_rgba(0,0,0,0.5)]">
              
              <div className="border-b border-zinc-900 pb-4 flex items-center justify-between gap-4">
                <div className="space-y-1">
                  <span className="text-[9px] font-mono tracking-[0.25em] text-[#ff2a85] uppercase">OPERATIONAL FOCUS DATE</span>
                  <h3 className="text-md font-sans font-light tracking-wide text-zinc-100">
                    {formatDateHeader(selectedDateStr)}
                  </h3>
                </div>
                <button
                  onClick={() => openManualBookingModal(selectedDateStr)}
                  className="py-1.5 px-3 bg-[#ff2a85]/15 hover:bg-[#ff2a85]/30 border border-[#ff2a85]/40 text-[#ff2a85] rounded text-[10px] font-mono font-medium tracking-wider transition-all flex items-center gap-1.5 shrink-0"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  + BOOK PATRON
                </button>
              </div>

              {/* Day Quick Controls */}
              <div className="space-y-3.5">
                <div className="flex flex-col gap-2.5">
                  <span className="text-[9px] font-mono tracking-widest text-zinc-500 uppercase">DAY CONFIGURATION</span>
                  
                  {/* Toggle Day State Button */}
                  <button
                    onClick={() => onToggleDayState(selectedDateStr)}
                    className={`w-full py-2.5 px-4 rounded text-xs font-mono border transition-all duration-300 flex items-center justify-between ${
                      selectedDateIsWorkDay
                        ? "bg-[#ff2a85]/10 border-[#ff2a85]/40 text-[#ff2a85] hover:bg-[#ff2a85]/20 shadow-[0_0_10px_rgba(255,42,133,0.05)]"
                        : selectedDateIsGroupDay
                        ? "bg-[#00f0ff]/10 border-[#00f0ff]/40 text-[#00f0ff] hover:bg-[#00f0ff]/20 shadow-[0_0_12px_rgba(0,240,255,0.05)]"
                        : "bg-zinc-950/40 border-zinc-900 text-zinc-500 hover:text-zinc-300 hover:border-zinc-750"
                    }`}
                  >
                    <span>CURRENT STATE:</span>
                    <span className="font-semibold uppercase">
                      {selectedDateIsWorkDay
                        ? "WORK DAY"
                        : selectedDateIsGroupDay
                        ? "GROUP DAY"
                        : "CLOSED"}
                    </span>
                  </button>
                </div>
              </div>

              {/* Hourly Grid Manager */}
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-zinc-900/40 pb-2.5 gap-2">
                  <div className="space-y-0.5">
                    <span className="text-[9px] font-mono tracking-widest text-zinc-500 uppercase block">24H HOURLY MANAGER</span>
                    <span className="text-[9px] text-zinc-600 font-sans font-light capitalize block">Select time cycle or click/drag cards to batch configure slots</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        const visibleTimes = ALL_HALF_HOUR_SLOTS.filter(slot => {
                          if (timeOfDayFilter === "all") return true;
                          const hr = parseInt(slot.time.split(":")[0], 10);
                          if (timeOfDayFilter === "morning") return hr >= 6 && hr < 12;
                          if (timeOfDayFilter === "afternoon") return hr >= 12 && hr < 17;
                          if (timeOfDayFilter === "evening") return hr >= 17 && hr < 21;
                          return hr >= 21 || hr < 6;
                        }).map(s => s.time);
                        setSelectedSlots(visibleTimes);
                      }}
                      className="px-2 py-1 bg-zinc-900 border border-zinc-800 hover:border-zinc-700 text-zinc-400 hover:text-white rounded text-[9px] font-mono tracking-wider transition-colors"
                      title="Select all visible slots in current filter"
                    >
                      SELECT ALL VISIBLE
                    </button>
                    {selectedSlots.length > 0 && (
                      <button
                        onClick={() => setSelectedSlots([])}
                        className="px-2 py-1 bg-zinc-900 border border-zinc-800 hover:border-zinc-700 text-zinc-500 hover:text-zinc-300 rounded text-[9px] font-mono tracking-wider transition-colors"
                      >
                        DESELECT ({selectedSlots.length})
                      </button>
                    )}
                    <HelpCircle className="w-3.5 h-3.5 text-zinc-600 hover:text-zinc-400 cursor-help" title="Segment by cycle or click/drag to batch manage hours." />
                  </div>
                </div>

                {/* Time of Day Segmented Filter Tabs */}
                <div className="grid grid-cols-5 gap-1.5 p-1 bg-zinc-950 border border-zinc-900 rounded-lg text-center shadow-inner">
                  {(["all", "morning", "afternoon", "evening", "night"] as const).map((filter) => {
                    const slotsInFilter = ALL_HALF_HOUR_SLOTS.filter(slot => {
                      if (filter === "all") return true;
                      const hr = parseInt(slot.time.split(":")[0], 10);
                      if (filter === "morning") return hr >= 6 && hr < 12;
                      if (filter === "afternoon") return hr >= 12 && hr < 17;
                      if (filter === "evening") return hr >= 17 && hr < 21;
                      return hr >= 21 || hr < 6;
                    });

                    const configuredCount = slotsInFilter.filter(s => {
                      const status = getSlotStatus(selectedDateStr, s.time);
                      return status.booking !== null;
                    }).length;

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
                        className={`py-2 px-1.5 rounded flex flex-col items-center justify-center gap-1 transition-all duration-200 relative ${
                          isActive
                            ? "bg-zinc-900 text-white border border-[#fbbf24]/50 shadow-[0_0_12px_rgba(251,191,36,0.12)] font-medium"
                            : "text-zinc-500 hover:text-zinc-300 hover:bg-zinc-900/40 border border-transparent"
                        }`}
                        title={`Filter by ${filter}`}
                      >
                        <div className="flex items-center gap-1">
                          <IconComponent className={`w-3.5 h-3.5 ${isActive ? "text-[#fbbf24]" : "text-zinc-600"}`} />
                          <span className="text-[9px] font-mono tracking-wider uppercase hidden sm:inline">
                            {filter}
                          </span>
                          <span className="text-[8px] sm:hidden font-mono uppercase">
                            {filter === "all" ? "ALL" : filter === "morning" ? "AM" : filter === "afternoon" ? "PM" : filter === "evening" ? "EVE" : "NITE"}
                          </span>
                        </div>
                        <span className={`text-[8px] font-mono ${configuredCount > 0 ? "text-[#00f0ff] font-medium" : "text-zinc-600"}`}>
                          {configuredCount > 0 ? `${configuredCount}/${slotsInFilter.length} set` : `${slotsInFilter.length} slots`}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Quick Batch Controls for Active Filter */}
                <div className="p-2.5 bg-zinc-950/90 border border-zinc-900/90 rounded-lg flex flex-col sm:flex-row items-center justify-between gap-2 shadow-sm">
                  <span className="text-[10px] font-mono text-zinc-400 uppercase tracking-wider flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#fbbf24]" />
                    Batch Active View ({timeOfDayFilter.toUpperCase()}):
                  </span>
                  <div className="flex items-center gap-1.5 flex-wrap w-full sm:w-auto justify-end">
                    <button
                      type="button"
                      onClick={() => handleTimePeriodBatch(timeOfDayFilter, "group")}
                      className="py-1 px-2.5 bg-[#00f0ff]/10 hover:bg-[#00f0ff]/25 border border-[#00f0ff]/30 text-[#00f0ff] rounded text-[9px] font-mono tracking-wider transition-all font-medium"
                      title={`Set all ${timeOfDayFilter} slots to Group Session`}
                    >
                      + SET ALL GROUP
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTimePeriodBatch(timeOfDayFilter, "reserved")}
                      className="py-1 px-2.5 bg-[#fbbf24]/10 hover:bg-[#fbbf24]/25 border border-[#fbbf24]/30 text-[#fbbf24] rounded text-[9px] font-mono tracking-wider transition-all font-medium"
                      title={`Set all ${timeOfDayFilter} slots to Reserved`}
                    >
                      + SET ALL RESERVED
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTimePeriodBatch(timeOfDayFilter, "closed")}
                      className="py-1 px-2.5 bg-red-950/20 hover:bg-red-900/35 border border-red-900/40 text-red-400 rounded text-[9px] font-mono tracking-wider transition-all font-medium"
                      title={`Set all ${timeOfDayFilter} slots to Closed`}
                    >
                      + SET ALL CLOSED
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTimePeriodBatch(timeOfDayFilter, "delete")}
                      className="py-1 px-2.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 rounded text-[9px] font-mono tracking-wider transition-all"
                      title={`Reset all ${timeOfDayFilter} slots to Vacant`}
                    >
                      VACANT ALL
                    </button>
                  </div>
                </div>

                {/* Global Batch Actions Bar when slots are manually selected */}
                {selectedSlots.length > 0 && (
                  <div className="p-3 bg-zinc-950 border border-[#fbbf24]/30 rounded-lg flex flex-col sm:flex-row justify-between items-center gap-2.5 shadow-[0_0_20px_rgba(251,191,36,0.15)] animate-fadeIn">
                    <span className="text-[10px] font-mono text-[#fbbf24] uppercase tracking-wider flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 animate-pulse" /> {selectedSlots.length} slots selected
                    </span>
                    <div className="grid grid-cols-4 gap-1.5 w-full sm:w-auto">
                      <button
                        onClick={() => handleBatchAction("group")}
                        className="py-1.5 px-2.5 bg-[#00f0ff]/10 border border-[#00f0ff]/30 hover:bg-[#00f0ff]/20 text-[#00f0ff] rounded text-[9px] font-mono tracking-wide transition-all font-light"
                      >
                        + GROUP
                      </button>
                      <button
                        onClick={() => handleBatchAction("reserved")}
                        className="py-1.5 px-2.5 bg-[#fbbf24]/10 border border-[#fbbf24]/30 hover:bg-[#fbbf24]/20 text-[#fbbf24] rounded text-[9px] font-mono tracking-wide transition-all font-light"
                      >
                        + RESERVED
                      </button>
                      <button
                        onClick={() => handleBatchAction("closed")}
                        className="py-1.5 px-2.5 bg-red-950/20 border border-red-900/40 hover:bg-red-900/30 text-red-400 rounded text-[9px] font-mono tracking-wide transition-all font-light"
                      >
                        + CLOSED
                      </button>
                      <button
                        onClick={() => handleBatchAction("delete")}
                        className="py-1.5 px-2.5 bg-zinc-900 border border-zinc-800 hover:bg-zinc-800 text-zinc-400 rounded text-[9px] font-mono tracking-wide transition-all font-light"
                      >
                        VACANT
                      </button>
                    </div>
                  </div>
                )}

                {/* Structured Section Item Blocks Container */}
                <AnimatePresence mode="wait">
                  <motion.div 
                    key={`${selectedDateStr}-${timeOfDayFilter}`}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="max-h-[500px] overflow-y-auto pr-1 select-none scrollbar-thin scrollbar-thumb-zinc-900 space-y-4"
                    onMouseLeave={handleSlotMouseUp}
                    onMouseUp={handleSlotMouseUp}
                  >
                    {TIME_SECTIONS.filter(sec => timeOfDayFilter === "all" || timeOfDayFilter === sec.key).map((sec, secIdx) => {
                      const sectionSlots = ALL_HALF_HOUR_SLOTS.filter(s => {
                        const hr = parseInt(s.time.split(":")[0], 10);
                        return sec.filterFn(hr);
                      });

                      const configuredCount = sectionSlots.filter(s => {
                        const status = getSlotStatus(selectedDateStr, s.time);
                        return status.booking !== null;
                      }).length;

                      const IconComp = sec.icon;

                      return (
                        <motion.div 
                          key={sec.key} 
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.35, delay: secIdx * 0.05, ease: [0.22, 1, 0.36, 1] }}
                          className="bg-zinc-950/80 border border-zinc-900/90 rounded-xl p-3.5 space-y-3 hover:border-zinc-800/80 transition-all shadow-sm"
                        >
                          {/* Section Item Block Header */}
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-zinc-900/60 pb-2.5">
                            <div className="flex items-center gap-2">
                              <div className="p-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-[#fbbf24]">
                                <IconComp className="w-4 h-4" />
                              </div>
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="text-xs font-mono font-medium tracking-wider text-zinc-100 uppercase">
                                    {sec.title}
                                  </span>
                                  <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-zinc-900 text-zinc-400 border border-zinc-800">
                                    {sec.range}
                                  </span>
                                </div>
                                <span className="text-[9px] font-mono text-zinc-500">
                                  {sectionSlots.length} slots ({configuredCount} configured)
                                </span>
                              </div>
                            </div>

                            {/* Locked-In Section Direct Batch Controls */}
                            <div className="flex items-center gap-1 self-end sm:self-auto">
                              <button
                                type="button"
                                onClick={() => handleTimePeriodBatch(sec.key, "group")}
                                className="py-1 px-2 bg-[#00f0ff]/10 hover:bg-[#00f0ff]/25 border border-[#00f0ff]/30 text-[#00f0ff] rounded text-[8px] font-mono tracking-wider transition-all font-medium"
                                title={`Set all ${sec.title} slots to Group Session`}
                              >
                                + GRP
                              </button>
                              <button
                                type="button"
                                onClick={() => handleTimePeriodBatch(sec.key, "reserved")}
                                className="py-1 px-2 bg-[#fbbf24]/10 hover:bg-[#fbbf24]/25 border border-[#fbbf24]/30 text-[#fbbf24] rounded text-[8px] font-mono tracking-wider transition-all font-medium"
                                title={`Set all ${sec.title} slots to Reserved`}
                              >
                                + RSV
                              </button>
                              <button
                                type="button"
                                onClick={() => handleTimePeriodBatch(sec.key, "closed")}
                                className="py-1 px-2 bg-red-950/20 hover:bg-red-900/35 border border-red-900/40 text-red-400 rounded text-[8px] font-mono tracking-wider transition-all font-medium"
                                title={`Set all ${sec.title} slots to Closed`}
                              >
                                + CLS
                              </button>
                              <button
                                type="button"
                                onClick={() => handleTimePeriodBatch(sec.key, "delete")}
                                className="py-1 px-2 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 rounded text-[8px] font-mono tracking-wider transition-all"
                                title={`Reset all ${sec.title} slots to Vacant`}
                              >
                                VACANT
                              </button>
                            </div>
                          </div>

                          {/* Section Slots Grid */}
                          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-6 gap-1.5">
                            {sectionSlots.map((slot, slotIdx) => {
                              const status = getSlotStatus(selectedDateStr, slot.time);
                              const existing = status.booking;
                              const isGroup = status.isGroup;
                              const isBooked = status.isBooked;

                              const isCovered = existing && existing.time !== slot.time;
                              const isReserved = existing && !existing.available && (
                                existing.title === "Reserved" ||
                                existing.title === "Hold" ||
                                existing.title === "Maintenance Hold" ||
                                (existing.bookedBy && (existing.bookedBy.name === "Curator Hold" || existing.bookedBy.name === "Curator Reserved" || existing.bookedBy.name === "Manual Block"))
                              );

                              const isClosed = existing && !existing.available && (
                                existing.title === "Closed" ||
                                (existing.bookedBy && existing.bookedBy.name === "Closed")
                              );

                              const isRealPatronBooked = isBooked && !isReserved && !isClosed;
                              const isSelected = selectedSlots.includes(slot.time);

                              const slotDelay = (secIdx * 0.04) + (slotIdx * 0.015);

                              return (
                                <motion.div 
                                  key={slot.time} 
                                  initial={{ opacity: 0, y: 10, scale: 0.92, filter: "blur(4px)" }}
                                  animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
                                  transition={{ 
                                    duration: 0.35, 
                                    delay: slotDelay, 
                                    ease: [0.16, 1, 0.3, 1] 
                                  }}
                                  onMouseDown={(e) => handleSlotMouseDown(slot.time, e)}
                                  onMouseEnter={() => handleSlotMouseEnter(slot.time)}
                                  onClick={() => handleSlotClick(slot.time)}
                                  className={`h-11 p-1 rounded-lg flex flex-col items-center justify-center text-center transition-all duration-200 cursor-pointer select-none border relative ${
                                    isSelected
                                      ? "bg-[#fbbf24]/20 border-[#fbbf24] shadow-[0_0_12px_rgba(251,191,36,0.35)] scale-[0.98]"
                                      : isGroup
                                      ? "bg-[#00f0ff]/10 border-[#00f0ff]/40 hover:bg-[#00f0ff]/20 text-[#00f0ff]"
                                      : isRealPatronBooked
                                      ? "bg-emerald-950/30 border-emerald-800/40 hover:bg-emerald-950/50 text-emerald-300"
                                      : isReserved
                                      ? "bg-[#fbbf24]/10 border-[#fbbf24]/40 hover:bg-[#fbbf24]/20 text-[#fbbf24]"
                                      : isClosed
                                      ? "bg-red-950/20 border-red-900/40 hover:bg-red-900/30 text-red-400 opacity-75"
                                      : "bg-zinc-950/80 border-zinc-900/80 hover:border-zinc-800 hover:bg-zinc-900/30 text-zinc-500"
                                  }`}
                                  title={`${slot.label}: Click to open action menu or drag across slots`}
                                >
                                <span className="text-[10px] sm:text-[11px] font-mono font-medium tracking-tight text-zinc-100">
                                  {slot.label}
                                </span>

                                <span className={`text-[8px] font-mono tracking-wider uppercase mt-0.5 flex items-center justify-center gap-1 ${
                                  isGroup
                                    ? "text-[#00f0ff] font-medium"
                                    : isRealPatronBooked
                                    ? "text-emerald-400 font-medium"
                                    : isReserved
                                    ? "text-[#fbbf24] font-medium"
                                    : isClosed
                                    ? "text-red-400 font-medium"
                                    : "text-zinc-600"
                                }`}>
                                  {isGroup ? (
                                    <>
                                      <span className="w-1 h-1 rounded-full bg-[#00f0ff] animate-pulse" />
                                      {isCovered ? "GRP" : "GROUP"}
                                    </>
                                  ) : isRealPatronBooked ? (
                                    <>
                                      <span className="w-1 h-1 rounded-full bg-emerald-400" />
                                      {isCovered ? "PTRN" : "PATRON"}
                                    </>
                                  ) : isReserved ? (
                                    <>
                                      <span className="w-1 h-1 rounded-full bg-[#fbbf24]" />
                                      {isCovered ? "RSVD" : "RESERVED"}
                                    </>
                                  ) : isClosed ? (
                                    <>
                                      <span className="w-1 h-1 rounded-full bg-red-400" />
                                      {isCovered ? "CLSD" : "CLOSED"}
                                    </>
                                  ) : (
                                    "VACANT"
                                  )}
                                </span>

                                {/* Quick Popover Action Overlay */}
                                {activeSlotActionTime === slot.time && (
                                  <div 
                                    className="absolute z-50 bottom-full mb-2 left-1/2 -translate-x-1/2 w-48 bg-zinc-950 border border-zinc-700 p-2 rounded-xl shadow-[0_10px_30px_rgba(0,0,0,0.9)] space-y-1.5 font-mono text-left cursor-default"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <div className="flex items-center justify-between border-b border-zinc-850 pb-1 text-[9px] text-zinc-400">
                                      <span className="font-semibold text-white">{slot.label} ACTIONS</span>
                                      <button onClick={() => setActiveSlotActionTime(null)} className="text-zinc-500 hover:text-white">
                                        <X className="w-3.5 h-3.5" />
                                      </button>
                                    </div>

                                    <button
                                      onClick={() => openManualBookingModal(selectedDateStr, slot.time)}
                                      className="w-full py-1.5 px-2 bg-gradient-to-r from-[#ff2a85]/20 to-pink-500/20 hover:from-[#ff2a85]/35 hover:to-pink-500/35 border border-[#ff2a85]/40 text-[#ff2a85] rounded text-[10px] flex items-center gap-1.5 text-left font-medium transition-colors"
                                    >
                                      <UserCheck className="w-3.5 h-3.5" />
                                      Book Patron Manually
                                    </button>

                                    <button
                                      onClick={() => {
                                        if (onBatchModifySlots) onBatchModifySlots(selectedDateStr, [slot.time], "group");
                                        else createInstantSlot(slot.time, "group");
                                        setActiveSlotActionTime(null);
                                      }}
                                      className="w-full py-1 px-2 bg-[#00f0ff]/10 hover:bg-[#00f0ff]/20 border border-[#00f0ff]/30 text-[#00f0ff] rounded text-[9px] flex items-center gap-1.5 text-left transition-colors"
                                    >
                                      <Users className="w-3.5 h-3.5" />
                                      Make Group Session
                                    </button>

                                    <button
                                      onClick={() => {
                                        if (onBatchModifySlots) onBatchModifySlots(selectedDateStr, [slot.time], "reserved");
                                        else createInstantSlot(slot.time, "reserved");
                                        setActiveSlotActionTime(null);
                                      }}
                                      className="w-full py-1 px-2 bg-[#fbbf24]/10 hover:bg-[#fbbf24]/20 border border-[#fbbf24]/30 text-[#fbbf24] rounded text-[9px] flex items-center gap-1.5 text-left transition-colors"
                                    >
                                      <Lock className="w-3 h-3" />
                                      Curator Reserve
                                    </button>

                                    <button
                                      onClick={() => {
                                        if (onBatchModifySlots) onBatchModifySlots(selectedDateStr, [slot.time], "closed");
                                        else createInstantSlot(slot.time, "closed");
                                        setActiveSlotActionTime(null);
                                      }}
                                      className="w-full py-1 px-2 bg-red-950/30 hover:bg-red-900/40 border border-red-900/40 text-red-400 rounded text-[9px] flex items-center gap-1.5 text-left transition-colors"
                                    >
                                      <Slash className="w-3 h-3" />
                                      Mark Closed
                                    </button>

                                    <button
                                      onClick={() => {
                                        if (onBatchModifySlots) onBatchModifySlots(selectedDateStr, [slot.time], "delete");
                                        else if (existing) onDeleteSlot(existing.id);
                                        setActiveSlotActionTime(null);
                                      }}
                                      className="w-full py-1 px-2 bg-zinc-900 hover:bg-zinc-800 border border-zinc-850 text-zinc-400 rounded text-[9px] flex items-center gap-1.5 text-left transition-colors"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                      Reset to Vacant
                                    </button>
                                  </div>
                                )}
                              </motion.div>
                            );
                          })}
                        </div>
                      </motion.div>
                    );
                  })}
                </motion.div>
              </AnimatePresence>

                {/* Legend bar explaining click & drag controls */}
                <div className="pt-2 border-t border-zinc-900/60 flex flex-wrap items-center justify-between text-[9px] font-mono text-zinc-500 gap-2">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    <span className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-sm bg-zinc-950 border border-zinc-800" /> Vacant
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-sm bg-[#00f0ff]/20 border border-[#00f0ff]/50" /> Group Session
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-sm bg-[#fbbf24]/20 border border-[#fbbf24]/50" /> Reserved
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-sm bg-red-950/40 border border-red-900/60" /> Closed
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-sm bg-emerald-950/50 border border-emerald-800" /> Patron
                    </span>
                  </div>
                  <span className="text-[9px] text-zinc-600 italic font-sans">
                    💡 Tap slot to cycle state • Drag to batch select
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Master Schedule List - Displays ALL Slots and Active Registrations */}
        <div className="space-y-6 pt-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-zinc-900 pb-4 gap-4">
            <h3 className="text-xs font-mono tracking-widest text-zinc-400 uppercase">
              ACTIVE DATABASE CHRONICLE ({bookings.length} SLOTS)
            </h3>

            {/* Chronicle Search & Filter */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={chronicleSearch}
                  onChange={(e) => setChronicleSearch(e.target.value)}
                  placeholder="Search patron or date..."
                  className="bg-zinc-950 border border-zinc-850 pl-8 pr-3 py-1.5 text-xs text-zinc-200 rounded font-mono focus:outline-none focus:border-zinc-700 w-44"
                />
              </div>

              <div className="flex items-center p-0.5 bg-zinc-950 border border-zinc-850 rounded font-mono text-[9px]">
                {(["all", "patron", "group", "reserved", "closed"] as const).map(tab => (
                  <button
                    key={tab}
                    onClick={() => setChronicleFilter(tab)}
                    className={`px-2 py-1 rounded capitalize transition-colors ${
                      chronicleFilter === tab
                        ? "bg-zinc-800 text-white font-medium"
                        : "text-zinc-500 hover:text-zinc-300"
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {bookings.length === 0 ? (
            <div className="text-center p-12 border border-zinc-900 rounded text-zinc-500 text-xs font-mono">
              No custom database slots exist.
            </div>
          ) : (
            [...bookings]
              .filter(b => {
                if (chronicleFilter === "patron") {
                  if (b.available || b.isGroup || b.title === "Reserved" || b.title === "Closed") return false;
                }
                if (chronicleFilter === "group" && !b.isGroup) return false;
                if (chronicleFilter === "reserved" && b.title !== "Reserved") return false;
                if (chronicleFilter === "closed" && b.title !== "Closed") return false;

                if (chronicleSearch.trim()) {
                  const q = chronicleSearch.toLowerCase();
                  const matchTitle = b.title.toLowerCase().includes(q);
                  const matchDate = b.date.includes(q);
                  const matchName = b.bookedBy?.name?.toLowerCase().includes(q) || false;
                  const matchEmail = b.bookedBy?.email?.toLowerCase().includes(q) || false;
                  return matchTitle || matchDate || matchName || matchEmail;
                }
                return true;
              })
              .sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time))
              .map((booking) => (
              <div
                key={booking.id}
                className={`border rounded-lg p-6 flex flex-col space-y-6 transition-all duration-300 ${
                  booking.isGroup
                    ? "border-[#00f0ff]/30 bg-[#00f0ff]/[0.02] shadow-[0_0_20px_rgba(0,240,255,0.04)]"
                    : booking.available
                    ? "border-zinc-900 bg-zinc-950/20"
                    : "border-emerald-950/50 bg-emerald-950/10"
                }`}
              >
                {/* Slot Meta Row */}
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                  <div className="flex flex-wrap items-center gap-3">
                    <span
                      className={`w-2.5 h-2.5 rounded-full ${
                        booking.isGroup 
                          ? "bg-[#00f0ff] shadow-[0_0_8px_#00f0ff] animate-pulse"
                          : booking.available 
                          ? "bg-zinc-600 animate-pulse" 
                          : "bg-emerald-500"
                      }`}
                    />
                    <span className="text-xs font-mono text-zinc-400">
                      {formatDateHeader(booking.date)} at {booking.time} ({booking.duration}) • <span className="text-emerald-400 font-medium font-mono">${calculatePrice(booking.duration)}</span>
                    </span>

                    <span
                      className={`text-[9px] tracking-widest px-2 py-0.5 rounded uppercase font-mono border ${
                        booking.isGroup
                          ? "text-[#00f0ff] border-[#00f0ff]/30 bg-[#00f0ff]/10 shadow-[0_0_8px_rgba(0,240,255,0.15)]"
                          : booking.available
                          ? "text-zinc-400 border-zinc-800 bg-zinc-900/40"
                          : "text-emerald-400 border-emerald-900/40 bg-emerald-950/30"
                      }`}
                    >
                      {booking.isGroup ? "GROUP SESSION" : booking.available ? "AVAILABLE" : "BOOKED"}
                    </span>
                  </div>

                  <div className="flex items-center space-x-2 self-end sm:self-auto">
                    {/* Quick Add Patron CTA on Available Slot */}
                    {booking.available && !booking.isGroup && (
                      <button
                        onClick={() => openManualBookingModal(booking.date, booking.time)}
                        className="py-1 px-3 bg-[#ff2a85]/15 hover:bg-[#ff2a85]/30 border border-[#ff2a85]/40 text-[#ff2a85] rounded text-[10px] font-mono font-medium tracking-wider transition-all flex items-center gap-1"
                      >
                        <UserCheck className="w-3 h-3" />
                        + BOOK PATRON
                      </button>
                    )}

                    {/* Toggle slot availability */}
                    <button
                      onClick={() => onToggleAvailability(booking.id)}
                      className={`p-2 rounded border transition-colors duration-300 ${
                        booking.isGroup
                          ? "border-[#00f0ff]/30 hover:border-[#00f0ff] text-[#00f0ff] hover:text-white"
                          : booking.available
                          ? "border-zinc-850 hover:border-zinc-700 text-zinc-400 hover:text-white"
                          : "border-emerald-900 hover:border-emerald-700 text-emerald-400 hover:text-emerald-200"
                      }`}
                      title={booking.isGroup ? "Group Availability" : booking.available ? "Mark Booked manually" : "Release Slot"}
                    >
                      {booking.isGroup ? <Users className="w-3.5 h-3.5" /> : booking.available ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>

                    {/* Delete Slot completely */}
                    <button
                      onClick={() => onDeleteSlot(booking.id)}
                      className="p-2 border border-zinc-850 hover:border-red-900 hover:bg-red-950/20 text-zinc-500 hover:text-red-400 rounded transition-all duration-300"
                      title="Delete Slot permanently"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Slot Details Panel */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  <div className="lg:col-span-6 space-y-2">
                    <h4 className="text-md font-sans tracking-wide text-zinc-200 flex items-center gap-2">
                      {booking.title}
                      {booking.isGroup && (
                        <span className="text-[8px] bg-[#00f0ff]/10 text-[#00f0ff] border border-[#00f0ff]/20 px-1 rounded uppercase tracking-widest font-mono font-light">
                          Group Session
                        </span>
                      )}
                    </h4>
                    <p className="text-xs text-zinc-400 font-light leading-relaxed">
                      {booking.description}
                    </p>
                  </div>

                  {/* Booking reservation info column */}
                  <div className="lg:col-span-6">
                    {booking.isGroup ? (
                      <div className="bg-[#00f0ff]/[0.01] border border-[#00f0ff]/25 p-4 rounded space-y-3 shadow-[0_0_15px_rgba(0,240,255,0.03)]">
                        <div className="flex items-center justify-between text-[#00f0ff] text-[10px] tracking-wider uppercase font-mono">
                          <div className="flex items-center space-x-2">
                            <Users className="w-3.5 h-3.5 shrink-0" />
                            <span>PATRONS ({booking.groupBookings?.length || 0})</span>
                          </div>
                          <button
                            onClick={() => openAddGroupAttendeeModal(booking)}
                            className="text-[9px] bg-[#00f0ff]/15 hover:bg-[#00f0ff]/30 text-[#00f0ff] border border-[#00f0ff]/30 px-2 py-0.5 rounded uppercase font-medium flex items-center gap-1 transition-colors"
                          >
                            <UserPlus className="w-3 h-3" />
                            + Add Attendee
                          </button>
                        </div>

                        {!booking.groupBookings || booking.groupBookings.length === 0 ? (
                          <div className="text-center text-zinc-650 font-light text-xs italic py-4">
                            No patrons registered yet
                          </div>
                        ) : (
                          <div className="space-y-3 max-h-[150px] overflow-y-auto pr-1">
                            {booking.groupBookings.map((patron, idx) => (
                              <div key={idx} className="border-b border-zinc-900 last:border-0 pb-2 last:pb-0 text-xs space-y-1">
                                <div className="flex justify-between items-center">
                                  <span className="text-zinc-200 font-medium">{patron.name}</span>
                                  <span className="text-zinc-500 font-mono text-[10px] select-all">{patron.email}</span>
                                </div>
                                {patron.phone && (
                                  <div className="text-[10px] text-zinc-400 font-mono">
                                    Phone: <span className="select-all">{patron.phone}</span>
                                  </div>
                                )}
                                {patron.note && (
                                  <p className="text-zinc-400 font-light text-[10px] italic">
                                    "{patron.note}"
                                  </p>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : !booking.available && booking.bookedBy ? (
                      <div className="bg-emerald-950/10 border border-emerald-900/40 p-4 rounded space-y-3">
                        <div className="flex items-center space-x-2 text-emerald-400 text-[10px] tracking-wider uppercase font-mono">
                          <UserCheck className="w-3.5 h-3.5 shrink-0" />
                          <span>CLIENT RESERVATION DETAILS</span>
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-xs">
                          <div>
                            <span className="text-zinc-500 text-[9px] uppercase tracking-wider block">Patron Name</span>
                            <span className="text-zinc-200 font-light">{booking.bookedBy.name}</span>
                          </div>
                          <div>
                            <span className="text-zinc-500 text-[9px] uppercase tracking-wider block">Secure Email</span>
                            <span className="text-zinc-200 font-light font-mono select-all">
                              {booking.bookedBy.email}
                            </span>
                          </div>
                          {booking.bookedBy.phone && (
                            <div className="col-span-2 mt-1">
                              <span className="text-zinc-500 text-[9px] uppercase tracking-wider block">Phone Number</span>
                              <span className="text-zinc-200 font-light font-mono select-all">{booking.bookedBy.phone}</span>
                            </div>
                          )}
                        </div>

                        {booking.bookedBy.note && (
                          <div className="border-t border-emerald-900/30 pt-2">
                            <span className="text-zinc-500 text-[9px] uppercase tracking-wider block">Desires & Notes</span>
                            <p className="text-zinc-300 font-light text-xs italic mt-0.5">
                              "{booking.bookedBy.note}"
                            </p>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="bg-zinc-900/10 border border-zinc-900 p-4 rounded text-center text-zinc-650 text-xs py-8 italic font-light">
                        Vacant (Unreserved)
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Manual Patron Booking Modal */}
        {createPortal(
          <AnimatePresence>
            {manualModalOpen && (
              <div 
                onClick={() => setManualModalOpen(false)}
                className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md overflow-y-auto"
              >
                <motion.div
                  initial={{ opacity: 0, scale: 0.95, y: 10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: 10 }}
                  onClick={(e) => e.stopPropagation()}
                  className="bg-zinc-900 border-2 border-[#ff2a85]/60 rounded-2xl p-6 sm:p-8 max-w-lg w-full shadow-[0_0_60px_rgba(255,42,133,0.35)] space-y-6 relative font-mono text-zinc-100 my-auto"
                >
                  <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
                    <div className="flex items-center space-x-2 text-[#ff2a85]">
                      <UserCheck className="w-5 h-5" />
                      <div>
                        <h3 className="text-sm font-bold tracking-wider uppercase">MANUAL PATRON RESERVATION</h3>
                        <p className="text-[10px] text-zinc-400 font-sans font-light">Directly reserve a slot for a client</p>
                      </div>
                    </div>
                    <button 
                      type="button"
                      onClick={() => setManualModalOpen(false)} 
                      className="p-1.5 text-zinc-400 hover:text-white bg-zinc-800/60 hover:bg-zinc-800 rounded-lg transition-colors"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  <form onSubmit={handleManualBookingSubmit} className="space-y-4 text-xs">
                    {/* Date & Time Selection */}
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-[10px] text-zinc-300 font-semibold uppercase tracking-wider block font-sans">Date *</label>
                        <input
                          type="date"
                          required
                          value={manualDate}
                          onChange={(e) => setManualDate(e.target.value)}
                          className="w-full bg-zinc-950 border border-zinc-700 p-2.5 rounded text-white focus:outline-none focus:border-[#ff2a85] focus:ring-1 focus:ring-[#ff2a85]"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] text-zinc-300 font-semibold uppercase tracking-wider block font-sans">Time *</label>
                        <select
                          value={manualTime}
                          onChange={(e) => setManualTime(e.target.value)}
                          className="w-full bg-zinc-950 border border-zinc-700 p-2.5 rounded text-white focus:outline-none focus:border-[#ff2a85] focus:ring-1 focus:ring-[#ff2a85]"
                        >
                          {ALL_HALF_HOUR_SLOTS.map(s => (
                            <option key={s.time} value={s.time}>{s.label}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Duration & Live Price Badge */}
                    <div className="space-y-1.5">
                      <div className="flex justify-between items-center">
                        <label className="text-[10px] text-zinc-300 font-semibold uppercase tracking-wider font-sans">Duration</label>
                        <span className="text-[10px] text-emerald-400 font-semibold font-mono bg-emerald-950/50 border border-emerald-500/30 px-2 py-0.5 rounded">
                          Est. Fee: ${calculatePrice(manualDuration)}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {["30 min", "1 hour", "90 min", "2 hours", "Full Day"].map(dur => (
                          <button
                            key={dur}
                            type="button"
                            onClick={() => setManualDuration(dur)}
                            className={`text-[9px] px-2.5 py-1 rounded border transition-colors ${manualDuration === dur ? "bg-emerald-950/80 border-emerald-500 text-emerald-300 font-semibold shadow-[0_0_10px_rgba(16,185,129,0.3)]" : "bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-white"}`}
                          >
                            {dur} (${calculatePrice(dur)})
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Patron Name & Email */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-[10px] text-zinc-300 font-semibold uppercase tracking-wider block font-sans">Patron Name *</label>
                        <input
                          type="text"
                          required
                          value={manualName}
                          onChange={(e) => setManualName(e.target.value)}
                          placeholder="Name"
                          className="w-full bg-zinc-950 border border-zinc-700 p-2.5 rounded text-white focus:outline-none focus:border-[#ff2a85] focus:ring-1 focus:ring-[#ff2a85]"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] text-zinc-300 font-semibold uppercase tracking-wider block font-sans">Patron Email *</label>
                        <input
                          type="email"
                          required
                          value={manualEmail}
                          onChange={(e) => setManualEmail(e.target.value)}
                          placeholder="email@example.com"
                          className="w-full bg-zinc-950 border border-zinc-700 p-2.5 rounded text-white focus:outline-none focus:border-[#ff2a85] focus:ring-1 focus:ring-[#ff2a85]"
                        />
                      </div>
                    </div>

                    {/* Phone */}
                    <div className="space-y-1">
                      <label className="text-[10px] text-zinc-300 font-semibold uppercase tracking-wider block font-sans">Phone Number (Optional)</label>
                      <input
                        type="tel"
                        value={manualPhone}
                        onChange={(e) => setManualPhone(e.target.value)}
                        placeholder="+1 (555) 000-0000"
                        className="w-full bg-zinc-950 border border-zinc-700 p-2.5 rounded text-white focus:outline-none focus:border-[#ff2a85] focus:ring-1 focus:ring-[#ff2a85]"
                      />
                    </div>

                    {/* Note */}
                    <div className="space-y-1">
                      <label className="text-[10px] text-zinc-300 font-semibold uppercase tracking-wider block font-sans">Curator Notes / Special Desires</label>
                      <textarea
                        rows={2}
                        value={manualNote}
                        onChange={(e) => setManualNote(e.target.value)}
                        placeholder="Add specific preferences or admin notes..."
                        className="w-full bg-zinc-950 border border-zinc-700 p-2.5 rounded text-white focus:outline-none focus:border-[#ff2a85] focus:ring-1 focus:ring-[#ff2a85] resize-none"
                      />
                    </div>

                    <div className="pt-4 flex items-center justify-end gap-3 border-t border-zinc-800">
                      <button
                        type="button"
                        onClick={() => setManualModalOpen(false)}
                        className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white rounded-lg text-xs font-semibold transition-colors"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="px-6 py-2.5 bg-gradient-to-r from-[#ff2a85] via-pink-600 to-[#fbbf24] text-black font-bold rounded-lg text-xs tracking-wider transition-all shadow-[0_0_20px_rgba(255,42,133,0.4)] hover:brightness-110"
                      >
                        CONFIRM PATRON RESERVATION
                      </button>
                    </div>
                  </form>
                </motion.div>
              </div>
            )}
          </AnimatePresence>,
          document.body
        )}

        {/* Group Session Attendee Modal */}
        {createPortal(
          <AnimatePresence>
            {groupAttendeeModalOpen && targetGroupBooking && (
              <div 
                onClick={() => setGroupAttendeeModalOpen(false)}
                className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md overflow-y-auto"
              >
                <motion.div
                  initial={{ opacity: 0, scale: 0.95, y: 10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: 10 }}
                  onClick={(e) => e.stopPropagation()}
                  className="bg-zinc-900 border-2 border-[#00f0ff]/60 rounded-2xl p-6 sm:p-8 max-w-md w-full shadow-[0_0_60px_rgba(0,240,255,0.35)] space-y-6 relative font-mono text-zinc-100 my-auto"
                >
                  <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
                    <div className="flex items-center space-x-2 text-[#00f0ff]">
                      <UserPlus className="w-5 h-5" />
                      <div>
                        <h3 className="text-sm font-bold tracking-wider uppercase">ADD ATTENDEE TO GROUP SESSION</h3>
                        <p className="text-[10px] text-zinc-400 font-sans font-light">Register attendee for group session</p>
                      </div>
                    </div>
                    <button 
                      type="button"
                      onClick={() => setGroupAttendeeModalOpen(false)} 
                      className="p-1.5 text-zinc-400 hover:text-white bg-zinc-800/60 hover:bg-zinc-800 rounded-lg transition-colors"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  <div className="text-[11px] bg-[#00f0ff]/10 border border-[#00f0ff]/30 p-3 rounded-lg text-[#00f0ff] space-y-0.5">
                    <div className="font-bold">{targetGroupBooking.title}</div>
                    <div>{formatDateHeader(targetGroupBooking.date)} at {targetGroupBooking.time} ({targetGroupBooking.duration})</div>
                    <div className="text-zinc-300 text-[10px]">Current Attendees: {targetGroupBooking.groupBookings?.length || 0}</div>
                  </div>

                  <form onSubmit={handleAddGroupAttendeeSubmit} className="space-y-4 text-xs">
                    <div className="space-y-1">
                      <label className="text-[10px] text-zinc-300 font-semibold uppercase tracking-wider block font-sans">Attendee Name *</label>
                      <input
                        type="text"
                        required
                        value={groupPatronName}
                        onChange={(e) => setGroupPatronName(e.target.value)}
                        placeholder="Name"
                        className="w-full bg-zinc-950 border border-zinc-700 p-2.5 rounded text-white focus:outline-none focus:border-[#00f0ff] focus:ring-1 focus:ring-[#00f0ff]"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] text-zinc-300 font-semibold uppercase tracking-wider block font-sans">Attendee Email *</label>
                      <input
                        type="email"
                        required
                        value={groupPatronEmail}
                        onChange={(e) => setGroupPatronEmail(e.target.value)}
                        placeholder="email@example.com"
                        className="w-full bg-zinc-950 border border-zinc-700 p-2.5 rounded text-white focus:outline-none focus:border-[#00f0ff] focus:ring-1 focus:ring-[#00f0ff]"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] text-zinc-300 font-semibold uppercase tracking-wider block font-sans">Phone Number (Optional)</label>
                      <input
                        type="tel"
                        value={groupPatronPhone}
                        onChange={(e) => setGroupPatronPhone(e.target.value)}
                        placeholder="+1 (555) 000-0000"
                        className="w-full bg-zinc-950 border border-zinc-700 p-2.5 rounded text-white focus:outline-none focus:border-[#00f0ff] focus:ring-1 focus:ring-[#00f0ff]"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] text-zinc-300 font-semibold uppercase tracking-wider block font-sans">Notes</label>
                      <textarea
                        rows={2}
                        value={groupPatronNote}
                        onChange={(e) => setGroupPatronNote(e.target.value)}
                        placeholder="Attendee note..."
                        className="w-full bg-zinc-950 border border-zinc-700 p-2.5 rounded text-white focus:outline-none focus:border-[#00f0ff] focus:ring-1 focus:ring-[#00f0ff] resize-none"
                      />
                    </div>

                    <div className="pt-4 flex items-center justify-end gap-3 border-t border-zinc-800">
                      <button
                        type="button"
                        onClick={() => setGroupAttendeeModalOpen(false)}
                        className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white rounded-lg text-xs font-semibold transition-colors"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="px-6 py-2.5 bg-[#00f0ff] hover:bg-cyan-400 text-black font-bold rounded-lg text-xs tracking-wider transition-all shadow-[0_0_20px_rgba(0,240,255,0.4)]"
                      >
                        REGISTER ATTENDEE
                      </button>
                    </div>
                  </form>
                </motion.div>
              </div>
            )}
          </AnimatePresence>,
          document.body
        )}
      </div>
    </div>
  );
}
