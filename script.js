
const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const W = 900;
const H = 500;

const $ = id => document.getElementById(id);

let level = 1;
let score = 0;
let hp = 100;
let time = 90;

let running = false;
let frame = 0;

let player;
let crystals = [];
let enemies = [];
let traps = [];
let particles = [];
let boss = null;

let angle = 0;
let focused = false;
let bridge = false;
let gate = false;
let energy = 100;

let dashCooldown = 0;
let lavaWave = 0;
let lastTime = 0;
let accumulator = 0;

let keys = {};
let message = "Collect the crystals!";

const stages = [
 {
  name: "EMBER CAVERN",
  time: 90,
  crystals: 2,
  enemies: 1,
  traps: 0
 },
 {
  name: "CRUSTFALL TEMPLE",
  time: 100,
  crystals: 3,
  enemies: 2,
  traps: 3
 },
 {
  name: "MAGMA CORE",
  time: 120,
  crystals: 3,
  enemies: 0,
  traps: 4
 }
];

function hud() {
 $("level").textContent = level;
 $("score").textContent = score;
 $("hp").textContent = hp;
 $("time").textContent = Math.max(0, Math.ceil(time));

 $("objective").textContent = stages[level-1].name;
 $("message").textContent = message;

 $("energyBar").style.width = energy + "%";
}

function loadLevel() {
 const s = stages[level-1];

 time = s.time;

 player = {
  x: 65,
  y: 380,
  vx: 0,
  vy: 0,
  w: 26,
  h: 36,
  jumps: 0,
  face: 1,
  inv: 0
 };

 angle = 0;
 focused = false;
 bridge = false;
 gate = false;
 energy = 100;
 dashCooldown = 0;
 lavaWave = 0;

 crystals = [
  {x:230,y:405,type:"red",got:false},
  {x:700,y:405,type:"blue",got:false},
  {x:470,y:300,type:"red",got:false}
 ].slice(0,s.crystals);

 enemies = [];

 for(let i=0;i<s.enemies;i++) {
  enemies.push({
   x:650+i*100,
   y:415,
   speed:1+i*.4
  });
 }

 traps = [];

 for(let i=0;i<s.traps;i++) {
  traps.push({
   x:180+i*210,
   y:410,
   phase:i*2
  });
 }

 particles = [];

 boss = level===3
 ? {x:740,y:355,hp:5,max:5,attack:0}
 : null;

 message = "Collect the crystals!";
 hud();
}

function startGame() {
 level = 1;
 score = 0;
 hp = 100;
 running = true;

 $("startScreen").classList.add("hidden");
 $("endScreen").classList.add("hidden");

 loadLevel();
}

function restart() {
 if(!running) {
  startGame();
  return;
 }

 hp = 100;
 loadLevel();
}

function turn(d) {
 if(!running)return;

 angle += d*Math.PI/4;
 focused = false;

 message = "Aperture rotated!";
 hud();
}

function doFocus() {
 if(!running || energy<10)return;

 focused = !focused;

 if(focused) {
  angle = Math.round(angle/(Math.PI/2))*(Math.PI/2);
 }

 message = focused
 ? "Aperture focused!"
 : "Focus released!";

 hud();
}

function moveLeft() {
 if(running) {
  player.vx = -5;
  player.face = -1;
 }
}

function moveRight() {
 if(running) {
  player.vx = 5;
  player.face = 1;
 }
}

function jump() {
 if(!running)return;

 if(player.jumps<2) {
  player.vy = -10;
  player.jumps++;

  burst(player.x,player.y,"#ffb85b",8);
 }
}

function doDash() {
 if(!running || dashCooldown>0)return;

 player.vx = player.face*12;
 player.vy = -1;

 dashCooldown = 65;

 burst(player.x,player.y,"#ffad46",12);
}

function burst(x,y,color,n) {
 for(let i=0;i<n;i++) {
  let a = Math.random()*Math.PI*2;
  let s = 1+Math.random()*4;

  particles.push({
   x,y,
   vx:Math.cos(a)*s,
   vy:Math.sin(a)*s,
   life:30,
   color
  });
 }
}

function hit(d) {
 if(player.inv>0)return;

 hp -= d;
 player.inv = 65;

 burst(player.x,player.y,"#ff3523",14);

 message = "WARNING! AVOID THE HAZARDS!";

 if(hp<=0)finish(false);
}

