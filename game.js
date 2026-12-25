const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const hud = document.getElementById("hud");
const scoreLabel1 = document.getElementById("scoreLabel1");
const scoreDisplay = document.getElementById("scoreDisplay");
const p2ScoreHud = document.getElementById("p2ScoreHud");
const p2ScoreDisplay = document.getElementById("p2ScoreDisplay");
const p3ScoreHud = document.getElementById("p3ScoreHud");
const p3ScoreDisplay = document.getElementById("p3ScoreDisplay");
const highHud = document.getElementById("highHud");
const highScoreDisplay = document.getElementById("highScoreDisplay");
const waveDisplay = document.getElementById("waveDisplay");
const roomBadge = document.getElementById("roomBadge");
const p1LivesLabel = document.getElementById("p1LivesLabel");
const livesDisplay = document.getElementById("livesDisplay");
const p2LivesWrap = document.getElementById("p2LivesWrap");
const p2LivesDisplay = document.getElementById("p2LivesDisplay");
const p3LivesWrap = document.getElementById("p3LivesWrap");
const p3LivesDisplay = document.getElementById("p3LivesDisplay");
const callBtn = document.getElementById("callBtn");
const remoteAudios = document.getElementById("remoteAudios");
const quitBtn = document.getElementById("quitBtn");
const muteBtn = document.getElementById("muteBtn");
const spectatorBanner = document.getElementById("spectatorBanner");

const startScreen = document.getElementById("startScreen");
const gameOverScreen = document.getElementById("gameOverScreen");
const gameOverNote = document.getElementById("gameOverNote");
const startBtn = document.getElementById("startBtn");
const multiBtn = document.getElementById("multiBtn");
const coopSection = document.getElementById("coopSection");
const roomCodeInput = document.getElementById("roomCodeInput");
const roomOkBtn = document.getElementById("roomOkBtn");
const netStatus = document.getElementById("netStatus");
const restartBtn = document.getElementById("restartBtn");
const menuBtn = document.getElementById("menuBtn");

const soloStats = document.getElementById("soloStats");
const coopStats = document.getElementById("coopStats");
const finalScore = document.getElementById("finalScore");
const finalHighScore = document.getElementById("finalHighScore");
const finalWave = document.getElementById("finalWave");
const finalP1Score = document.getElementById("finalP1Score");
const finalP2Score = document.getElementById("finalP2Score");
const finalP3Stat = document.getElementById("finalP3Stat");
const finalP3Score = document.getElementById("finalP3Score");
const finalTotalScore = document.getElementById("finalTotalScore");
const finalCoopWave = document.getElementById("finalCoopWave");

let width = window.innerWidth;
let height = window.innerHeight;
let dpr = Math.min(window.devicePixelRatio || 1, 2);

const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || "") || window.innerWidth < 768;

function resize() {
  width = window.innerWidth;
  height = window.innerHeight;
  const maxDpr = isMobile ? 1.5 : 2;
  dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener("resize", resize);
resize();

function getEntityScale() {
  return Math.max(0.68, Math.min(1, Math.min(width, height) / 560));
}

// --- Web Audio Synthesizer ---
let audioCtx = null;
let muted = false;

function ensureAudio() {
  if (!audioCtx) {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (AudioContext) audioCtx = new AudioContext();
  }
  if (audioCtx && audioCtx.state === "suspended") {
    audioCtx.resume();
  }
}

function playSound(type) {
  if (muted || !audioCtx) return;
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.connect(gain);
  gain.connect(audioCtx.destination);

  if (type === "shoot") {
    osc.type = "triangle";
    osc.frequency.setValueAtTime(680, now);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.08);
    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.start(now);
    osc.stop(now + 0.08);
  } else if (type === "enemyShoot") {
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.1);
    gain.gain.setValueAtTime(0.03, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.start(now);
    osc.stop(now + 0.1);
  } else if (type === "explosion") {
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.24);
    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.start(now);
    osc.stop(now + 0.24);
  } else if (type === "hit") {
    osc.type = "square";
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.28);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.start(now);
    osc.stop(now + 0.28);
  } else if (type === "powerup") {
    osc.type = "sine";
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(1040, now + 0.18);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.start(now);
    osc.stop(now + 0.18);
  }
}

muteBtn.addEventListener("click", () => {
  muted = !muted;
  muteBtn.textContent = muted ? "🔇" : "🔊";
});

// --- Multiplayer State (Up to 3 Players, PeerJS WebRTC, No Database) ---
const MAX_PLAYERS = 3;
const RELAY_URL = "wss://star-fighter-fdgq.onrender.com";
let ws = null;
let remoteMemberIds = []; // for host: [2, 3]
let mode = "solo"; // "solo" | "host" | "client"
let peer = null;
let hostConn = null; // kept for legacy voice call fallback
let clientConns = []; // kept for voice call peer tracking
let myPlayerId = 1;
let knownPeerIds = []; // list of all peerIds in the room for voice call
let roomCode = "";
let netSendTimer = 0;

const PEER_CONFIG = {
  debug: 1,
  config: {
    iceCandidatePoolSize: 4,
    iceServers: [
      { urls: "stun:stun.l.google.com:19302" },
      { urls: "stun:stun1.l.google.com:19302" },
      { urls: "stun:stun.cloudflare.com:3478" },
      {
        urls: "turn:a.relay.metered.ca:80",
        username: "e8dd65b92f6448453953c7a7",
        credential: "uWdWNcQ3/5sH+8fD"
      },
      {
        urls: "turn:a.relay.metered.ca:443",
        username: "e8dd65b92f6448453953c7a7",
        credential: "uWdWNcQ3/5sH+8fD"
      },
      {
        urls: "turn:a.relay.metered.ca:443?transport=tcp",
        username: "e8dd65b92f6448453953c7a7",
        credential: "uWdWNcQ3/5sH+8fD"
      }
    ]
  }
};

const PLAYER_STYLES = {
  1: { color: "#e6f7ff", accent: "#25b8ff", bullet: "#9ef0ff", flame: "#00e5a8" },
  2: { color: "#ffe6f8", accent: "#ff6bd6", bullet: "#ff9ce6", flame: "#ff9ce6" },
  3: { color: "#fff6d6", accent: "#ffd166", bullet: "#ffe294", flame: "#ffd166" }
};

// --- Voice Call (WebRTC P2P Mesh, No Database) ---
let localAudioStream = null;
let incomingCalls = new Map(); // peerId -> MediaConnection
let outgoingCalls = new Map(); // peerId -> MediaConnection
let callOn = false;

function updateCallBtnUI() {
  callBtn.classList.toggle("active", callOn);
  callBtn.textContent = callOn ? "🎙️" : "📞";
  callBtn.title = callOn ? "Mute / End My Mic" : "Turn On My Mic";
}

function attachRemoteAudio(peerId, stream) {
  let audio = document.getElementById(`aud-${peerId}`);
  if (!audio) {
    audio = document.createElement("audio");
    audio.id = `aud-${peerId}`;
    audio.autoplay = true;
    audio.playsInline = true;
    audio.setAttribute("playsinline", "");
    remoteAudios.appendChild(audio);
  }
  audio.srcObject = stream;
  audio.play().catch(() => {});
}

