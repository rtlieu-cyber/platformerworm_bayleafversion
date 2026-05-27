# Game Design Document: Finding Love as a Worm

## Overview

**Genre:** 2D side-scrolling platformer  
**Perspective:** Side view with horizontally scrolling camera  
**Visual style:** Pixel art (16×16 tiles), rendered with pixel-perfect scaling  
**Title:** "Finding Love as a Worm"  
**Player character:** A small worm-like creature that must navigate a single level, collect bees, and reach an endgoal to complete the level.

The game consists of one level. The player starts at the left side of the map and must traverse platforms to the right, collecting bee collectibles along the way. Reaching the endgoal triggers a "Level Complete" screen. Falling below a certain Y threshold kills the player and restarts the level immediately. The level can be restarted at any time via scene restart.

---

## Player Avatar

### Sprites

The player avatar has three visual states, each represented by a standalone image (not a spritesheet):

| State | Asset Key | Source File | Description |
|-------|-----------|-------------|-------------|
| Idle | `player` | `tile_0055.png` | Default standing/resting sprite |
| Walk | `player_walk` | `tile_0056.png` | Walking animation frame (alternates with `player`) |
| Jump | `player_jump` | `tile_0058.png` | Jumping/airborne sprite |

### Animations

Three animations are defined from these sprites:

| Anim Key | Frames | Frame Rate | Repeat | Notes |
|----------|--------|------------|--------|-------|
| `walk` | `player_walk`, `player` | 15 fps | Loop (`-1`) | Alternates between walk and idle frames |
| `idle` | `player` | — | Loop (`-1`) | Single frame, effectively static |
| `jump` | `player_jump` | — | No repeat | Single frame, played once per jump |

The animation state is driven by player actions each frame:
- **Moving left or right on ground:** play `walk` (looping)
- **Not moving:** play `idle`
- **In air (not touching ground):** play `jump` — this overrides walk/idle regardless of horizontal input

### Scale and Display

The player sprite is rendered at **scale 1.75** of its original pixel size. The player faces right by default. When moving left, the sprite is horizontally flipped. When moving right, the flip is reset.

On collecting a bee, the player's scale increases by **0.1** per bee collected (e.g., after 3 bees, scale = 1.75 + 0.3 = 2.05). This makes the worm visually grow as it "eats."

### Physics Body

The player uses arcade physics as a dynamic (non-static) sprite. Key physics properties:

- **Collide world bounds:** Yes — the player cannot leave the map boundaries
- **Bounce:** None (default 0)
- **Origin:** Default (0.5, 0.5) center — important for correct flip behavior

### Spawn Position

The player spawns at pixel coordinates **(60, 140)** in world space.

---

## Player Movement

### Horizontal Movement

| Property | Value | Notes |
|----------|-------|-------|
| Acceleration | 300 px/s² | Applied when left/right key held |
| Drag (X) | 8000 px/s² | Applied when no directional input; decelerates the player quickly |
| No drag while moving | — | Drag is only set when acceleration is 0 |

Movement is acceleration-based, not velocity-based. When the player holds a direction key, a constant acceleration of 300 px/s² is applied. When no key is held, acceleration is zeroed and drag of 8000 px/s² is applied, causing rapid deceleration. This creates a responsive stop but a smooth start.

**Important:** Drag > Acceleration. If drag were less than acceleration, the player would slide on ice-like surfaces. The current ratio (8000 vs 300) produces snappy, controllable stops.

### Vertical Movement (Jumping)

| Property | Value | Notes |
|----------|-------|-------|
| Jump velocity | -500 px/s | Negative = upward in Phaser's coordinate system |
| Gravity (Y) | 1500 px/s² | Applied every physics step |
| Max jumps | 2 | First jump from ground, second from air (double jump) |

#### Jump Rules

1. **First jump:** Triggered when `cursors.up` is just-pressed (`JustDown`) and the player is touching/blocked by the ground below. Sets Y velocity to -500. Decrements `jumpsRemaining` from 2 to 1.
2. **Double jump (air jump):** Triggered when `cursors.up` is just-pressed and the player is airborne, but `jumpsRemaining > 0`. Sets Y velocity to -500. Decrements `jumpsRemaining` by 1.
3. **Jump reset:** When the player transitions from airborne to grounded (lands), `jumpsRemaining` is reset to `maxJumps` (2). This is detected by checking `body.blocked.down` transitioning from false to true (using a `wasOnGround` tracking variable).
4. **No jump when out of remaining jumps:** If `jumpsRemaining` is 0 and the player is airborne, pressing up does nothing.

**Note:** `body.blocked.down` is used instead of `body.touching.down` because `blocked` applies to tilemap tile collisions, while `touching` applies to sprite-vs-sprite collisions.

