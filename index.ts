/**
 * PENALTY KICKS - Athlete Domains
 *
 * A multiplayer penalty shootout game for Hytopia
 * Players take turns as shooter and goalkeeper
 *
 * Mobile-first with Athlete Domains branding
 */

import {
  startServer,
  Audio,
  Entity,
  DefaultPlayerEntity,
  DefaultPlayerEntityController,
  PlayerEvent,
  EntityEvent,
  PlayerUIEvent,
  ColliderShape,
  RigidBodyType,
  BlockType,
  PlayerCameraMode,
  BaseEntityControllerEvent,
} from 'hytopia';

import type { Player } from 'hytopia';

import worldMap from './assets/maps/soccer.json';

// ===========================================
// GAME CONFIGURATION
// ===========================================

const CONFIG = {
  // Game settings
  ROUNDS_PER_MATCH: 5,
  SHOT_TIME_LIMIT: 15,        // seconds to take a shot
  RESET_DELAY: 3000,          // ms before resetting after goal/save

  // Ball physics
  BALL_RADIUS: 0.35,
  BALL_MASS: 0.45,
  BALL_BOUNCINESS: 0.6,
  BALL_FRICTION: 0.5,
  BALL_LINEAR_DAMPING: 0.3,
  BALL_ANGULAR_DAMPING: 0.5,

  // Kick physics
  MIN_KICK_POWER: 8,
  MAX_KICK_POWER: 25,
  KICK_HEIGHT_FACTOR: 0.3,    // adds upward component to kicks

  // Positions
  BALL_SPAWN: { x: 0, y: 1, z: -8 },        // penalty spot
  SHOOTER_SPAWN: { x: 0, y: 1, z: -10 },    // behind the ball
  GOALKEEPER_SPAWN: { x: 0, y: 1, z: 0 },   // in front of goal

  // Goal dimensions
  GOAL_WIDTH: 7.32,   // official goal width in meters
  GOAL_HEIGHT: 2.44,  // official goal height
  GOAL_Z: 5,          // z position of goal line
};

// ===========================================
// GAME STATE
// ===========================================

type GameState = 'waiting' | 'countdown' | 'shooting' | 'celebrating' | 'resetting';

interface PlayerData {
  entity: DefaultPlayerEntity;
  score: number;
  isShooter: boolean;
  isReady: boolean;
  shotsTaken: number;
  isCharging: boolean;
  chargeStartTime: number;
}

// Track world reference for shooter entity
let worldRef: any = null;

const players = new Map<string, PlayerData>();
let gameState: GameState = 'waiting';
let currentRound = 0;
let shotTimer: NodeJS.Timeout | null = null;
let timeRemaining = 0;
let ball: Entity | null = null;
let goalSensor: Entity | null = null;

// ===========================================
// SHOOTER SETUP - First Person Aim Mode
// ===========================================

function setupShooterEntity(playerEntity: DefaultPlayerEntity, player: any) {
  // Set first-person camera mode
  player.camera.setMode(PlayerCameraMode.FIRST_PERSON);
  player.camera.setAttachedToEntity(playerEntity);
  player.camera.setOffset({ x: 0, y: 1.7, z: 0 }); // Eye level
  player.camera.setModelHiddenNodes(['head', 'neck']);

  // Get controller and make player stationary
  const controller = playerEntity.controller as DefaultPlayerEntityController;

  // Disable movement - shooter stands still to aim
  controller.canWalk = () => false;
  controller.canRun = () => false;
  controller.canJump = () => false;

  // Prevent auto-cancel of mouse click for charge mechanics
  controller.autoCancelMouseLeftClick = false;

  // Handle input for charge kick
  controller.on(BaseEntityControllerEvent.TICK_WITH_PLAYER_INPUT, ({ input }) => {
    const playerData = players.get(player.id);
    if (!playerData || !playerData.isShooter) return;
    if (gameState !== 'shooting') return;

    // Check for kick charge start
    if (input.ml && !playerData.isCharging) {
      playerData.isCharging = true;
      playerData.chargeStartTime = Date.now();
      player.ui.sendData({ type: 'charging', charging: true });
    }
    // Check for kick release
    else if (!input.ml && playerData.isCharging) {
      playerData.isCharging = false;

      // Calculate charge power (0.5 - 3 seconds = min to max power)
      const chargeTime = (Date.now() - playerData.chargeStartTime) / 1000;
      const chargeFactor = Math.min(Math.max(chargeTime / 3, 0), 1); // 0-1

      player.ui.sendData({ type: 'charging', charging: false });

      // Execute the kick using camera direction
      executeKick(player, chargeFactor);
    }
  });
}