function update() {
 if(!running)return;

 frame++;

 time -= 1/60;

 if(time<=0) {
  finish(false);
  return;
 }

 if(player.inv>0)player.inv--;
 if(dashCooldown>0)dashCooldown--;

 if(keys.left) {
  player.vx = -4.2;
  player.face = -1;
 }

 if(keys.right) {
  player.vx = 4.2;
  player.face = 1;
 }

 if(!keys.left&&!keys.right) {
  player.vx *= .78;
 }

 player.x += player.vx;

 player.vy += .42;
 player.y += player.vy;

 // Main ground
 if(player.y+player.h>=450) {
  player.y = 450-player.h;
  player.vy = 0;
  player.jumps = 0;
 }

 // Central platform
 if(
  player.x>320 &&
  player.x<580 &&
  player.y+player.h>=350 &&
  player.y+player.h<=370 &&
  player.vy>0
 ) {
  player.y = 350-player.h;
  player.vy = 0;
  player.jumps = 0;
 }

 player.x = Math.max(10,Math.min(880,player.x));

 // Crystal collection
 crystals.forEach(b=>{
  if(!b.got &&
  Math.hypot(player.x-b.x,player.y-b.y)<32) {

   b.got = true;
   score += 150;

   burst(
    b.x,b.y,
    b.type==="red"?"#ff5544":"#42aaff",
    22
   );

   message = b.type.toUpperCase()+" CRYSTAL COLLECTED!";
  }
 });

 const collected = crystals.every(b=>b.got);
 const aligned = Math.abs(Math.sin(angle))<.2;

 // Aperture bridge
 energy = Math.min(
  100,
  energy+(focused?-.18:.08)
 );

 if(energy<=0) {
  energy=0;
  focused=false;
 }

 if(
  collected &&
  focused &&
  aligned &&
  energy>5 &&
  !bridge
 ) {
  bridge=true;
  score+=300;

  burst(450,400,"#ffd477",35);

  message="MAGNETIC BRIDGE ACTIVATED!";
 }

 // Enemy movement
 enemies.forEach(e=>{
  if(player.x>e.x)e.x+=e.speed;
  else e.x-=e.speed;

  e.y=415+Math.sin(frame*.07)*4;

  if(
   Math.hypot(player.x-e.x,player.y-e.y)<35
  )hit(12);
 });

 // Moving traps
 traps.forEach(t=>{
  t.currentY=t.y+Math.sin(frame*.045+t.phase)*65;

  if(
   Math.hypot(player.x-t.x,player.y-t.currentY)<35
  )hit(15);
 });

 // Lava wave
 if(level===2) {
  lavaWave=(lavaWave+2.4)%1100;

  if(
   Math.abs(player.x-lavaWave)<30 &&
   player.y>370
  )hit(12);
 }

 // Boss fight
 if(boss) {
  boss.x=735+Math.sin(frame*.025)*65;
  boss.y=350+Math.sin(frame*.04)*22;

  boss.attack++;

  if(boss.attack>130) {
   boss.attack=0;

   if(Math.abs(player.x-boss.x)<90) {
    hit(18);
   }

   burst(boss.x-40,boss.y+20,"#ff6a25",10);
  }

  if(
   collected &&
   focused &&
   aligned &&
   Math.hypot(player.x-boss.x,player.y-boss.y)<230 &&
   frame%60===0 &&
   boss.hp>0
  ) {
   boss.hp--;
   score+=250;

   burst(boss.x,boss.y,"#ffc052",30);

   message="BOSS HIT! KEEP FOCUSING!";

   if(boss.hp<=0) {
    gate=true;
    score+=1000;
    message="MAGMA GUARDIAN DEFEATED!";
   }
  }
 }

 // Exit
 if(level<3&&bridge&&player.x>840) {
  gate=true;
 }

 if(level===3&&boss&&boss.hp<=0) {
  gate=true;
 }

 if(gate&&player.x>850) {
  if(level<3) {
   score+=500;
   level++;
   hp=Math.min(100,hp+25);

   loadLevel();
  } else {
   finish(true);
  }

  return;
 }

 particles.forEach(p=>{
  p.x+=p.vx;
  p.y+=p.vy;
  p.vy+=.08;
  p.life--;
 });

 particles=particles.filter(p=>p.life>0);

 if(frame%10===0)hud();
}

