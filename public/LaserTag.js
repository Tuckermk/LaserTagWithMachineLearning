let playerCount = 12;

const R = 5;               // player radius (also the step size)
const STEP = 5;            // units moved per frame
const TURN_FRAMES = 24;    // dice are rolled once every this many frames
const teamColors = ['#3b82f6', '#ef4444', '#ad27f5'];

let teams = [[], []];      // lists of ALIVE players; removing one = killing it
let dyingPlayers = [];       // recently killed players, kept around so their numbers stay visible
const LINGER_FRAMES = 20;
let walls = [];
let gameOver = false;



function setup() {
  createCanvas(800, 800);
  frameRate(30);
  textAlign(CENTER, CENTER);
  setupBrain();

  // modulo split: even index -> team 0, odd index -> team 1
  for (let i = 0; i < playerCount; i++) {
    let t = i % 2;
    teams[t].push(makePlayer(t));
  }

  // random number of walls (0-20), each stored in the walls list
  let wallCount = floor(random(0, 31));
  for (let i = 0; i < wallCount; i++) buildWall();
}

// ---------- object framework ----------
function makePlayer(team) {
  return {
    health: 10,
    x: random(R, width - R),
    y: team === 0 ? 50 : height - 50,
    damageReceived: 0,
    team: team,
    angle: random(TWO_PI),                // current heading
    framesUntilTurn: floor(random(6, 25)) // frames left before picking a new heading
  };
}

// ---------- walls ----------
function buildWall() {
  let len = random(5, 150);
  let horizontal = random() < 0.5;       // random direction
  let thick = 8;
  let w = horizontal ? len : thick;
  let h = horizontal ? thick : len;
  // keep walls out of the spawn rows
  walls.push({
    x: random(0, width - w),
    y: random(100, height - 100 - h),
    w: w,
    h: h
  });
}

// ---------- main loop ----------
function step() {
  background(220);

  // walls
  noStroke();
  fill(60);
  for (let wall of walls) rect(wall.x, wall.y, wall.w, wall.h);

  let combatTurn = !gameOver && gameFrame % TURN_FRAMES === 0 && gameFrame > 0;
  let allPlayers = teams[0].concat(teams[1]);

  if (combatTurn) for (let player of allPlayers) player.damageReceived = 0;

  // line of sight (draws lines); on a combat turn everyone rolls on what they see
  for (let player of allPlayers) {
    let visible = checkLoS(player);
    if (combatTurn) for (let e of visible) diceroll(player, e);
  }

  // apply damage after everyone has rolled so combat is simultaneous
  if (combatTurn) for (let player of allPlayers) manageHealth(player);

  // move + draw whoever survived
  for (let p of teams[0].concat(teams[1])) { // scuffed way of making 1 bigger array
    drawPlayer(p);
    drawDamageAndHealthNumbers(p);
  }
  drawDyingPlayers();
  victoryCheck();
}

// ---------- players ----------
function drawPlayer(player) {  
  noStroke();
  fill(teamColors[player.team]);
  push();
  translate(player.x, player.y);
  rotate(player.angle);
  triangle(7, 0, -5, -5, -5, 5);
  pop();
  if (!gameOver) playerLocation(player);

}

function playerLocation(player) {
  if (player.team === 1) { redMove(player); return; }  
  // pick a new heading when the countdown runs out
  player.framesUntilTurn--;
  if (player.framesUntilTurn <= 0) {
    player.angle = random(TWO_PI);
    player.framesUntilTurn = floor(random(6, 25));  // 6 to 24 frames
  }

  let nx = player.x + cos(player.angle) * STEP;
  let ny = player.y + sin(player.angle) * STEP;

  let blocked =
    nx < R || nx > width - R || ny < R || ny > height - R || hitsWall(nx, ny);

  if (blocked) {
    // hit a wall or the edge: pick a new heading right away and reset the timer
    player.angle = random(TWO_PI);
    player.framesUntilTurn = floor(random(6, 25));
  } else {
    player.x = nx;
    player.y = ny;
  }
}

// Circle vs rect using only distance + radius:
// find the closest point on the rect to the circle centre, compare that distance to R.
function hitsWall(x, y) {
  for (let wall of walls) {
    let cx = constrain(x, wall.x, wall.x + wall.w);
    let cy = constrain(y, wall.y, wall.y + wall.h);
    if (dist(x, y, cx, cy) < R) return true;
  }
  return false;
}

