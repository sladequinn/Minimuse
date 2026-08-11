import React, { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Trophy, Zap, Shield, RotateCcw, Volume2, VolumeX, Sparkles, Play, Award, Crosshair, HelpCircle, X, Maximize2, Minimize2, ArrowLeft, ArrowLeftRight, Flame, User as UserIcon } from "lucide-react";
import { User, db } from "../firebase";
import { collection, getDocs, doc, setDoc, query, orderBy, limit } from "firebase/firestore";

interface NinjaMinigameProps {
  user: User | null;
  onBackToHome?: () => void;
}

interface HighScoreEntry {
  id: string;
  name: string;
  score: number;
  kills?: number;
  date: string;
}

export default function NinjaMinigame({ user, onBackToHome }: NinjaMinigameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Layout Mode
  const [isFullScreen, setIsFullScreen] = useState<boolean>(true);

  // Scores State
  const [highScore, setHighScore] = useState<number>(() => {
    const saved = localStorage.getItem("minimuse_ninja_highscore");
    return saved ? parseInt(saved, 10) : 0;
  });
  const [currentScore, setCurrentScore] = useState<number>(0);
  const [ninjasKilled, setNinjasKilled] = useState<number>(0);
  const [combo, setCombo] = useState<number>(0);
  const [comboText, setComboText] = useState<string>("");

  // Player Name & Leaderboard Submission State
  const [playerNameInput, setPlayerNameInput] = useState<string>(() => {
    return localStorage.getItem("minimuse_player_name") || user?.displayName || "NINJA_SLAYER";
  });
  const [scoreSubmitted, setScoreSubmitted] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Game state
  const [gameState, setGameState] = useState<"MENU" | "PLAYING" | "GAMEOVER">("MENU");
  const gameStateRef = useRef<"MENU" | "PLAYING" | "GAMEOVER">("MENU");

  useEffect(() => {
    gameStateRef.current = gameState;
  }, [gameState]);

  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [showInstructions, setShowInstructions] = useState<boolean>(false);
  const [showLeaderboard, setShowLeaderboard] = useState<boolean>(false);
  const [leaderboard, setLeaderboard] = useState<HighScoreEntry[]>([]);

  // Player Stats HUD
  const [playerHp, setPlayerHp] = useState<number>(3);
  const [laserEnergy, setLaserEnergy] = useState<number>(100);

  // Virtual Analog Joystick State
  const [joystickPos, setJoystickPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const joystickRef = useRef<HTMLDivElement | null>(null);
  const joystickActiveRef = useRef<boolean>(false);
  const joystickCenterRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const handleJoystickPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    try {
      (e.target as HTMLElement).setPointerCapture(e.pointerId);
    } catch (_) {}
    joystickActiveRef.current = true;
    if (joystickRef.current) {
      const rect = joystickRef.current.getBoundingClientRect();
      joystickCenterRef.current = {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      };
    }
    updateJoystickPosition(e.clientX, e.clientY);
  };

  const handleJoystickPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!joystickActiveRef.current) return;
    e.preventDefault();
    updateJoystickPosition(e.clientX, e.clientY);
  };

  const handleJoystickPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!joystickActiveRef.current) return;
    e.preventDefault();
    try {
      (e.target as HTMLElement).releasePointerCapture(e.pointerId);
    } catch (_) {}
    resetJoystick();
  };

  const updateJoystickPosition = (clientX: number, clientY: number) => {
    let centerX = joystickCenterRef.current.x;
    let centerY = joystickCenterRef.current.y;

    if (joystickRef.current) {
      const rect = joystickRef.current.getBoundingClientRect();
      centerX = rect.left + rect.width / 2;
      centerY = rect.top + rect.height / 2;
    }

    let dx = clientX - centerX;
    let dy = clientY - centerY;
    const maxRadius = 36;
    const distance = Math.hypot(dx, dy);

    if (distance > maxRadius) {
      dx = (dx / distance) * maxRadius;
      dy = (dy / distance) * maxRadius;
    }

    const deadzone = 5;
    let axisX = 0;
    if (Math.abs(dx) > deadzone) {
      axisX = Math.sign(dx) * ((Math.abs(dx) - deadzone) / (maxRadius - deadzone));
    }

    setJoystickPos({ x: dx, y: dy });

    if (engineRef.current) {
      engineRef.current.joystickAxisX = axisX;
    }

    const keys = engineRef.current?.keys;
    if (keys) {
      if (dx < -8) {
        keys.left = true;
        keys.right = false;
      } else if (dx > 8) {
        keys.right = true;
        keys.left = false;
      } else {
        keys.left = false;
        keys.right = false;
      }

      // UP IS JUMP: Pushing joystick UP triggers jump automatically!
      if (dy < -14 && engineRef.current.player.isGrounded) {
        triggerJump();
      }
    }
  };

  const resetJoystick = () => {
    joystickActiveRef.current = false;
    setJoystickPos({ x: 0, y: 0 });
    if (engineRef.current) {
      engineRef.current.joystickAxisX = 0;
      if (engineRef.current.keys) {
        engineRef.current.keys = { left: false, right: false, jump: false, slash: false, laser: false, dash: false };
      }
    }
  };

  // Global Pointer Listeners for Joystick tracking across window
  useEffect(() => {
    const handleGlobalPointerMove = (e: PointerEvent) => {
      if (joystickActiveRef.current) {
        updateJoystickPosition(e.clientX, e.clientY);
      }
    };
    const handleGlobalPointerUp = () => {
      if (joystickActiveRef.current) {
        resetJoystick();
      }
    };

    window.addEventListener("pointermove", handleGlobalPointerMove);
    window.addEventListener("pointerup", handleGlobalPointerUp);
    window.addEventListener("pointercancel", handleGlobalPointerUp);

    return () => {
      window.removeEventListener("pointermove", handleGlobalPointerMove);
      window.removeEventListener("pointerup", handleGlobalPointerUp);
      window.removeEventListener("pointercancel", handleGlobalPointerUp);
    };
  }, []);

  // Audio Context
  const audioCtxRef = useRef<AudioContext | null>(null);

  const getAudioContext = () => {
    if (!audioCtxRef.current) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      audioCtxRef.current = new AudioCtx();
    }
    if (audioCtxRef.current.state === "suspended") {
      audioCtxRef.current.resume();
    }
    return audioCtxRef.current;
  };

  const playSfx = (type: "slash" | "laser" | "hit" | "jump" | "dash" | "gameover" | "highscore" | "boss_spawn" | "deflect") => {
    if (!soundEnabled) return;
    try {
      const ctx = getAudioContext();
      const now = ctx.currentTime;

      if (type === "slash") {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(900, now);
        osc.frequency.exponentialRampToValueAtTime(140, now + 0.12);
        gain.gain.setValueAtTime(0.35, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.12);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.12);
      } else if (type === "laser") {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "square";
        osc.frequency.setValueAtTime(1500, now);
        osc.frequency.exponentialRampToValueAtTime(160, now + 0.28);
        gain.gain.setValueAtTime(0.4, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.28);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.28);
      } else if (type === "dash") {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(400, now);
        osc.frequency.exponentialRampToValueAtTime(800, now + 0.1);
        gain.gain.setValueAtTime(0.3, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.1);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.1);
      } else if (type === "hit") {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(160, now);
        osc.frequency.exponentialRampToValueAtTime(30, now + 0.15);
        gain.gain.setValueAtTime(0.4, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.15);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.15);
      } else if (type === "jump") {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(240, now);
        osc.frequency.exponentialRampToValueAtTime(700, now + 0.15);
        gain.gain.setValueAtTime(0.25, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.15);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.15);
      } else if (type === "deflect") {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "square";
        osc.frequency.setValueAtTime(1200, now);
        osc.frequency.setValueAtTime(1800, now + 0.05);
        gain.gain.setValueAtTime(0.3, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.15);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.15);
      } else if (type === "gameover") {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(350, now);
        osc.frequency.exponentialRampToValueAtTime(50, now + 0.65);
        gain.gain.setValueAtTime(0.45, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.65);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.65);
      } else if (type === "highscore") {
        [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = "square";
          osc.frequency.value = freq;
          gain.gain.setValueAtTime(0.25, now + idx * 0.08);
          gain.gain.exponentialRampToValueAtTime(0.01, now + idx * 0.08 + 0.18);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + idx * 0.08);
          osc.stop(now + idx * 0.08 + 0.18);
        });
      } else if (type === "boss_spawn") {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(100, now);
        osc.frequency.linearRampToValueAtTime(320, now + 0.45);
        gain.gain.setValueAtTime(0.45, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.45);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.45);
      }
    } catch (e) {
      console.warn("Audio error:", e);
    }
  };

  // Fetch Firestore & Local Leaderboard
  const fetchLeaderboard = async () => {
    try {
      const q = query(collection(db, "ninja_high_scores"), orderBy("score", "desc"), limit(20));
      const querySnapshot = await getDocs(q);
      const list: HighScoreEntry[] = [];
      querySnapshot.forEach((d) => {
        const data = d.data();
        list.push({
          id: d.id,
          name: data.name || "Patron Ninja",
          score: data.score || 0,
          kills: data.kills || 0,
          date: data.date || new Date().toLocaleDateString(),
        });
      });

      if (list.length > 0) {
        setLeaderboard(list);
      } else {
        const localSaved = localStorage.getItem("minimuse_leaderboard_data");
        if (localSaved) {
          try {
            setLeaderboard(JSON.parse(localSaved));
          } catch (_) {}
        }
      }
    } catch (e) {
      console.warn("Error fetching leaderboard:", e);
      const localSaved = localStorage.getItem("minimuse_leaderboard_data");
      if (localSaved) {
        try {
          setLeaderboard(JSON.parse(localSaved));
        } catch (_) {}
      }
    }
  };

  useEffect(() => {
    fetchLeaderboard();
  }, []);

  // Save High Score with Custom Player Name Tag
  const saveScoreToLeaderboard = async (scoreToSave: number, customName?: string) => {
    const finalName = (customName || playerNameInput || "PATRON_NINJA").trim().slice(0, 18).toUpperCase();
    localStorage.setItem("minimuse_player_name", finalName);

    if (scoreToSave > highScore) {
      setHighScore(scoreToSave);
      localStorage.setItem("minimuse_ninja_highscore", scoreToSave.toString());
    }

    setIsSubmitting(true);
    playSfx("highscore");

    const entryData = {
      name: finalName,
      score: scoreToSave,
      kills: ninjasKilled,
      date: new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
      timestamp: Date.now(),
    };

    // Save locally
    try {
      const localSaved = localStorage.getItem("minimuse_leaderboard_data");
      let existingList: any[] = localSaved ? JSON.parse(localSaved) : [];
      existingList.push({ id: `local_${Date.now()}`, ...entryData });
      existingList.sort((a, b) => b.score - a.score);
      existingList = existingList.slice(0, 20);
      localStorage.setItem("minimuse_leaderboard_data", JSON.stringify(existingList));
      setLeaderboard(existingList);
    } catch (_) {}

    // Save to Firestore
    try {
      const userDocId = `${finalName.toLowerCase().replace(/[^a-z0-9_]/g, "_")}_${Date.now()}`;
      const scoreRef = doc(db, "ninja_high_scores", userDocId);
      await setDoc(scoreRef, entryData);
      await fetchLeaderboard();
    } catch (e) {
      console.warn("Cloud high score save fallback:", e);
    } finally {
      setIsSubmitting(false);
      setScoreSubmitted(true);
    }
  };

  // Core Engine Ref
  const engineRef = useRef<{
    keys: { left: boolean; right: boolean; jump: boolean; slash: boolean; laser: boolean; dash: boolean };
    joystickAxisX: number;
    player: {
      x: number;
      y: number;
      vx: number;
      vy: number;
      width: number;
      height: number;
      facing: "left" | "right";
      isGrounded: boolean;
      isSlashing: boolean;
      slashTimer: number;
      isLasering: boolean;
      laserTimer: number;
      isDashing: boolean;
      dashTimer: number;
      hp: number;
      maxHp: number;
      invincibleTimer: number;
      animFrame: number;
    };
    enemies: Array<{
      id: number;
      type: "ninja" | "shuriken_ninja" | "red_boss";
      x: number;
      y: number;
      vx: number;
      vy: number;
      width: number;
      height: number;
      facing: "left" | "right";
      hp: number;
      maxHp: number;
      slashCooldown: number;
      animFrame: number;
    }>;
    shurikens: Array<{
      x: number;
      y: number;
      vx: number;
      vy: number;
      rotation: number;
      fromEnemy: boolean;
    }>;
    particles: Array<{
      x: number;
      y: number;
      vx: number;
      vy: number;
      color: string;
      size: number;
      life: number;
      maxLife: number;
    }>;
    floatingTexts: Array<{
      x: number;
      y: number;
      text: string;
      color: string;
      life: number;
    }>;
    petals: Array<{
      x: number;
      y: number;
      speed: number;
      size: number;
      angle: number;
    }>;
    score: number;
    kills: number;
    combo: number;
    comboTimer: number;
    laserEnergy: number;
    spawnTimer: number;
    spawnInterval: number;
    gameTime: number;
    screenShake: number;
  }>({
    keys: { left: false, right: false, jump: false, slash: false, laser: false, dash: false },
    joystickAxisX: 0,
    player: {
      x: 580,
      y: 500,
      vx: 0,
      vy: 0,
      width: 56,
      height: 80,
      facing: "right",
      isGrounded: true,
      isSlashing: false,
      slashTimer: 0,
      isLasering: false,
      laserTimer: 0,
      isDashing: false,
      dashTimer: 0,
      hp: 3,
      maxHp: 3,
      invincibleTimer: 0,
      animFrame: 0,
    },
    enemies: [],
    shurikens: [],
    particles: [],
    floatingTexts: [],
    petals: Array.from({ length: 45 }, () => ({
      x: Math.random() * 1280,
      y: Math.random() * 720,
      speed: 0.9 + Math.random() * 1.6,
      size: 3 + Math.random() * 4,
      angle: Math.random() * Math.PI * 2,
    })),
    score: 0,
    kills: 0,
    combo: 0,
    comboTimer: 0,
    laserEnergy: 100,
    spawnTimer: 0,
    spawnInterval: 85,
    gameTime: 0,
    screenShake: 0,
  });

  // GameOver trigger
  const triggerGameOver = () => {
    if (gameStateRef.current !== "PLAYING") return;
    gameStateRef.current = "GAMEOVER";
    resetJoystick();
    setGameState("GAMEOVER");
    setScoreSubmitted(false);
    playSfx("gameover");
    const e = engineRef.current;
    if (e.score > highScore) {
      setHighScore(e.score);
      localStorage.setItem("minimuse_ninja_highscore", e.score.toString());
    }
  };

  // Start game handler
  const startGame = () => {
    gameStateRef.current = "PLAYING";
    resetJoystick();
    const e = engineRef.current;
    e.keys = { left: false, right: false, jump: false, slash: false, laser: false, dash: false };
    e.joystickAxisX = 0;
    e.score = 0;
    e.kills = 0;
    e.combo = 0;
    e.comboTimer = 0;
    e.laserEnergy = 100;
    e.spawnTimer = 0;
    e.spawnInterval = 85;
    e.gameTime = 0;
    e.screenShake = 0;
    e.enemies = [];
    e.shurikens = [];
    e.particles = [];
    e.floatingTexts = [];
    e.player = {
      x: 580,
      y: 500,
      vx: 0,
      vy: 0,
      width: 56,
      height: 80,
      facing: "right",
      isGrounded: true,
      isSlashing: false,
      slashTimer: 0,
      isLasering: false,
      laserTimer: 0,
      isDashing: false,
      dashTimer: 0,
      hp: 3,
      maxHp: 3,
      invincibleTimer: 0,
      animFrame: 0,
    };

    setCurrentScore(0);
    setNinjasKilled(0);
    setCombo(0);
    setPlayerHp(3);
    setLaserEnergy(100);
    setGameState("PLAYING");
    getAudioContext();
  };

  // Triggers
  const triggerSlash = () => {
    const e = engineRef.current;
    if (gameStateRef.current !== "PLAYING" || e.player.isSlashing) return;
    e.player.isSlashing = true;
    e.player.slashTimer = 16;
    playSfx("slash");

    const dir = e.player.facing === "right" ? 1 : -1;
    for (let i = 0; i < 16; i++) {
      e.particles.push({
        x: e.player.x + (dir === 1 ? e.player.width + 12 : -12) + (Math.random() * 20 - 10),
        y: e.player.y + 12 + Math.random() * 38,
        vx: dir * (6 + Math.random() * 8),
        vy: (Math.random() - 0.5) * 6,
        color: i % 2 === 0 ? "#ff2a85" : "#ffffff",
        size: 3 + Math.random() * 4,
        life: 18,
        maxLife: 18,
      });
    }
  };

  const triggerLaser = () => {
    const e = engineRef.current;
    if (gameStateRef.current !== "PLAYING" || e.laserEnergy < 30 || e.player.isLasering) return;
    e.player.isLasering = true;
    e.player.laserTimer = 26;
    e.laserEnergy = Math.max(0, e.laserEnergy - 35);
    e.screenShake = 14;
    setLaserEnergy(e.laserEnergy);
    playSfx("laser");

    const dir = e.player.facing === "right" ? 1 : -1;
    for (let i = 0; i < 26; i++) {
      e.particles.push({
        x: e.player.x + (dir === 1 ? 36 : 12),
        y: e.player.y + 20,
        vx: dir * (12 + Math.random() * 16),
        vy: (Math.random() - 0.5) * 8,
        color: i % 3 === 0 ? "#ffffff" : i % 2 === 0 ? "#ff2a85" : "#00f0ff",
        size: 4 + Math.random() * 5,
        life: 22,
        maxLife: 22,
      });
    }
  };

  const triggerJump = () => {
    const e = engineRef.current;
    if (gameStateRef.current !== "PLAYING" || !e.player.isGrounded) return;
    e.player.vy = -11.5;
    e.player.isGrounded = false;
    playSfx("jump");

    for (let i = 0; i < 8; i++) {
      e.particles.push({
        x: e.player.x + Math.random() * e.player.width,
        y: e.player.y + e.player.height,
        vx: (Math.random() - 0.5) * 5,
        vy: -Math.random() * 4,
        color: "#00f0ff",
        size: 3,
        life: 16,
        maxLife: 16,
      });
    }
  };

  const triggerDash = () => {
    const e = engineRef.current;
    if (gameStateRef.current !== "PLAYING" || e.player.isDashing) return;
    e.player.isDashing = true;
    e.player.dashTimer = 14;
    e.player.invincibleTimer = 16;
    const dir = e.player.facing === "right" ? 1 : -1;
    e.player.vx = dir * 9.5;
    playSfx("dash");

    for (let i = 0; i < 12; i++) {
      e.particles.push({
        x: e.player.x + Math.random() * e.player.width,
        y: e.player.y + Math.random() * e.player.height,
        vx: -dir * (3 + Math.random() * 5),
        vy: (Math.random() - 0.5) * 4,
        color: "#ff2a85",
        size: 4,
        life: 16,
        maxLife: 16,
      });
    }
  };

  // Keyboard Control Mapping
  useEffect(() => {
    const handleKeyDown = (evt: KeyboardEvent) => {
      if (gameStateRef.current !== "PLAYING") return;
      const keys = engineRef.current.keys;
      if (evt.code === "ArrowLeft" || evt.code === "KeyA") keys.left = true;
      if (evt.code === "ArrowRight" || evt.code === "KeyD") keys.right = true;
      if (evt.code === "ArrowUp" || evt.code === "KeyW") {
        if (!keys.jump) triggerJump();
        keys.jump = true;
      }
      if (evt.code === "Space" || evt.code === "KeyJ") {
        if (!keys.slash) triggerSlash();
        keys.slash = true;
      }
      if (evt.code === "KeyK" || evt.code === "KeyE") {
        if (!keys.laser) triggerLaser();
        keys.laser = true;
      }
      if (evt.code === "ShiftLeft" || evt.code === "KeyL") {
        if (!keys.dash) triggerDash();
        keys.dash = true;
      }
    };

    const handleKeyUp = (evt: KeyboardEvent) => {
      const keys = engineRef.current.keys;
      if (evt.code === "ArrowLeft" || evt.code === "KeyA") keys.left = false;
      if (evt.code === "ArrowRight" || evt.code === "KeyD") keys.right = false;
      if (evt.code === "ArrowUp" || evt.code === "KeyW") keys.jump = false;
      if (evt.code === "Space" || evt.code === "KeyJ") keys.slash = false;
      if (evt.code === "KeyK" || evt.code === "KeyE") keys.laser = false;
      if (evt.code === "ShiftLeft" || evt.code === "KeyL") keys.dash = false;
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, [gameState]);

  // Main 16-Bit Engine Render Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animationFrameId: number;

    const canvasWidth = 1280;
    const canvasHeight = 720;
    const groundY = 580;

    // MULTI-LEVEL ROOFTOP & SCAFFOLD PLATFORMS
    const PLATFORMS = [
      { x: 90, y: 420, width: 290, height: 20, label: "ROOFTOP A" },
      { x: 490, y: 280, width: 300, height: 22, label: "TOWER ALPHA" },
      { x: 890, y: 420, width: 290, height: 20, label: "ROOFTOP B" },
      { x: 320, y: 500, width: 190, height: 18, label: "BRIDGE L" },
      { x: 770, y: 500, width: 190, height: 18, label: "BRIDGE R" },
    ];

    const gameLoop = () => {
      const e = engineRef.current;
      ctx.imageSmoothingEnabled = false;

      ctx.save();
      if (e.screenShake > 0) {
        const dx = (Math.random() - 0.5) * e.screenShake;
        const dy = (Math.random() - 0.5) * e.screenShake;
        ctx.translate(dx, dy);
        e.screenShake *= 0.85;
        if (e.screenShake < 0.5) e.screenShake = 0;
      }

      // ----------------------------------------------------
      // 1. UPDATE GAME LOGIC (IF PLAYING)
      // ----------------------------------------------------
      if (gameStateRef.current === "PLAYING") {
        e.gameTime++;

        // Laser energy recharge
        if (e.gameTime % 4 === 0 && e.laserEnergy < 100) {
          e.laserEnergy = Math.min(100, e.laserEnergy + 0.75);
          setLaserEnergy(Math.floor(e.laserEnergy));
        }

        // Combo timer
        if (e.comboTimer > 0) {
          e.comboTimer--;
          if (e.comboTimer === 0) {
            e.combo = 0;
            setCombo(0);
          }
        }

        // Invincible & Dash timers
        if (e.player.invincibleTimer > 0) e.player.invincibleTimer--;
        if (e.player.dashTimer > 0) {
          e.player.dashTimer--;
          if (e.player.dashTimer === 0) e.player.isDashing = false;
        }

        if (e.gameTime % 5 === 0) {
          e.player.animFrame = (e.player.animFrame + 1) % 4;
        }

        // Smooth Character Movement Physics
        let moveInput = 0;
        if (e.keys.left) moveInput -= 1;
        if (e.keys.right) moveInput += 1;

        if (Math.abs(e.joystickAxisX) > 0.05) {
          moveInput = e.joystickAxisX;
        }

        moveInput = Math.max(-1, Math.min(1, moveInput));

        const isGrounded = e.player.isGrounded;
        const maxWalkSpeed = 3.8;
        const accel = isGrounded ? 0.38 : 0.28;
        const friction = isGrounded ? 0.82 : 0.90;

        if (e.player.isDashing) {
          // Explicit dash decay
          e.player.vx *= 0.93;
        } else if (Math.abs(moveInput) > 0.05) {
          // Smooth acceleration
          e.player.vx += moveInput * accel;

          if (moveInput > 0.05) e.player.facing = "right";
          if (moveInput < -0.05) e.player.facing = "left";

          // Cap speed smoothly
          const targetCap = maxWalkSpeed * Math.abs(moveInput);
          if (Math.abs(e.player.vx) > targetCap) {
            e.player.vx = Math.sign(e.player.vx) * targetCap;
          }
        } else {
          // Smooth deceleration to stop cleanly
          e.player.vx *= friction;
          if (Math.abs(e.player.vx) < 0.05) {
            e.player.vx = 0;
          }
        }

        e.player.x += e.player.vx;

        // Cyber Boot Energy Sparks & Footwork Trails
        if (Math.abs(e.player.vx) > 2.5 && e.player.isGrounded) {
          if (e.gameTime % 2 === 0) {
            e.particles.push({
              x: e.player.x + (e.player.facing === "right" ? 10 : e.player.width - 10),
              y: e.player.y + e.player.height - 2,
              vx: -e.player.vx * 0.25 + (Math.random() - 0.5) * 1.5,
              vy: -Math.random() * 2.5,
              color: Math.random() > 0.4 ? "#00f0ff" : "#ff2a85",
              size: e.player.isDashing ? 4 : 2.5,
              life: 12,
              maxLife: 12,
            });
          }
        }

        if (e.player.isDashing) {
          // Phantom Ghost Trail
          if (e.gameTime % 2 === 0) {
            e.particles.push({
              x: e.player.x + Math.random() * e.player.width,
              y: e.player.y + Math.random() * e.player.height,
              vx: -e.player.vx * 0.2,
              vy: (Math.random() - 0.5) * 2,
              color: "#ff2a85",
              size: 4 + Math.random() * 3,
              life: 10,
              maxLife: 10,
            });
          }
        }

        // Stage bounds clamping
        if (e.player.x < 15) {
          e.player.x = 15;
          e.player.vx = 0;
        }
        if (e.player.x > canvasWidth - e.player.width - 15) {
          e.player.x = canvasWidth - e.player.width - 15;
          e.player.vx = 0;
        }

        // Gravity & Vertical Movement
        e.player.vy += 0.50;
        if (e.player.vy > 10.5) e.player.vy = 10.5;
        e.player.y += e.player.vy;

        // PLATFORM COLLISION DETECTION FOR PLAYER
        let landedOnPlatform = false;
        if (e.player.vy >= 0) { // falling down
          for (const plat of PLATFORMS) {
            const playerFeet = e.player.y + e.player.height;
            const prevFeet = playerFeet - e.player.vy;
            if (
              e.player.x + e.player.width > plat.x + 8 &&
              e.player.x < plat.x + plat.width - 8 &&
              prevFeet <= plat.y + 6 &&
              playerFeet >= plat.y - 2
            ) {
              e.player.y = plat.y - e.player.height;
              e.player.vy = 0;
              e.player.isGrounded = true;
              landedOnPlatform = true;
              break;
            }
          }
        }

        if (!landedOnPlatform) {
          if (e.player.y + e.player.height >= groundY) {
            e.player.y = groundY - e.player.height;
            e.player.vy = 0;
            e.player.isGrounded = true;
          } else {
            e.player.isGrounded = false;
          }
        }

        if (e.player.slashTimer > 0) {
          e.player.slashTimer--;
          if (e.player.slashTimer === 0) e.player.isSlashing = false;
        }

        if (e.player.laserTimer > 0) {
          e.player.laserTimer--;
          if (e.player.laserTimer === 0) e.player.isLasering = false;
        }

        // ----------------------------------------------------
        // ENEMY SPAWNING & ESCALATION
        // ----------------------------------------------------
        e.spawnTimer++;
        const currentInterval = Math.max(28, e.spawnInterval - Math.floor(e.kills / 4) * 6);
        if (e.spawnTimer >= currentInterval) {
          e.spawnTimer = 0;

          const side = Math.random() > 0.5 ? "left" : "right";
          const spawnX = side === "left" ? -60 : canvasWidth + 60;

          let enemyType: "ninja" | "shuriken_ninja" | "red_boss" = "ninja";
          const rand = Math.random();
          if (e.kills >= 10 && rand > 0.7) {
            enemyType = "red_boss";
            playSfx("boss_spawn");
            e.screenShake = 8;
          } else if (e.kills >= 3 && rand > 0.4) {
            enemyType = "shuriken_ninja";
          }

          const baseSpeed = 2.0 + Math.random() * 1.6 + Math.min(3.0, e.kills * 0.06);

          e.enemies.push({
            id: Date.now() + Math.random(),
            type: enemyType,
            x: spawnX,
            y: groundY - (enemyType === "red_boss" ? 84 : 58),
            vx: side === "left" ? baseSpeed : -baseSpeed,
            vy: 0,
            width: enemyType === "red_boss" ? 64 : 44,
            height: enemyType === "red_boss" ? 84 : 58,
            facing: side === "left" ? "right" : "left",
            hp: enemyType === "red_boss" ? 6 : 1,
            maxHp: enemyType === "red_boss" ? 6 : 1,
            slashCooldown: 0,
            animFrame: 0,
          });
        }

        // ----------------------------------------------------
        // UPDATE ENEMIES & COLLISION
        // ----------------------------------------------------
        for (let i = e.enemies.length - 1; i >= 0; i--) {
          const enemy = e.enemies[i];

          if (enemy.x < e.player.x - 36) {
            enemy.vx = Math.abs(enemy.vx);
            enemy.facing = "right";
          } else if (enemy.x > e.player.x + 36) {
            enemy.vx = -Math.abs(enemy.vx);
            enemy.facing = "left";
          }

          enemy.x += enemy.vx;

          // Enemy Gravity & Platform Physics
          enemy.vy += 0.6;
          enemy.y += enemy.vy;

          let enemyOnPlatform = false;
          if (enemy.vy >= 0) {
            for (const plat of PLATFORMS) {
              const enemyFeet = enemy.y + enemy.height;
              const prevFeet = enemyFeet - enemy.vy;
              if (
                enemy.x + enemy.width > plat.x + 4 &&
                enemy.x < plat.x + plat.width - 4 &&
                prevFeet <= plat.y + 6 &&
                enemyFeet >= plat.y - 2
              ) {
                enemy.y = plat.y - enemy.height;
                enemy.vy = 0;
                enemyOnPlatform = true;
                break;
              }
            }
          }

          const defaultGroundY = groundY - enemy.height;
          if (!enemyOnPlatform && enemy.y >= defaultGroundY) {
            enemy.y = defaultGroundY;
            enemy.vy = 0;
          }

          // Enemy Jump AI to reach player on platforms
          if (
            (enemy.y > e.player.y + 35 && Math.abs(enemy.x - e.player.x) < 220 && Math.random() < 0.025) ||
            (Math.random() < 0.008)
          ) {
            enemy.vy = -11.5;
          }

          if (e.gameTime % 7 === 0) {
            enemy.animFrame = (enemy.animFrame + 1) % 4;
          }

          if (enemy.type === "shuriken_ninja") {
            enemy.slashCooldown++;
            if (enemy.slashCooldown >= 100) {
              enemy.slashCooldown = 0;
              const shurikenSpeed = enemy.facing === "right" ? 6.5 : -6.5;
              e.shurikens.push({
                x: enemy.x + (enemy.facing === "right" ? enemy.width : 0),
                y: enemy.y + 20,
                vx: shurikenSpeed,
                vy: -0.5,
                rotation: 0,
                fromEnemy: true,
              });
            }
          }

          // 1. KATANA SLASH HITBOX
          if (e.player.isSlashing && e.player.slashTimer > 5) {
            const slashRange = 95;
            const slashX = e.player.facing === "right" ? e.player.x + 12 : e.player.x - slashRange + 32;
            const isHit =
              slashX < enemy.x + enemy.width &&
              slashX + slashRange > enemy.x &&
              e.player.y < enemy.y + enemy.height &&
              e.player.y + e.player.height > enemy.y;

            if (isHit) {
              enemy.hp--;
              playSfx("hit");

              for (let p = 0; p < 14; p++) {
                e.particles.push({
                  x: enemy.x + enemy.width / 2,
                  y: enemy.y + enemy.height / 2,
                  vx: (Math.random() - 0.5) * 12,
                  vy: (Math.random() - 0.5) * 12,
                  color: p % 2 === 0 ? "#ff2a85" : "#ffffff",
                  size: 4 + Math.random() * 4,
                  life: 20,
                  maxLife: 20,
                });
              }

              if (enemy.hp <= 0) {
                e.enemies.splice(i, 1);
                e.kills++;
                e.combo++;
                e.comboTimer = 190;
                const points = enemy.type === "red_boss" ? 600 : enemy.type === "shuriken_ninja" ? 250 : 120;
                const finalBonus = Math.round(points * (1 + (e.combo - 1) * 0.25));
                e.score += finalBonus;

                if (enemy.type === "red_boss") e.screenShake = 18;

                e.floatingTexts.push({
                  x: enemy.x,
                  y: enemy.y - 12,
                  text: `+${finalBonus}`,
                  color: enemy.type === "red_boss" ? "#ff0055" : "#00f0ff",
                  life: 35,
                });

                setNinjasKilled(e.kills);
                setCurrentScore(e.score);
                setCombo(e.combo);
                if (e.combo > 1) {
                  setComboText(`${e.combo}x NINJA CARNAGE!`);
                }
                continue;
              }
            }
          }

          // 2. LASER EYE BEAM HITBOX
          if (e.player.isLasering) {
            const beamHeight = 42;
            const beamY = e.player.y + 14;
            const isLaserHit =
              e.player.facing === "right"
                ? enemy.x + enemy.width > e.player.x + 24
                : enemy.x < e.player.x + 24 &&
                  beamY < enemy.y + enemy.height &&
                  beamY + beamHeight > enemy.y;

            if (isLaserHit) {
              enemy.hp -= 2;
              playSfx("hit");

              for (let p = 0; p < 16; p++) {
                e.particles.push({
                  x: enemy.x + Math.random() * enemy.width,
                  y: enemy.y + Math.random() * enemy.height,
                  vx: (Math.random() - 0.5) * 16,
                  vy: (Math.random() - 0.5) * 16,
                  color: p % 2 === 0 ? "#00f0ff" : "#ff2a85",
                  size: 4 + Math.random() * 6,
                  life: 22,
                  maxLife: 22,
                });
              }

              if (enemy.hp <= 0) {
                e.enemies.splice(i, 1);
                e.kills++;
                e.combo++;
                e.comboTimer = 190;
                const points = enemy.type === "red_boss" ? 750 : 300;
                const finalBonus = Math.round(points * (1 + e.combo * 0.3));
                e.score += finalBonus;

                if (enemy.type === "red_boss") e.screenShake = 20;

                e.floatingTexts.push({
                  x: enemy.x,
                  y: enemy.y - 12,
                  text: `LASER OBLITERATION +${finalBonus}`,
                  color: "#ff2a85",
                  life: 40,
                });

                setNinjasKilled(e.kills);
                setCurrentScore(e.score);
                setCombo(e.combo);
                if (e.combo > 1) {
                  setComboText(`${e.combo}x ULTRA LASER COMBO!`);
                }
                continue;
              }
            }
          }

          // 3. ENEMY BODY COLLISION
          const isPlayerHit =
            e.player.x < enemy.x + enemy.width - 12 &&
            e.player.x + e.player.width > enemy.x + 12 &&
            e.player.y < enemy.y + enemy.height &&
            e.player.y + e.player.height > enemy.y;

          if (isPlayerHit && e.player.invincibleTimer === 0) {
            e.player.hp--;
            e.player.invincibleTimer = 48;
            e.player.vx = enemy.facing === "right" ? 10 : -10;
            e.player.vy = -6;
            e.screenShake = 12;
            setPlayerHp(e.player.hp);
            playSfx("hit");

            if (e.player.hp <= 0) {
              triggerGameOver();
            }
          }
        }

        // ----------------------------------------------------
        // UPDATE SHURIKENS
        // ----------------------------------------------------
        for (let i = e.shurikens.length - 1; i >= 0; i--) {
          const s = e.shurikens[i];
          s.x += s.vx;
          s.rotation += 0.4;

          if (s.x < -60 || s.x > canvasWidth + 60) {
            e.shurikens.splice(i, 1);
            continue;
          }

          // Deflection Check
          if (e.player.isSlashing && e.player.slashTimer > 4) {
            const slashRange = 85;
            const slashX = e.player.facing === "right" ? e.player.x + 12 : e.player.x - slashRange + 32;
            if (
              s.x > slashX &&
              s.x < slashX + slashRange &&
              s.y > e.player.y &&
              s.y < e.player.y + e.player.height
            ) {
              s.vx = -s.vx * 1.7;
              s.fromEnemy = false;
              playSfx("deflect");

              e.floatingTexts.push({
                x: s.x,
                y: s.y - 15,
                text: "DEFLECTED!",
                color: "#facc15",
                life: 30,
              });
              continue;
            }
          }

          // Hit player check
          if (
            s.fromEnemy &&
            e.player.invincibleTimer === 0 &&
            s.x > e.player.x &&
            s.x < e.player.x + e.player.width &&
            s.y > e.player.y &&
            s.y < e.player.y + e.player.height
          ) {
            e.player.hp--;
            e.player.invincibleTimer = 48;
            e.screenShake = 10;
            setPlayerHp(e.player.hp);
            e.shurikens.splice(i, 1);
            playSfx("hit");

            if (e.player.hp <= 0) {
              triggerGameOver();
            }
          }
        }
      }

      // Update Floating Texts
      for (let i = e.floatingTexts.length - 1; i >= 0; i--) {
        const ft = e.floatingTexts[i];
        ft.y -= 0.9;
        ft.life--;
        if (ft.life <= 0) e.floatingTexts.splice(i, 1);
      }

      // Update Particles
      for (let i = e.particles.length - 1; i >= 0; i--) {
        const p = e.particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.life--;
        if (p.life <= 0) e.particles.splice(i, 1);
      }

      // Update Petals
      e.petals.forEach((p) => {
        p.x += Math.cos(p.angle) * 0.6 + p.speed;
        p.y += p.speed * 0.75;
        p.angle += 0.02;

        if (p.x > canvasWidth + 20) p.x = -20;
        if (p.y > canvasHeight + 20) p.y = -20;
      });

      // ----------------------------------------------------
      // 2. HIGH-DETAIL 16-BIT PIXEL RENDERING
      // ----------------------------------------------------
      // Midnight Cyber Sky
      const bgGrad = ctx.createLinearGradient(0, 0, 0, canvasHeight);
      bgGrad.addColorStop(0, "#05010c");
      bgGrad.addColorStop(0.5, "#150628");
      bgGrad.addColorStop(1, "#2d0838");
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, canvasWidth, canvasHeight);

      // Pixel Neon Moon
      ctx.fillStyle = "#ff2a85";
      ctx.shadowColor = "#ff2a85";
      ctx.shadowBlur = 35;
      ctx.beginPath();
      ctx.arc(800, 110, 60, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      ctx.fillStyle = "#c81561";
      ctx.beginPath();
      ctx.arc(780, 95, 18, 0, Math.PI * 2);
      ctx.arc(825, 135, 14, 0, Math.PI * 2);
      ctx.fill();

      // Parallax Tokyo Rooftops
      ctx.fillStyle = "#0c0418";
      ctx.fillRect(30, 240, 100, 200);
      ctx.fillRect(140, 180, 150, 260);
      ctx.fillRect(320, 260, 110, 180);
      ctx.fillRect(520, 190, 160, 250);
      ctx.fillRect(740, 230, 130, 210);

      ctx.fillStyle = "#18082d";
      ctx.fillRect(80, 280, 120, 160);
      ctx.fillRect(240, 220, 140, 220);
      ctx.fillRect(450, 300, 130, 140);
      ctx.fillRect(640, 250, 150, 190);

      // Neon Windows
      ctx.fillStyle = "#00f0ff";
      ctx.shadowColor = "#00f0ff";
      ctx.shadowBlur = 10;
      for (let r = 0; r < 7; r++) {
        ctx.fillRect(260 + (r % 2) * 60, 240 + r * 26, 14, 18);
        ctx.fillRect(660 + (r % 2) * 70, 270 + r * 26, 16, 20);
      }
      ctx.shadowBlur = 0;

      // Petals
      e.petals.forEach((p) => {
        ctx.fillStyle = "#ff69b4";
        ctx.fillRect(p.x, p.y, p.size, p.size * 0.7);
      });

      // Rooftop Stage Platform
      ctx.fillStyle = "#12081f";
      ctx.fillRect(0, groundY, canvasWidth, canvasHeight - groundY);

      // Neon Top Border Line
      ctx.strokeStyle = "#ff2a85";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, groundY);
      ctx.lineTo(canvasWidth, groundY);
      ctx.stroke();

      // Perspective Grid Lines
      ctx.strokeStyle = "rgba(0, 240, 255, 0.3)";
      ctx.lineWidth = 1.5;
      for (let x = 0; x <= canvasWidth; x += 48) {
        ctx.beginPath();
        ctx.moveTo(x, groundY);
        ctx.lineTo(x - 90 + (x / canvasWidth) * 180, canvasHeight);
        ctx.stroke();
      }

      // ----------------------------------------------------
      // ELEVATED NEON PLATFORMS
      // ----------------------------------------------------
      PLATFORMS.forEach((plat) => {
        // Platform Body / Metal Scaffold Base
        ctx.fillStyle = "#1e0b36";
        ctx.fillRect(plat.x, plat.y, plat.width, plat.height);

        // Under-Scaffold Support Beams
        ctx.strokeStyle = "#4c1d95";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(plat.x + 10, plat.y + plat.height);
        ctx.lineTo(plat.x + 25, plat.y + plat.height + 18);
        ctx.moveTo(plat.x + plat.width - 10, plat.y + plat.height);
        ctx.lineTo(plat.x + plat.width - 25, plat.y + plat.height + 18);
        ctx.stroke();

        // Neon Top Edge Glow
        ctx.strokeStyle = "#00f0ff";
        ctx.shadowColor = "#00f0ff";
        ctx.shadowBlur = 12;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(plat.x, plat.y);
        ctx.lineTo(plat.x + plat.width, plat.y);
        ctx.stroke();
        ctx.shadowBlur = 0;

        // Platform End Neon Caps
        ctx.fillStyle = "#ff2a85";
        ctx.fillRect(plat.x, plat.y - 2, 4, plat.height + 4);
        ctx.fillRect(plat.x + plat.width - 4, plat.y - 2, 4, plat.height + 4);
      });

      // PARTICLES
      e.particles.forEach((p) => {
        ctx.fillStyle = p.color;
        ctx.globalAlpha = p.life / p.maxLife;
        ctx.fillRect(p.x, p.y, p.size, p.size);
      });
      ctx.globalAlpha = 1.0;

      // SHURIKENS
      e.shurikens.forEach((s) => {
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(s.rotation);

        ctx.fillStyle = s.fromEnemy ? "#facc15" : "#00f0ff";
        ctx.shadowColor = ctx.fillStyle;
        ctx.shadowBlur = 10;
        ctx.fillRect(-8, -2, 16, 4);
        ctx.fillRect(-2, -8, 4, 16);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(-2, -2, 4, 4);
        ctx.restore();
      });

      // ENEMIES
      e.enemies.forEach((enemy) => {
        ctx.save();
        ctx.translate(enemy.x, enemy.y);

        if (enemy.facing === "left") {
          ctx.translate(enemy.width, 0);
          ctx.scale(-1, 1);
        }

        const isBoss = enemy.type === "red_boss";
        const isShuriken = enemy.type === "shuriken_ninja";

        if (isBoss) {
          // 16-BIT RED DEMON ONI BOSS
          ctx.fillStyle = "rgba(255, 0, 85, 0.25)";
          ctx.fillRect(-6, -6, enemy.width + 12, enemy.height + 12);

          // Body Armor
          ctx.fillStyle = "#7f1d1d";
          ctx.fillRect(12, 24, 40, 40);

          // Skull / Gold Shoulder Armor
          ctx.fillStyle = "#facc15";
          ctx.fillRect(4, 22, 12, 16);
          ctx.fillRect(48, 22, 12, 16);

          // Demon Mask & Face
          ctx.fillStyle = "#991b1b";
          ctx.fillRect(14, 6, 36, 24);

          // Gold Horns
          ctx.fillStyle = "#facc15";
          ctx.fillRect(12, -6, 8, 14);
          ctx.fillRect(44, -6, 8, 14);

          // Glowing Eyes
          ctx.fillStyle = "#ffffff";
          ctx.shadowColor = "#facc15";
          ctx.shadowBlur = 10;
          ctx.fillRect(36, 12, 8, 5);
          ctx.fillRect(24, 12, 8, 5);
          ctx.shadowBlur = 0;

          // Giant Sword
          ctx.fillStyle = "#e4e4e7";
          ctx.fillRect(44, 26, 28, 8);
          ctx.fillStyle = "#ca8a04";
          ctx.fillRect(40, 22, 6, 16);

          // Legs & Boots
          ctx.fillStyle = "#450a0a";
          ctx.fillRect(16, 64, 12, 20);
          ctx.fillRect(36, 64, 12, 20);

          // Overhead Boss Health Bar
          ctx.fillStyle = "#18181b";
          ctx.fillRect(0, -16, enemy.width, 7);
          ctx.fillStyle = "#ef4444";
          ctx.fillRect(0, -16, (enemy.width * enemy.hp) / enemy.maxHp, 7);
          ctx.strokeStyle = "#facc15";
          ctx.lineWidth = 1;
          ctx.strokeRect(0, -16, enemy.width, 7);
        } else {
          // SHADOW & SHURIKEN NINJAS
          const suitColor = isShuriken ? "#713f12" : "#3b0764";
          const trimColor = isShuriken ? "#facc15" : "#c084fc";

          const legOffset = enemy.animFrame % 2 === 0 ? 4 : -4;
          ctx.fillStyle = "#18181b";
          ctx.fillRect(10, 38, 9, 20 + legOffset);
          ctx.fillRect(26, 38, 9, 20 - legOffset);

          ctx.fillStyle = trimColor;
          ctx.fillRect(8, 54 + legOffset, 11, 4);
          ctx.fillRect(24, 54 - legOffset, 11, 4);

          ctx.fillStyle = suitColor;
          ctx.fillRect(10, 18, 26, 22);

          ctx.fillStyle = trimColor;
          ctx.fillRect(10, 32, 26, 4);

          ctx.fillStyle = "#09090b";
          ctx.fillRect(10, 4, 26, 16);

          ctx.fillStyle = trimColor;
          ctx.fillRect(4, 6, 8, 5);

          ctx.fillStyle = isShuriken ? "#facc15" : "#ef4444";
          ctx.shadowColor = ctx.fillStyle;
          ctx.shadowBlur = 8;
          ctx.fillRect(24, 8, 6, 4);
          ctx.fillRect(16, 8, 6, 4);
          ctx.shadowBlur = 0;

          ctx.fillStyle = "#e4e4e7";
          ctx.fillRect(26, 22, 20, 4);
          ctx.fillStyle = trimColor;
          ctx.fillRect(24, 20, 4, 8);
        }

        ctx.restore();
      });

      // ----------------------------------------------------
      // MINIMUSE (HIGH-RESOLUTION VECTOR HERO NINJA)
      // ----------------------------------------------------
      const p = e.player;
      ctx.save();

      if (p.invincibleTimer > 0 && Math.floor(p.invincibleTimer / 4) % 2 === 0) {
        ctx.globalAlpha = 0.45;
      }

      ctx.translate(p.x, p.y);

      if (p.facing === "left") {
        ctx.translate(p.width, 0);
        ctx.scale(-1, 1);
      }

      // 1. DUAL FLUID CYBER SCARF (Waving behind neck with multi-harmonic wave physics)
      const scarfWave1 = Math.sin(e.gameTime * 0.2) * 8;
      const scarfWave2 = Math.cos(e.gameTime * 0.25) * 10;
      
      // Cyan Scarf Layer
      ctx.beginPath();
      ctx.moveTo(12, 24);
      ctx.quadraticCurveTo(-10, 20 + scarfWave2, -28 - Math.abs(p.vx) * 2, 28 + scarfWave1);
      ctx.lineTo(-28 - Math.abs(p.vx) * 2, 34 + scarfWave1);
      ctx.quadraticCurveTo(-10, 26 + scarfWave2, 12, 30);
      ctx.closePath();
      ctx.fillStyle = "#00f0ff";
      ctx.shadowColor = "#00f0ff";
      ctx.shadowBlur = 8;
      ctx.fill();

      // Magenta Primary Scarf Layer
      ctx.beginPath();
      ctx.moveTo(14, 20);
      ctx.quadraticCurveTo(-12, 16 + scarfWave1, -34 - Math.abs(p.vx) * 2.5, 22 + scarfWave2);
      ctx.lineTo(-34 - Math.abs(p.vx) * 2.5, 30 + scarfWave2);
      ctx.quadraticCurveTo(-12, 22 + scarfWave1, 14, 26);
      ctx.closePath();
      ctx.fillStyle = "#ff2a85";
      ctx.shadowColor = "#ff2a85";
      ctx.shadowBlur = 12;
      ctx.fill();
      ctx.shadowBlur = 0;

      // 2. BACK KATANA SHEATH
      ctx.save();
      ctx.translate(18, 38);
      ctx.rotate(-Math.PI * 0.18);
      ctx.fillStyle = "#181820";
      ctx.fillRect(-4, -20, 8, 44);
      ctx.fillStyle = "#facc15"; // Gold Fittings
      ctx.fillRect(-5, -20, 10, 4);
      ctx.fillRect(-5, 20, 10, 4);
      ctx.restore();

      // 3. CYBER NINJA SUIT BODY & TORSO
      // Main Body Gradient
      const bodyGrad = ctx.createLinearGradient(12, 22, 44, 58);
      bodyGrad.addColorStop(0, "#1e1e2d");
      bodyGrad.addColorStop(0.5, "#0f0f18");
      bodyGrad.addColorStop(1, "#08080f");

      ctx.beginPath();
      ctx.moveTo(18, 22); // Left shoulder
      ctx.lineTo(38, 22); // Right shoulder
      ctx.lineTo(42, 44); // Right hip
      ctx.lineTo(14, 44); // Left hip
      ctx.closePath();
      ctx.fillStyle = bodyGrad;
      ctx.fill();
      ctx.strokeStyle = "#27273a";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Cyber Cyan Seam Lines
      ctx.beginPath();
      ctx.moveTo(22, 22);
      ctx.lineTo(24, 44);
      ctx.moveTo(34, 22);
      ctx.lineTo(32, 44);
      ctx.strokeStyle = "#00f0ff";
      ctx.shadowColor = "#00f0ff";
      ctx.shadowBlur = 8;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Gold & Magenta Samurai Shoulder Pauldrons
      ctx.fillStyle = "#facc15";
      ctx.beginPath();
      ctx.ellipse(12, 22, 7, 5, -Math.PI * 0.15, 0, Math.PI * 2);
      ctx.ellipse(44, 22, 7, 5, Math.PI * 0.15, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#ff2a85";
      ctx.beginPath();
      ctx.ellipse(12, 20, 7, 2, -Math.PI * 0.15, 0, Math.PI * 2);
      ctx.ellipse(44, 20, 7, 2, Math.PI * 0.15, 0, Math.PI * 2);
      ctx.fill();

      // Hot Pink Obi Sash & Gold Crest
      ctx.fillStyle = "#ff2a85";
      ctx.fillRect(13, 42, 30, 8);
      ctx.fillStyle = "#facc15";
      ctx.beginPath();
      ctx.arc(28, 46, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#00f0ff";
      ctx.beginPath();
      ctx.arc(28, 46, 2, 0, Math.PI * 2);
      ctx.fill();

      // 4. CYBER NINJA HOOD & MASK
      ctx.beginPath();
      ctx.arc(28, 16, 16, 0, Math.PI * 2);
      ctx.fillStyle = "#0d0d14";
      ctx.fill();

      // Metallic Lower Mask
      ctx.beginPath();
      ctx.arc(28, 18, 12, 0, Math.PI, false);
      ctx.fillStyle = "#1a1a26";
      ctx.fill();
      ctx.strokeStyle = "#facc15";
      ctx.lineWidth = 1;
      ctx.stroke();

      // 5. SIGNATURE PINK SPACE BUNS (HIGH-DENSITY RADIAL GRADIENT SPHERES)
      const isMoving = Math.abs(p.vx) > 0.5;
      const bounceY = isMoving ? Math.sin(e.gameTime * 0.3) * 2 : 0;

      // Left Bun Radial Gradient
      const bunGradL = ctx.createRadialGradient(8, 8 + bounceY, 2, 10, 10 + bounceY, 12);
      bunGradL.addColorStop(0, "#ff99cc");
      bunGradL.addColorStop(0.4, "#ff2a85");
      bunGradL.addColorStop(1, "#800033");

      ctx.shadowColor = "#ff2a85";
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(10, 10 + bounceY, 11, 0, Math.PI * 2);
      ctx.fillStyle = bunGradL;
      ctx.fill();

      // Right Bun Radial Gradient
      const bunGradR = ctx.createRadialGradient(44, 8 + bounceY, 2, 46, 10 + bounceY, 12);
      bunGradR.addColorStop(0, "#ff99cc");
      bunGradR.addColorStop(0.4, "#ff2a85");
      bunGradR.addColorStop(1, "#800033");

      ctx.beginPath();
      ctx.arc(46, 10 + bounceY, 11, 0, Math.PI * 2);
      ctx.fillStyle = bunGradR;
      ctx.fill();
      ctx.shadowBlur = 0;

      // Specular Glint Highlights on Buns
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(7, 7 + bounceY, 3, 0, Math.PI * 2);
      ctx.arc(43, 7 + bounceY, 3, 0, Math.PI * 2);
      ctx.fill();

      // Hairpins & Fluttering Ribbons
      ctx.fillStyle = "#facc15";
      ctx.fillRect(17, 12 + bounceY, 4, 6);
      ctx.fillRect(35, 12 + bounceY, 4, 6);

      // White Silk Hair Ribbons
      const ribbonSway = Math.sin(e.gameTime * 0.22) * 5 - p.vx * 0.6;
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(8, 18 + bounceY);
      ctx.quadraticCurveTo(2 + ribbonSway, 30, -6 + ribbonSway * 1.2, 42);
      ctx.moveTo(48, 18 + bounceY);
      ctx.quadraticCurveTo(54 + ribbonSway, 30, 62 + ribbonSway * 1.2, 42);
      ctx.stroke();

      // 6. CYBER VISOR & SCANNING EYE GLINT
      ctx.beginPath();
      ctx.roundRect(20, 12, 16, 6, 3);
      ctx.fillStyle = "#ff2a85";
      ctx.shadowColor = "#ff2a85";
      ctx.shadowBlur = 12;
      ctx.fill();

      // Animated Glint
      const scanX = 21 + Math.floor((e.gameTime * 2.5) % 13);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(scanX, 13, 3, 4);
      ctx.shadowBlur = 0;

      // 7. LEGS & CYBER BOOTS (SMOOTH ANIME LEGS)
      const animLeg = Math.floor(e.gameTime / 5) % 4;
      const legOffset = isMoving ? (animLeg % 2 === 0 ? 5 : -5) : 0;

      // Left Leg & Shin
      ctx.fillStyle = "#12121c";
      ctx.fillRect(16, 48, 10, 22 + legOffset);
      ctx.fillStyle = "#00f0ff";
      ctx.fillRect(17, 50, 8, 3); // Knee Light

      // Right Leg & Shin
      ctx.fillStyle = "#0e0e18";
      ctx.fillRect(30, 48, 10, 22 - legOffset);
      ctx.fillStyle = "#00f0ff";
      ctx.fillRect(31, 50, 8, 3); // Knee Light

      // Cyber Boots
      ctx.fillStyle = "#1e1e2d";
      ctx.beginPath();
      ctx.roundRect(14, 70 + legOffset, 14, 8, 2);
      ctx.roundRect(28, 70 - legOffset, 14, 8, 2);
      ctx.fill();

      // Neon Cyan Energy Soles
      ctx.fillStyle = "#00f0ff";
      ctx.shadowColor = "#00f0ff";
      ctx.shadowBlur = 10;
      ctx.fillRect(12, 76 + legOffset, 16, 3);
      ctx.fillRect(26, 76 - legOffset, 16, 3);
      ctx.shadowBlur = 0;

      // 8. KATANA SLASH ATTACK
      if (p.isSlashing) {
        ctx.strokeStyle = "#ff2a85";
        ctx.shadowColor = "#ff2a85";
        ctx.shadowBlur = 35;
        ctx.lineWidth = 14;

        ctx.beginPath();
        ctx.arc(32, 32, 70, -Math.PI * 0.5, Math.PI * 0.5, false);
        ctx.stroke();

        ctx.strokeStyle = "#00f0ff";
        ctx.lineWidth = 6;
        ctx.stroke();

        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 3;
        ctx.stroke();

        ctx.shadowBlur = 0;
      } else {
        // Holstered Katana Handle on Belt
        ctx.fillStyle = "#ff2a85";
        ctx.fillRect(2, 38, 10, 4);
        ctx.fillStyle = "#facc15";
        ctx.fillRect(12, 36, 3, 8);
      }

      // 9. PINK LASER EYE BEAM
      if (p.isLasering) {
        ctx.fillStyle = "#ff2a85";
        ctx.shadowColor = "#ff2a85";
        ctx.shadowBlur = 40;

        const laserWidth = canvasWidth;
        ctx.fillRect(34, 9, laserWidth, 14);

        ctx.fillStyle = "#ffffff";
        ctx.fillRect(34, 12, laserWidth, 8);

        // Laser Energy Ring Pulses
        for (let ring = 0; ring < 7; ring++) {
          const rx = 80 + ring * 160 + ((e.gameTime * 14) % 160);
          ctx.strokeStyle = "#00f0ff";
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(rx, 16, 10, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.shadowBlur = 0;
      }

      ctx.restore();

      // FLOATING TEXTS
      e.floatingTexts.forEach((ft) => {
        ctx.save();
        ctx.font = "bold 16px monospace";
        ctx.fillStyle = ft.color;
        ctx.shadowColor = ft.color;
        ctx.shadowBlur = 12;
        ctx.fillText(ft.text, ft.x, ft.y);
        ctx.restore();
      });

      // COMBO OVERLAY
      if (e.comboTimer > 110 && comboText) {
        ctx.save();
        ctx.font = "bold 28px monospace";
        ctx.fillStyle = "#00f0ff";
        ctx.shadowColor = "#00f0ff";
        ctx.shadowBlur = 25;
        ctx.textAlign = "center";
        ctx.fillText(comboText, canvasWidth / 2, 95);
        ctx.restore();
      }

      ctx.restore();

      animationFrameId = requestAnimationFrame(gameLoop);
    };

    animationFrameId = requestAnimationFrame(gameLoop);
    return () => cancelAnimationFrame(animationFrameId);
  }, [gameState, comboText]);

  return (
    <div
      ref={containerRef}
      className={`bg-black text-zinc-100 flex flex-col justify-between font-mono relative overflow-hidden transition-all duration-300 select-none ${
        isFullScreen
          ? "fixed inset-0 z-[99999] w-screen h-screen p-1 sm:p-2 md:p-3"
          : "min-h-screen pt-16 sm:pt-20 md:pt-20 pb-6 px-2 sm:px-4 md:px-6"
      }`}
    >
      {/* Background Cyber Glow */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[900px] h-[600px] bg-[#ff2a85]/10 rounded-full blur-[180px] pointer-events-none" />
      <div className="absolute bottom-10 right-10 w-[500px] h-[500px] bg-[#00f0ff]/10 rounded-full blur-[150px] pointer-events-none" />

      {/* Header Bar */}
      <div className="sticky top-[52px] sm:top-[60px] md:top-[64px] z-40 bg-zinc-950/95 border border-zinc-800 rounded-2xl px-3 py-2 backdrop-blur-md shadow-2xl flex items-center justify-between gap-3 relative shrink-0 my-1">
        <div className="flex items-center space-x-3">
          {onBackToHome && (
            <button
              onClick={onBackToHome}
              className="p-2 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 rounded-xl text-zinc-400 hover:text-white transition-colors"
              title="Back to Home"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#ff2a85] to-purple-600 flex items-center justify-center shadow-[0_0_20px_rgba(255,42,133,0.5)]">
            <Zap className="w-4 h-4 text-white" />
          </div>
          <div>
            <h1 className="text-xs sm:text-sm font-bold tracking-widest uppercase text-white flex items-center gap-2">
              NINJA MINIMUSE <span className="text-[9px] bg-[#ff2a85]/20 border border-[#ff2a85] text-[#ff2a85] px-2 py-0.5 rounded font-sans font-semibold">FULL SCREEN ARCADE</span>
            </h1>
            <p className="text-[10px] text-zinc-400 font-sans hidden sm:block">Katana Slash (Short Range) • Laser Eyes (Long Range) • Analog Joystick</p>
          </div>
        </div>

        {/* Stats */}
        <div className="flex items-center gap-2 sm:gap-3 text-xs">
          <div className="bg-zinc-900 border border-zinc-800 px-2.5 py-1 rounded-xl flex items-center gap-2">
            <Trophy className="w-3.5 h-3.5 text-amber-400" />
            <div>
              <span className="text-[8px] text-zinc-500 uppercase block font-sans">HIGH SCORE</span>
              <span className="font-bold text-amber-300 font-mono text-xs">{highScore}</span>
            </div>
          </div>

          <div className="bg-zinc-900 border border-zinc-800 px-2.5 py-1 rounded-xl flex items-center gap-2">
            <Crosshair className="w-3.5 h-3.5 text-[#ff2a85]" />
            <div>
              <span className="text-[8px] text-zinc-500 uppercase block font-sans">SCORE / KILLS</span>
              <span className="font-bold text-white font-mono text-xs">{currentScore} ({ninjasKilled} 🥷)</span>
            </div>
          </div>

          {/* Controls */}
          <div className="flex items-center gap-1 bg-zinc-900 border border-zinc-800 p-1 rounded-xl">
            <button
              onClick={() => setSoundEnabled(!soundEnabled)}
              className={`p-1.5 rounded-lg transition-colors ${soundEnabled ? "text-[#00f0ff] bg-cyan-950/60" : "text-zinc-500 hover:text-white"}`}
              title="Toggle Sound Effects"
            >
              {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            </button>
            <button
              onClick={() => setShowInstructions(true)}
              className="p-1.5 text-zinc-400 hover:text-white rounded-lg transition-colors"
              title="How to Play"
            >
              <HelpCircle className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setShowLeaderboard(true)}
              className="p-1.5 text-amber-400 hover:text-amber-300 rounded-lg transition-colors"
              title="Leaderboard"
            >
              <Award className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setIsFullScreen(!isFullScreen)}
              className="p-1.5 text-pink-400 hover:text-pink-300 rounded-lg transition-colors"
              title="Toggle Fullscreen"
            >
              {isFullScreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Stage Container */}
      <div className="relative flex-1 rounded-2xl overflow-hidden border-2 border-zinc-800 bg-zinc-950 shadow-[0_0_80px_rgba(0,0,0,0.95)] flex items-center justify-center my-1 sm:my-2 w-full h-full max-h-[calc(100vh-140px)] sm:max-h-[calc(100vh-160px)]">
        <canvas
          ref={canvasRef}
          width={1280}
          height={720}
          className="w-full h-full object-contain block bg-black"
        />

        {/* HUD Overlay Top */}
        {gameState === "PLAYING" && (
          <div className="absolute top-3 left-3 right-3 flex items-center justify-between pointer-events-none text-xs z-10">
            {/* Hearts */}
            <div className="flex items-center space-x-2 bg-black/80 backdrop-blur-md px-3.5 py-1.5 rounded-2xl border border-white/10 shadow-xl">
              <span className="text-[10px] text-zinc-400 font-sans font-bold uppercase mr-1">LIFE:</span>
              {[1, 2, 3].map((hp) => (
                <span
                  key={hp}
                  className={`text-base transition-transform ${hp <= playerHp ? "text-[#ff2a85] scale-100 drop-shadow-[0_0_10px_#ff2a85]" : "text-zinc-700 scale-90"}`}
                >
                  ♥
                </span>
              ))}
            </div>

            {/* Laser Energy */}
            <div className="bg-black/80 backdrop-blur-md px-3.5 py-1.5 rounded-2xl border border-white/10 flex items-center space-x-2.5 w-48 shadow-xl">
              <span className="text-[10px] text-[#00f0ff] font-sans font-bold uppercase tracking-wider flex items-center gap-1">
                <Zap className="w-3 h-3 fill-current" /> LASER
              </span>
              <div className="flex-1 h-2 bg-zinc-900 border border-zinc-700 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#ff2a85] via-purple-500 to-[#00f0ff] transition-all duration-150"
                  style={{ width: `${laserEnergy}%` }}
                />
              </div>
            </div>
          </div>
        )}

        {/* ON-SCREEN OVERLAY CONTROLS - FLOATING ERGONOMICALLY DIRECTLY ON GAME CANVAS */}
        {gameState === "PLAYING" && (
          <>
            {/* LEFT THUMB: ERGONOMIC ATTACK THUMB CLUSTER */}
            <div className="absolute bottom-4 left-4 sm:bottom-6 sm:left-6 z-20 flex items-end gap-3 select-none touch-none">
              {/* KATANA SWORD (PRIMARY SHORT RANGE) */}
              <button
                onMouseDown={(e) => { e.preventDefault(); triggerSlash(); }}
                onTouchStart={(e) => { e.preventDefault(); triggerSlash(); }}
                className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-gradient-to-br from-[#ff2a85] to-pink-600 active:from-pink-700 hover:brightness-110 text-white shadow-[0_0_25px_rgba(255,42,133,0.85)] flex flex-col items-center justify-center border-2 border-white/90 cursor-pointer active:scale-90 transition-transform"
                title="Katana Slash (Short Range)"
              >
                <span className="text-lg sm:text-xl drop-shadow-md">⚔️</span>
                <span className="text-[9px] font-mono font-black text-white tracking-tight">KATANA</span>
              </button>

              {/* PINK LASER EYES (SPECIAL LONG RANGE) */}
              <button
                onMouseDown={(e) => { e.preventDefault(); triggerLaser(); }}
                onTouchStart={(e) => { e.preventDefault(); triggerLaser(); }}
                className="w-13 h-13 sm:w-16 sm:h-16 mb-2 rounded-full bg-gradient-to-br from-[#00f0ff] to-cyan-500 active:from-cyan-600 hover:brightness-110 text-black shadow-[0_0_25px_rgba(0,240,255,0.85)] flex flex-col items-center justify-center border-2 border-white/90 cursor-pointer active:scale-90 transition-transform"
                title="Laser Eyes (Long Range)"
              >
                <span className="text-base sm:text-lg drop-shadow-md">👁️</span>
                <span className="text-[8px] font-mono font-black text-black tracking-tight">LASER</span>
              </button>
            </div>

            {/* RIGHT THUMB: 360° ANALOG JOYSTICK UNIT */}
            <div className="absolute bottom-4 right-4 sm:bottom-6 sm:right-6 z-20 select-none touch-none">
              <div
                ref={joystickRef}
                onPointerDown={handleJoystickPointerDown}
                onPointerMove={handleJoystickPointerMove}
                onPointerUp={handleJoystickPointerUp}
                onPointerCancel={handleJoystickPointerUp}
                className="w-22 h-22 sm:w-28 sm:h-28 rounded-full border-2 border-[#00f0ff]/90 bg-black/75 backdrop-blur-md shadow-[0_0_35px_rgba(0,240,255,0.45)] relative flex items-center justify-center cursor-grab active:cursor-grabbing touch-none"
                title="Touch & Drag Analog Stick to Move / Push Up to Jump"
              >
                {/* Directional Guides */}
                <span className="absolute top-1.5 text-[9px] text-cyan-300 font-mono font-bold drop-shadow">▲ JUMP</span>
                <span className="absolute bottom-1.5 text-[8px] text-cyan-400/30 font-mono">▼</span>
                <span className="absolute left-2 text-[9px] text-cyan-400/60 font-mono">◄</span>
                <span className="absolute right-2 text-[9px] text-cyan-400/60 font-mono">►</span>
                <div className="absolute inset-3 rounded-full border border-dashed border-cyan-400/30 pointer-events-none" />

                {/* MOVABLE JOYSTICK THUMB KNOB */}
                <div
                  className="w-11 h-11 sm:w-13 sm:h-13 rounded-full bg-gradient-to-br from-[#ff2a85] via-pink-500 to-[#00f0ff] shadow-[0_0_20px_#ff2a85] border-2 border-white flex items-center justify-center pointer-events-none transition-transform duration-75"
                  style={{
                    transform: `translate3d(${joystickPos.x}px, ${joystickPos.y}px, 0)`,
                  }}
                >
                  <div className="w-4 h-4 rounded-full bg-white/50 border border-white" />
                </div>
              </div>
            </div>
          </>
        )}

        {/* OVERLAYS */}
        <AnimatePresence>
          {gameState === "MENU" && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/85 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center space-y-5 z-30"
            >
              <div className="space-y-2 max-w-lg">
                <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#ff2a85]/20 border border-[#ff2a85] text-[#ff2a85] text-xs font-sans font-bold shadow-[0_0_15px_rgba(255,42,133,0.3)]">
                  <Sparkles className="w-4 h-4" /> 16-BIT RETRO NINJA ARCADE
                </div>
                <h2 className="text-3xl sm:text-4xl font-black text-white tracking-widest uppercase drop-shadow-[0_0_20px_rgba(255,42,133,0.7)]">
                  NINJA MINIMUSE
                </h2>
                <p className="text-xs sm:text-sm text-zinc-300 font-sans leading-relaxed">
                  Pink Space Buns, Katana Blade, Cyber Boots & Pink Laser Eyes! Move with the floating on-screen Analog Stick to defeat shadow ninjas and climb the leaderboard!
                </p>
              </div>

              {/* PLAYER TAG / NAME INPUT */}
              <div className="w-full max-w-xs space-y-1 text-left bg-zinc-900/90 border border-zinc-800 p-3.5 rounded-2xl shadow-xl">
                <label className="text-[10px] font-mono text-zinc-400 font-bold uppercase tracking-wider flex items-center gap-1.5">
                  <UserIcon className="w-3.5 h-3.5 text-[#ff2a85]" /> YOUR NINJA TAG:
                </label>
                <input
                  type="text"
                  value={playerNameInput}
                  onChange={(e) => setPlayerNameInput(e.target.value)}
                  placeholder="NINJA_SLAYER"
                  maxLength={18}
                  className="w-full bg-zinc-950 border-2 border-zinc-700 focus:border-[#ff2a85] rounded-xl px-3.5 py-2 text-xs font-mono font-bold text-white outline-none transition-colors uppercase tracking-wider text-center"
                />
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <button
                  onClick={startGame}
                  className="px-8 py-3.5 bg-gradient-to-r from-[#ff2a85] via-pink-600 to-[#00f0ff] text-black font-extrabold rounded-2xl text-xs sm:text-sm tracking-widest uppercase transition-all shadow-[0_0_35px_rgba(255,42,133,0.6)] hover:scale-105 hover:brightness-110 flex items-center gap-2.5"
                >
                  <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-current" /> START ARCADE BATTLE
                </button>
                <button
                  onClick={() => setShowLeaderboard(true)}
                  className="px-5 py-3.5 bg-zinc-900 hover:bg-zinc-800 text-amber-300 rounded-2xl text-xs font-bold tracking-wider transition-all border border-amber-500/30 flex items-center gap-2"
                >
                  <Trophy className="w-4 h-4 text-amber-400" /> LEADERBOARD
                </button>
                <button
                  onClick={() => setShowInstructions(true)}
                  className="px-5 py-3.5 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 rounded-2xl text-xs font-bold tracking-wider transition-all border border-zinc-700 flex items-center gap-2"
                >
                  <HelpCircle className="w-4 h-4 text-zinc-400" /> CONTROLS
                </button>
              </div>
            </motion.div>
          )}

          {gameState === "GAMEOVER" && (
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/90 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center space-y-4 z-30"
            >
              <div className="w-16 h-16 rounded-3xl bg-red-950/80 border-2 border-red-500/80 flex items-center justify-center text-red-400 shadow-[0_0_40px_rgba(239,68,68,0.5)]">
                <Shield className="w-8 h-8" />
              </div>

              <div className="space-y-0.5">
                <h3 className="text-2xl sm:text-3xl font-black tracking-widest text-red-500 uppercase">BATTLE OVER</h3>
                <p className="text-xs text-zinc-400 font-sans">Minimuse fought valiantly against the shadow ninjas!</p>
              </div>

              <div className="bg-zinc-900/90 border border-zinc-800 p-4 rounded-2xl max-w-xs w-full space-y-2 text-xs">
                <div className="flex justify-between text-zinc-400">
                  <span>FINAL SCORE:</span>
                  <span className="font-bold text-white font-mono text-sm">{currentScore}</span>
                </div>
                <div className="flex justify-between text-zinc-400">
                  <span>NINJAS DEFEATED:</span>
                  <span className="font-bold text-[#ff2a85] font-mono text-sm">{ninjasKilled} 🥷</span>
                </div>
                <div className="flex justify-between text-zinc-400 border-t border-zinc-800 pt-2">
                  <span>RECORD HIGH SCORE:</span>
                  <span className="font-bold text-amber-400 font-mono text-sm">{highScore}</span>
                </div>
              </div>

              {/* HIGH SCORE LEADERBOARD SUBMISSION FORM */}
              {!scoreSubmitted ? (
                <div className="space-y-2 w-full max-w-xs">
                  <div className="space-y-1 text-left">
                    <label className="text-[10px] font-mono text-zinc-400 font-bold uppercase tracking-wider flex items-center gap-1">
                      <UserIcon className="w-3 h-3 text-[#ff2a85]" /> YOUR PLAYER TAG / NAME:
                    </label>
                    <input
                      type="text"
                      value={playerNameInput}
                      onChange={(e) => setPlayerNameInput(e.target.value)}
                      placeholder="NINJA_SLAYER"
                      maxLength={18}
                      className="w-full bg-zinc-950 border border-zinc-700 focus:border-[#ff2a85] rounded-xl px-3 py-1.5 text-xs font-mono font-bold text-white text-center uppercase tracking-wider outline-none"
                    />
                  </div>
                  <button
                    onClick={() => saveScoreToLeaderboard(currentScore)}
                    disabled={isSubmitting || !playerNameInput.trim()}
                    className="w-full py-2.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-black font-extrabold rounded-xl text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-[0_0_15px_rgba(245,158,11,0.4)] disabled:opacity-50 transition-all"
                  >
                    <Trophy className="w-4 h-4 fill-current" /> {isSubmitting ? "SAVING..." : "SUBMIT SCORE TO LEADERBOARD"}
                  </button>
                </div>
              ) : (
                <div className="bg-emerald-950/60 border border-emerald-500/40 px-4 py-2 rounded-xl text-emerald-300 text-xs font-mono flex items-center justify-center gap-2 max-w-xs w-full">
                  <Award className="w-4 h-4 text-emerald-400" /> SCORE SUBMITTED TO LEADERBOARD!
                </div>
              )}

              <div className="flex flex-wrap justify-center gap-2 pt-1">
                <button
                  onClick={startGame}
                  className="px-6 py-3 bg-[#ff2a85] hover:bg-pink-600 text-black font-extrabold rounded-2xl text-xs tracking-wider uppercase transition-all shadow-[0_0_25px_rgba(255,42,133,0.5)] flex items-center gap-2"
                >
                  <RotateCcw className="w-4 h-4" /> RESTART BATTLE
                </button>
                <button
                  onClick={() => setShowLeaderboard(true)}
                  className="px-5 py-3 bg-zinc-900 hover:bg-zinc-800 text-amber-300 border border-amber-500/40 font-bold rounded-2xl text-xs tracking-wider uppercase flex items-center gap-1.5"
                >
                  <Trophy className="w-3.5 h-3.5 text-amber-400" /> LEADERBOARD
                </button>
                <button
                  onClick={() => setGameState("MENU")}
                  className="px-4 py-3 bg-zinc-900 hover:bg-zinc-800 text-zinc-400 border border-zinc-800 font-bold rounded-2xl text-xs tracking-wider uppercase"
                >
                  MAIN MENU
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Instructions Modal */}
      <AnimatePresence>
        {showInstructions && (
          <div className="fixed inset-0 z-[999999] flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 sm:p-8 max-w-lg w-full space-y-6 relative font-mono text-zinc-100 shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
                <div className="flex items-center space-x-2 text-[#ff2a85]">
                  <Sparkles className="w-5 h-5" />
                  <h3 className="text-sm font-bold tracking-wider uppercase">HOW TO PLAY NINJA MINIMUSE</h3>
                </div>
                <button onClick={() => setShowInstructions(false)} className="text-zinc-400 hover:text-white p-1 rounded-lg bg-zinc-800/50">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-4 text-xs font-sans text-zinc-300">
                <div className="space-y-2">
                  <h4 className="text-xs font-bold font-mono text-[#ff2a85] uppercase">🎮 Controls & Movement:</h4>
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 bg-zinc-950 p-3.5 rounded-xl border border-zinc-800 font-mono text-[11px]">
                    <li><span className="text-[#00f0ff]">360° Analog Stick:</span> Drag to move left/right</li>
                    <li><span className="text-[#00f0ff]">Up is Jump:</span> Push Stick UP or press W/Up Arrow</li>
                    <li><span className="text-purple-400">Tactical Dash:</span> Press Shift / L key to Dash dodge</li>
                    <li><span className="text-[#ff2a85]">Katana (Short):</span> Close-range slash & deflect</li>
                    <li><span className="text-[#00f0ff]">Laser (Long):</span> Long-range eye beam blast</li>
                  </ul>
                </div>

                <div className="space-y-2">
                  <h4 className="text-xs font-bold font-mono text-[#00f0ff] uppercase">⚡ Battle Rules & Features:</h4>
                  <p className="leading-relaxed">
                    1. <strong>Rooftop Platforms:</strong> Jump up onto multi-level neon scaffold platforms to gain height advantage over shadow ninjas!
                  </p>
                  <p className="leading-relaxed">
                    2. <strong>Tactical Dash & Footwork:</strong> Smooth, fluid character physics with responsive controls and invincible Dash dodges!
                  </p>
                  <p className="leading-relaxed">
                    3. <strong>Deflect Shurikens & Bosses:</strong> Time your Katana Slash to reflect shurikens. Destroy massive Red Demon Bosses!
                  </p>
                </div>
              </div>

              <button
                onClick={() => setShowInstructions(false)}
                className="w-full py-3 bg-[#ff2a85] text-black font-extrabold rounded-xl text-xs uppercase tracking-widest"
              >
                GOT IT - LET'S FIGHT!
              </button>
            </motion.div>
          </div>
        )}

        {/* Leaderboard Modal */}
        {showLeaderboard && (
          <div className="fixed inset-0 z-[999999] flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 sm:p-8 max-w-lg w-full space-y-6 relative font-mono text-zinc-100 shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
                <div className="flex items-center space-x-2 text-amber-400">
                  <Trophy className="w-5 h-5 text-amber-400" />
                  <h3 className="text-sm font-bold tracking-wider uppercase">PATRON NINJA HIGH SCORES</h3>
                </div>
                <button onClick={() => setShowLeaderboard(false)} className="text-zinc-400 hover:text-white p-1 rounded-lg bg-zinc-800/50">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {leaderboard.length === 0 ? (
                  <p className="text-xs text-zinc-500 text-center py-6 font-sans">No high scores saved yet. Be the first!</p>
                ) : (
                  leaderboard.map((entry, idx) => (
                    <div
                      key={entry.id || idx}
                      className={`flex items-center justify-between p-3 rounded-xl border text-xs ${
                        idx === 0
                          ? "bg-amber-950/40 border-amber-500/50 text-amber-200"
                          : idx === 1
                          ? "bg-zinc-800/60 border-zinc-700 text-zinc-200"
                          : idx === 2
                          ? "bg-amber-950/20 border-amber-800/40 text-amber-400/90"
                          : "bg-zinc-950 border-zinc-800 text-zinc-400"
                      }`}
                    >
                      <div className="flex items-center space-x-3">
                        <span className="font-bold w-6 text-center text-xs">
                          {idx === 0 ? "🥇" : idx === 1 ? "🥈" : idx === 2 ? "🥉" : `#${idx + 1}`}
                        </span>
                        <div>
                          <span className="font-sans font-bold text-white block">{entry.name}</span>
                          {entry.kills !== undefined && (
                            <span className="text-[10px] text-pink-400 font-mono">{entry.kills} Ninjas Defeated</span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center space-x-3">
                        <span className="text-[10px] text-zinc-500 font-mono hidden sm:inline">{entry.date}</span>
                        <span className="font-bold font-mono text-[#00f0ff] text-sm">{entry.score} pts</span>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <button
                onClick={() => setShowLeaderboard(false)}
                className="w-full py-3 bg-zinc-800 hover:bg-zinc-700 text-white font-bold rounded-xl text-xs uppercase tracking-widest"
              >
                CLOSE
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
