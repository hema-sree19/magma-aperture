
"use strict";

// ==========================================
// MAGMA APERTURE - 3 LEVEL GAME ENGINE
// ==========================================

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
const $ = id => document.getElementById(id);

const W = 960;
const H = 540;
const FLOOR = 450;
const PIT_LEFT = 500;
const PIT_RIGHT = 690;

const LEVELS = [
    {
        name: "LAVA CAVERN",
        time: 150,
        vent: false,
        speed: 235,
        mission: "Collect RED and BLUE crystals. Place them on matching pads.",
        status: "LEVEL 01 - LAVA CAVERN"
    },
    {
        name: "CRYSTAL CHAMBER",
        time: 165,
        vent: true,
        speed: 250,
        mission: "Collect both crystals, activate the bridge and avoid the moving vent.",
        status: "LEVEL 02 - CRYSTAL CHAMBER"
    },
    {
        name: "VOLCANIC CORE",
        time: 180,
        vent: true,
        speed: 265,
        mission: "Complete the final energy puzzle and escape the volcanic core.",
        status: "LEVEL 03 - VOLCANIC CORE"
    }
];

let level = 1;
let score = 0;
let lives = 3;
let time = 150;

let running = false;
let paused = false;
let gameOver = false;
let gameWon = false;
let bridgeOpen = false;
let captured = false;

let animationTime = 0;
let focus = 0.5;
let focusDirection = 1;
let messageTimer = 0;

let animationFrame = null;
let lastTime = 0;

const keys = {};
const particles = [];
const stars = [];

const player = {
    x: 65,
    y: FLOOR - 42,
    w: 30,
    h: 42,
    vx: 0,
    vy: 0,
    speed: 235,
    jump: -480,
    onGround: true,
    facing: 1,
    carrying: null,
    invincible: 0
};

let blocks = [];
let pads = [];

const vent = {
    x: 570,
    direction: 1,
    active: false,
    speed: 105
};

// ==========================================
// LEVEL SETUP
// ==========================================

function setupLevel() {
    const data = LEVELS[level - 1];

    time = data.time;
    bridgeOpen = false;
    captured = false;
    gameOver = false;
    gameWon = false;

    player.x = 65;
    player.y = FLOOR - player.h;
    player.vx = 0;
    player.vy = 0;
    player.speed = data.speed;
    player.carrying = null;
    player.onGround = true;
    player.invincible = 2;

    blocks = [
        {
            x: 160,
            y: FLOOR - 12,
            color: "#ff465f",
            polarity: "RED",
            placed: false
        },
        {
            x: 230,
            y: FLOOR - 12,
            color: "#43dcff",
            polarity: "BLUE",
            placed: false
        }
    ];

    pads = [
        {
            x: 310,
            required: "BLUE",
            color: "#43dcff",
            filled: false
        },
        {
            x: 420,
            required: "RED",
            color: "#ff465f",
            filled: false
        }
    ];

    vent.x = 565;
    vent.direction = 1;
    vent.active = data.vent;
    vent.speed = level === 3 ? 145 : 105;

    focus = 0.5;
    focusDirection = 1;

    particles.length = 0;

    $("missionText").textContent = data.mission;
    $("missionStatus").textContent = data.status;

    updateHUD();
    updateObjectives();
    updateFocus();
}

// ==========================================
// GAME START / LEVEL PROGRESSION
// ==========================================

function stopLoop() {
    if (animationFrame !== null) {
        cancelAnimationFrame(animationFrame);
        animationFrame = null;
    }
}

function startLoop() {
    stopLoop();
    lastTime = performance.now();
    animationFrame = requestAnimationFrame(gameLoop);
}

function startGame() {
    level = 1;
    score = 0;
    lives = 3;

    running = true;
    paused = false;
    gameOver = false;
    gameWon = false;

    hideOverlays();
    setupLevel();
    startLoop();
}

function loadNextLevel() {
    if (level >= 3) {
        startGame();
        return;
    }

    level++;

    running = true;
    paused = false;

    hideOverlays();
    setupLevel();
    startLoop();
}

function restartCurrentLevel() {
    lives = 3;
    running = true;
    paused = false;

    hideOverlays();
    setupLevel();
    startLoop();
}

function hideOverlays() {
    $("menuOverlay").classList.add("hidden");
    $("pauseOverlay").classList.add("hidden");
    $("resultOverlay").classList.add("hidden");
}