// ---------- line of sight ----------
  const FOV = Math.PI / 4; //think this exactly 45 degrees

  // returns the list of enemies player can see, and draws the LoS for each
  function checkLoS(player) {
    let visible = [];
    for (let enemy of teams[1 - player.team]) {
      if (inFOV(player, enemy) && clearShot(player, enemy)) {
        visible.push(enemy);

        let both = false;
        if (inFOV(enemy, player)) both = true;

        // if both can see each other, only team 0 draws the line but it will be purple
        if (!both || player.team === 0) {
          drawLoS(player, enemy, both);
        }
      }
    }
    return visible;
  }

  // is target within the viewers vision cone
  function inFOV(viewer, target) {
    let toTarget = atan2(target.y - viewer.y, target.x - viewer.x);
    let diff = toTarget - viewer.angle;
    diff = atan2(sin(diff), cos(diff));  // wrap to -pi to pi
    return abs(diff) <= FOV;
  }

  //This is written by AI, this function specifically is here to called to check if between 2 things there is a wall
  function clearShot(a, b) {
    for (let wall of walls) {
      if (segmentHitsRect(a.x, a.y, b.x, b.y, wall)) return false;
    }
    return true;
  }
  //Written by AI because I didnt want to do the math, checks collision by taking each of the 4 points and if it the distance between them is negative they must be overlapping
  function segmentHitsRect(x1, y1, x2, y2, r) {
    let { x, y, w, h } = r;
    return (
      segmentsCross(x1, y1, x2, y2, x, y, x + w, y) ||
      segmentsCross(x1, y1, x2, y2, x + w, y, x + w, y + h) ||
      segmentsCross(x1, y1, x2, y2, x + w, y + h, x, y + h) ||
      segmentsCross(x1, y1, x2, y2, x, y + h, x, y)
    );
  }
  // AI function that actually is the math calculation for collision
  function segmentsCross(ax, ay, bx, by, cx, cy, dx, dy) {
    let d1 = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    let d2 = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax);
    let d3 = (dx - cx) * (ay - cy) - (dy - cy) * (ax - cx);
    let d4 = (dx - cx) * (by - cy) - (dy - cy) * (bx - cx);
    return d1 * d2 < 0 && d3 * d4 < 0;
  }


function drawLoS(player1, player2, both = false) {
  let d = dist(player1.x, player1.y, player2.x, player2.y);
  let ang = atan2(player2.y - player1.y, player2.x - player1.x);
  push();
  translate((player1.x + player2.x) / 2, (player1.y + player2.y) / 2);
  rotate(ang);
  rectMode(CENTER);
  noStroke();
  let fillcolor = color(teamColors[player1.team]);
  fillcolor.setAlpha(128)
  if(both){ fillcolor = color(teamColors[2])}
  fill(fillcolor);
  rect(0, 0, d, 4, 2);   // rounded ends wooo
  pop();
}

// ---------- combat ----------
function diceroll(attacker, target) {
  let roll = floor(random(0, 7));   // 0 to 6 inclusive
  target.damageReceived += roll;    // stacks if hit by several enemies
  rewardHit(attacker, target, roll);
}

function manageHealth(player) {
  player.health -= player.damageReceived;
  if (player.health <= 0) {
    let list = teams[player.team];
    let i = list.indexOf(player);
    if (i !== -1) list.splice(i, 1);   // removed from team = dead
    player.lingerFrames = LINGER_FRAMES;    // start the countdown
    dyingPlayers.push(player);
  }
}

function drawDyingPlayers() {
  for (let i = dyingPlayers.length - 1; i >= 0; i--) {
    let player = dyingPlayers[i];
    drawDamageAndHealthNumbers(player);   // same numbers as a living player
    player.lingerFrames--;
    if (player.lingerFrames <= 0) dyingPlayers.splice(i, 1);
  }
}

function drawDamageAndHealthNumbers(player) {
  textSize(11);
  noStroke();
  fill(0);
  text(player.health, player.x - 12, player.y - 14);            // health: left, slightly above
  if (player.damageReceived > 0) {
    fill(200, 0, 0);
    text('-' + player.damageReceived, player.x + 12, player.y - 14);  // damage: right, slightly above
  }
}


/* this is no longer managed here
// end condition 
function victoryCheck() {
  if (teams[0].length === 0 || teams[1].length === 0) {
    gameOver = true;
    let msg;
    if (teams[0].length === 0 && teams[1].length === 0) msg = 'Draw!';
    else msg = (teams[0].length > 0 ? 'Blue' : 'Red') + ' team wins!';
    fill(0, 160);
    noStroke();
    rect(0, height / 2 - 40, width, 80);
    fill(255);
    textSize(36);
    text(msg, width / 2, height / 2);
    noLoop();
  }
}
*/

