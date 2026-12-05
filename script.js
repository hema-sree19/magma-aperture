
"use strict";

// ==========================================
// MAGMA APERTURE - MAIN GAME ENGINE
// ==========================================

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const $ = id => document.getElementById(id);

const W = canvas.width;
const H = canvas.height;
const FLOOR = 450;

const PIT_LEFT = 500;
const PIT_RIGHT = 690;

let level = 1;
let score = 0;
let lives = 3;
let time = 120;

let running = false;
let paused = false;
let gameOver = false;
let gameWon = false;
let bridgeOpen = false;
let captured = false;

let lastTime = 0;
let animationTime = 0;
let focus = 0.5;
let focusDirection = 1;

const keys = {};
const particles = [];

const player = {
    x: 65,
    y: FLOOR - 42,
    w: 30,
    h: 42,
    vx: 0,
    vy: 0,
    speed: 250,
    jump: -450,
    onGround: false,
    facing: 1,
    carrying: null,
    invincible: 0
};

let blocks = [];
let pads = [];

let vent = {
    x: 570,
    direction: 1,
    active: false,
    timer: 0
};

// ==========================================
// LEVEL DATA
// ==========================================

function setupLevel() {

    time = level === 1 ? 120 : 110;

    bridgeOpen = false;
    captured = false;
    gameOver = false;
    gameWon = false;

    player.x = 65;
    player.y = FLOOR - player.h;
    player.vx = 0;
    player.vy = 0;
    player.carrying = null;
    player.invincible = 1.5;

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
    vent.timer = 0;
    vent.active = level === 2;

    particles.length = 0;

    focus = 0.5;
    focusDirection = 1;

    updateHUD();
    updateObjectives();

    $("missionText").textContent =
        level === 1
        ? "Collect the RED and BLUE blocks to activate the bridge."
        : "Watch the moving vents and reach the aperture safely.";

    $("missionStatus").textContent =
        level === 1 ? "TUTORIAL CHAMBER" : "HIGH PRESSURE ZONE";
}

// ==========================================
// GAME START
// ==========================================

function startGame() {

    level = 1;
    score = 0;
    lives = 3;

    running = true;
    paused = false;
    gameOver = false;
    gameWon = false;

    $("menuOverlay").classList.add("hidden");
    $("pauseOverlay").classList.add("hidden");
    $("resultOverlay").classList.add("hidden");

    setupLevel();

    lastTime = performance.now();
    requestAnimationFrame(gameLoop);
}

function loadNextLevel() {

    if (level === 1 && gameWon) {

        level = 2;
        running = true;
        paused = false;

        $("resultOverlay").classList.add("hidden");

        setupLevel();

        lastTime = performance.now();
        requestAnimationFrame(gameLoop);
    }
}

function restartCurrentLevel() {

    if (level === 1) {
        startGame();
        return;
    }

    lives = 3;
    setupLevel();

    running = true;
    paused = false;

    $("resultOverlay").classList.add("hidden");

    lastTime = performance.now();
    requestAnimationFrame(gameLoop);
}

// ==========================================
// KEYBOARD INPUT
// ==========================================

window.addEventListener("keydown", e => {

    if ([
        "ArrowLeft",
        "ArrowRight",
        "ArrowUp",
        "Space"
    ].includes(e.code)) {
        e.preventDefault();
    }

    if (keys[e.code]) return;

    keys[e.code] = true;

    if (e.code === "KeyR") {
        if (gameOver || gameWon || !running) {
            restartCurrentLevel();
        }
    }

    if (e.code === "KeyP" && running) {
        togglePause();
    }

    if (!running || paused || gameOver || gameWon) return;

    if (e.code === "KeyE") {
        interact();
    }

    if (e.code === "Space") {
        captureSilhouette();
    }

});

window.addEventListener("keyup", e => {
    keys[e.code] = false;
});

window.addEventListener("blur", () => {
    if (running && !paused) {
        togglePause();
    }
});

// ==========================================
// PAUSE SYSTEM
// ==========================================

function togglePause() {

    if (!running || gameOver || gameWon) return;

    paused = !paused;

    $("pauseOverlay").classList.toggle("hidden", !paused);

    if (!paused) {
        lastTime = performance.now();
        requestAnimationFrame(gameLoop);
    }
}

// ==========================================
// MOBILE CONTROLS
// ==========================================