// ==========================================
// PAUSE
// ==========================================

function togglePause() {
    if (!running || gameOver || gameWon) return;

    paused = !paused;

    $("pauseOverlay").classList.toggle("hidden", !paused);

    if (paused) {
        stopLoop();
    } else {
        startLoop();
    }
}

// ==========================================
// INPUT
// ==========================================

window.addEventListener("keydown", event => {
    const blocked = [
        "ArrowLeft",
        "ArrowRight",
        "ArrowUp",
        "Space"
    ];

    if (blocked.includes(event.code)) {
        event.preventDefault();
    }

    if (keys[event.code]) return;
    keys[event.code] = true;

    if (event.code === "KeyP") {
        togglePause();
        return;
    }

    if (event.code === "KeyR") {
        if (!running || gameOver || gameWon) {
            restartCurrentLevel();
        }
        return;
    }

    if (!running || paused || gameOver || gameWon) return;

    if (event.code === "KeyE") {
        interact();
    }

    if (event.code === "Space") {
        captureSilhouette();
    }
});

window.addEventListener("keyup", event => {
    keys[event.code] = false;
});

window.addEventListener("blur", () => {
    Object.keys(keys).forEach(key => {
        keys[key] = false;
    });

    if (running && !paused) {
        togglePause();
    }
});

// ==========================================
// BUTTONS
// ==========================================

$("playBtn").addEventListener("click", startGame);
$("resumeBtn").addEventListener("click", togglePause);

$("resultBtn").addEventListener("click", () => {
    if (gameOver) {
        restartCurrentLevel();
    } else if (gameWon && level < 3) {
        loadNextLevel();
    } else if (gameWon && level === 3) {
        startGame();
    }
});

// ==========================================
// MOBILE CONTROLS
// ==========================================

function mobileControl(buttonId, key) {
    const button = $(buttonId);

    button.addEventListener("pointerdown", event => {
        event.preventDefault();
        keys[key] = true;
        button.setPointerCapture?.(event.pointerId);
    });

    ["pointerup", "pointercancel", "lostpointercapture"].forEach(type => {
        button.addEventListener(type, () => {
            keys[key] = false;
        });
    });
}

mobileControl("leftBtn", "ArrowLeft");
mobileControl("rightBtn", "ArrowRight");

$("jumpBtn").addEventListener("pointerdown", event => {
    event.preventDefault();

    if (running && !paused && player.onGround) {
        player.vy = player.jump;
        player.onGround = false;
    }
});

$("interactBtn").addEventListener("pointerdown", event => {
    event.preventDefault();
    if (running && !paused) interact();
});

$("captureBtn").addEventListener("pointerdown", event => {
    event.preventDefault();
    if (running && !paused) captureSilhouette();
});

// ==========================================
// CRYSTAL COLLECTION AND PLACEMENT
// ==========================================

function interact() {
    if (!running || paused) return;

    const center = player.x + player.w / 2;

    if (!player.carrying) {
        let nearest = null;
        let distance = 75;

        blocks.forEach(block => {
            if (block.placed) return;

            const d = Math.abs(center - block.x);

            if (d < distance) {
                distance = d;
                nearest = block;
            }
        });

        if (!nearest) {
            showMessage("Move close to a glowing crystal!");
            return;
        }

        player.carrying = nearest;

        showMessage(nearest.polarity + " CRYSTAL COLLECTED!");
        createParticles(nearest.x, nearest.y, nearest.color, 18);

        updateObjectives();
        return;
    }

    let nearestPad = null;
    let distance = 85;

    pads.forEach(pad => {
        if (pad.filled) return;

        const d = Math.abs(center - pad.x);

        if (d < distance) {
            distance = d;
            nearestPad = pad;
        }
    });

    if (!nearestPad) {
        showMessage("Move close to the glowing matching pad!");
        return;
    }

    if (player.carrying.polarity !== nearestPad.required) {
        showMessage("This pad needs " + nearestPad.required + "!");
        return;
    }

    nearestPad.filled = true;
    player.carrying.placed = true;
    player.carrying.x = nearestPad.x;
    player.carrying.y = FLOOR - 12;

    createParticles(
        nearestPad.x,
        FLOOR - 30,
        nearestPad.color,
        25
    );

    player.carrying = null;

    score += 100;

    showMessage("PERFECT MATCH! +100 POINTS");

    updateObjectives();
    checkBridge();
    updateHUD();
}