function unlockRemoteAudios() {
  if (!remoteAudios) return;
  remoteAudios.querySelectorAll("audio").forEach((a) => {
    a.play().catch(() => {});
  });
}

function removeRemoteAudio(peerId) {
  const audio = document.getElementById(`aud-${peerId}`);
  if (audio) audio.remove();
}

function stopVoiceCall() {
  callOn = false;
  for (const call of outgoingCalls.values()) {
    try { call.close(); } catch (_) {}
  }
  outgoingCalls.clear();
  if (localAudioStream) {
    localAudioStream.getTracks().forEach((t) => t.stop());
    localAudioStream = null;
  }
  updateCallBtnUI();
}

function wireIncomingCall(mediaCall, remotePeerId) {
  incomingCalls.set(remotePeerId, mediaCall);
  mediaCall.on("stream", (remoteStream) => {
    attachRemoteAudio(remotePeerId, remoteStream);
  });
  mediaCall.on("close", () => {
    incomingCalls.delete(remotePeerId);
    removeRemoteAudio(remotePeerId);
  });
}

function wireOutgoingCall(mediaCall, remotePeerId) {
  outgoingCalls.set(remotePeerId, mediaCall);
  mediaCall.on("stream", (remoteStream) => {
    attachRemoteAudio(remotePeerId, remoteStream);
  });
  mediaCall.on("close", () => {
    outgoingCalls.delete(remotePeerId);
  });
}

function attachIncomingCallHandler(p) {
  p.on("call", (incoming) => {
    // Answer immediately (with localAudioStream if our mic is already on, else receive-only)
    if (localAudioStream && callOn) {
      incoming.answer(localAudioStream);
    } else {
      incoming.answer();
    }
    wireIncomingCall(incoming, incoming.peer);
  });
}

async function callAllOtherPeers() {
  if (!peer || !localAudioStream) return;
  const targets = knownPeerIds.filter((pid) => pid && pid !== peer.id);
  for (const pid of targets) {
    if (outgoingCalls.has(pid)) continue;
    const outgoing = peer.call(pid, localAudioStream);
    if (outgoing) wireOutgoingCall(outgoing, pid);
  }
}

async function toggleVoiceCall() {
  unlockRemoteAudios();
  if (callOn) {
    stopVoiceCall();
    return;
  }
  if (!peer || mode === "solo") {
    setStatus("Voice call er jonno age multiplayer connect koro.", true);
    return;
  }
  try {
    localAudioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    callOn = true;
    updateCallBtnUI();
    await callAllOtherPeers();
  } catch (_) {
    callOn = false;
    updateCallBtnUI();
    alert("Microphone permission dao (Chrome/Safari HTTPS e best kaj kore).");
  }
}

callBtn.addEventListener("click", toggleVoiceCall);

function setStatus(text, isError = false) {
  netStatus.textContent = text;
  netStatus.classList.toggle("error", isError);
}

function getRoomCode() {
  return roomCodeInput.value.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "");
}

function cleanupPeer() {
  stopVoiceCall();
  if (ws) {
    try { ws.close(); } catch (_) {}
    ws = null;
  }
  remoteMemberIds = [];
  clientConns.forEach((c) => { try { c.conn.close(); } catch (_) {} });
  clientConns = [];
  if (hostConn) {
    try { hostConn.close(); } catch (_) {}
    hostConn = null;
  }
  if (peer) {
    try { peer.destroy(); } catch (_) {}
    peer = null;
  }
  knownPeerIds = [];
  myPlayerId = 1;
}

function broadcastToClients(payload) {
  if (ws && ws.readyState === 1 && ws.bufferedAmount < 32768) {
    ws.send(JSON.stringify(payload));
  }
}

function updateKnownPeersFromHost() {
  if (!peer) return;
  knownPeerIds = [peer.id, ...clientConns.map((c) => c.conn.peer)];
  broadcastToClients({ t: "peers", peers: knownPeerIds });
  if (callOn) callAllOtherPeers();
}

multiBtn.addEventListener("click", () => {
  coopSection.classList.remove("hidden");
  roomCodeInput.focus();
});

function setupHost() {
  ensureAudio();
  const code = getRoomCode();
  if (!code) {
    setStatus("Age ekta room code type koro!", true);
    roomCodeInput.focus();
    return;
  }
  cleanupPeer();
  roomCode = code;
  setStatus(`Connecting to "${roomCode}"... (prothom bar 30-50s lagte pare)`);

  try {
    ws = new WebSocket(RELAY_URL);
  } catch (_) {
    setStatus("Connection failed! Abar try koro.", true);
    return;
  }

  ws.onopen = () => {
    ws.send(JSON.stringify({ t: "join", room: roomCode }));
  };

  ws.onmessage = (ev) => {
    let msg;
    try { msg = JSON.parse(ev.data); } catch (_) { return; }

    if (msg.t === "full") {
      setStatus("Room full! Max 3 players allowed.", true);
      cleanupPeer();
      return;
    }

    if (msg.t === "joined") {
      myPlayerId = msg.id;
      roomCode = msg.room || roomCode;
      mode = myPlayerId === 1 ? "host" : "client";
      if (mode === "host") {
        setStatus(`Room ready! Code: "${roomCode}" — P2 / P3 join kora porjonto wait korchi...`);
      } else {
        setStatus(`Connected to "${roomCode}" as P${myPlayerId}! Starting...`);
      }
      return;
    }

    if (msg.t === "members" && mode === "host") {
      const others = (msg.members || []).filter((m) => m.id !== 1).map((m) => m.id);
      remoteMemberIds = others;
      if (others.length > 0) {
        if (!running) {
          startGame("host");
        } else {
          for (const id of others) {
            if (!players.find((pl) => pl.id === id)) {
              const st = PLAYER_STYLES[id] || PLAYER_STYLES[2];
              players.push(createPlayer(id, width * (id === 2 ? 0.5 : 0.72), st.color, st.accent));
            }
          }
        }
        broadcastToClients({ t: "start", room: roomCode, count: 1 + others.length });
        broadcastState();
      }
      return;
    }

    if (msg.t === "leave") {
      if (mode === "host") {
        remoteMemberIds = (msg.members || []).filter((m) => m.id !== 1).map((m) => m.id);
        const pl = players.find((p) => p.id === msg.id);
        if (pl) { pl.alive = false; pl.lives = 0; }
        if (running) updateHUD();
      } else if (msg.id === 1) {
        setStatus("Host disconnected.", true);
        if (running) endGame("Host disconnected.");
      }
      return;
    }

    if (mode === "host") {
      if (msg.t === "input") {
        const pl = players.find((p) => p.id === msg.from);
        if (pl) pl.input = msg;
      } else if (msg.t === "restart_req") {
        startGame("host");
        broadcastToClients({ t: "start", room: roomCode, count: 1 + remoteMemberIds.length });
        broadcastState();
      }
    } else if (mode === "client") {
      handleClientMessage(msg);
    }
  };

  ws.onerror = () => {
    setStatus("Server waking up — ektu pore abar OK chapo.", true);
  };

  ws.onclose = () => {
    if (running && mode !== "solo") {
      setStatus("Disconnected from server.", true);
    }
  };
}