function setupGoalkeeperEntity(playerEntity: DefaultPlayerEntity, player: any) {
  // Third-person camera for goalkeeper
  player.camera.setMode(PlayerCameraMode.THIRD_PERSON);
  player.camera.setAttachedToEntity(playerEntity);

  // Goalkeeper can move freely
  const controller = playerEntity.controller as DefaultPlayerEntityController;
  controller.canWalk = () => true;
  controller.canRun = () => true;
  controller.canJump = () => true;
}

function executeKick(player: any, chargeFactor: number) {
  if (!ball || !worldRef) return;

  const playerData = players.get(player.id);
  if (!playerData || gameState !== 'shooting') return;

  // Get camera orientation for kick direction
  const camera = player.camera;
  const orientation = camera.orientation;

  // Calculate forward direction from camera orientation (quaternion to forward vector)
  const qx = orientation.x;
  const qy = orientation.y;
  const qz = orientation.z;
  const qw = orientation.w;

  // Forward vector from quaternion
  const direction = {
    x: 2 * (qx * qz + qw * qy),
    y: 2 * (qy * qz - qw * qx),
    z: 1 - 2 * (qx * qx + qy * qy),
  };

  // Normalize
  const length = Math.sqrt(direction.x ** 2 + direction.y ** 2 + direction.z ** 2);
  direction.x /= length;
  direction.y /= length;
  direction.z /= length;

  // Calculate power based on charge
  const power = CONFIG.MIN_KICK_POWER + (CONFIG.MAX_KICK_POWER - CONFIG.MIN_KICK_POWER) * chargeFactor;

  // Add upward component for arc
  const impulse = {
    x: direction.x * power,
    y: (direction.y + CONFIG.KICK_HEIGHT_FACTOR) * power,
    z: direction.z * power,
  };

  // Apply impulse to ball
  ball.applyImpulse(impulse);
  ball.wakeUp();

  // Track shot
  playerData.shotsTaken++;

  // Play kick sound
  new Audio({
    uri: 'audio/sfx/player/hit-landed-1.mp3',
    volume: 0.5,
    playbackRate: 1.2,
  }).play(ball.world!, { position: ball.position });

  broadcastToAll({
    type: 'notification',
    message: `SHOT! (${Math.round(chargeFactor * 100)}% power)`,
    notificationType: 'info',
    duration: 1000,
  });

  // Check for goal after a delay
  setTimeout(() => {
    if (gameState === 'shooting') {
      checkBallPosition();
    }
  }, 3000);
}

// ===========================================
// MAIN SERVER
// ===========================================