function checkBridge() {
    if (!pads.every(pad => pad.filled)) return;
    if (bridgeOpen) return;

    bridgeOpen = true;
    score += 200;

    createParticles(590, FLOOR - 20, "#54eaff", 65);

    showMessage("ENERGY BRIDGE ACTIVATED!");

    $("missionText").textContent =
        "Bridge open! Move to the glowing aperture and press SPACE.";

    updateObjectives();
    updateHUD();
}

// ==========================================
// APERTURE
// ==========================================

function captureSilhouette() {
    if (!running || paused) return;

    if (!bridgeOpen) {
        showMessage("Collect both crystals and activate the bridge first!");
        return;
    }

    if (captured) {
        showMessage("Capture complete! Reach the EXIT on the right.");
        return;
    }

    const distance = Math.abs(
        player.x + player.w / 2 - 780
    );

    if (distance > 135) {
        showMessage("Move closer to the glowing aperture!");
        return;
    }

    // Beginner-friendly capture: no precise timing required.
    captured = true;
    score += 300;

    createParticles(780, 225, "#6cfff0", 70);

    showMessage("APERTURE CAPTURED! +300 POINTS");

    $("missionText").textContent =
        "Great! Now cross the bridge and reach the EXIT.";

    updateObjectives();
    updateHUD();
}

// ==========================================
// PLAYER MOVEMENT
// ==========================================

function updatePlayer(dt) {
    let direction = 0;

    if (keys.ArrowLeft || keys.KeyA) direction--;
    if (keys.ArrowRight || keys.KeyD) direction++;

    player.vx = direction * player.speed;

    if (direction !== 0) {
        player.facing = direction;
    }

    const oldX = player.x;

    player.x += player.vx * dt;

    player.x = Math.max(
        5,
        Math.min(W - player.w - 5, player.x)
    );

    // Prevent falling into the pit before bridge activation.
    if (!bridgeOpen) {
        if (
            player.x + player.w > PIT_LEFT &&
            oldX + player.w <= PIT_LEFT
        ) {
            player.x = PIT_LEFT - player.w;
        }

        if (
            player.x < PIT_RIGHT &&
            oldX >= PIT_RIGHT
        ) {
            player.x = PIT_RIGHT;
        }

        if (
            player.x + player.w > PIT_LEFT &&
            player.x < PIT_RIGHT
        ) {
            player.x = oldX;
        }
    }

    if (
        (keys.ArrowUp || keys.KeyW) &&
        player.onGround
    ) {
        player.vy = player.jump;
        player.onGround = false;
    }

    player.vy += 1100 * dt;
    player.y += player.vy * dt;

    const center = player.x + player.w / 2;

    const overPlatform =
        center < PIT_LEFT ||
        center > PIT_RIGHT ||
        bridgeOpen;

    if (overPlatform && player.y + player.h >= FLOOR) {
        player.y = FLOOR - player.h;
        player.vy = 0;
        player.onGround = true;
    } else {
        player.onGround = false;
    }

    if (player.y > H + 30) {
        loseLife();
    }

    if (player.invincible > 0) {
        player.invincible -= dt;
    }

    if (player.carrying) {
        player.carrying.x = center;
        player.carrying.y = player.y - 15;
    }
}

// ==========================================
// VENT HAZARD
// ==========================================

function updateVent(dt) {
    if (!vent.active || !bridgeOpen) return;

    vent.x += vent.direction * vent.speed * dt;

    if (vent.x > 665) vent.direction = -1;
    if (vent.x < 525) vent.direction = 1;

    const playerCenter = player.x + player.w / 2;

    const close = Math.abs(playerCenter - vent.x) < 25;
    const nearFloor = player.y + player.h > FLOOR - 55;

    if (close && nearFloor && player.invincible <= 0) {
        loseLife();
    }
}

// ==========================================
// LIFE SYSTEM
// ==========================================

function loseLife() {
    if (player.invincible > 0 || gameOver) return;

    lives--;

    player.invincible = 2;
    player.x = 440;
    player.y = FLOOR - player.h;
    player.vy = 0;
    player.onGround = true;

    showMessage("WATCH OUT! ONE LIFE LOST!");

    createParticles(player.x, player.y, "#ff7445", 25);

    updateHUD();

    if (lives <= 0) {
        endGame(false);
    }
}

