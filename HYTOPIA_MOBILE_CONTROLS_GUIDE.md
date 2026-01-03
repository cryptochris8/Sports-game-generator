# Hytopia Mobile Controls - Complete Developer Guide

> **Last Updated:** December 2024
> **SDK Version:** 0.14.30+
> **Author:** Compiled from official Hytopia SDK documentation, MCP tools, and community research

---

## Table of Contents

1. [Overview](#overview)
2. [Mobile Detection](#mobile-detection)
3. [Built-in Mobile Controls](#built-in-mobile-controls)
4. [Creating Custom Mobile Buttons](#creating-custom-mobile-buttons)
5. [Input Names Reference](#input-names-reference)
6. [Server-Side Input Handling](#server-side-input-handling)
7. [Sending Data to Server (Alternative Method)](#sending-data-to-server-alternative-method)
8. [Best Practices](#best-practices)
9. [Testing Mobile Controls](#testing-mobile-controls)
10. [Known Issues & Gotchas](#known-issues--gotchas)
11. [Complete Code Examples](#complete-code-examples)
12. [Troubleshooting](#troubleshooting)

---

## Overview

Hytopia is a **mobile-first platform** - over 90% of current plays come from mobile devices. The platform fully supports cross-platform development where you write your game once and it works on web, desktop, and mobile.

### Key Concepts

- **Server-Authoritative Input**: All player inputs stream to your game server each tick
- **Automatic Mobile Detection**: The Hytopia client handles mobile detection internally
- **Built-in Touch Controls**: Movement joystick and camera controls are automatic
- **Custom UI Buttons**: You create action buttons using `hytopia.pressInput()`
- **Landscape Only**: All Hytopia games run in landscape mode on mobile

---

## Mobile Detection

### CSS Detection (Automatic)

The Hytopia client **automatically adds a `.mobile` class** to the `<body>` element on mobile devices:

```css
/* Hidden by default on desktop */
.mobile-controls {
  display: none;
}

/* Visible only on mobile */
body.mobile .mobile-controls {
  display: flex;
  position: fixed;
  bottom: 40px;
  right: 40px;
}
```

### JavaScript Detection

Use the global `hytopia` object to detect mobile:

```javascript
// Check if running on mobile
if (hytopia.isMobile) {
  console.log('Running on mobile device');
  // Show mobile-specific controls
  document.getElementById('mobile-controls').style.display = 'flex';
}
```

### Important Notes on Detection

- `hytopia.isMobile` returns `true` for phones and tablets
- Detection is handled by the client's `MobileManager` class
- The `.mobile` class is added to `<body>` automatically by the Hytopia client
- **Do NOT manually add the `.mobile` class** - let Hytopia handle it

---

## Built-in Mobile Controls

The Hytopia client provides automatic touch controls:

### Control Regions

| Screen Region | Control | Behavior |
|--------------|---------|----------|
| **Left 40%** | Movement Joystick | Touch and drag to move |
| **Right 60%** | Camera Control | Touch and drag to look around |

This is similar to Roblox and Fortnite control schemes.

### What You Need to Add

The built-in controls only handle **movement and camera**. You must create custom buttons for:
- Jump
- Sprint
- Interact / Action (left mouse click equivalent)
- Any game-specific actions

---

## Creating Custom Mobile Buttons

### The Core API: `hytopia.pressInput()`

This is the **primary method** for triggering inputs from UI buttons:

```javascript
hytopia.pressInput(inputName, pressed);
```

| Parameter | Type | Description |
|-----------|------|-------------|
| `inputName` | string | The input key to simulate (see Input Names Reference) |
| `pressed` | boolean | `true` to press, `false` to release |

### Basic Button Implementation

```html
<div id="mobile-controls" style="display:none">
  <button id="mobile-jump-button" class="mobile-button">JUMP</button>
  <button id="mobile-action-button" class="mobile-button">ACTION</button>
</div>

<script>
  // Only show on mobile
  if (hytopia.isMobile) {
    document.getElementById('mobile-controls').style.display = 'flex';
  }

  // Jump button - TAP behavior (press and quick release)
  const jumpBtn = document.getElementById('mobile-jump-button');
  jumpBtn.addEventListener('touchstart', (e) => {
    e.preventDefault();
    jumpBtn.classList.add('active');
    hytopia.pressInput('sp', true);  // 'sp' = spacebar = jump
  }, { passive: false });

  jumpBtn.addEventListener('touchend', (e) => {
    e.preventDefault();
    jumpBtn.classList.remove('active');
    hytopia.pressInput('sp', false);
  }, { passive: false });

  jumpBtn.addEventListener('touchcancel', (e) => {
    jumpBtn.classList.remove('active');
    hytopia.pressInput('sp', false);
  }, { passive: false });

  // Action button - HOLD behavior (for charging)
  const actionBtn = document.getElementById('mobile-action-button');
  actionBtn.addEventListener('touchstart', (e) => {
    e.preventDefault();
    actionBtn.classList.add('active');
    hytopia.pressInput('ml', true);  // 'ml' = mouse left = action
  }, { passive: false });

  actionBtn.addEventListener('touchend', (e) => {
    e.preventDefault();
    actionBtn.classList.remove('active');
    hytopia.pressInput('ml', false);
  }, { passive: false });

  actionBtn.addEventListener('touchcancel', (e) => {
    actionBtn.classList.remove('active');
    hytopia.pressInput('ml', false);
  }, { passive: false });
</script>
```

---

## Input Names Reference

### Keyboard Inputs

| Input Key | Actual Key | Common Use |
|-----------|------------|------------|
| `w` | W key | Move forward |
| `a` | A key | Move left |
| `s` | S key | Move backward |
| `d` | D key | Move right |
| `sp` | Spacebar | Jump |
| `sh` | Shift | Sprint |
| `q`, `e`, `r`, `f` | Q, E, R, F | Custom actions |
| `z`, `x`, `c`, `v` | Z, X, C, V | Custom actions |
| `0` - `9` | Number keys | Hotbar/slots |

### Mouse Inputs

| Input Key | Description | Common Use |
|-----------|-------------|------------|
| `ml` | Mouse Left Click | Primary action (shoot, throw, interact) |
| `mr` | Mouse Right Click | Secondary action (aim, block) |

### Camera Inputs (Read-Only)

| Input Key | Description |
|-----------|-------------|
| `pitch` | Camera pitch in radians |
| `yaw` | Camera yaw in radians |
| `cp` | Camera pitch (server receives this) |
| `cy` | Camera yaw (server receives this) |

---

## Server-Side Input Handling

### Accessing Player Input

The server receives input via the `TICK_WITH_PLAYER_INPUT` event:

```typescript
import {
  DefaultPlayerEntityController,
  BaseEntityControllerEvent
} from 'hytopia';

const controller = playerEntity.controller as DefaultPlayerEntityController;

controller.on(BaseEntityControllerEvent.TICK_WITH_PLAYER_INPUT, ({ input }) => {
  // input.ml = true when left mouse/action button is held
  if (input.ml) {
    console.log('Player is holding action button');
  }

  // input.sp = true when jump is pressed
  if (input.sp) {
    console.log('Player pressed jump');
  }
});
```

### Direct Player Input Access

```typescript
// Access current input state directly
const isJumping = player.input.sp;
const isShooting = player.input.ml;
const isRunning = player.input.sh;
```

### Cancelling Inputs (Single-Fire Mechanism)

```typescript
controller.on(BaseEntityControllerEvent.TICK_WITH_PLAYER_INPUT, ({ input }) => {
  if (input.ml) {
    // Fire once
    this.fireWeapon();
    // Require re-press for next shot
    input.ml = false;
  }
});
```

---

## Sending Data to Server (Alternative Method)

For complex interactions or custom data, use `hytopia.sendData()`:

### Client-Side (UI)

```javascript
// Send custom data to server
hytopia.sendData({
  type: 'custom_action',
  action: 'throw',
  power: 0.85
});
```

### Server-Side

```typescript
import { PlayerUIEvent } from 'hytopia';

player.ui.on(PlayerUIEvent.DATA, ({ playerUI, data }) => {
  if (data.type === 'custom_action') {
    console.log(`Player ${playerUI.player.username} action: ${data.action}`);
    // Handle the action
  }
});
```

### When to Use Each Method

| Method | Use Case |
|--------|----------|
| `hytopia.pressInput()` | Standard game inputs (move, jump, shoot) |
| `hytopia.sendData()` | Custom data, complex interactions, UI-specific events |

---

## Best Practices

### 1. Always Use `preventDefault()`

```javascript
button.addEventListener('touchstart', (e) => {
  e.preventDefault();  // CRITICAL: Prevents scrolling, zooming, highlights
  hytopia.pressInput('ml', true);
}, { passive: false });  // Must set passive: false to allow preventDefault
```

### 2. Handle ALL Touch Events

```javascript
// ALWAYS handle touchstart, touchend, AND touchcancel
button.addEventListener('touchstart', startHandler, { passive: false });
button.addEventListener('touchend', endHandler, { passive: false });
button.addEventListener('touchcancel', endHandler, { passive: false });  // Critical!
```

### 3. Track Touch Identifiers for Multi-Touch

```javascript
let activeTouchId = null;

button.addEventListener('touchstart', (e) => {
  e.preventDefault();
  const touch = e.changedTouches[0];
  activeTouchId = touch.identifier;
  hytopia.pressInput('ml', true);
}, { passive: false });

button.addEventListener('touchend', (e) => {
  for (const touch of e.changedTouches) {
    if (touch.identifier === activeTouchId) {
      activeTouchId = null;
      hytopia.pressInput('ml', false);
    }
  }
}, { passive: false });
```

### 4. Add Mouse Events for Desktop Testing

```javascript
// Touch events for mobile
button.addEventListener('touchstart', onStart, { passive: false });
button.addEventListener('touchend', onEnd, { passive: false });
button.addEventListener('touchcancel', onEnd, { passive: false });

// Mouse events for desktop testing
button.addEventListener('mousedown', onStart);
button.addEventListener('mouseup', onEnd);
button.addEventListener('mouseleave', onEnd);
```

### 5. Visual Feedback on Press

```css
.mobile-button {
  transition: transform 0.1s, background-color 0.1s;
}

.mobile-button.active {
  transform: scale(0.92);
  background-color: rgba(0, 0, 0, 0.75);
}
```

### 6. Minimum Touch Target Size

- **Minimum:** 44x44 pixels (Apple HIG)
- **Recommended:** 64x64 pixels or larger for action buttons
- **Large buttons:** 80x80 pixels for primary actions

### 7. CSS for Touch Buttons

```css
.mobile-button {
  /* Prevent iOS callout */
  -webkit-touch-callout: none;

  /* Prevent text selection */
  user-select: none;
  -webkit-user-select: none;

  /* Remove tap highlight */
  -webkit-tap-highlight-color: transparent;

  /* Prevent default touch behaviors */
  touch-action: none;

  /* Remove focus outline */
  outline: none;
}
```

---

## Testing Mobile Controls

### Method 1: Real Device (RECOMMENDED)

This is the **most reliable** way to test:

1. Start your local Hytopia server: `npx hytopia start`
2. Find your computer's local IP address (e.g., `192.168.1.42`)
3. On your phone/tablet, open: `https://hytopia.com/play?server=192.168.1.42:8080`
4. Accept any self-signed certificate warnings

### Method 2: USB Remote Debugging (Best for Debugging)

1. Enable USB debugging on your Android device
2. Connect device via USB
3. Open `chrome://inspect` in Chrome on your computer
4. Your device/page will appear - click "Inspect"
5. You get full DevTools while the page runs on the real device

### Method 3: Chrome DevTools Emulation (Quick Checks Only)

**WARNING:** Chrome emulation has significant limitations!

1. Open DevTools (F12)
2. Click the device toolbar icon (Ctrl+Shift+M)
3. Select a device preset
4. Open More Tools → Sensors → Set Touch to "Force enabled"

### Known Issues with Chrome Emulation

| Issue | Impact |
|-------|--------|
| `hytopia.isMobile` may return `false` | Mobile UI won't appear |
| `pointerType` may be `'mouse'` instead of `'touch'` | Events may not fire correctly |
| Touch events synthesized from mouse | Not identical to real touch |
| Pointer lock doesn't work | Can't test desktop pointer lock |
| No multi-touch gestures | Can't test pinch/rotate |

---

## Known Issues & Gotchas

### 1. Chrome Emulator Mobile Detection

**Problem:** `hytopia.isMobile` may return `false` in Chrome's device emulator.

**Solution:** Test on a real device, OR manually show mobile controls for testing:

```javascript
// FOR TESTING ONLY - remove in production
if (hytopia.isMobile || window.location.search.includes('forceMobile=true')) {
  document.getElementById('mobile-controls').style.display = 'flex';
}
```

### 2. Touch Events Not Firing

**Problem:** Touch events don't fire in emulator.

**Solution:** Add both touch AND mouse event listeners:

```javascript
// Works on both mobile and desktop
button.addEventListener('touchstart', handler, { passive: false });
button.addEventListener('mousedown', handler);
```

### 3. Pointer Lock (Desktop Only)

**Note:** Pointer lock APIs only work on desktop. They have no effect on mobile. This is by design.

### 4. UI Blocking Touch-to-Look

**Problem:** UI elements intercept touch events meant for camera control.

**Solution:** Set `pointer-events: none` on non-interactive UI:

```css
#game-hud {
  pointer-events: none;  /* Allow touch pass-through */
}

.mobile-button {
  pointer-events: auto;  /* But capture button touches */
}
```

### 5. Landscape Orientation Only

All Hytopia games run in **landscape mode only** on mobile. Design your UI accordingly.

---

## Complete Code Examples

### Example 1: Simple Action Button

```html
<style>
  .mobile-controls {
    display: none;
    position: fixed;
    bottom: 40px;
    right: 40px;
    z-index: 100;
  }

  body.mobile .mobile-controls {
    display: flex;
    gap: 14px;
  }

  .mobile-button {
    width: 64px;
    height: 64px;
    border-radius: 50%;
    background: rgba(0, 0, 0, 0.5);
    border: 2px solid rgba(255, 255, 255, 0.3);
    color: white;
    font-size: 12px;
    font-weight: bold;
    display: flex;
    align-items: center;
    justify-content: center;

    /* Touch optimizations */
    touch-action: none;
    -webkit-tap-highlight-color: transparent;
    -webkit-touch-callout: none;
    user-select: none;
    cursor: pointer;
  }

  .mobile-button.active {
    transform: scale(0.92);
    background: rgba(0, 0, 0, 0.75);
    border-color: rgba(255, 255, 255, 0.6);
  }
</style>

<div class="mobile-controls">
  <button id="btn-action" class="mobile-button">ACTION</button>
  <button id="btn-jump" class="mobile-button">JUMP</button>
</div>

<script>
  function setupButton(buttonId, inputName) {
    const btn = document.getElementById(buttonId);
    if (!btn) return;

    let isPressed = false;

    function press() {
      if (isPressed) return;
      isPressed = true;
      btn.classList.add('active');
      hytopia.pressInput(inputName, true);
    }

    function release() {
      if (!isPressed) return;
      isPressed = false;
      btn.classList.remove('active');
      hytopia.pressInput(inputName, false);
    }

    // Touch events
    btn.addEventListener('touchstart', (e) => { e.preventDefault(); press(); }, { passive: false });
    btn.addEventListener('touchend', (e) => { e.preventDefault(); release(); }, { passive: false });
    btn.addEventListener('touchcancel', release, { passive: false });

    // Mouse events for testing
    btn.addEventListener('mousedown', (e) => { e.preventDefault(); press(); });
    btn.addEventListener('mouseup', release);
    btn.addEventListener('mouseleave', release);
  }

  // Initialize buttons
  setupButton('btn-action', 'ml');  // Left mouse = action
  setupButton('btn-jump', 'sp');    // Spacebar = jump
</script>
```

### Example 2: Hold-to-Charge Button (for throwing/shooting)

```html
<style>
  #throw-button {
    width: 80px;
    height: 80px;
    border-radius: 50%;
    background: linear-gradient(135deg, rgba(0, 150, 0, 0.85), rgba(0, 100, 0, 0.95));
    border: 3px solid rgba(0, 255, 100, 0.6);
    color: white;
    position: fixed;
    bottom: 40px;
    right: 40px;
    z-index: 100;

    /* Touch optimizations */
    touch-action: none;
    -webkit-tap-highlight-color: transparent;
    -webkit-touch-callout: none;
    user-select: none;
  }

  #throw-button.active {
    transform: scale(0.92);
    background: linear-gradient(135deg, rgba(0, 200, 50, 0.95), rgba(0, 150, 0, 1));
    box-shadow: 0 0 20px rgba(0, 255, 100, 0.5);
  }
</style>

<button id="throw-button">THROW</button>

<script>
  const throwBtn = document.getElementById('throw-button');
  let isHolding = false;
  let activeTouchId = null;

  function startCharge(touchId) {
    if (isHolding) return;
    isHolding = true;
    activeTouchId = touchId;
    throwBtn.classList.add('active');
    hytopia.pressInput('ml', true);
    console.log('[Throw] Charge started');
  }

  function releaseCharge() {
    if (!isHolding) return;
    isHolding = false;
    activeTouchId = null;
    throwBtn.classList.remove('active');
    hytopia.pressInput('ml', false);
    console.log('[Throw] Released');
  }

  // Touch events
  throwBtn.addEventListener('touchstart', (e) => {
    e.preventDefault();
    const touch = e.changedTouches[0];
    startCharge(touch.identifier);
  }, { passive: false });

  throwBtn.addEventListener('touchend', (e) => {
    e.preventDefault();
    for (const touch of e.changedTouches) {
      if (touch.identifier === activeTouchId) {
        releaseCharge();
        break;
      }
    }
  }, { passive: false });

  throwBtn.addEventListener('touchcancel', (e) => {
    releaseCharge();
  }, { passive: false });

  // Mouse events for desktop testing
  throwBtn.addEventListener('mousedown', (e) => {
    e.preventDefault();
    startCharge(-1);
  });

  throwBtn.addEventListener('mouseup', (e) => {
    releaseCharge();
  });

  throwBtn.addEventListener('mouseleave', (e) => {
    if (isHolding) releaseCharge();
  });

  // Prevent context menu on long press
  throwBtn.addEventListener('contextmenu', (e) => {
    e.preventDefault();
  });
</script>
```

### Example 3: Complete Mobile UI with Multiple Buttons

```html
<style>
  #mobile-controls {
    display: none;
    position: fixed;
    bottom: 30px;
    right: 20px;
    z-index: 100;
    flex-direction: column;
    gap: 15px;
    align-items: flex-end;
  }

  body.mobile #mobile-controls {
    display: flex;
  }

  .button-row {
    display: flex;
    gap: 15px;
  }

  .mobile-btn {
    width: 60px;
    height: 60px;
    border-radius: 50%;
    background: rgba(0, 0, 0, 0.6);
    border: 2px solid rgba(255, 255, 255, 0.4);
    color: white;
    font-size: 20px;
    display: flex;
    align-items: center;
    justify-content: center;
    touch-action: none;
    -webkit-tap-highlight-color: transparent;
    user-select: none;
  }

  .mobile-btn.large {
    width: 80px;
    height: 80px;
    font-size: 14px;
    font-weight: bold;
  }

  .mobile-btn.active {
    transform: scale(0.9);
    background: rgba(255, 255, 255, 0.3);
  }
</style>

<div id="mobile-controls">
  <div class="button-row">
    <button id="btn-sprint" class="mobile-btn">S</button>
    <button id="btn-jump" class="mobile-btn">J</button>
  </div>
  <button id="btn-action" class="mobile-btn large">ACTION</button>
</div>

<script>
  function wireButton(id, input, behavior = 'hold') {
    const btn = document.getElementById(id);
    if (!btn) return;

    let pressed = false;

    function down() {
      if (pressed) return;
      pressed = true;
      btn.classList.add('active');
      hytopia.pressInput(input, true);

      if (behavior === 'tap') {
        setTimeout(() => {
          up();
        }, 120);
      }
    }

    function up() {
      if (!pressed) return;
      pressed = false;
      btn.classList.remove('active');
      hytopia.pressInput(input, false);
    }

    // Touch
    btn.addEventListener('touchstart', (e) => { e.preventDefault(); down(); }, { passive: false });
    btn.addEventListener('touchend', (e) => { e.preventDefault(); up(); }, { passive: false });
    btn.addEventListener('touchcancel', up, { passive: false });

    // Mouse
    btn.addEventListener('mousedown', (e) => { e.preventDefault(); down(); });
    btn.addEventListener('mouseup', up);
    btn.addEventListener('mouseleave', up);
  }

  // Wire up buttons
  wireButton('btn-action', 'ml', 'hold');   // Hold for action
  wireButton('btn-jump', 'sp', 'tap');      // Tap for jump
  wireButton('btn-sprint', 'sh', 'hold');   // Hold for sprint
</script>
```

---

## Troubleshooting

### Button Not Responding on Mobile

1. Check if `body.mobile` class is present (inspect element)
2. Verify `hytopia.isMobile` returns `true` (console log)
3. Ensure using `touchstart`/`touchend` events, not just `click`
4. Check `{ passive: false }` is set on touch event listeners
5. Verify `e.preventDefault()` is called

### Input Not Reaching Server

1. Check input name is correct (e.g., `'ml'` not `'leftMouse'`)
2. Verify button state logging shows press/release
3. Check server-side `TICK_WITH_PLAYER_INPUT` handler
4. Try `hytopia.sendData()` as alternative

### Chrome Emulator Not Working

1. **This is expected** - use a real device for reliable testing
2. Enable "Force touch" in DevTools Sensors panel
3. Add mouse event listeners for desktop testing fallback

### Visual Feedback Not Showing

1. Check CSS `.active` class is being added
2. Verify `classList.add('active')` is called on press
3. Check CSS specificity isn't overriding `.active` styles

---

## Resources

- [Hytopia Mobile Documentation](https://dev.hytopia.com/sdk-guides/mobile)
- [Hytopia Input & Controls](https://dev.hytopia.com/sdk-guides/input-and-controls)
- [Hytopia User Interface Guide](https://dev.hytopia.com/sdk-guides/user-interface)
- [Hytopia Discord](https://discord.gg/hytopia)
- [Hytopia Blog - Mobile Updates](https://blog.hytopia.com)

---

## Summary Checklist

- [ ] Use `hytopia.isMobile` for JavaScript detection
- [ ] Use `body.mobile` CSS class for styling
- [ ] Use `hytopia.pressInput(inputName, pressed)` for button actions
- [ ] Handle `touchstart`, `touchend`, AND `touchcancel` events
- [ ] Set `{ passive: false }` on touch event listeners
- [ ] Call `e.preventDefault()` to prevent browser defaults
- [ ] Add mouse events for desktop testing
- [ ] Use minimum 44px touch targets (64px+ recommended)
- [ ] Add CSS touch optimizations (`touch-action: none`, etc.)
- [ ] Test on real device for final verification
- [ ] Design for landscape orientation only