startServer(world => {
  // Store world reference
  worldRef = world;

  // Load the map
  world.loadMap(worldMap);

  // Create the soccer ball
  ball = createBall(world);

  // Create goal detection sensor
  goalSensor = createGoalSensor(world);

  // Handle player joining
  world.on(PlayerEvent.JOINED_WORLD, ({ player }) => {
    const playerEntity = new DefaultPlayerEntity({
      player,
      name: player.username,
    });

    // Spawn based on current player count
    const isFirstPlayer = players.size === 0;
    const spawnPos = isFirstPlayer ? CONFIG.SHOOTER_SPAWN : CONFIG.GOALKEEPER_SPAWN;
    playerEntity.spawn(world, spawnPos);

    // Track player data
    players.set(player.id, {
      entity: playerEntity,
      score: 0,
      isShooter: isFirstPlayer,
      isReady: false,
      shotsTaken: 0,
      isCharging: false,
      chargeStartTime: 0,
    });

    // Set up camera mode based on role
    if (isFirstPlayer) {
      setupShooterEntity(playerEntity, player);
    } else {
      setupGoalkeeperEntity(playerEntity, player);
    }

    // Load the game UI
    player.ui.load('ui/index.html');

    // Send initial game state
    sendGameState(player);

    // Welcome message
    const role = isFirstPlayer ? 'SHOOTER' : 'GOALKEEPER';
    world.chatManager.sendPlayerMessage(player, `Welcome! You are the ${role}`, '00FF00');
    world.chatManager.sendPlayerMessage(player, 'Tap the READY button when ready to play!');

    // Handle UI data from player
    player.ui.on(PlayerUIEvent.DATA, ({ data }) => {
      handleUIData(player, data, world);
    });
  });

  // Handle player leaving
  world.on(PlayerEvent.LEFT_WORLD, ({ player }) => {
    const playerData = players.get(player.id);
    if (playerData) {
      playerData.entity.despawn();
      players.delete(player.id);
    }

    // Reset game if not enough players
    if (players.size < 2) {
      resetGame(world);
    }
  });

  // Handle reconnection
  world.on(PlayerEvent.RECONNECTED_WORLD, ({ player }) => {
    player.ui.load('ui/index.html');
    sendGameState(player);
  });

  // Note: Kick is now handled via first-person camera aim and charge mechanic
  // See setupShooterEntity() and executeKick() functions

  // Chat commands
  world.chatManager.registerCommand('/reset', (player) => {
    resetGame(world);
    world.chatManager.sendBroadcastMessage('Game reset by ' + player.username, 'FFAA00');
  });

  world.chatManager.registerCommand('/score', (player) => {
    let scoreMsg = '--- SCORES ---\n';
    players.forEach((data, id) => {
      const role = data.isShooter ? '(Shooter)' : '(Keeper)';
      scoreMsg += `${data.entity.name} ${role}: ${data.score}\n`;
    });
    world.chatManager.sendPlayerMessage(player, scoreMsg, '00FFFF');
  });

  // Background music
  new Audio({
    uri: 'audio/music/hytopia-main-theme.mp3',
    loop: true,
    volume: 0.05,
  }).play(world);

  console.log('Penalty Kicks server started!');
});

// ===========================================
// BALL CREATION
// ===========================================

function createBall(world: any): Entity {
  const ballEntity = new Entity({
    name: 'SoccerBall',
    modelUri: 'soccer/scene.gltf',
    modelScale: 0.4,  // Adjust scale to realistic soccer ball size
    rigidBodyOptions: {
      type: RigidBodyType.DYNAMIC,
      linearDamping: CONFIG.BALL_LINEAR_DAMPING,
      angularDamping: CONFIG.BALL_ANGULAR_DAMPING,
      colliders: [{
        shape: ColliderShape.BALL,
        radius: CONFIG.BALL_RADIUS,
        friction: CONFIG.BALL_FRICTION,
        bounciness: CONFIG.BALL_BOUNCINESS,
        mass: CONFIG.BALL_MASS,
      }],
    },
  });

  ballEntity.spawn(world, CONFIG.BALL_SPAWN);

  // Detect when ball crosses goal line
  ballEntity.on(EntityEvent.ENTITY_COLLISION, ({ otherEntity, started }) => {
    if (started && otherEntity === goalSensor && gameState === 'shooting') {
      handleGoal();
    }
  });

  return ballEntity;
}

// ===========================================
// GOAL SENSOR
// ===========================================

function createGoalSensor(world: any): Entity {
  // Invisible sensor behind the goal line
  const sensor = new Entity({
    name: 'GoalSensor',
    blockTextureUri: 'textures/blocks/glass.png',
    blockHalfExtents: {
      x: CONFIG.GOAL_WIDTH / 2,
      y: CONFIG.GOAL_HEIGHT / 2,
      z: 0.5
    },
    rigidBodyOptions: {
      type: RigidBodyType.FIXED,
      colliders: [{
        shape: ColliderShape.BLOCK,
        halfExtents: {
          x: CONFIG.GOAL_WIDTH / 2,
          y: CONFIG.GOAL_HEIGHT / 2,
          z: 0.5
        },
        isSensor: true, // Only detect, don't collide
      }],
    },
  });

  // Position at goal line, centered
  sensor.spawn(world, {
    x: 0,
    y: CONFIG.GOAL_HEIGHT / 2 + 0.1,
    z: CONFIG.GOAL_Z + 1
  });

  // Make it invisible (very low opacity would work if supported)
  // For now it will be visible but we can replace with a proper goal model later

  return sensor;
}

// ===========================================
// GAME LOGIC
// ===========================================

