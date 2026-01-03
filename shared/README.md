# Athlete Domains - Shared UI System

A unified branding and UI component library for all Athlete Domains sports games on Hytopia.

## Quick Start

### 1. Copy the shared folder to your game

```bash
cp -r shared/ your-game/assets/
```

### 2. Use the complete HUD template

Copy `shared/ui/templates/game-hud.html` to your game's `assets/ui/index.html` and customize the `GAME_CONFIG`:

```javascript
const GAME_CONFIG = {
  title: '3-POINT SHOOTOUT',   // Splash screen title
  icon: '',                    // Game icon emoji
  actionLabel: 'SHOOT',         // Primary button label
  actionIcon: '',              // Primary button icon
  showJumpButton: true,         // Show jump button
  showPowerBar: true,           // Show power meter
  showCrosshair: true,          // Show crosshair
  showLeaderboard: true,        // Show leaderboard
  showCombo: true,              // Show combo display
};
```

### 3. Or import individual components

```html
<!-- In your game's UI HTML -->
<link rel="stylesheet" href="{{CDN_ASSETS_URL}}/shared/ui/branding/theme.css">
<link rel="stylesheet" href="{{CDN_ASSETS_URL}}/shared/ui/components/components.css">
<link rel="stylesheet" href="{{CDN_ASSETS_URL}}/shared/ui/mobile/mobile-controls.css">
```

## File Structure

```
shared/
├── ui/
│   ├── branding/
│   │   └── theme.css           # Color palette, fonts, animations
│   ├── components/
│   │   ├── components.css      # Reusable UI components
│   │   └── splash-screen.html  # Standalone splash screen
│   ├── mobile/
│   │   └── mobile-controls.css # Touch-optimized buttons
│   └── templates/
│       └── game-hud.html       # Complete game UI template
└── README.md
```

## Brand Colors

### Primary Gradient (Purple to Orange)
```css
--ad-purple: #7B2CBF;
--ad-purple-light: #9D4EDD;
--ad-orange: #FF6B00;
--ad-orange-light: #FF8C38;

--ad-gradient-primary: linear-gradient(135deg, var(--ad-purple), var(--ad-orange));
```

### Semantic Colors
```css
--ad-success: #00E676;   /* Scores, positive feedback */
--ad-warning: #FFD600;   /* Timer warnings */
--ad-error: #FF1744;     /* Misses, fouls */
--ad-info: #00B8D4;      /* Info messages */
```

## Components

### Score Panel
```html
<div class="ad-panel">
  <div class="ad-score">
    <span class="ad-score__label">Score</span>
    <span class="ad-score__value">1,250</span>
  </div>
</div>
```

### Timer
```html
<div class="ad-timer">
  <span class="ad-timer__label">Time</span>
  <span class="ad-timer__value">45</span>
</div>

<!-- Add warning class when time is low -->
<span class="ad-timer__value ad-timer__value--warning">10</span>
<span class="ad-timer__value ad-timer__value--danger">5</span>
```

### Leaderboard
```html
<div class="ad-leaderboard">
  <div class="ad-leaderboard__title">Leaderboard</div>
  <ul class="ad-leaderboard__list">
    <li class="ad-leaderboard__item ad-leaderboard__item--first">
      <span class="ad-leaderboard__rank">1</span>
      <span class="ad-leaderboard__name">Player1</span>
      <span class="ad-leaderboard__score">2,500</span>
    </li>
    <li class="ad-leaderboard__item ad-leaderboard__item--current">
      <span class="ad-leaderboard__rank">2</span>
      <span class="ad-leaderboard__name">You</span>
      <span class="ad-leaderboard__score">1,250</span>
    </li>
  </ul>
</div>
```

### Power Bar
```html
<div class="ad-power-bar ad-power-bar--medium">
  <div class="ad-power-bar__fill" style="width: 65%"></div>
  <span class="ad-power-bar__label">Hold to Charge</span>
</div>

<!-- Levels: --low, --medium, --high, --max -->
```