function mobileControl(buttonId, key) {

    const button = $(buttonId);

    button.addEventListener("pointerdown", e => {
        e.preventDefault();
        keys[key] = true;
    });

    button.addEventListener("pointerup", () => {
        keys[key] = false;
    });

    button.addEventListener("pointerleave", () => {
        keys[key] = false;
    });

    button.addEventListener("pointercancel", () => {
        keys[key] = false;
    });
}

mobileControl("leftBtn", "ArrowLeft");
mobileControl("rightBtn", "ArrowRight");

$("jumpBtn").addEventListener("pointerdown", e => {
    e.preventDefault();

    if (running && !paused && player.onGround) {
        player.vy = player.jump;
        player.onGround = false;
    }
});

$("interactBtn").addEventListener("pointerdown", e => {
    e.preventDefault();

    if (running && !paused) interact();
});

$("captureBtn").addEventListener("pointerdown", e => {
    e.preventDefault();

    if (running && !paused) captureSilhouette();
});

// ==========================================
// BUTTON EVENTS
// ==========================================

$("playBtn").addEventListener("click", startGame);
$("resumeBtn").addEventListener("click", togglePause);
$("resultBtn").addEventListener("click", () => {

    if (level === 1 && gameWon) {
        loadNextLevel();
    } else if (gameOver) {
        restartCurrentLevel();
    } else if (level === 2 && gameWon) {
        startGame();
    }
});

// ==========================================
// BLOCK INTERACTION
// ==========================================

function interact() {

    if (!player.carrying) {

        let nearest = null;
        let minDistance = 65;

        blocks.forEach(block => {

            if (block.placed) return;

            const d = Math.abs(
                player.x + player.w / 2 - block.x
            );

            if (d < minDistance) {
                minDistance = d;
                nearest = block;
            }
        });

        if (nearest) {

            player.carrying = nearest;

            showMessage(
                nearest.polarity + " ENERGY BLOCK COLLECTED!"
            );

            updateObjectives();

        } else {

            showMessage("Move closer to an energy block.");
        }

    } else {

        let nearestPad = null;
        let minDistance = 65;

        pads.forEach(pad => {

            if (pad.filled) return;

            const d = Math.abs(
                player.x + player.w / 2 - pad.x
            );

            if (d < minDistance) {
                minDistance = d;
                nearestPad = pad;
            }
        });

        if (!nearestPad) {
            showMessage("Move closer to a polarity pad.");
            return;
        }

        if (player.carrying.polarity !== nearestPad.required) {
            showMessage("Wrong polarity! Find the matching pad.");
            return;
        }

        nearestPad.filled = true;
        player.carrying.placed = true;

        player.carrying.x = nearestPad.x;
        player.carrying.y = FLOOR - 12;

        player.carrying = null;

        score += 100;

        createParticles(
            nearestPad.x,
            FLOOR - 30,
            nearestPad.color,
            20
        );

        showMessage("POLARITY MATCH! +100 POINTS");

        updateObjectives();
        checkBridge();
    }

    updateHUD();
}

// ==========================================
// BRIDGE SYSTEM
// ==========================================

function checkBridge() {

    if (!pads.every(pad => pad.filled)) return;

    if (!bridgeOpen) {

        bridgeOpen = true;
        score += 200;

        createParticles(590, FLOOR - 20, "#54eaff", 55);

        showMessage("ENERGY BRIDGE ACTIVATED!");

        $("missionText").textContent =
            "Bridge activated! Reach the glowing aperture.";

        updateObjectives();
        updateHUD();
    }
}

// ==========================================
// APERTURE CAPTURE
// ==========================================