function handleUIData(player: any, data: any, world: any) {
  const playerData = players.get(player.id);
  if (!playerData) return;

  switch (data.type) {
    case 'player_ready':
      playerData.isReady = true;
      world.chatManager.sendBroadcastMessage(`${player.username} is ready!`, '00FF00');
      checkAllReady(world);
      break;

    case 'kick_start':
      // Player started charging kick (for power meter)
      if (gameState === 'shooting' && playerData.isShooter) {
        player.ui.sendData({ type: 'charging', charging: true });
      }
      break;

    case 'kick_release':
      // Player released kick with power level
      if (gameState === 'shooting' && playerData.isShooter) {
        player.ui.sendData({ type: 'charging', charging: false });
        // The actual kick happens via interact event
      }
      break;

    case 'dive_left':
      if (gameState === 'shooting' && !playerData.isShooter) {
        diveGoalkeeper(playerData.entity, 'left');
      }
      break;

    case 'dive_right':
      if (gameState === 'shooting' && !playerData.isShooter) {
        diveGoalkeeper(playerData.entity, 'right');
      }
      break;
  }
}

function checkAllReady(world: any) {
  if (players.size < 2) {
    broadcastToAll({
      type: 'notification',
      message: 'Waiting for another player...',
      notificationType: 'info'
    });
    return;
  }

  let allReady = true;
  players.forEach(data => {
    if (!data.isReady) allReady = false;
  });

  if (allReady) {
    startCountdown(world);
  }
}

function startCountdown(world: any) {
  gameState = 'countdown';
  currentRound++;

  broadcastToAll({
    type: 'game_state',
    state: 'countdown',
    round: currentRound,
    totalRounds: CONFIG.ROUNDS_PER_MATCH,
  });

  // 3-2-1 countdown
  let count = 3;
  const countdownInterval = setInterval(() => {
    broadcastToAll({
      type: 'countdown',
      count
    });

    count--;
    if (count < 0) {
      clearInterval(countdownInterval);
      startShooting(world);
    }
  }, 1000);
}

function startShooting(world: any) {
  gameState = 'shooting';
  timeRemaining = CONFIG.SHOT_TIME_LIMIT;

  broadcastToAll({
    type: 'game_state',
    state: 'shooting',
    time: timeRemaining,
  });

  // Start shot timer
  shotTimer = setInterval(() => {
    timeRemaining--;
    broadcastToAll({ type: 'time_update', time: timeRemaining });

    if (timeRemaining <= 0) {
      // Time's up - missed shot
      handleMiss();
    }
  }, 1000);
}

// Note: kickBall replaced by executeKick() which uses camera direction

function checkBallPosition() {
  if (!ball || gameState !== 'shooting') return;

  const ballPos = ball.position;

  // Check if ball went past goal line but missed the goal
  if (ballPos.z > CONFIG.GOAL_Z) {
    // Check if within goal frame
    const inWidth = Math.abs(ballPos.x) < CONFIG.GOAL_WIDTH / 2;
    const inHeight = ballPos.y > 0 && ballPos.y < CONFIG.GOAL_HEIGHT;

    if (inWidth && inHeight) {
      handleGoal();
    } else {
      handleMiss();
    }
  }
}

function handleGoal() {
  if (gameState !== 'shooting') return;

  gameState = 'celebrating';
  clearShotTimer();

  // Find shooter and add score
  players.forEach(data => {
    if (data.isShooter) {
      data.score++;
    }
  });

  // Play goal sound
  if (ball?.world) {
    new Audio({
      uri: 'audio/sfx/game/success.mp3',
      volume: 0.7,
    }).play(ball.world);
  }

  broadcastToAll({
    type: 'notification',
    message: 'GOAL!',
    notificationType: 'success',
    duration: 2000,
  });

  updateScores();

  // Reset after delay
  setTimeout(() => {
    if (ball?.world) {
      prepareNextRound(ball.world);
    }
  }, CONFIG.RESET_DELAY);
}

function handleMiss() {
  if (gameState !== 'shooting') return;

  gameState = 'resetting';
  clearShotTimer();

  // Find goalkeeper and add score (save)
  players.forEach(data => {
    if (!data.isShooter) {
      data.score++;
    }
  });

  broadcastToAll({
    type: 'notification',
    message: 'SAVED!',
    notificationType: 'error',
    duration: 2000,
  });

  updateScores();

  // Reset after delay
  setTimeout(() => {
    if (ball?.world) {
      prepareNextRound(ball.world);
    }
  }, CONFIG.RESET_DELAY);
}