### Movement Disable

A boolean flag `movementDisabled` can be set to `true` to prevent all player input (left, right, up). This is activated when the player reaches the endgoal, freezing them in place.

---

## Game World

### Map Dimensions

| Property | Value |
|----------|-------|
| Map width | 96 tiles |
| Map height | 18 tiles |
| Tile size | 16 × 16 pixels |
| Map pixel width | 1536 px |
| Map pixel height | 288 px |
| Orientation | Orthogonal |

### Tilemap Layers

The level is built from four tile layers in Tiled, each rendered as a separate Phaser tilemap layer:

| Layer Name | Purpose | Depth/Scroll | Collision | Visible |
|------------|---------|--------------|-----------|---------|
| **Background** | Decorative background tiles (sky, clouds, bushes) | Depth: -10, scroll factor: 0.75 (parallax), offset Y: 36 px in create | No collision | Yes (visible) |
| **Ground-n-Platforms** | Solid terrain the player walks on and collides with | Default depth (0), default scroll (1.0) | Tiles with `collides: true` property are collidable | Yes |
| **Bee** | Collectible bee locations (sprite data, not rendered as tiles) | — | Overlap detection (no physical collision) | Tiles hidden; bees rendered as sprites |
| **Endgoal** | Endgoal/finish trigger locations | — | Overlap detection (no physical collision) | Tiles rendered normally |

#### Background Layer Details

- Rendered with `setScrollFactor(0.75)` for a 75% parallax effect — background moves slower than foreground, creating depth
- Placed at depth -10 (behind everything else)
- Y offset of 36 pixels when created (shifts the background layer down by 36 px, approximately 2 tile rows, to fill vertical space given the parallax)
- Tile IDs used: 1 (sky, dominant), 2, 3 (clouds/foliage), 12, 13 (decorative elements)

#### Ground-n-Platforms Layer Details

- This is the primary collision layer. Tiles that have the Tiled custom property `collides = true` are set as collidable via `setCollisionByProperty({ collides: true })`.
- Collidable tile IDs (from Tiled properties): 3, 4, 5, 6, 7, 8, 9, 19, 20, 21, 22, 23, 27, 28
- Non-collidable tile IDs used in this layer: 1, 10, 15, 17, 24, 25, 26, 29 (decorative overlays on top of ground)
- All platform types behave identically — there are no one-way platforms, ice tiles, or other special surface types. Every collidable tile is a standard solid block.

### World Bounds

The physics world bounds are set to `(0, 0, map.widthInPixels, map.heightInPixels)` — the player cannot leave the map horizontally. Vertically, the world bounds prevent going above the map but the fall-death check (see below) catches players that fall below the playable area.

---

## Collectibles (Bees)

### Bee Spawning

Bees are not rendered as tilemap layer tiles. Instead, the game iterates the `Bee` tile layer using `forEachTile`, finds every tile with `index > 0`, and creates a static physics sprite for each:

| Tile ID in layer | Meaning | Sprite frame index |
|-------------------|---------|--------------------|
| 34 | Bee type A | Frame 33 (tile.index - 1, because sprite frames are 0-indexed while Tiled tile IDs are 1-indexed) |
| 53 | Bee type B | Frame 52 |

Each bee sprite:
- Belongs to a static physics group (`beeGroup`)
- Uses the `tilemap_tiles` spritesheet with frame = `tile.index - 1`
- Origin: (0.5, 0.5) — centered
- Position: tile center coordinates (`tile.getCenterX()`, `tile.getCenterY()`)
- **No physical collision** — the player overlaps with bees, does not bump into them
- The `Bee` tile layer is set to invisible after spawning; bees exist only as sprites

There are **9 total bees** in the level (5 of type A, 4 of type B). Both types behave identically from a gameplay perspective.

### Bee Collection

When the player overlaps a bee sprite:

1. The bee sprite is **destroyed** (removed from the game entirely, not just hidden)
2. Player score increases by **10 points** per bee
3. The SFX `nomnom` (footstep sound) plays once
4. The player sprite scale increases by **0.1** (worm grows)

Score is displayed as text: `"Score: X"` where X is the cumulative total.

---

## Endgoal

### Endgoal Spawning

The `Endgoal` tile layer is processed similarly to bees. Tiles with the Tiled custom property `endgoal = true` are converted into static physics sprites:

| Tile IDs in layer | Tiled property | Sprite frame index |
|--------------------|----------------|--------------------|
| 40 | `endgoal: true`, `collides: false` | Frame 39 |
| 48 | `endgoal: true`, `collides: false` | Frame 47 |
| 49 | `endgoal: true`, `collides: false` | Frame 48 |
| 50 | `endgoal: true`, `collides: false` | Frame 49 |