// ==========================================
// WIN / LOSE
// ==========================================

function endGame(won) {
    running = false;
    paused = false;

    stopLoop();

    gameWon = won;
    gameOver = !won;

    $("resultOverlay").classList.remove("hidden");

    if (won) {
        score += 500;

        $("resultIcon").textContent = level === 3 ? "🏆" : "🔥";

        $("resultTitle").textContent =
            level === 3 ? "VOLCANO MASTER!" : "LEVEL " + level + " COMPLETE!";

        $("resultDescription").textContent =
            level === 3
                ? "You escaped the volcanic core! Final score: " + score
                : "Amazing work! Your score is " + score;

        $("resultBtn").textContent =
            level < 3 ? "NEXT LEVEL →" : "PLAY AGAIN";
    } else {
        $("resultIcon").textContent = "🌋";
        $("resultTitle").textContent = "MISSION FAILED";

        $("resultDescription").textContent =
            "The chamber was too challenging. Try again! Score: " + score;

        $("resultBtn").textContent = "RETRY LEVEL";
    }

    updateHUD();
}

// ==========================================
// FOCUS DISPLAY
// ==========================================

function updateFocus(dt = 0) {
    focus += focusDirection * dt * 0.65;

    if (focus >= 1) {
        focus = 1;
        focusDirection = -1;
    }

    if (focus <= 0) {
        focus = 0;
        focusDirection = 1;
    }

    $("focusIndicator").style.left = (focus * 100) + "%";

    const inZone = focus >= 0.42 && focus <= 0.58;

    $("focusLabel").textContent =
        inZone ? "PERFECT FOCUS" : "CALIBRATING";

    $("focusLabel").style.color =
        inZone ? "#5dffb0" : "#ffad55";
}

// ==========================================
// PARTICLES
// ==========================================

function createParticles(x, y, color, count) {
    for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 40 + Math.random() * 160;

        particles.push({
            x,
            y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            life: 0.7 + Math.random() * 0.8,
            maxLife: 1.5,
            size: 2 + Math.random() * 4,
            color
        });
    }
}

function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];

        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 35 * dt;
        p.life -= dt;

        if (p.life <= 0) {
            particles.splice(i, 1);
        }
    }
}

// ==========================================
// BACKGROUND
// ==========================================

function drawBackground() {
    const palettes = [
        ["#10172c", "#282039", "#4b1d22"],
        ["#101b36", "#292344", "#552344"],
        ["#160f2d", "#3a1c39", "#692323"]
    ];

    const colors = palettes[level - 1];

    const gradient = ctx.createLinearGradient(0, 0, 0, H);
    gradient.addColorStop(0, colors[0]);
    gradient.addColorStop(0.55, colors[1]);
    gradient.addColorStop(1, colors[2]);

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, W, H);

    // Distant mountains
    for (let i = 0; i < 10; i++) {
        const x = i * 110 - 30;

        ctx.fillStyle = i % 2 === 0 ? "#29283d" : "#343047";

        ctx.beginPath();
        ctx.moveTo(x, 355);
        ctx.lineTo(x + 65, 150 + (i % 3) * 25);
        ctx.lineTo(x + 145, 355);
        ctx.closePath();
        ctx.fill();
    }

    // Volcano glow
    const glow = ctx.createRadialGradient(
        480, 350, 5,
        480, 350, 350
    );

    glow.addColorStop(0, "rgba(255,80,25,0.22)");
    glow.addColorStop(1, "rgba(255,50,20,0)");

    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // Floating embers
    for (let i = 0; i < 48; i++) {
        const x = (i * 83 + animationTime * (15 + i % 5)) % W;
        const y = H - ((i * 47 + animationTime * 25) % 430);

        ctx.globalAlpha = 0.35 + Math.sin(animationTime * 2 + i) * 0.2;
        ctx.fillStyle = i % 3 === 0 ? "#ffd16b" : "#ff843d";

        ctx.beginPath();
        ctx.arc(x, y, 1.5 + (i % 3), 0, Math.PI * 2);
        ctx.fill();
    }

    ctx.globalAlpha = 1;

    // Level title
    ctx.textAlign = "left";
    ctx.font = "bold 13px Orbitron, sans-serif";
    ctx.fillStyle = "rgba(255,220,180,0.7)";
    ctx.fillText(LEVELS[level - 1].name, 22, 30);
}