### Notifications
```javascript
// Show a notification
showNotification('GOAL! +100 pts', 'success', 2000);
showNotification('MISSED!', 'error', 1500);
showNotification('Power-up active!', 'info', 3000);
```

### Mobile Action Button
```html
<button class="ad-action-btn" id="btn-action">
  <span class="ad-action-btn__icon"></span>
  <span class="ad-action-btn__label">SHOOT</span>
</button>

<!-- Sport-specific variants -->
<button class="ad-action-btn ad-action-btn--basketball">...</button>
<button class="ad-action-btn ad-action-btn--football">...</button>
<button class="ad-action-btn ad-action-btn--soccer">...</button>
```

### Overlays
```html
<div class="ad-overlay ad-overlay--visible">
  <div class="ad-overlay__title">GAME OVER!</div>
  <div class="ad-overlay__subtitle">You scored 2,500 points</div>
  <div class="ad-overlay__description">New game starting soon...</div>
</div>
```

## Server Communication

### Sending data to UI from server
```typescript
// Update score
player.ui.sendData({
  type: 'score_update',
  score: 1250,
  rank: 2
});

// Update power bar
player.ui.sendData({
  type: 'power_update',
  power: 0.75  // 0-1
});

// Show notification
player.ui.sendData({
  type: 'notification',
  message: 'GOAL! +100 pts',
  notificationType: 'success',
  duration: 2000
});

// Full game state update
player.ui.sendData({
  type: 'game_update',
  state: 'playing',
  score: 1250,
  rank: 2,
  time: 45,
  combo: 3,
  power: 0,
  roundNumber: 1,
  totalRounds: 3,
  roundName: 'Target Practice',
  leaderboard: [
    { rank: 1, name: 'Player1', score: 2500, isCurrentPlayer: false },
    { rank: 2, name: 'You', score: 1250, isCurrentPlayer: true },
  ]
});
```

### Receiving data from UI on server
```typescript
player.ui.on(PlayerUIEvent.DATA, ({ data }) => {
  switch (data.type) {
    case 'player_ready':
      // Player dismissed splash, ready to play
      break;
    case 'action_start':
      // Player started charging action
      break;
    case 'action_release':
      // Player released action
      break;
  }
});
```

## Mobile Controls Pattern

The mobile controls use `hytopia.pressInput()` for input and follow Hytopia SDK best practices:

```javascript
// Touch events with proper handling
btn.addEventListener('touchstart', (e) => {
  e.preventDefault();
  e.stopPropagation();
  hytopia.pressInput('ml', true);  // Left mouse = primary action
}, { passive: false });

btn.addEventListener('touchend', (e) => {
  e.preventDefault();
  hytopia.pressInput('ml', false);
}, { passive: false });

// Always handle touchcancel
btn.addEventListener('touchcancel', () => {
  hytopia.pressInput('ml', false);
}, { passive: false });
```

## Animations

Built-in animation classes:
```css
.ad-animate-pulse      /* Gentle pulsing */
.ad-animate-glow       /* Glowing effect */
.ad-animate-slide-up   /* Slide in from bottom */
.ad-animate-slide-down /* Slide in from top */
.ad-animate-scale-in   /* Scale in */
.ad-animate-fade-in    /* Fade in */
```

## Customizing for Your Game

### Override colors
```css
:root {
  /* Basketball orange theme */
  --ad-purple: #FF6B00;
  --ad-orange: #FF8C38;
}
```

### Sport-specific button
```html
<button class="ad-action-btn ad-action-btn--basketball">
  <span class="ad-action-btn__icon"></span>
  <span class="ad-action-btn__label">SHOOT</span>
</button>
```

## Games Using This System

- 3-Point Shootout (Basketball)
- QB Challenge (Football)
- Penalty Kicks (Soccer)
- [Your game here]

---

**Athlete Domains** | Powered by Hytopia