function setupJoin() {
  ensureAudio();
  const code = getRoomCode();
  if (!code) {
    setStatus("Join korar jonno room code type koro!", true);
    roomCodeInput.focus();
    return;
  }
  if (typeof Peer === "undefined") {
    setStatus("PeerJS load hoyni — internet connection check koro.", true);
    return;
  }
  cleanupPeer();
  roomCode = code;
  const targetId = `sf-coop-${roomCode}`;
  setStatus(`Joining "${roomCode}"...`);

  peer = new Peer(PEER_CONFIG);
  attachIncomingCallHandler(peer);
  let joinTimeout = null;
  let retried = false;

  function connectToHost() {
    hostConn = peer.connect(targetId, { reliable: true });
    hostConn.on("open", () => {
      if (joinTimeout) clearTimeout(joinTimeout);
      mode = "client";
      setStatus(`Connected to "${roomCode}"! Starting...`);
    });
    hostConn.on("data", handleClientMessage);
    hostConn.on("close", () => {
      if (joinTimeout) clearTimeout(joinTimeout);
      setStatus("Disconnected from host.", true);
      if (running) endGame("Host disconnected.");
    });
  }

  peer.on("open", () => {
    connectToHost();
    joinTimeout = setTimeout(() => {
      if (mode !== "client" || !hostConn || !hostConn.open) {
        if (!retried) {
          retried = true;
          setStatus(`Retrying "${roomCode}"...`);
          try { hostConn?.close(); } catch (_) {}
          connectToHost();
          joinTimeout = setTimeout(() => {
            if (mode !== "client" || !hostConn || !hostConn.open) {
              setStatus(`"${roomCode}" e connect hoyni — Chrome/Safari te open kore try koro.`, true);
            }
          }, 6000);
        }
      }
    }, 4500);
  });

  peer.on("error", (err) => {
    setStatus(`Join failed: ${err.type}`, true);
  });
}

function confirmRoomCode() {
  const code = getRoomCode();
  if (!code) {
    setStatus("Age ekta room code type koro!", true);
    roomCodeInput.focus();
    return;
  }
  roomCode = code;
  roomCodeInput.value = code;
  setupHost();
}

roomOkBtn.addEventListener("click", confirmRoomCode);
roomCodeInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    confirmRoomCode();
  }
});

function getSavedHighScore() {
  try { return Number(localStorage.getItem("starFighterHighScore") || 0); } catch (_) { return 0; }
}
function saveHighScore(val) {
  try { localStorage.setItem("starFighterHighScore", String(val)); } catch (_) {}
}

// --- Game State ---
const keys = {};
let running = false;
let highScore = getSavedHighScore();
let wave = 1;
let lastTime = 0;
let spawnTimer = 0;
let waveTimer = 0;
let shakeTime = 0;
let shakeStrength = 0;

let localClientBullets = [];
let stars = [];
let playerBullets = [];
let enemyBullets = [];
let enemies = [];
let particles = [];
let powerups = [];
let killCounts = { scout: 0, fighter: 0, heavy: 0 };

function createPlayer(id, x, color, accent) {
  const sc = getEntityScale();
  return {
    id,
    x,
    y: height - 95,
    radius: 18 * sc,
    speed: 520,
    lives: 5,
    maxLives: 5,
    score: 0,
    alive: true,
    fireCooldown: 0,
    fireRate: 0.13,
    tripleTimer: 0,
    shieldStreak: 0,
    invulnTimer: 1.2,
    color,
    accent,
    input: { dx: 0, dy: 0, pointerActive: false, px: 0.5, py: 0.85 }
  };
}

let players = [createPlayer(1, width / 2, PLAYER_STYLES[1].color, PLAYER_STYLES[1].accent)];

function totalScore() {
  return players.reduce((sum, p) => sum + (p.score || 0), 0);
}

let pointerActive = false;
let activePointerId = null;
let pointerIsTouch = false;
let pointerX = width / 2;
let pointerY = height - 90;

function initStars() {
  stars = [];
  const count = Math.min(150, Math.floor((width * height) / 9000));
  for (let i = 0; i < count; i++) {
    stars.push({
      x: Math.random() * width,
      y: Math.random() * height,
      size: Math.random() * 2.1 + 0.4,
      speed: Math.random() * 140 + 35,
      alpha: Math.random() * 0.7 + 0.3
    });
  }
}
initStars();

// --- Input ---
function sendClientInputNow() {
  if (mode === "client" && running && ws && ws.readyState === 1 && ws.bufferedAmount < 16384) {
    const me = players.find((p) => p.id === myPlayerId);
    const payload = getLocalInput();
    if (me && me.alive) {
      payload.hasPos = true;
      payload.x = +(me.x / Math.max(1, width)).toFixed(4);
      payload.y = +(me.y / Math.max(1, height)).toFixed(4);
    }
    ws.send(JSON.stringify(payload));
  }
}

window.addEventListener("keydown", (e) => {
  keys[e.code] = true;
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
    if (document.activeElement !== roomCodeInput) e.preventDefault();
  }
  sendClientInputNow();
});
window.addEventListener("keyup", (e) => {
  keys[e.code] = false;
  sendClientInputNow();
});

function setPointerPos(clientX, clientY) {
  pointerX = clientX;
  pointerY = clientY;
}
canvas.addEventListener("pointerdown", (e) => {
  ensureAudio();
  unlockRemoteAudios();
  if (!running) return;
  if (activePointerId !== null && activePointerId !== e.pointerId) return;
  activePointerId = e.pointerId;
  pointerActive = true;
  pointerIsTouch = e.pointerType === "touch";
  setPointerPos(e.clientX, e.clientY);
  sendClientInputNow();
});
let lastPointerSend = 0;
window.addEventListener("pointermove", (e) => {
  if (!pointerActive || !running) return;
  if (activePointerId !== null && e.pointerId !== activePointerId) return;
  setPointerPos(e.clientX, e.clientY);
  const now = performance.now();
  if (now - lastPointerSend >= 20) {
    lastPointerSend = now;
    sendClientInputNow();
  }
});
function releasePointer(e) {
  if (activePointerId !== null && e.pointerId !== activePointerId) return;
  activePointerId = null;
  pointerActive = false;
  sendClientInputNow();
}
window.addEventListener("pointerup", releasePointer);
window.addEventListener("pointercancel", releasePointer);

function getLocalInput() {
  let dx = 0;
  let dy = 0;
  if (keys["ArrowLeft"] || keys["KeyA"]) dx -= 1;
  if (keys["ArrowRight"] || keys["KeyD"]) dx += 1;
  if (keys["ArrowUp"] || keys["KeyW"]) dy -= 1;
  if (keys["ArrowDown"] || keys["KeyS"]) dy += 1;
  const offset = pointerIsTouch ? 52 : 16;
  return {
    t: "input",
    dx,
    dy,
    pointerActive,
    px: pointerX / Math.max(1, width),
    py: (pointerY - offset) / Math.max(1, height)
  };
}