function background() {
 let g=ctx.createLinearGradient(0,0,0,H);

 g.addColorStop(0,"#111426");
 g.addColorStop(.7,"#351b28");
 g.addColorStop(1,"#70200f");

 ctx.fillStyle=g;
 ctx.fillRect(0,0,W,H);

 // Cave roof
 ctx.fillStyle="#181522";

 ctx.beginPath();
 ctx.moveTo(0,0);

 for(let x=0;x<=W;x+=35) {
  ctx.lineTo(x,65+Math.sin(x*.03)*18);
 }

 ctx.lineTo(W,0);
 ctx.fill();

 // Crystals in background
 for(let i=0;i<12;i++) {
  let x=(i*85+30)%W;
  let y=110+(i*57)%240;

  ctx.fillStyle="#ff5930";
  ctx.globalAlpha=.45;

  ctx.beginPath();
  ctx.moveTo(x,y);
  ctx.lineTo(x+12,y+30);
  ctx.lineTo(x-12,y+30);
  ctx.fill();

  ctx.globalAlpha=1;
 }

 // Lava
 ctx.fillStyle="#54150d";
 ctx.fillRect(0,465,W,35);

 ctx.shadowColor="#ff3d12";
 ctx.shadowBlur=22;

 ctx.fillStyle="#f33e12";

 ctx.beginPath();
 ctx.moveTo(0,465);

 for(let x=0;x<=W;x+=10) {
  ctx.lineTo(
   x,
   465+Math.sin(x*.035+frame*.045)*6
  );
 }

 ctx.lineTo(W,500);
 ctx.lineTo(0,500);
 ctx.fill();

 ctx.shadowBlur=0;
}

function drawPlatform(x,y,w) {
 ctx.fillStyle="#40323b";
 ctx.fillRect(x,y,w,17);

 ctx.fillStyle="#c06a4b";
 ctx.fillRect(x,y,w,4);
}

function drawAperture() {
 ctx.save();

 ctx.translate(450,195);

 ctx.shadowColor="#ff632a";
 ctx.shadowBlur=focused?35:16;

 ctx.strokeStyle="#a9503b";
 ctx.lineWidth=13;

 ctx.beginPath();
 ctx.arc(0,0,78,0,Math.PI*2);
 ctx.stroke();

 ctx.rotate(angle);

 for(let i=0;i<8;i++) {
  ctx.rotate(Math.PI/4);

  ctx.fillStyle=focused
   ? "#ffc16d"
   : "#9c4b3a";

  ctx.beginPath();

  ctx.moveTo(0,0);
  ctx.lineTo(18,-57);
  ctx.lineTo(0,-85);
  ctx.lineTo(-18,-57);

  ctx.closePath();
  ctx.fill();
 }

 ctx.restore();

 if(focused) {
  let g=ctx.createLinearGradient(450,280,450,460);

  g.addColorStop(0,"#ffc15b66");
  g.addColorStop(1,"#ffbd0000");

  ctx.fillStyle=g;

  ctx.beginPath();
  ctx.moveTo(420,280);
  ctx.lineTo(480,280);
  ctx.lineTo(650,465);
  ctx.lineTo(250,465);
  ctx.fill();
 }

 ctx.fillStyle="white";
 ctx.font="bold 13px Arial";
 ctx.textAlign="center";

 ctx.fillText("ANCIENT APERTURE",450,290);
}

function drawCrystals() {
 crystals.forEach(b=>{
  if(b.got)return;

  let color=b.type==="red"
   ? "#ff4e48"
   : "#45aaff";

  ctx.save();

  ctx.translate(
   b.x,
   b.y+Math.sin(frame*.06+b.x)*5
  );

  ctx.rotate(frame*.025);

  ctx.shadowColor=color;
  ctx.shadowBlur=20;

  ctx.fillStyle=color;

  ctx.beginPath();
  ctx.moveTo(0,-16);
  ctx.lineTo(13,0);
  ctx.lineTo(0,16);
  ctx.lineTo(-13,0);
  ctx.fill();

  ctx.fillStyle="white";
  ctx.font="bold 12px Arial";

  ctx.fillText(
   b.type==="red"?"−":"+",
   0,4
  );

  ctx.restore();
 });
}