function captureSilhouette() {

    if (!bridgeOpen) {
        showMessage("Activate the bridge first!");
        return;
    }

    if (captured) {
        showMessage("Silhouette already captured. Reach the exit!");
        return;
    }

    const distance = Math.abs(
        player.x + player.w / 2 - 780
    );

    if (distance > 95) {
        showMessage("Move closer to the aperture!");
        return;
    }

    if (focus >= 0.42 && focus <= 0.58) {

        captured = true;
        score += 300;

        createParticles(780, 220, "#6cfff0", 55);

        showMessage("SHARP SILHOUETTE CAPTURED! +300");

        $("missionText").textContent =
            "Capture successful! Reach the exit on the right.";

        updateObjectives();

    } else {

        showMessage("Wait for the focus indicator to enter the green zone!");
    }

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

    // Block movement through locked lava pit.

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
    }

    // Jump.

    if (
        (keys.ArrowUp || keys.KeyW) &&
        player.onGround
    ) {
        player.vy = player.jump;
        player.onGround = false;
    }

    // Gravity.

    player.vy += 1100 * dt;
    player.y += player.vy * dt;

    const centerX = player.x + player.w / 2;

    const onLeftPlatform =
        centerX < PIT_LEFT &&
        player.y + player.h >= FLOOR;

    const onRightPlatform =
        centerX > PIT_RIGHT &&
        player.y + player.h >= FLOOR;

    const onBridge =
        bridgeOpen &&
        centerX >= PIT_LEFT &&
        centerX <= PIT_RIGHT &&
        player.y + player.h >= FLOOR;

    if (onLeftPlatform || onRightPlatform || onBridge) {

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

    // Carry block above player.

    if (player.carrying) {

        player.carrying.x = player.x + player.w / 2;
        player.carrying.y = player.y - 13;
    }
}

// ==========================================
// VOLCANIC VENT
// ==========================================

function updateVent(dt) {

    if (!vent.active || !bridgeOpen) return;

    vent.timer += dt;

    vent.x += vent.direction * 135 * dt;

    if (vent.x > 670) {
        vent.direction = -1;
    }

    if (vent.x < 525) {
        vent.direction = 1;
    }

    // Safe zone around the vent.

    const playerCenter = player.x + player.w / 2;

    const closeToVent =
        Math.abs(playerCenter - vent.x) < 30;

    const nearFloor =
        player.y + player.h > FLOOR - 90;

    if (
        closeToVent &&
        nearFloor &&
        player.invincible <= 0
    ) {
        loseLife();
    }
}

// ==========================================
// LIFE SYSTEM
// ==========================================

function loseLife() {

    if (player.invincible > 0 || gameOver) return;

    lives--;

    player.invincible = 1.5;
    player.x = 450;
    player.y = FLOOR - player.h;
    player.vy = 0;

    showMessage("VENT HIT! BE CAREFUL!");

    updateHUD();

    if (lives <= 0) {

        endGame(false);

    } else {

        createParticles(player.x, player.y, "#ff7445", 20);
    }
}

// ==========================================
// WIN / LOSE
// ==========================================

function endGame(won) {

    running = false;
    paused = false;

    gameWon = won;
    gameOver = !won;

    $("resultOverlay").classList.remove("hidden");

    if (won) {

        score += 500;

        $("resultIcon").textContent = "🏆";

        $("resultTitle").textContent =
            level === 1 ? "LEVEL 1 COMPLETE!" : "MISSION COMPLETE!";

        $("resultDescription").textContent =
            "Excellent work! Final score: " + score;

        $("resultBtn").textContent =
            level === 1 ? "NEXT LEVEL →" : "PLAY AGAIN";

    } else {

        $("resultIcon").textContent = "🌋";
        $("resultTitle").textContent = "MISSION FAILED";

        $("resultDescription").textContent =
            "The volcanic chamber defeated you. Score: " + score;

        $("resultBtn").textContent = "RETRY LEVEL";
    }

    updateHUD();
}

// ==========================================
// FOCUS SYSTEM
// ==========================================

function updateFocus(dt) {

    focus += focusDirection * dt * 0.75;

    if (focus >= 1) {
        focus = 1;
        focusDirection = -1;
    }

    if (focus <= 0) {
        focus = 0;
        focusDirection = 1;
    }

    $("focusIndicator").style.left =
        (focus * 100) + "%";

    const inZone = focus >= 0.42 && focus <= 0.58;

    $("focusLabel").textContent =
        inZone ? "PERFECT FOCUS" : "CALIBRATING";

    $("focusLabel").style.color =
        inZone ? "#5dffb0" : "#ffad55";
}

// ==========================================
// TIMER
// ==========================================

function updateTimer(dt) {

    time -= dt;

    if (time <= 0) {

        time = 0;
        endGame(false);
    }
}

// ==========================================
// PARTICLES
// ==========================================