// --- Client Message Handler ---
function handleClientMessage(msg) {
  if (!msg) return;
  if (msg.t === "full") {
    setStatus("Room full! Max 3 players allowed.", true);
    cleanupPeer();
    return;
  }
  if (msg.t === "welcome") {
    myPlayerId = msg.id;
    roomCode = msg.room || roomCode;
    return;
  }
  if (msg.t === "peers") {
    knownPeerIds = msg.peers || [];
    if (callOn) callAllOtherPeers();
    return;
  }
  if (msg.t === "start") {
    roomCode = msg.room || roomCode;
    startGame("client");
    return;
  }
  if (msg.t === "state") {
    if (msg.go) {
      if (Array.isArray(msg.pl)) {
        players = msg.pl.map((p) => {
          const st = PLAYER_STYLES[p.id] || PLAYER_STYLES[1];
          return {
            id: p.id, x: p.x * width, y: p.y * height, radius: 18,
            lives: p.l, maxLives: 5, score: p.s, alive: p.a,
            tripleTimer: p.tr, invulnTimer: p.iv, color: st.color, accent: st.accent
          };
        });
      }
      if (running) endGame("All starfighters were destroyed.");
      return;
    }
    if (!running) {
      startGame("client");
    }
    wave = msg.wv;
    const prevPlayers = players;
    players = msg.pl.map((p) => {
      const st = PLAYER_STYLES[p.id] || PLAYER_STYLES[1];
      const sx = p.x * width;
      const sy = p.y * height;
      const prev = prevPlayers.find((op) => op.id === p.id);
      let nx = sx;
      let ny = sy;
      if (prev && p.id === myPlayerId && p.a) {
        // Keep local ship 100% authoritative on client -> zero rubberband / zero shadow
        nx = prev.x;
        ny = prev.y;
      } else if (prev && p.a) {
        nx = prev.x;
        ny = prev.y;
      }
      return {
        id: p.id, x: nx, y: ny, tx: sx, ty: sy,
        radius: 18 * getEntityScale(),
        speed: 520,
        lives: p.l, maxLives: 5, score: p.s, alive: p.a,
        tripleTimer: p.tr, invulnTimer: p.iv, color: st.color, accent: st.accent
      };
    });
    const tot = totalScore();
    if (tot > highScore) {
      highScore = tot;
      saveHighScore(highScore);
    }
    enemies = msg.en.map((e) => {
      const sc = getEntityScale();
      return {
        type: e.ty, x: e.x * width, y: e.y * height,
        radius: (e.r || 14) * sc, hp: e.hp, maxHp: e.mhp, color: e.c
      };
    });
    playerBullets = msg.pb.filter((b) => b.o !== myPlayerId).map((b) => ({ x: b.x * width, y: b.y * height, color: b.c, owner: b.o }));
    playerBullets.push(...localClientBullets);
    enemyBullets = msg.eb.map((b) => ({ x: b.x * width, y: b.y * height, r: (b.r || 4) * getEntityScale(), color: b.c }));
    powerups = msg.pw.map((p) => ({ x: p.x * width, y: p.y * height, radius: (p.r || 17) * getEntityScale(), kind: p.k }));
    updateHUD();
  } else if (msg.t === "fx") {
    spawnExplosion(msg.x * width, msg.y * height, msg.c, msg.n);
    if (msg.s) playSound(msg.s);
    if (msg.sh) addShake(msg.sh, 0.16);
  } else if (msg.t === "gameover") {
    if (Array.isArray(msg.scores)) {
      msg.scores.forEach((sc, idx) => {
        if (players[idx]) players[idx].score = sc;
      });
    }
    endGame(msg.note || "");
  }
}

function broadcastFX(x, y, color, count, sound, shake = 0) {
  if (mode === "host") {
    broadcastToClients({
      t: "fx",
      x: x / width, y: y / height,
      c: color, n: count, s: sound, sh: shake
    });
  }
}

function broadcastState() {
  if (mode !== "host" || remoteMemberIds.length === 0) return;
  broadcastToClients({
    t: "state",
    go: !running,
    wv: wave,
    pl: players.map((p) => ({
      id: p.id,
      x: +(p.x / width).toFixed(4),
      y: +(p.y / height).toFixed(4),
      l: p.lives,
      s: p.score,
      a: p.alive,
      tr: +p.tripleTimer.toFixed(1),
      iv: +p.invulnTimer.toFixed(2)
    })),
    en: enemies.map((e) => ({
      ty: e.type,
      x: +(e.x / width).toFixed(4),
      y: +(e.y / height).toFixed(4),
      r: e.baseRadius || e.radius, hp: e.hp, mhp: e.maxHp, c: e.color
    })),
    pb: playerBullets.map((b) => ({
      x: +(b.x / width).toFixed(4),
      y: +(b.y / height).toFixed(4),
      c: b.color,
      o: b.owner || 1
    })),
    eb: enemyBullets.map((b) => ({
      x: +(b.x / width).toFixed(4),
      y: +(b.y / height).toFixed(4),
      r: b.r, c: b.color
    })),
    pw: powerups.map((p) => ({
      x: +(p.x / width).toFixed(4),
      y: +(p.y / height).toFixed(4),
      r: p.baseRadius || 17, k: p.kind
    }))
  });
}

// --- UI Helpers ---
function renderLives(container, playerObj, extraClass = "") {
  const lives = playerObj ? playerObj.lives : 0;
  const key = `${lives}-${extraClass}`;
  if (container.dataset.last === key) return;
  container.dataset.last = key;
  container.innerHTML = "";
  for (let i = 0; i < 5; i++) {
    const pip = document.createElement("div");
    pip.className = "life-pip" + (extraClass ? ` ${extraClass}` : "") + (i >= lives ? " lost" : "");
    container.appendChild(pip);
  }
}