function drawPlayer() {
 if(player.inv>0&&Math.floor(frame/5)%2===0)return;

 ctx.save();
 ctx.translate(player.x,player.y);

 ctx.shadowColor="#ffb25c";
 ctx.shadowBlur=12;

 ctx.fillStyle="#e9d4b1";
 ctx.fillRect(4,0,20,17);

 ctx.fillStyle="#343249";
 ctx.fillRect(3,0,22,7);

 ctx.fillStyle="#7fe6ff";
 ctx.fillRect(15,8,8,4);

 ctx.fillStyle="#f07835";
 ctx.fillRect(1,16,26,15);

 ctx.fillStyle="#30293b";
 ctx.fillRect(3,30,9,6);
 ctx.fillRect(17,30,9,6);

 ctx.restore();
}

function drawEnemy(e) {
 ctx.save();
 ctx.translate(e.x,e.y);

 ctx.shadowColor="#ff3c18";
 ctx.shadowBlur=18;

 ctx.fillStyle="#75202a";

 ctx.beginPath();
 ctx.ellipse(0,0,22,17,0,0,Math.PI*2);
 ctx.fill();

 ctx.fillStyle="#ff6b31";
 ctx.fillRect(-12,-6,7,5);
 ctx.fillRect(6,-6,7,5);

 ctx.fillStyle="#fff1b0";
 ctx.fillRect(-10,-5,3,3);
 ctx.fillRect(8,-5,3,3);

 ctx.restore();
}

function drawTraps() {
 traps.forEach(t=>{
  let y=t.currentY;

  ctx.fillStyle="#45343c";
  ctx.fillRect(t.x-25,y-12,50,25);

  ctx.shadowColor="#ff471b";
  ctx.shadowBlur=18;

  ctx.fillStyle="#ff501b";

  ctx.beginPath();
  ctx.arc(t.x,y-15,13,0,Math.PI*2);
  ctx.fill();

  ctx.shadowBlur=0;
 });
}

function drawBoss() {
 if(!boss)return;

 ctx.save();
 ctx.translate(boss.x,boss.y);

 ctx.shadowColor="#ff3717";
 ctx.shadowBlur=28;

 ctx.fillStyle="#702019";

 ctx.beginPath();
 ctx.moveTo(-50,45);
 ctx.lineTo(-45,-30);
 ctx.lineTo(-18,-55);
 ctx.lineTo(0,-35);
 ctx.lineTo(22,-58);
 ctx.lineTo(50,-25);
 ctx.lineTo(52,45);
 ctx.closePath();
 ctx.fill();

 ctx.fillStyle="#ff5824";
 ctx.fillRect(-30,-15,16,10);
 ctx.fillRect(14,-15,16,10);

 ctx.fillStyle="#fff3b3";
 ctx.fillRect(-25,-13,5,5);
 ctx.fillRect(19,-13,5,5);

 ctx.restore();

 ctx.fillStyle="#28151d";
 ctx.fillRect(330,40,240,13);

 ctx.fillStyle="#ff3b1c";
 ctx.fillRect(
  330,40,
  240*boss.hp/boss.max,
  13
 );

 ctx.strokeStyle="#ffc077";
 ctx.strokeRect(330,40,240,13);

 ctx.fillStyle="white";
 ctx.font="bold 12px Arial";
 ctx.textAlign="center";

 ctx.fillText("MAGMA GUARDIAN",450,32);
}

function drawGate() {
 ctx.strokeStyle=gate?"#60ffc1":"#ae5036";
 ctx.lineWidth=8;

 ctx.shadowColor=gate?"#60ffc1":"#ff602e";
 ctx.shadowBlur=20;

 ctx.strokeRect(840,320,45,130);

 ctx.shadowBlur=0;

 ctx.fillStyle="white";
 ctx.font="12px Arial";
 ctx.textAlign="center";

 ctx.fillText(
  gate?"EXIT OPEN":"LOCKED",
  862,307
 );
}