// ==========================================
// WORLD AND LAVA
// ==========================================

function drawWorld() {
    ctx.fillStyle = "#393447";
    ctx.fillRect(0, FLOOR, PIT_LEFT, H - FLOOR);
    ctx.fillRect(PIT_RIGHT, FLOOR, W - PIT_RIGHT, H - FLOOR);

    ctx.fillStyle = "#ff8134";
    ctx.fillRect(0, FLOOR, PIT_LEFT, 5);
    ctx.fillRect(PIT_RIGHT, FLOOR, W - PIT_RIGHT, 5);

    const lava = ctx.createLinearGradient(0, FLOOR, 0, H);
    lava.addColorStop(0, "#ff842e");
    lava.addColorStop(0.5, "#ed4220");
    lava.addColorStop(1, "#761b1b");

    ctx.fillStyle = lava;
    ctx.fillRect(PIT_LEFT, FLOOR, PIT_RIGHT - PIT_LEFT, H - FLOOR);

    // Animated lava bubbles
    for (let i = 0; i < 15; i++) {
        const x = PIT_LEFT + i * 13;
        const y = FLOOR + 20 + Math.sin(animationTime * 4 + i) * 7;

        ctx.fillStyle = i % 2 === 0 ? "#ffd16a" : "#ffb34d";

        ctx.beginPath();
        ctx.arc(x, y, 3 + Math.sin(animationTime + i), 0, Math.PI * 2);
        ctx.fill();
    }

    // Bridge
    if (bridgeOpen) {
        ctx.save();
        ctx.shadowBlur = 25;
        ctx.shadowColor = "#45dfff";

        ctx.fillStyle = "#245d7c";
        ctx.fillRect(PIT_LEFT, FLOOR - 13, PIT_RIGHT - PIT_LEFT, 13);

        ctx.fillStyle = "#74f3ff";
        ctx.fillRect(PIT_LEFT, FLOOR - 13, PIT_RIGHT - PIT_LEFT, 4);

        ctx.restore();

        for (let i = 0; i < 7; i++) {
            ctx.fillStyle = "#c3fbff";
            ctx.fillRect(PIT_LEFT + i * 27 + 5, FLOOR - 9, 3, 7);
        }
    } else {
        ctx.textAlign = "center";
        ctx.font = "bold 13px Orbitron, sans-serif";
        ctx.fillStyle = "#ffd16b";
        ctx.fillText("BRIDGE LOCKED", 595, 425);
    }

    // Exit
    ctx.save();
    ctx.shadowBlur = 18;
    ctx.shadowColor = captured ? "#64ffbf" : "#ff9b48";

    ctx.fillStyle = captured ? "#64ffbf" : "#ff9b48";
    ctx.fillRect(906, 360, 35, 90);

    ctx.fillStyle = "#171a2c";
    ctx.fillRect(914, 370, 19, 80);

    ctx.restore();

    ctx.textAlign = "center";
    ctx.font = "bold 13px Orbitron, sans-serif";
    ctx.fillStyle = captured ? "#64ffbf" : "#ffcf86";
    ctx.fillText("EXIT", 923, 345);
}

// ==========================================
// PADS
// ==========================================

function drawPads() {
    pads.forEach(pad => {
        ctx.save();

        ctx.shadowBlur = 18;
        ctx.shadowColor = pad.color;

        ctx.fillStyle = "#1b2338";
        ctx.fillRect(pad.x - 31, FLOOR - 15, 62, 15);

        ctx.strokeStyle = pad.filled ? pad.color : "#8491a9";
        ctx.lineWidth = 3;
        ctx.strokeRect(pad.x - 26, FLOOR - 40, 52, 25);

        ctx.restore();

        ctx.textAlign = "center";
        ctx.font = "bold 11px Arial";
        ctx.fillStyle = pad.color;

        ctx.fillText(
            pad.filled ? "ACTIVE ✓" : pad.required,
            pad.x,
            FLOOR - 50
        );

        if (pad.filled) {
            ctx.fillStyle = pad.color;
            ctx.fillRect(pad.x - 16, FLOOR - 35, 32, 15);
        }
    });
}