function prepareNextRound(world: any) {
  // Check if match is over
  if (currentRound >= CONFIG.ROUNDS_PER_MATCH) {
    endMatch(world);
    return;
  }

  // Swap roles
  players.forEach((data, id) => {
    data.isShooter = !data.isShooter;
    data.isCharging = false;
    data.chargeStartTime = 0;

    // Move player to new position
    const newPos = data.isShooter ? CONFIG.SHOOTER_SPAWN : CONFIG.GOALKEEPER_SPAWN;
    data.entity.setPosition(newPos);

    // Update camera mode based on new role
    const player = data.entity.player;
    if (data.isShooter) {
      setupShooterEntity(data.entity, player);
    } else {
      setupGoalkeeperEntity(data.entity, player);
    }
  });

  // Reset ball position
  resetBall();

  // Start next round countdown
  startCountdown(world);
}

function endMatch(world: any) {
  gameState = 'waiting';

  // Find winner
  let winner: PlayerData | null = null;
  let highScore = -1;

  players.forEach(data => {
    if (data.score > highScore) {
      highScore = data.score;
      winner = data;
    }
  });

  if (winner) {
    broadcastToAll({
      type: 'game_over',
      winner: winner.entity.name,
      winnerScore: winner.score,
    });

    world.chatManager.sendBroadcastMessage(
      `MATCH OVER! ${winner.entity.name} wins with ${winner.score} points!`,
      'FFD700'
    );
  }

  // Reset everything
  setTimeout(() => {
    resetGame(world);
  }, 5000);
}

function resetGame(world: any) {
  gameState = 'waiting';
  currentRound = 0;
  clearShotTimer();

  // Reset all players
  let isFirst = true;
  players.forEach(data => {
    data.score = 0;
    data.isReady = false;
    data.shotsTaken = 0;
    data.isShooter = isFirst;
    data.isCharging = false;
    data.chargeStartTime = 0;

    const pos = isFirst ? CONFIG.SHOOTER_SPAWN : CONFIG.GOALKEEPER_SPAWN;
    data.entity.setPosition(pos);

    // Reset camera mode based on role
    const player = data.entity.player;
    if (isFirst) {
      setupShooterEntity(data.entity, player);
    } else {
      setupGoalkeeperEntity(data.entity, player);
    }

    isFirst = false;
  });

  resetBall();

  broadcastToAll({
    type: 'game_reset',
    state: 'waiting',
  });
}

function resetBall() {
  if (!ball) return;

  ball.setPosition(CONFIG.BALL_SPAWN);
  ball.setLinearVelocity({ x: 0, y: 0, z: 0 });
  ball.setAngularVelocity({ x: 0, y: 0, z: 0 });
  ball.wakeUp();
}

function diveGoalkeeper(entity: DefaultPlayerEntity, direction: 'left' | 'right') {
  const diveDistance = 3;
  const diveX = direction === 'left' ? -diveDistance : diveDistance;

  entity.applyImpulse({
    x: diveX * 5,
    y: 2,
    z: 0
  });

  broadcastToAll({
    type: 'notification',
    message: `Diving ${direction.toUpperCase()}!`,
    notificationType: 'info',
    duration: 500,
  });
}

// ===========================================
// UTILITIES
// ===========================================

function clearShotTimer() {
  if (shotTimer) {
    clearInterval(shotTimer);
    shotTimer = null;
  }
}

function sendGameState(player: any) {
  const playerData = players.get(player.id);

  const leaderboard: any[] = [];
  players.forEach(data => {
    leaderboard.push({
      name: data.entity.name,
      score: data.score,
      isCurrentPlayer: data.entity.player.id === player.id,
      isShooter: data.isShooter,
    });
  });

  player.ui.sendData({
    type: 'game_state',
    state: gameState,
    round: currentRound,
    totalRounds: CONFIG.ROUNDS_PER_MATCH,
    time: timeRemaining,
    isShooter: playerData?.isShooter ?? false,
    leaderboard,
  });
}

function updateScores() {
  const leaderboard: any[] = [];
  players.forEach(data => {
    leaderboard.push({
      name: data.entity.name,
      score: data.score,
      isShooter: data.isShooter,
    });
  });

  players.forEach((data, id) => {
    data.entity.player.ui.sendData({
      type: 'score_update',
      leaderboard,
      yourScore: data.score,
    });
  });
}

function broadcastToAll(data: any) {
  players.forEach(playerData => {
    playerData.entity.player.ui.sendData(data);
  });
}