function updateHUD() {
  waveDisplay.textContent = wave;
  highScoreDisplay.textContent = highScore.toLocaleString();
  const p1 = players.find((p) => p.id === 1);
  const p2 = players.find((p) => p.id === 2);
  const p3 = players.find((p) => p.id === 3);

  scoreDisplay.textContent = (p1?.score || 0).toLocaleString();
  renderLives(livesDisplay, p1, "");

  if (mode !== "solo") {
    scoreLabel1.textContent = "P1";
    p1LivesLabel.textContent = "P1";
    highHud.classList.add("hidden");
    callBtn.classList.remove("hidden");

    if (p2) {
      p2ScoreHud.classList.remove("hidden");
      p2ScoreDisplay.textContent = p2.score.toLocaleString();
      p2LivesWrap.classList.remove("hidden");
      renderLives(p2LivesDisplay, p2, "p2");
    } else {
      p2ScoreHud.classList.add("hidden");
      p2LivesWrap.classList.add("hidden");
    }

    if (p3) {
      p3ScoreHud.classList.remove("hidden");
      p3ScoreDisplay.textContent = p3.score.toLocaleString();
      p3LivesWrap.classList.remove("hidden");
      renderLives(p3LivesDisplay, p3, "p3");
    } else {
      p3ScoreHud.classList.add("hidden");
      p3LivesWrap.classList.add("hidden");
    }

    const me = players.find((p) => p.id === myPlayerId);
    const aliveOther = players.find((p) => p.id !== myPlayerId && p.alive);
    if (running && me && !me.alive && aliveOther) {
      spectatorBanner.textContent = `YOU ARE OUT — WATCHING P${aliveOther.id}`;
      spectatorBanner.classList.remove("hidden");
    } else {
      spectatorBanner.classList.add("hidden");
    }
  } else {
    scoreLabel1.textContent = "SCORE";
    p1LivesLabel.textContent = "SHIELD";
    p2ScoreHud.classList.add("hidden");
    p3ScoreHud.classList.add("hidden");
    highHud.classList.remove("hidden");
    p2LivesWrap.classList.add("hidden");
    p3LivesWrap.classList.add("hidden");
    callBtn.classList.add("hidden");
    spectatorBanner.classList.add("hidden");
  }
}

function startGame(nextMode = "solo") {
  ensureAudio();
  mode = nextMode;
  running = true;
  wave = 1;
  spawnTimer = 0.4;
  waveTimer = 0;
  shakeTime = 0;

  playerBullets = [];
  localClientBullets = [];
  enemyBullets = [];
  enemies = [];
  particles = [];
  powerups = [];
  killCounts = { scout: 0, fighter: 0, heavy: 0 };

  if (mode === "solo") {
    myPlayerId = 1;
    players = [createPlayer(1, width / 2, PLAYER_STYLES[1].color, PLAYER_STYLES[1].accent)];
    roomBadge.classList.add("hidden");
  } else if (mode === "host") {
    const activeIds = [1, ...remoteMemberIds.slice().sort()];
    players = activeIds.map((id, i) => {
      const frac = (i + 1) / (activeIds.length + 1);
      const st = PLAYER_STYLES[id] || PLAYER_STYLES[1];
      return createPlayer(id, width * frac, st.color, st.accent);
    });
    roomBadge.textContent = `ROOM: ${roomCode} (P1)`;
    roomBadge.classList.remove("hidden");
  } else {
    roomBadge.textContent = `ROOM: ${roomCode} (P${myPlayerId})`;
    roomBadge.classList.remove("hidden");
  }

  startScreen.classList.add("hidden");
  gameOverScreen.classList.add("hidden");
  hud.classList.remove("hidden");
  updateHUD();
  lastTime = performance.now();
}

function endGame(note = "") {
  running = false;
  const tot = totalScore();
  if (tot > highScore) {
    highScore = tot;
    saveHighScore(highScore);
  }

  if (mode === "solo") {
    soloStats.classList.remove("hidden");
    coopStats.classList.add("hidden");
    finalScore.textContent = (players[0]?.score || 0).toLocaleString();
    finalHighScore.textContent = highScore.toLocaleString();
    finalWave.textContent = wave;
    gameOverNote.textContent = note;
  } else {
    soloStats.classList.add("hidden");
    coopStats.classList.remove("hidden");
    const p1 = players.find((p) => p.id === 1);
    const p2 = players.find((p) => p.id === 2);
    const p3 = players.find((p) => p.id === 3);
    finalP1Score.textContent = (p1?.score || 0).toLocaleString();
    finalP2Score.textContent = (p2?.score || 0).toLocaleString();
    if (p3) {
      finalP3Stat.classList.remove("hidden");
      finalP3Score.textContent = p3.score.toLocaleString();
    } else {
      finalP3Stat.classList.add("hidden");
    }
    finalTotalScore.textContent = tot.toLocaleString();
    finalCoopWave.textContent = wave;
    gameOverNote.textContent = note || "All starfighters were destroyed.";
  }

  spectatorBanner.classList.add("hidden");
  hud.classList.add("hidden");
  gameOverScreen.classList.remove("hidden");
}

startBtn.addEventListener("click", () => {
  cleanupPeer();
  startGame("solo");
});

restartBtn.addEventListener("click", () => {
  if (mode === "host" && remoteMemberIds.length > 0) {
    startGame("host");
    broadcastToClients({ t: "start", room: roomCode, count: 1 + remoteMemberIds.length });
    broadcastState();
  } else if (mode === "client" && ws && ws.readyState === 1) {
    ws.send(JSON.stringify({ t: "restart_req" }));
  } else {
    startGame("solo");
  }
});

function returnToMainMenu() {
  running = false;
  cleanupPeer();
  mode = "solo";
  setStatus("");
  spectatorBanner.classList.add("hidden");
  hud.classList.add("hidden");
  coopSection.classList.add("hidden");
  gameOverScreen.classList.add("hidden");
  startScreen.classList.remove("hidden");
}

menuBtn.addEventListener("click", returnToMainMenu);
quitBtn.addEventListener("click", returnToMainMenu);

// --- Spawning ---
function spawnEnemy() {
  const sc = getEntityScale();
  const margin = Math.max(26, 42 * sc);
  const x = margin + Math.random() * Math.max(40, width - margin * 2);
  const roll = Math.random();

  let type = "scout";
  if (wave >= 2 && roll > 0.65) type = "fighter";
  if (wave >= 3 && roll > 0.87) type = "heavy";

  const speedScale = 1.24 + (wave - 1) * 0.09;

  if (type === "scout") {
    enemies.push({
      type, x, y: -30,
      vx: (Math.random() - 0.5) * 90,
      vy: (120 + Math.random() * 55) * speedScale,
      baseRadius: 14, radius: 14 * sc, hp: 1, maxHp: 1, points: 100, color: "#ff5c7a",
      fireTimer: 0.7 + Math.random() * 1.1,
      swayPhase: Math.random() * Math.PI * 2,
      swayAmp: (35 + Math.random() * 30) * sc
    });
  } else if (type === "fighter") {
    enemies.push({
      type, x, y: -36, vx: 0,
      vy: (92 + Math.random() * 30) * speedScale,
      baseRadius: 19, radius: 19 * sc, hp: 2, maxHp: 2, points: 200, color: "#ff9f43",
      fireTimer: 0.55 + Math.random() * 0.8,
      swayPhase: Math.random() * Math.PI * 2,
      swayAmp: 60 * sc
    });
  } else {
    enemies.push({
      type, x, y: -46, vx: 0,
      vy: (58 + Math.random() * 20) * speedScale,
      baseRadius: 26, radius: 26 * sc, hp: 4, maxHp: 4, points: 400, color: "#c56cf0",
      fireTimer: 0.9 + Math.random() * 0.6,
      swayPhase: 0, swayAmp: 0
    });
  }
}

function addShake(strength, duration) {
  shakeStrength = Math.max(shakeStrength, strength);
  shakeTime = Math.max(shakeTime, duration);
}