function createParticles(x, y, color, count) {

    for (let i = 0; i < count; i++) {

        const angle = Math.random() * Math.PI * 2;
        const speed = 35 + Math.random() * 140;

        particles.push({
            x,
            y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            life: 0.6 + Math.random() * 1,
            maxLife: 1.6,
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
// DRAW BACKGROUND
// ==========================================

function drawBackground() {

    const gradient = ctx.createLinearGradient(0, 0, 0, H);

    gradient.addColorStop(0, "#10172c");
    gradient.addColorStop(0.55, "#282039");
    gradient.addColorStop(1, "#4b1d22");

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, W, H);

    // Mountains.

    for (let i = 0; i < 9; i++) {

        const x = i * 125 - 30;

        ctx.fillStyle =
            i % 2 === 0 ? "#29283d" : "#343047";

        ctx.beginPath();
        ctx.moveTo(x, 350);
        ctx.lineTo(x + 65, 155 + (i % 3) * 24);
        ctx.lineTo(x + 145, 350);
        ctx.closePath();
        ctx.fill();
    }

    // Volcano glow.

    const glow = ctx.createRadialGradient(
        450, 350, 5,
        450, 350, 330
    );

    glow.addColorStop(0, "rgba(255,80,25,0.18)");
    glow.addColorStop(1, "rgba(255,50,20,0)");

    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // Floating embers.

    for (let i = 0; i < 35; i++) {

        const x = (i * 83 + animationTime * 18) % W;
        const y = (
            H - ((i * 47 + animationTime * 27) % 420)
        );

        ctx.fillStyle = "#ff9a46";
        ctx.globalAlpha = 0.3 + Math.sin(animationTime + i) * 0.2;

        ctx.beginPath();
        ctx.arc(x, y, 2, 0, Math.PI * 2);
        ctx.fill();
    }

    ctx.globalAlpha = 1;
}

// ==========================================
// DRAW WORLD
// ==========================================

function drawWorld() {

    // Platforms.

    ctx.fillStyle = "#393447";

    ctx.fillRect(0, FLOOR, PIT_LEFT, H - FLOOR);
    ctx.fillRect(PIT_RIGHT, FLOOR, W - PIT_RIGHT, H - FLOOR);

    ctx.fillStyle = "#ff8134";

    ctx.fillRect(0, FLOOR, PIT_LEFT, 5);
    ctx.fillRect(PIT_RIGHT, FLOOR, W - PIT_RIGHT, 5);

    // Lava.

    const lava = ctx.createLinearGradient(
        0, FLOOR, 0, H
    );

    lava.addColorStop(0, "#ff842e");
    lava.addColorStop(0.5, "#ed4220");
    lava.addColorStop(1, "#761b1b");

    ctx.fillStyle = lava;

    ctx.fillRect(
        PIT_LEFT,
        FLOOR,
        PIT_RIGHT - PIT_LEFT,
        H - FLOOR
    );

    // Animated lava bubbles.

    for (let i = 0; i < 12; i++) {

        const x = PIT_LEFT + i * 16;

        const y =
            FLOOR + 20 +
            Math.sin(animationTime * 4 + i) * 7;

        ctx.fillStyle = "#ffd16a";

        ctx.beginPath();
        ctx.arc(x, y, 3 + Math.sin(animationTime + i), 0, Math.PI * 2);
        ctx.fill();
    }

    // Energy bridge.

    if (bridgeOpen) {

        ctx.shadowBlur = 22;
        ctx.shadowColor = "#45dfff";

        ctx.fillStyle = "#245d7c";
        ctx.fillRect(
            PIT_LEFT,
            FLOOR - 13,
            PIT_RIGHT - PIT_LEFT,
            13
        );

        ctx.fillStyle = "#74f3ff";
        ctx.fillRect(
            PIT_LEFT,
            FLOOR - 13,
            PIT_RIGHT - PIT_LEFT,
            4
        );

        ctx.shadowBlur = 0;

        for (let i = 0; i < 7; i++) {

            ctx.fillStyle = "#c3fbff";

            ctx.fillRect(
                PIT_LEFT + i * 27 + 5,
                FLOOR - 9,
                3,
                7
            );
        }

    } else {

        ctx.fillStyle = "#ffd16b";
        ctx.font = "bold 14px Orbitron";
        ctx.textAlign = "center";

        ctx.fillText("BRIDGE LOCKED", 595, 425);
    }

    // Exit marker.

    ctx.fillStyle = captured ? "#64ffbf" : "#ff9b48";
    ctx.font = "bold 12px Orbitron";
    ctx.textAlign = "center";

    ctx.fillText("EXIT", 920, 420);

    ctx.fillRect(916, 428, 8, 22);
}

// ==========================================
// DRAW PADS
// ==========================================

function drawPads() {

    pads.forEach(pad => {

        ctx.shadowBlur = 15;
        ctx.shadowColor = pad.color;

        ctx.fillStyle = "#1b2338";
        ctx.fillRect(pad.x - 31, FLOOR - 15, 62, 15);

        ctx.strokeStyle = pad.filled ? pad.color : "#8491a9";
        ctx.lineWidth = 3;

        ctx.strokeRect(
            pad.x - 26,
            FLOOR - 40,
            52,
            25
        );

        ctx.shadowBlur = 0;

        ctx.fillStyle = pad.color;
        ctx.font = "bold 11px Arial";
        ctx.textAlign = "center";

        ctx.fillText(
            pad.filled ? "ACTIVE" : pad.required,
            pad.x,
            FLOOR - 50
        );

        if (pad.filled) {

            ctx.fillStyle = pad.color;
            ctx.fillRect(
                pad.x - 16,
                FLOOR - 35,
                32,
                15
            );
        }
    });
}

// ==========================================
// DRAW BLOCKS
// ==========================================

function drawBlocks() {

    blocks.forEach(block => {

        if (block.placed) return;

        ctx.shadowBlur = 20;
        ctx.shadowColor = block.color;

        ctx.fillStyle = block.color;

        ctx.fillRect(
            block.x - 12,
            block.y - 12,
            24,
            24
        );

        ctx.shadowBlur = 0;

        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2;

        ctx.strokeRect(
            block.x - 12,
            block.y - 12,
            24,
            24
        );

        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 10px Arial";
        ctx.textAlign = "center";

        ctx.fillText(
            block.polarity[0],
            block.x,
            block.y + 4
        );
    });

    // Carried block.

    if (player.carrying) {

        ctx.shadowBlur = 18;
        ctx.shadowColor = player.carrying.color;

        ctx.fillStyle = player.carrying.color;

        ctx.fillRect(
            player.x + 5,
            player.y - 28,
            20,
            20
        );

        ctx.shadowBlur = 0;
    }
}

// ==========================================
// DRAW PLAYER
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

    // Shadow.

    ctx.fillStyle = "rgba(0,0,0,0.35)";

    ctx.beginPath();
    ctx.ellipse(
        x + 15,
        FLOOR,
        18,
        5,
        0,
        0,
        Math.PI * 2
    );
    ctx.fill();

    // Backpack.

    ctx.fillStyle = "#ff9e42";
    ctx.fillRect(x - 2, y + 16, 8, 17);

    // Body.

    ctx.shadowBlur = 12;
    ctx.shadowColor = "#40dfff";

    ctx.fillStyle = "#35b8eb";
    ctx.fillRect(x + 4, y + 13, 22, 25);

    ctx.shadowBlur = 0;

    // Head.

    ctx.fillStyle = "#f1c7a2";

    ctx.beginPath();
    ctx.arc(x + 15, y + 9, 11, 0, Math.PI * 2);
    ctx.fill();

    // Hair.

    ctx.fillStyle = "#29243a";

    ctx.fillRect(x + 6, y - 1, 18, 5);

    // Eye.

    ctx.fillStyle = "#15172b";

    ctx.fillRect(
        player.facing > 0 ? x + 20 : x + 7,
        y + 7,
        3,
        3
    );

    // Legs animation.

    const step = player.vx !== 0
        ? Math.sin(animationTime * 14) * 3
        : 0;

    ctx.fillStyle = "#172c49";

    ctx.fillRect(x + 5, y + 34, 8, 9 + step);
    ctx.fillRect(x + 18, y + 34, 8, 9 - step);
}

// ==========================================
// DRAW APERTURE
// ==========================================

function drawAperture() {

    const x = 780;
    const y = 225;

    ctx.save();
    ctx.translate(x, y);

    ctx.shadowBlur = 25;
    ctx.shadowColor = captured ? "#5dffca" : "#ff963d";

    ctx.strokeStyle = captured ? "#5dffca" : "#ff9c45";
    ctx.lineWidth = 9;

    ctx.beginPath();
    ctx.arc(0, 0, 67, 0, Math.PI * 2);
    ctx.stroke();

    ctx.shadowBlur = 0;

    // Rotating iris blades.

    for (let i = 0; i < 6; i++) {

        const angle =
            i * Math.PI / 3 + animationTime * 0.35;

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

    // Inner lens.

    ctx.fillStyle = captured ? "#5dffca" : "#263b60";

    ctx.beginPath();
    ctx.arc(0, 0, 21, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    ctx.textAlign = "center";
    ctx.font = "bold 14px Orbitron";

    ctx.fillStyle = captured ? "#5dffca" : "#ffffff";

    ctx.fillText(
        captured ? "CAPTURED" : "APERTURE",
        x,
        137
    );

    // Focus meter.

    ctx.fillStyle = "#ffffff";
    ctx.font = "12px Arial";

    ctx.fillText("OPTICAL FOCUS", x, 310);
}

// ==========================================
// DRAW VENT
// ==========================================

function drawVent() {

    if (!vent.active) return;

    ctx.shadowBlur = 18;
    ctx.shadowColor = "#ff4c25";

    ctx.fillStyle = "#e94b26";

    ctx.beginPath();

    ctx.ellipse(
        vent.x,
        FLOOR - 8,
        25,
        11,
        0,
        0,
        Math.PI * 2
    );

    ctx.fill();

    ctx.fillStyle = "#ffad39";

    ctx.beginPath();

    ctx.moveTo(vent.x - 12, FLOOR - 13);
    ctx.lineTo(vent.x, FLOOR - 75);
    ctx.lineTo(vent.x + 12, FLOOR - 13);

    ctx.fill();

    ctx.shadowBlur = 0;

    ctx.fillStyle = "#ffffff";
    ctx.font = "11px Arial";
    ctx.textAlign = "center";

    ctx.fillText("MOVING VENT", vent.x, FLOOR - 85);
}

// ==========================================
// DRAW PARTICLES
// ==========================================

function drawParticles() {

    particles.forEach(p => {

        ctx.globalAlpha = Math.max(
            0,
            p.life / p.maxLife
        );

        ctx.fillStyle = p.color;

        ctx.beginPath();

        ctx.arc(
            p.x,
            p.y,
            p.size,
            0,
            Math.PI * 2
        );

        ctx.fill();
    });

    ctx.globalAlpha = 1;
}

// ==========================================
// HUD UPDATE
// ==========================================

function updateHUD() {

    $("level").textContent =
        String(level).padStart(2, "0");

    $("score").textContent =
        String(score).padStart(4, "0");

    $("time").textContent = Math.ceil(time);

    $("lives").textContent =
        "♥ ".repeat(Math.max(0, lives));

    $("bridge").textContent =
        bridgeOpen ? "OPEN" : "LOCKED";

    $("bridge").classList.toggle(
        "open",
        bridgeOpen
    );
}

// ==========================================
// OBJECTIVE UPDATE
// ==========================================

function updateObjectives() {

    const redPlaced = pads.some(
        pad => pad.required === "RED" && pad.filled
    );

    const bluePlaced = pads.some(
        pad => pad.required === "BLUE" && pad.filled
    );

    setObjective(
        "objective1",
        redPlaced,
        "RED polarity block placed"
    );

    setObjective(
        "objective2",
        bluePlaced,
        "BLUE polarity block placed"
    );

    setObjective(
        "objective3",
        bridgeOpen,
        "Energy bridge activated"
    );

    setObjective(
        "objective4",
        captured,
        "Silhouette captured"
    );
}

function setObjective(id, completed, label) {

    const element = $(id);

    element.textContent =
        (completed ? "✓ " : "○ ") + label;

    element.classList.toggle("done", completed);
}

// ==========================================
// MESSAGE SYSTEM
// ==========================================

function showMessage(message) {

    $("missionText").textContent = message;
}

// ==========================================
// MAIN UPDATE
// ==========================================

function update(dt) {

    animationTime += dt;

    updatePlayer(dt);

    if (!running) return;

    updateVent(dt);
    updateFocus(dt);
    updateParticles(dt);
    updateTimer(dt);

    // Exit detection.

    if (
        captured &&
        player.x > 870 &&
        !gameWon &&
        running
    ) {
        endGame(true);
    }

    updateHUD();
}

// ==========================================
// MAIN RENDER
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
}

// ==========================================
// GAME LOOP
// ==========================================

function gameLoop(timestamp) {

    if (!running || paused) return;

    const dt = Math.min(
        (timestamp - lastTime) / 1000,
        0.035
    );

    lastTime = timestamp;

    update(dt);
    draw();

    if (running && !paused) {
        requestAnimationFrame(gameLoop);
    }
}

// ==========================================
// INITIALIZE
// ==========================================

setupLevel();
draw();

$("missionStatus").textContent = "READY TO START";

