// import * as tf from "@tensorflow/tfjs"
const moveOptions = [-0.6, -0.2, 0, 0.2, 0.6];  // actions: change in heading (radians)
const inputs = 15;         // 6 general values + 9 grid cells
const cell = 20;           // grid cell size in pixels
const decision_delay = 3;     // frames between decisions
const gamma = 0.95;         // how much later rewards count, still dont entirely understand the math but i know its needed
const save_local = 'localstorage://red-brain-grid';


// ------ machine learning logic ------
let brain;
let optimizer;
let redRoster = [];         // every red player this game, including the dead
let gameFrame = 0;
let speed = 1;              // simulation steps per drawn frame
let record = { games: 0, red: 0, blue: 0, draw: 0 };

function setupBrain() {
  // tf.setBackend('cpu');     //this can be autodetermined by the app so im just going to let it do that
  brain = tf.sequential(); // how its processed, letting it go in layers
  brain.add(tf.layers.dense({ inputShape: [inputs], units: 24, activation: 'tanh' })); // what is on each layer and its values
  brain.add(tf.layers.dense({ units: moveOptions.length })); 
  optimizer = tf.train.adam(0.01); //one of the optimizers idk I just picked one
  redRoster = teams[1].slice();

  tf.loadLayersModel(save_local).then(m => brain = m).catch(() => {});
}

//  what a red player senses 
function sense(player) {
  let enemy = null, best = Infinity;
  //this determins the best enemy to go attack is the closest one
  for (let e of teams[0]) {
    let d = dist(player.x, player.y, e.x, e.y); 
    if (d < best) { best = d; enemy = e; }
  }
  let rel = enemy ? atan2(enemy.y - player.y, enemy.x - player.x) - player.angle : 0;
  //Again related to line of sight checks I let AI figure this out, mostly cause I forgot that .some existed as a function
  // What it does is check if at least one is in the fov of the player and has a clearshot
  // The hope with adding this is that the players can try and avoid being seen while seeing the enemy, based on testing it works I think
  let canSee = teams[0].some(e => inFOV(player, e) && clearShot(player, e));
  let isSeen = teams[0].some(e => inFOV(e, player) && clearShot(e, player));

  // 3x3 grid centered on the player, rotated to match its heading.
  // Each value is how much of that cell is blocked (0 = clear, 1 = full).
  let grid = [];
  
  for (let forward of [1, 0, -1]) {       // front, middle, back
    for (let side of [-1, 0, 1]) {        // left, center, right
      let hits = 0;
      for (let i of [-1, 0, 1]) {         // 9 sample points per cell
        for (let j of [-1, 0, 1]) {
          let f = (forward + i / 3) * cell; //front
          let r = (side + j / 3) * cell; //rear
          let x = player.x + cos(player.angle) * f - sin(player.angle) * r;
          let y = player.y + sin(player.angle) * f + cos(player.angle) * r;
          if (x < R || x > width - R || y < R || y > height - R || hitsWall(x, y)) hits++;
        }
      }
      grid.push(hits / 9);
    }
  }

  return {
    canSee, isSeen,
    state: [sin(rel), cos(rel), enemy ? best / width : 1,
            Number(canSee), Number(isSeen), ...grid, player.health / 10]
  };
}

// determine player move 
function redMove(player) {
  if (!player.memory) player.memory = [];

  if (gameFrame % decision_delay === 0 || player.memory.length === 0) {
    let s = sense(player);
    let probs = tf.tidy(() =>
      tf.softmax(brain.predict(tf.tensor2d([s.state]))).dataSync());

    // sample an action so it keeps exploring
    let pick = random(), action = 0;
    while (action < moveOptions.length - 1 && pick > probs[action]) pick -= probs[action++];

    // punish being watched and cant see what sees it but rewards when it can see while not being seen
    let reward = 0;
    if (s.canSee && !s.isSeen) reward += 0.05;
    if (s.isSeen && !s.canSee) reward -= 0.03;

    player.memory.push({ state: s.state, action, reward });
    player.turn = moveOptions[player.memory[player.memory.length - 1].action] / decision_delay;
  }

  player.angle += player.turn;
  let nx = player.x + cos(player.angle) * STEP;
  let ny = player.y + sin(player.angle) * STEP;
  if (nx < R || nx > width - R || ny < R || ny > height - R || hitsWall(nx, ny)) {
    addReward(player, -0.05);   // bumped into something? stop that!
  } else {
    player.x = nx;
    player.y = ny;
  }
}

function addReward(player, amount) {
  if (player.team === 1 && player.memory && player.memory.length) {
    player.memory[player.memory.length - 1].reward += amount;
  }
}

function rewardHit(attacker, target, roll) {
  addReward(attacker, roll / 6);
  addReward(target, -roll / 6);
}

// learn 
function train(winner) {
  let states = []; 
  let actions = [];
  let returns = [];
  for (let player of redRoster) {
    if (winner === 'red') addReward(player, 3);
    if (winner === 'blue') addReward(player, -3);
    let g = 0; //its game reward value
    for (let i = (player.memory || []).length - 1; i >= 0; i--) {
      let mem = player.memory[i];
      g = mem.reward + gamma * g;
      states.push(mem.state);
      actions.push(mem.action);
      returns.push(g);
    }
  }
  if (states.length < 2) return;


  brain.save(save_local).catch(() => {});
}

// ------ game loop and restarts ------
function draw() {
  for (let i = 0; i < speed; i++) step(); // so that i can have more moves per fps, it kinda works 
  fill(0);
  noStroke();
  textSize(14);
  text(`Games ${record.games} | Red ${record.red} | Blue ${record.blue} | Draw ${record.draw} | Speed ${speed}x (press F)`, width / 2, 15); //yay UI
}
// easier if you give let the machine determine victory so that it can train when ever
function victoryCheck() {
  gameFrame++;
  let blueDead = teams[0].length === 0;
  let redDead = teams[1].length === 0;
  if (!blueDead && !redDead) return;

  let winner = blueDead && !redDead ? 'red' : redDead && !blueDead ? 'blue' : 'draw';
  record.games++;
  record[winner]++;
  train(winner);
  resetGame();
}
//auto restart
function resetGame() {
  teams = [[], []];
  dyingPlayers = [];
  walls = [];
  gameFrame = 0;
  for (let i = 0; i < playerCount; i++) teams[i % 2].push(makePlayer(i % 2));
  let wallCount = floor(random(0, 31));
  for (let i = 0; i < wallCount; i++) buildWall();
  redRoster = teams[1].slice();
}

function keyPressed() {
  if (key === 'f') speed = speed === 1 ? 10 : 1;
}