// ==========================================
// ENERGY BLOCKS
// ==========================================

function drawBlocks() {
    blocks.forEach(block => {
        if (block.placed) return;

        const bob = Math.sin(animationTime * 3 + block.x) * 4;

        ctx.save();
        ctx.translate(block.x, block.y + bob);

        ctx.shadowBlur = 22;
        ctx.shadowColor = block.color;
        ctx.fillStyle = block.color;
        ctx.fillRect(-12, -12, 24, 24);

        ctx.shadowBlur = 0;
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2;
        ctx.strokeRect(-12, -12, 24, 24);

        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 11px Arial";
        ctx.textAlign = "center";
        ctx.fillText(block.polarity[0], 0, 4);

        ctx.restore();
    });

    if (player.carrying) {
        ctx.save();

        ctx.shadowBlur = 20;
        ctx.shadowColor = player.carrying.color;
        ctx.fillStyle = player.carrying.color;

        ctx.fillRect(player.x + 5, player.y - 27, 20, 20);

        ctx.restore();
    }
}

// ==========================================
// PLAYER
// ==========================================

function drawPlayer() {
    const x = player.x;
    const y = player.y;

    if (
        player.invincible > 0 &&
        Math.floor(animationTime * 12) % 2 === 0
    ) {
        return;
    }

    // Shadow
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.beginPath();
    ctx.ellipse(x + 15, FLOOR, 18, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Backpack
    ctx.fillStyle = "#ff9e42";
    ctx.fillRect(x - 2, y + 16, 8, 17);

    // Body
    ctx.save();
    ctx.shadowBlur = 12;
    ctx.shadowColor = "#40dfff";
    ctx.fillStyle = "#35b8eb";
    ctx.fillRect(x + 4, y + 13, 22, 25);
    ctx.restore();

    // Head
    ctx.fillStyle = "#f1c7a2";
    ctx.beginPath();
    ctx.arc(x + 15, y + 9, 11, 0, Math.PI * 2);
    ctx.fill();

    // Hair
    ctx.fillStyle = "#29243a";
    ctx.fillRect(x + 6, y - 1, 18, 5);

    // Eye
    ctx.fillStyle = "#15172b";
    ctx.fillRect(player.facing > 0 ? x + 20 : x + 7, y + 7, 3, 3);

    // Walking legs
    const step = player.vx !== 0
        ? Math.sin(animationTime * 14) * 3
        : 0;

    ctx.fillStyle = "#172c49";
    ctx.fillRect(x + 5, y + 34, 8, 9 + step);
    ctx.fillRect(x + 18, y + 34, 8, 9 - step);
}

// ==========================================
// APERTURE
// ==========================================

function drawAperture() {
    const x = 780;
    const y = 225;

    ctx.save();
    ctx.translate(x, y);

    ctx.shadowBlur = 28;
    ctx.shadowColor = captured ? "#5dffca" : "#ff963d";

    ctx.strokeStyle = captured ? "#5dffca" : "#ff9c45";
    ctx.lineWidth = 9;

    ctx.beginPath();
    ctx.arc(0, 0, 67, 0, Math.PI * 2);
    ctx.stroke();

    ctx.shadowBlur = 0;

    // Rotating iris
    for (let i = 0; i < 6; i++) {
        const angle = i * Math.PI / 3 + animationTime * 0.35;

        ctx.save();
        ctx.rotate(angle);

        ctx.fillStyle = "#5a6682";
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(40, -13);
        ctx.lineTo(55, 0);
        ctx.lineTo(40, 13);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = "#bdcce4";
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.restore();
    }

    ctx.fillStyle = captured ? "#5dffca" : "#263b60";
    ctx.beginPath();
    ctx.arc(0, 0, 21, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    ctx.textAlign = "center";
    ctx.font = "bold 13px Orbitron, sans-serif";
    ctx.fillStyle = captured ? "#5dffca" : "#ffffff";

    ctx.fillText(captured ? "CAPTURED" : "APERTURE", x, 137);
}

// ==========================================
// VENT
// ==========================================

function drawVent() {
    if (!vent.active) return;

    ctx.save();

    ctx.shadowBlur = 20;
    ctx.shadowColor = "#ff4c25";
    ctx.fillStyle = "#e94b26";

    ctx.beginPath();
    ctx.ellipse(vent.x, FLOOR - 8, 25, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#ffad39";
    ctx.beginPath();
    ctx.moveTo(vent.x - 12, FLOOR - 13);
    ctx.lineTo(vent.x, FLOOR - 75);
    ctx.lineTo(vent.x + 12, FLOOR - 13);
    ctx.fill();

    ctx.restore();

    ctx.textAlign = "center";
    ctx.fillStyle = "#ffffff";
    ctx.font = "11px Arial";
    ctx.fillText("MOVING VENT", vent.x, FLOOR - 85);
}

// ==========================================
// PARTICLES
// ==========================================

function drawParticles() {
    particles.forEach(p => {
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
    });

    ctx.globalAlpha = 1;
}

// ==========================================
// ON-SCREEN HINTS
// ==========================================

function drawHints() {
    ctx.textAlign = "center";
    ctx.font = "12px Rajdhani, sans-serif";
    ctx.fillStyle = "rgba(255,255,255,0.85)";

    if (!bridgeOpen) {
        ctx.fillText(
            player.carrying
                ? "CARRYING " + player.carrying.polarity + " - FIND ITS MATCHING PAD"
                : "WALK TO A CRYSTAL AND PRESS E TO COLLECT",
            480,
            510
        );
    } else if (!captured) {
        ctx.fillText(
            "CROSS THE ENERGY BRIDGE - STAND NEAR THE APERTURE AND PRESS SPACE",
            480,
            510
        );
    } else {
        ctx.fillText(
            "APERTURE READY - REACH THE EXIT ON THE RIGHT!",
            480,
            510
        );
    }
}

// ==========================================
// RENDER
// ==========================================

function draw() {
    ctx.clearRect(0, 0, W, H);

    drawBackground();
    drawWorld();
    drawPads();
    drawBlocks();
    drawVent();
    drawAperture();
    drawPlayer();
    drawParticles();
    drawHints();
}

// ==========================================
// HUD
// ==========================================

function updateHUD() {
    $("level").textContent = String(level).padStart(2, "0");
    $("score").textContent = String(score).padStart(4, "0");
    $("time").textContent = Math.ceil(time);
    $("lives").textContent = "♥ ".repeat(Math.max(0, lives));

    $("bridge").textContent = bridgeOpen ? "OPEN" : "LOCKED";
    $("bridge").classList.toggle("open", bridgeOpen);
}

function updateObjectives() {
    const redPlaced = pads.some(
        pad => pad.required === "RED" && pad.filled
    );

    const bluePlaced = pads.some(
        pad => pad.required === "BLUE" && pad.filled
    );

    setObjective("objective1", redPlaced, "RED crystal placed");
    setObjective("objective2", bluePlaced, "BLUE crystal placed");
    setObjective("objective3", bridgeOpen, "Energy bridge activated");
    setObjective("objective4", captured, "Aperture captured - reach exit");
}

function setObjective(id, completed, label) {
    const element = $(id);

    element.textContent = (completed ? "✓ " : "○ ") + label;
    element.classList.toggle("done", completed);
}

function showMessage(message) {
    $("missionText").textContent = message;
    messageTimer = 3;
}

// ==========================================
// UPDATE
// ==========================================

function update(dt) {
    animationTime += dt;

    updatePlayer(dt);

    if (!running) return;

    updateVent(dt);
    updateFocus(dt);
    updateParticles(dt);

    time -= dt;

    if (messageTimer > 0) {
        messageTimer -= dt;

        if (messageTimer <= 0) {
            $("missionText").textContent = LEVELS[level - 1].mission;
        }
    }

    if (time <= 0) {
        time = 0;
        endGame(false);
        return;
    }

    if (captured && player.x > 880 && !gameWon) {
        endGame(true);
        return;
    }

    updateHUD();
}

// ==========================================
// MAIN LOOP
// ==========================================

function gameLoop(timestamp) {
    if (!running || paused) {
        animationFrame = null;
        return;
    }

    const dt = Math.min((timestamp - lastTime) / 1000, 0.035);
    lastTime = timestamp;

    update(dt);
    draw();

    if (running && !paused) {
        animationFrame = requestAnimationFrame(gameLoop);
    } else {
        animationFrame = null;
    }
}

// ==========================================
// INITIALIZE
// ==========================================

setupLevel();
draw();

$("missionStatus").textContent = "READY TO START";