function spawnExplosion(x, y, color, count = 16) {
  const maxParticles = isMobile ? 70 : 140;
  for (let i = 0; i < count; i++) {
    if (particles.length >= maxParticles) particles.shift();
    const angle = Math.random() * Math.PI * 2;
    const speed = 50 + Math.random() * 230;
    particles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: 2 + Math.random() * 3.5,
      color,
      life: 0.35 + Math.random() * 0.4,
      maxLife: 0.75
    });
  }
}

function firePlayerWeapon(p) {
  const bx = p.x;
  const by = p.y - 22;
  const st = PLAYER_STYLES[p.id] || PLAYER_STYLES[1];
  const color = st.bullet;

  if (p.tripleTimer > 0) {
    playerBullets.push(
      { x: bx, y: by, vx: 0, vy: -760, r: 4, color, owner: p.id },
      { x: bx - 10, y: by + 6, vx: -135, vy: -730, r: 3.5, color, owner: p.id },
      { x: bx + 10, y: by + 6, vx: 135, vy: -730, r: 3.5, color, owner: p.id }
    );
  } else {
    playerBullets.push(
      { x: bx - 7, y: by + 4, vx: 0, vy: -760, r: 3.5, color, owner: p.id },
      { x: bx + 7, y: by + 4, vx: 0, vy: -760, r: 3.5, color, owner: p.id }
    );
  }
  playSound("shoot");
}

function hitPlayer(p) {
  if (!p.alive || p.invulnTimer > 0) return;
  p.lives -= 1;
  p.invulnTimer = 1.6;
  spawnExplosion(p.x, p.y, p.accent, 24);
  broadcastFX(p.x, p.y, p.accent, 24, "hit", 9);
  addShake(10, 0.25);
  playSound("hit");
  updateHUD();

  if (p.lives <= 0) {
    p.alive = false;
    spawnExplosion(p.x, p.y, "#ff5c7a", 38);
    broadcastFX(p.x, p.y, "#ff5c7a", 38, "explosion", 12);
    const anyAlive = players.some((pl) => pl.alive);
    if (!anyAlive) {
      if (mode === "host") {
        broadcastToClients({
          t: "gameover",
          note: "All starfighters were destroyed.",
          scores: players.map((pl) => pl.score)
        });
      }
      endGame();
    }
  }
}