Each endgoal sprite:
- Belongs to a static physics group (`endgoalGroup`)
- Uses the `tilemap_tiles` spritesheet with frame = `tile.index - 1`
- Origin: (0.5, 0.5)
- **No physical collision** — overlap detection only (the property `collides` is explicitly `false` on these tiles)
- The endgoal layer itself remains visible (unlike the Bee layer)

There are **18 endgoal tiles** in the level forming a structure (5+3+5+5 tiles), likely representing a door or flag.

### Endgoal Behavior

When the player overlaps any endgoal sprite:

1. **Player movement is frozen:** velocity set to (0, 0), acceleration set to (0, 0), gravity set to 0, jump velocity set to 0, `movementDisabled` set to `true`
2. **BGM stops**
3. **"Level Complete" message** appears at screen center showing final score
4. **Scene restarts after 2 seconds** via a delayed call timer

The "Level Complete" text:
- Position: camera center
- Font size: 48px
- Color: #8b5656 (dark brownish-red)
- Background: #f69d9d (pink) with 20px padding
- Alignment: centered
- Scroll factor: 0 (fixed to screen, doesn't move with camera)
- Depth: 100 (above everything)
- Origin: (0.5, 0.5) — centered on its position

---

## Fall Death

If the player's Y position reaches **≥ 270 pixels** in world coordinates, the scene restarts immediately with no delay or feedback. This catches players who fall off the bottom of platforms into gaps in the level.

**Note:** The map's total height is 288 pixels (18 tiles × 16 px), so 270 is near the bottom. This threshold should ideally be derived from the map height rather than hardcoded.

---

## Camera

| Property | Value | Notes |
|----------|-------|-------|
| Zoom | 2× | Camera zooms in to 2x, making the 16px tiles appear as 32px |
| Follow target | Player sprite | Camera tracks the player horizontally |
| Follow lerp (X) | 1 | Instant horizontal follow (no smoothing) |
| Follow lerp (Y) | 0 | Instant vertical follow (no smoothing) |
| Deadzone | (0, 0) | No deadzone — camera moves exactly with player |
| Bounds | Full map | Camera cannot scroll beyond map edges |
| Round pixels | Yes | Prevents sub-pixel rendering artifacts with pixel art |

The camera zoom of 2x means the effective viewport is 512×288 pixels of world space visible at once (1024×576 screen pixels ÷ 2 zoom). This is why the map height of 288px fills the screen vertically at this zoom level — there is no vertical scrolling, only horizontal.

**Score text counter-scaling:** The score text is scaled by `1 / camera.zoom` (i.e., 0.5 at 2x zoom) so it appears at normal size despite the zoomed camera.

---

## Art Assets

### Tileset

| Asset Key | Source File | Type | Details |
|-----------|-------------|------|---------|
| `tilemap_tiles` | `tilemap_packed.png` | Spritesheet | 16×16 px frames, 10 columns, 60 total tiles. Used for all tilemap rendering and for spawning bee/endgoal sprites. |

The tileset image `tilemap_packed.png` is a packed spritesheet from the Kenney "Pixel Platformer" asset pack.

### Player Sprites

| Asset Key | Source File | Type | Size |
|-----------|-------------|------|------|
| `player` | `tile_0055.png` | Single image | Used as idle frame and walk animation frame |
| `player_walk` | `tile_0056.png` | Single image | Used as primary walk animation frame |
| `player_jump` | `tile_0058.png` | Single image | Used as jump animation frame |

These are extracted individual tile images from the same Kenney asset pack.

### Particle Atlas

| Asset Key | Source Files | Type | Details |
|-----------|-------------|------|---------|
| `kenny-particles` | `kenny-particles-2.png` + `kenny-particles.json` | Texture atlas | Multi-page atlas from Kenney "Particle Pack". The loaded page contains frames including `dirt_01.png`, `dirt_02.png`, `twirl_01.png`, `twirl_02.png`, `twirl_03.png`, and many others. |

Only `dirt_01.png`/`dirt_02.png` and `twirl_01.png`/`twirl_02.png` are used in the game. The remaining frames in the atlas are unused.

### Audio

| Asset Key | Source File | Type | Usage |
|-----------|-------------|------|-------|
| `nomnom` | `footstep_grass_001.ogg` | SFX | Played once when a bee is collected |
| `bgm` | `fluffingaduck.mp3` | Music | Plays on level start. Does not loop. Stops on reaching endgoal. |

### Level File

| Asset Key | Source File | Type | Details |
|-----------|-------------|------|---------|
| `platformer-level-1` | `platformer-level-1.tmj` | Tiled JSON tilemap | 96×18 tiles, 16×16 px per tile. Contains 4 layers: Background, Ground-n-Platforms, Bee, Endgoal. Uses tileset `tilemap_packed` (firstgid: 1). |

The original `.tmx` file (Tiled XML format) also exists but is not loaded by the game — only the `.tmj` JSON export is used.

### Tile Properties (from Tiled)

The tileset defines custom properties on specific tiles:

**Collidable tiles** (`collides: true`):
- IDs: 3, 4, 5, 6, 7, 8, 9, 19, 20, 21, 22, 23, 27, 28

**Collectible tiles** (`collectible: true`):
- IDs: 30, 31, 32, 33, 34, 35

**Endgoal tiles** (`endgoal: true`, `collides: false`):
- IDs: 37, 38, 39, 47, 48, 49, 57, 58, 59

Note: Not all tiles with these properties appear in the level data. For instance, the Bee layer only uses tile IDs 34 and 53, while tiles 30-35 are marked collectible in the tileset. Tile ID 53 does not have the `collectible` property in the tileset — the code detects bees by `tile.index > 0` rather than by the `collectible` property.

---

## Particle Effects

### Walking Dust

| Property | Value |
|----------|-------|
| Frames | `dirt_01.png`, `dirt_02.png` (randomly selected) |
| Scale | Start: 0.02, End: 0.01 |
| Max alive particles | 4 |
| Lifespan | 250 ms |
| Gravity Y | -400 px/s² (particles float upward) |
| Alpha | Start: 1.0, End: 0.1 |
| Follow target | Player sprite, offset: (displayWidth/2 - 25, displayHeight/2 - 5) |
| Particle speed X | 50 px/s (constant, regardless of movement direction) |
| Emission mode | Continuous (start/stop based on ground contact) |

The walking emitter follows the player's lower-right region. It starts when the player is on the ground and moving, and stops when the player stops moving or becomes airborne. The emitter is explicitly stopped on creation and must be `.start()`-ed each frame while walking.

### Jump Burst

| Property | Value |
|----------|-------|
| Frames | `twirl_01.png`, `twirl_02.png` (randomly selected) |
| Scale | Start: 0.02, End: 0.01 |
| Lifespan | 250 ms |
| Gravity Y | 400 px/s² (particles fall downward) |
| Alpha | Start: 1.0, End: 0.1 |
| Emission mode | Burst (`explode`) — 10 particles at once |
| Burst position | Player center (x, y + 2) |

The jump emitter fires a one-time burst of 10 particles at the player's position whenever a jump occurs (both first jump and double jump). It is not a continuous emitter — it uses `explode()` rather than `start()`.

---

## Score System

- **Initial score:** 0
- **Points per bee:** 10
- **Score display:** Text at screen position (16, 16), font size 24px, color #8b5656
- **Score text scale:** 0.5 (to counteract 2x camera zoom)
- **No negative scoring** — there are no penalties
- **Final score** shown on "Level Complete" screen

---

## Scene Flow

1. **Load scene** (`"loadScene"`): Preloads all assets, defines animations, then immediately transitions to the Platformer scene.
2. **Platformer scene** (`"platformerScene"`): The main gameplay. Runs continuously until the player reaches the endgoal or falls to death.
3. **On endgoal:** Display "Level Complete" for 2 seconds, then restart the Platformer scene (re-runs `init()` + `create()`).
4. **On fall death:** Restart the Platformer scene immediately (no delay, no message).

There is no title screen, menu, or multi-level progression. The game loops indefinitely through the single level.

---

## Input

| Key | Action |
|-----|--------|
| Left arrow | Move left (acceleration -300 px/s²) |
| Right arrow | Move right (acceleration +300 px/s²) |
| Up arrow | Jump / Double jump (velocity -500 px/s, up to 2 times) |

Only cursor keys are used. There is no mouse/touch input, no key rebinding, and no additional actions (no attack, no duck, no sprint).

---

## Rendering Configuration

| Property | Value |
|----------|-------|
| Canvas type | CANVAS (not WebGL) |
| Pixel art mode | True (prevents blurring when scaled) |
| Game resolution | 1024 × 576 pixels |
| Camera zoom | 2× |
| Effective world viewport | 512 × 288 pixels |

---

## Complete Physics Constants Summary

| Constant | Value | Unit |
|----------|-------|------|
| Horizontal acceleration | 300 | px/s² |
| Horizontal drag (stopping) | 8000 | px/s² |
| Vertical gravity | 1500 | px/s² |
| Jump velocity | -500 | px/s (initial upward impulse) |
| Max jumps | 2 | count |
| Particle velocity (dust) | 50 | px/s |
| Player spawn position | (60, 140) | px |
| Player scale | 1.75 | multiplier |
| Scale increase per bee | +0.1 | multiplier |
| Fall death threshold | Y ≥ 270 | px |
| World bounds | (0, 0, 1536, 288) | px |