function render() {
 background();

 drawPlatform(0,450,300);
 drawPlatform(600,450,300);
 drawPlatform(320,350,260);

 if(bridge) {
  let g=ctx.createLinearGradient(300,0,600,0);

  g.addColorStop(0,"#ff4d48");
  g.addColorStop(.5,"#fff3ad");
  g.addColorStop(1,"#3eaaff");

  ctx.shadowColor="#ffb84e";
  ctx.shadowBlur=20;

  ctx.fillStyle=g;
  ctx.fillRect(300,450,300,13);

  ctx.shadowBlur=0;
 }

 drawAperture();
 drawCrystals();
 drawTraps();

 enemies.forEach(drawEnemy);

 drawBoss();
 drawGate();
 drawPlayer();

 particles.forEach(p=>{
  ctx.globalAlpha=Math.max(0,p.life/30);

  ctx.fillStyle=p.color;

  ctx.beginPath();
  ctx.arc(p.x,p.y,3,0,Math.PI*2);
  ctx.fill();

  ctx.globalAlpha=1;
 });

 if(level===2) {
  ctx.shadowColor="#ff4c18";
  ctx.shadowBlur=20;

  ctx.fillStyle="#ff481d";

  ctx.beginPath();
  ctx.moveTo(lavaWave-20,450);
  ctx.lineTo(lavaWave,425);
  ctx.lineTo(lavaWave+25,450);
  ctx.fill();

  ctx.shadowBlur=0;
 }

 ctx.fillStyle="white";
 ctx.font="bold 13px Arial";
 ctx.textAlign="left";

 ctx.fillText(
  "CRYSTALS "+crystals.filter(b=>b.got).length+"/"+crystals.length,
  20,25
 );

 ctx.fillText(
  bridge?"BRIDGE STABLE":"BRIDGE INACTIVE",
  20,47
 );
}

function finish(win) {
 running=false;

 $("endTitle").textContent=win
  ?"🏆 YOU WIN!"
  :"🔥 GAME OVER";

 $("endMessage").textContent=win
  ?"The ancient Magma Core is stabilized!"
  :"The volcanic kingdom has defeated you.";

 $("finalScore").textContent=score;

 $("endScreen").classList.remove("hidden");
}

// Keyboard controls
document.addEventListener("keydown",e=>{
 if(["ArrowLeft","ArrowRight","ArrowUp"," "].includes(e.key)) {
  e.preventDefault();
 }

 if(e.repeat)return;

 if(
  e.key===" "||
  e.key==="w"||
  e.key==="W"||
  e.key==="ArrowUp"
 )jump();

 if(e.key==="q"||e.key==="Q")turn(-1);
 if(e.key==="e"||e.key==="E")turn(1);
 if(e.key==="f"||e.key==="F")doFocus();
 if(e.key==="Shift")doDash();

 if(
  e.key==="ArrowLeft"||
  e.key==="a"||
  e.key==="A"
 )keys.left=true;

 if(
  e.key==="ArrowRight"||
  e.key==="d"||
  e.key==="D"
 )keys.right=true;
});

document.addEventListener("keyup",e=>{
 if(
  e.key==="ArrowLeft"||
  e.key==="a"||
  e.key==="A"
 )keys.left=false;

 if(
  e.key==="ArrowRight"||
  e.key==="d"||
  e.key==="D"
 )keys.right=false;
});

// Button controls
$("startBtn").onclick=startGame;
$("againBtn").onclick=startGame;
$("restartBtn").onclick=restart;
$("leftBtn").onclick=moveLeft;
$("rightBtn").onclick=moveRight;
$("jumpBtn").onclick=jump;
$("dashBtn").onclick=doDash;
$("rotateLeft").onclick=()=>turn(-1);
$("rotateRight").onclick=()=>turn(1);
$("focusBtn").onclick=doFocus;

// Continuous mobile movement
function holdButton(id,key) {
 const btn=$(id);

 btn.addEventListener("pointerdown",e=>{
  e.preventDefault();
  keys[key]=true;
 });

 ["pointerup","pointercancel","pointerleave"].forEach(event=>{
  btn.addEventListener(event,()=>{
   keys[key]=false;
  });
 });
}

holdButton("leftBtn","left");
holdButton("rightBtn","right");

// Main game loop
function loop(timestamp) {
 let dt=Math.min((timestamp-lastTime)/1000,.04);
 lastTime=timestamp;

 if(running) {
  accumulator+=dt;

  while(accumulator>=1/60) {
   update();
   accumulator-=1/60;
  }
 }

 render();

 requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