function closestAlivePlayer(ex, ey) {
  let best = null;
  let bestDist = Infinity;
  for (const p of players) {
    if (!p.alive) continue;
    const d = Math.hypot(p.x - ex, p.y - ey);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return best;
}

// --- Update ---
function update(dt) {
  for (const s of stars) {
    s.y += s.speed * dt;
    if (s.y > height) {
      s.y = -4;
      s.x = Math.random() * width;
    }
  }

  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.96;
    p.vy *= 0.96;
    p.life -= dt;
    if (p.life <= 0) particles.splice(i, 1);
  }

  if (shakeTime > 0) shakeTime = Math.max(0, shakeTime - dt);
  if (!running) return;

  if (mode === "client") {
    const sc = getEntityScale();
    const topSafe = (hud ? hud.offsetHeight : 54) + 12;
    for (const p of players) {
      if (!p.alive) continue;
      p.radius = 18 * sc;
      if (p.id === myPlayerId) {
        const inp = getLocalInput();
        if (inp.dx !== 0 || inp.dy !== 0) {
          const len = Math.hypot(inp.dx, inp.dy);
          p.x += (inp.dx / len) * (p.speed || 520) * dt;
          p.y += (inp.dy / len) * (p.speed || 520) * dt;
        } else if (inp.pointerActive) {
          const tx = inp.px * width;
          const ty = inp.py * height;
          const follow = Math.min(1, dt * 38);
          p.x += (tx - p.x) * follow;
          p.y += (ty - p.y) * follow;
        }
        p.x = Math.max(p.radius + 8, Math.min(width - p.radius - 8, p.x));
        p.y = Math.max(p.radius + topSafe, Math.min(height - p.radius - 12, p.y));

        // Local visual bullets for own ship so fire always matches ship position
        p.fireCooldown = (p.fireCooldown || 0) - dt;
        if (p.fireCooldown <= 0) {
          p.fireCooldown = p.fireRate || 0.13;
          const st = PLAYER_STYLES[p.id] || PLAYER_STYLES[2];
          if (p.tripleTimer > 0) {
            localClientBullets.push(
              { x: p.x, y: p.y - 22, vx: 0, vy: -760, color: st.bullet, owner: p.id },
              { x: p.x - 10, y: p.y - 16, vx: -135, vy: -730, color: st.bullet, owner: p.id },
              { x: p.x + 10, y: p.y - 16, vx: 135, vy: -730, color: st.bullet, owner: p.id }
            );
          } else {
            localClientBullets.push(
              { x: p.x - 7, y: p.y - 18, vx: 0, vy: -760, color: st.bullet, owner: p.id },
              { x: p.x + 7, y: p.y - 18, vx: 0, vy: -760, color: st.bullet, owner: p.id }
            );
          }
          playSound("shoot");
        }
      } else if (p.tx !== undefined && p.ty !== undefined) {
        const lerp = Math.min(1, dt * 20);
        p.x += (p.tx - p.x) * lerp;
        p.y += (p.ty - p.y) * lerp;
      }
    }

    for (let i = localClientBullets.length - 1; i >= 0; i--) {
      const b = localClientBullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.y < -20 || b.x < -20 || b.x > width + 20) localClientBullets.splice(i, 1);
    }
    playerBullets = playerBullets.filter((b) => b.owner !== myPlayerId);
    playerBullets.push(...localClientBullets);

    netSendTimer += dt;
    if (netSendTimer >= 0.02 && ws && ws.readyState === 1) {
      netSendTimer = 0;
      sendClientInputNow();
    }
    return;
  }

  const p1 = players.find((p) => p.id === 1);
  if (p1) p1.input = getLocalInput();

  const sc = getEntityScale();
  const topSafe = (hud ? hud.offsetHeight : 54) + 12;

  for (const p of players) {
    if (!p.alive) continue;
    p.radius = 18 * sc;
    const inp = p.input;
    if (p.id !== 1 && inp && inp.hasPos) {
      p.x = inp.x * width;
      p.y = inp.y * height;
    } else if (inp.dx !== 0 || inp.dy !== 0) {
      const len = Math.hypot(inp.dx, inp.dy);
      p.x += (inp.dx / len) * p.speed * dt;
      p.y += (inp.dy / len) * p.speed * dt;
    } else if (inp.pointerActive) {
      const tx = inp.px * width;
      const ty = inp.py * height;
      const follow = Math.min(1, dt * 38);
      p.x += (tx - p.x) * follow;
      p.y += (ty - p.y) * follow;
    }

    p.x = Math.max(p.radius + 8, Math.min(width - p.radius - 8, p.x));
    p.y = Math.max(p.radius + topSafe, Math.min(height - p.radius - 12, p.y));

    if (p.invulnTimer > 0) p.invulnTimer -= dt;
    if (p.tripleTimer > 0) p.tripleTimer -= dt;

    p.fireCooldown -= dt;
    if (p.fireCooldown <= 0) {
      firePlayerWeapon(p);
      p.fireCooldown = p.fireRate;
    }
  }

  waveTimer += dt;
  if (waveTimer >= 16) {
    waveTimer = 0;
    wave += 1;
    updateHUD();
  }

  spawnTimer -= dt;
  if (spawnTimer <= 0) {
    spawnEnemy();
    const baseDelay = Math.max(0.24, (mode === "solo" ? 1.05 : 0.78) - wave * 0.08);
    spawnTimer = baseDelay * (0.75 + Math.random() * 0.5);
  }

  for (let i = playerBullets.length - 1; i >= 0; i--) {
    const b = playerBullets[i];
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (b.y < -20 || b.x < -20 || b.x > width + 20) {
      playerBullets.splice(i, 1);
    }
  }

  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    e.swayPhase += dt * 2.2;
    e.x += (e.vx + Math.sin(e.swayPhase) * e.swayAmp) * dt;
    e.y += e.vy * dt;
    e.x = Math.max(e.radius + 6, Math.min(width - e.radius - 6, e.x));

    e.fireTimer -= dt;
    if (e.fireTimer <= 0 && e.y > 10 && e.y < height - 140) {
      const target = closestAlivePlayer(e.x, e.y);
      if (target) {
        const aimAngle = Math.atan2(target.y - e.y, target.x - e.x);
        if (e.type === "heavy") {
          [-0.22, 0, 0.22].forEach((offset) => {
            enemyBullets.push({
              x: e.x, y: e.y + e.radius - 4,
              vx: Math.cos(aimAngle + offset) * 250,
              vy: Math.sin(aimAngle + offset) * 250,
              r: 5, color: "#e056fd"
            });
          });
          e.fireTimer = Math.max(0.9, 1.65 - wave * 0.06);
        } else if (e.type === "fighter") {
          enemyBullets.push({
            x: e.x, y: e.y + e.radius - 4,
            vx: Math.cos(aimAngle) * 280,
            vy: Math.sin(aimAngle) * 280,
            r: 4.5, color: "#ff9f43"
          });
          e.fireTimer = Math.max(0.8, 1.5 - wave * 0.05);
        } else {
          enemyBullets.push({
            x: e.x, y: e.y + e.radius - 2,
            vx: 0, vy: 270 + wave * 12,
            r: 4, color: "#ff5c7a"
          });
          e.fireTimer = Math.max(0.95, 1.8 - wave * 0.05);
        }
        playSound("enemyShoot");
      }
    }

    let destroyed = false;
    for (let j = playerBullets.length - 1; j >= 0; j--) {
      const b = playerBullets[j];
      if (Math.hypot(b.x - e.x, b.y - e.y) < e.radius + b.r) {
        const ownerId = b.owner || 1;
        playerBullets.splice(j, 1);
        e.hp -= 1;
        spawnExplosion(b.x, b.y, "#7ce8ff", 4);
        if (e.hp <= 0) {
          destroyed = true;
          const killer = players.find((pl) => pl.id === ownerId) || players[0];
          killer.score += e.points;
          const tot = totalScore();
          if (tot > highScore) {
            highScore = tot;
            saveHighScore(highScore);
          }
          updateHUD();
          const n = e.type === "heavy" ? 28 : 16;
          spawnExplosion(e.x, e.y, e.color, n);
          broadcastFX(e.x, e.y, e.color, n, "explosion", 0);
          playSound("explosion");

          killCounts[e.type] = (killCounts[e.type] || 0) + 1;
          const threshold = e.type === "scout" ? 15 : e.type === "fighter" ? 5 : 3;
          if (killCounts[e.type] >= threshold) {
            killCounts[e.type] = 0;
            const injured = players.some((p) => p.alive && p.lives < p.maxLives);
            powerups.push({
              x: e.x, y: e.y, vy: 85, baseRadius: 17, radius: 17 * sc,
              kind: injured ? "shield" : "triple"
            });
            spawnExplosion(e.x, e.y, "#ffffff", 18);
          }
          break;
        }
      }
    }

    if (destroyed) {
      enemies.splice(i, 1);
      continue;
    }

    let collided = false;
    for (const p of players) {
      if (p.alive && Math.hypot(e.x - p.x, e.y - p.y) < e.radius + p.radius - 4) {
        spawnExplosion(e.x, e.y, e.color, 16);
        broadcastFX(e.x, e.y, e.color, 16, "explosion", 0);
        enemies.splice(i, 1);
        hitPlayer(p);
        collided = true;
        break;
      }
    }
    if (collided) continue;
    if (e.y > height + 60) enemies.splice(i, 1);
  }

  for (let i = enemyBullets.length - 1; i >= 0; i--) {
    const b = enemyBullets[i];
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    let hit = false;
    for (const p of players) {
      if (p.alive && Math.hypot(b.x - p.x, b.y - p.y) < p.radius + b.r - 3) {
        enemyBullets.splice(i, 1);
        hitPlayer(p);
        hit = true;
        break;
      }
    }
    if (hit) continue;
    if (b.y > height + 20 || b.y < -20 || b.x < -20 || b.x > width + 20) {
      enemyBullets.splice(i, 1);
    }
  }

  for (let i = powerups.length - 1; i >= 0; i--) {
    const pw = powerups[i];
    pw.y += pw.vy * dt;
    let picked = false;
    for (const p of players) {
      if (p.alive && Math.hypot(pw.x - p.x, pw.y - p.y) < p.radius + pw.radius + 4) {
        if (pw.kind === "shield") {
          p.shieldStreak = (p.shieldStreak || 0) + 1;
          if (p.shieldStreak >= 3) {
            p.lives = Math.min(p.maxLives, p.lives + 1);
            p.shieldStreak = 0;
            spawnExplosion(pw.x, pw.y, "#38d9ff", 24);
            broadcastFX(pw.x, pw.y, "#38d9ff", 24, "powerup", 0);
          } else {
            spawnExplosion(pw.x, pw.y, "#38d9ff", 10);
            broadcastFX(pw.x, pw.y, "#38d9ff", 10, "powerup", 0);
          }
          playSound("powerup");
        } else {
          p.tripleTimer = 8.5;
          playSound("powerup");
          spawnExplosion(pw.x, pw.y, "#00e5a8", 12);
          broadcastFX(pw.x, pw.y, "#00e5a8", 12, "powerup", 0);
        }
        updateHUD();
        powerups.splice(i, 1);
        picked = true;
        break;
      }
    }
    if (picked) continue;
    if (pw.y > height + 30) powerups.splice(i, 1);
  }

  if (mode === "host" && running) {
    for (let i = localClientBullets.length - 1; i >= 0; i--) {
      const b = localClientBullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.y < -20 || b.x < -20 || b.x > width + 20) localClientBullets.splice(i, 1);
    }
    playerBullets = playerBullets.filter((b) => b.owner !== myPlayerId);
    playerBullets.push(...localClientBullets);

    netSendTimer += dt;
    if (netSendTimer >= 0.025) {
      netSendTimer = 0;
      broadcastState();
    }
  }
}

// --- Draw ---
function drawPlayer(p) {
  if (!p.alive) return;
  if (p.invulnTimer > 0 && Math.floor(p.invulnTimer * 16) % 2 === 0) return;

  const st = PLAYER_STYLES[p.id] || PLAYER_STYLES[1];
  const sc = getEntityScale();
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(sc, sc);

  const flameH = 12 + Math.random() * 10;
  ctx.beginPath();
  ctx.moveTo(-6, 15);
  ctx.lineTo(0, 15 + flameH);
  ctx.lineTo(6, 15);
  ctx.closePath();
  ctx.fillStyle = st.flame;
  if (!isMobile) {
    ctx.shadowColor = st.flame;
    ctx.shadowBlur = 12;
  }
  ctx.fill();

  if (!isMobile) {
    ctx.shadowBlur = 14;
    ctx.shadowColor = st.accent;
  }
  ctx.fillStyle = st.color;
  ctx.beginPath();
  ctx.moveTo(0, -24);
  ctx.lineTo(18, 16);
  ctx.lineTo(6, 10);
  ctx.lineTo(0, 18);
  ctx.lineTo(-6, 10);
  ctx.lineTo(-18, 16);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = st.accent;
  ctx.beginPath();
  ctx.moveTo(-4, -2);
  ctx.lineTo(-16, 14);
  ctx.lineTo(-6, 10);
  ctx.closePath();
  ctx.moveTo(4, -2);
  ctx.lineTo(16, 14);
  ctx.lineTo(6, 10);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#061529";
  ctx.beginPath();
  ctx.ellipse(0, -4, 4, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  if (p.tripleTimer > 0) {
    ctx.strokeStyle = "rgba(0, 229, 168, 0.55)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 28, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (mode !== "solo") {
    ctx.shadowBlur = 0;
    ctx.fillStyle = st.accent;
    ctx.font = "bold 10px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`P${p.id}`, 0, 32);
  }

  ctx.restore();
}

function drawEnemy(e) {
  ctx.save();
  ctx.translate(e.x, e.y);
  if (!isMobile) {
    ctx.shadowColor = e.color;
    ctx.shadowBlur = 10;
  }
  ctx.fillStyle = e.color;

  if (e.type === "scout") {
    ctx.beginPath();
    ctx.moveTo(0, e.radius + 3);
    ctx.lineTo(e.radius, -e.radius + 2);
    ctx.lineTo(0, -e.radius + 8);
    ctx.lineTo(-e.radius, -e.radius + 2);
    ctx.closePath();
    ctx.fill();
  } else if (e.type === "fighter") {
    ctx.beginPath();
    ctx.moveTo(0, e.radius + 4);
    ctx.lineTo(e.radius + 2, -2);
    ctx.lineTo(e.radius - 6, -e.radius);
    ctx.lineTo(0, -e.radius + 6);
    ctx.lineTo(-(e.radius - 6), -e.radius);
    ctx.lineTo(-(e.radius + 2), -2);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.moveTo(0, e.radius + 4);
    ctx.lineTo(e.radius, 6);
    ctx.lineTo(e.radius - 4, -e.radius);
    ctx.lineTo(-(e.radius - 4), -e.radius);
    ctx.lineTo(-e.radius, 6);
    ctx.closePath();
    ctx.fill();
  }

  ctx.fillStyle = "#12081c";
  ctx.beginPath();
  ctx.arc(0, -2, e.radius * 0.28, 0, Math.PI * 2);
  ctx.fill();

  if (e.maxHp > 1 && e.hp < e.maxHp) {
    const bw = e.radius * 1.6;
    ctx.shadowBlur = 0;
    ctx.fillStyle = "rgba(0,0,0,0.55)";
    ctx.fillRect(-bw / 2, -e.radius - 10, bw, 4);
    ctx.fillStyle = "#00e5a8";
    ctx.fillRect(-bw / 2, -e.radius - 10, bw * (e.hp / e.maxHp), 4);
  }

  ctx.restore();
}

function draw() {
  ctx.clearRect(0, 0, width, height);

  ctx.save();
  if (shakeTime > 0) {
    const sx = (Math.random() - 0.5) * shakeStrength * 2;
    const sy = (Math.random() - 0.5) * shakeStrength * 2;
    ctx.translate(sx, sy);
  }

  for (const s of stars) {
    ctx.fillStyle = `rgba(220, 238, 255, ${s.alpha})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const p of powerups) {
    ctx.save();
    ctx.translate(p.x, p.y);
    const col = p.kind === "shield" ? "#38d9ff" : "#00e5a8";
    const pulse = 1 + Math.sin(performance.now() * 0.01) * 0.1;
    ctx.scale(pulse, pulse);
    ctx.strokeStyle = col;
    ctx.lineWidth = 2.5;
    if (!isMobile) {
      ctx.shadowColor = col;
      ctx.shadowBlur = 16;
    }
    ctx.beginPath();
    ctx.arc(0, 0, p.radius + 3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = col;
    ctx.globalAlpha = 0.88;
    ctx.beginPath();
    ctx.arc(0, 0, p.radius - 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#03101c";
    ctx.font = "900 14px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(p.kind === "shield" ? "+" : "3×", 0, 1);
    ctx.restore();
  }

  for (const b of playerBullets) {
    const col = b.color || "#38d9ff";
    ctx.fillStyle = col;
    ctx.globalAlpha = 0.35;
    ctx.fillRect(b.x - 3.5, b.y - 14, 7, 24);
    ctx.globalAlpha = 0.9;
    ctx.fillRect(b.x - 2, b.y - 13, 4, 20);
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(b.x - 1, b.y - 12, 2, 12);
  }

  for (const b of enemyBullets) {
    ctx.fillStyle = b.color;
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r + 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r + 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
    ctx.beginPath();
    ctx.arc(b.x, b.y, Math.max(1.5, b.r * 0.48), 0, Math.PI * 2);
    ctx.fill();
  }

  for (const e of enemies) drawEnemy(e);

  if (running) {
    for (const p of players) drawPlayer(p);
  }

  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  ctx.restore();
}

// Fallback tick ONLY when host tab is hidden in background
setInterval(() => {
  if (document.hidden && running && mode === "host") {
    const now = performance.now();
    const dt = Math.min(0.05, (now - lastTime) / 1000 || 0.033);
    lastTime = now;
    update(dt);
  }
}, 50);

let lastDrawTime = 0;
function loop(now) {
  const dt = Math.min(0.05, (now - lastDrawTime) / 1000 || 0.016);
  lastDrawTime = now;
  lastTime = now;
  update(dt);
  draw();
  requestAnimationFrame(loop);
}

highScoreDisplay.textContent = highScore.toLocaleString();
requestAnimationFrame(loop);

// Auto-fill & join if ?room=CODE is in URL
const urlParams = new URLSearchParams(window.location.search);
const urlRoom = urlParams.get("room");
if (urlRoom) {
  coopSection.classList.remove("hidden");
  roomCodeInput.value = urlRoom;
  confirmRoomCode();
}
