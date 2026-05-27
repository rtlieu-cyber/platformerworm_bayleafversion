// PlatformerScene: The main gameplay scene. Builds the tilemap world,
// creates the player, manages collectibles, endgoal, particles, camera,
// score, and handles fall-death / level-complete logic.
class PlatformerScene extends Phaser.Scene {
    constructor() {
        super('platformerScene');
    }

    init() {
        // Reset score and state for each scene restart
        this.score = 0;
        this.levelComplete = false;
    }

    create() {
        this.createTilemapWorld();
        this.createPlayer();
        this.createCamera();
        this.createParticleEmitters();
        this.createScoreText();
        this.setupPhysicsColliders();
        this.setupOverlapDetection();
        this.playBGM();
    }

    update() {
        if (this.levelComplete) return;

        // Process player input and animation each frame
        const jumped = this.player.handleInput(this.cursors);
        this.player.updateAnimation();

        // Fire jump burst particles when a jump just occurred
        if (jumped) {
            this.jumpEmitter.explode(10, this.player.x, this.player.y + 2);
        }

        // Manage walking dust emitter based on ground contact and movement
        this.manageDustEmitter();

        // Check if the player has fallen below the level
        this.checkFallDeath();

        // Keep score text counter-scaled against camera zoom
        this.scoreText.setText('Score: ' + this.score);
    }

    // =====================================================================
    // Tilemap & World Setup
    // =====================================================================

    createTilemapWorld() {
        // Load the Tiled JSON tilemap and associate the spritesheet
        this.map = this.add.tilemap('platformer-level-1');
        this.tileset = this.map.addTilesetImage('tilemap_packed', 'tilemap_tiles');

        this.createBackgroundLayer();
        this.createGroundLayer();
        this.createBeeSprites();
        this.createEndgoalSprites();

        // Set physics world bounds to the full map area
        this.physics.world.setBounds(
            0, 0,
            this.map.widthInPixels, this.map.heightInPixels
        );
    }

    createBackgroundLayer() {
        const bg = this.map.createLayer('Background', this.tileset);
        bg.setDepth(-10);
        bg.setScrollFactor(0.75);
        // Shift background down 36px to fill vertical space given the parallax
        bg.y = 36;
    }

    createGroundLayer() {
        this.groundLayer = this.map.createLayer('Ground-n-Platforms', this.tileset);
        // Only tiles with the Tiled property "collides: true" are solid
        this.groundLayer.setCollisionByProperty({ collides: true });
    }

    /**
     * Iterates the Bee tile layer and spawns physics sprites for each bee tile.
     * Uses frame index = tile.index - 1 (Tiled IDs are 1-indexed; sprite frames are 0-indexed).
     * After spawning, the tile layer itself is hidden (bees exist only as sprites).
     */
    createBeeSprites() {
        this.beeGroup = this.physics.add.staticGroup();

        // Create the Bee tile layer (hidden) and iterate it to spawn collectible sprites
        const beeTileLayer = this.map.createLayer('Bee', this.tileset);
        beeTileLayer.setVisible(false);

        // Using TilemapLayer.forEachTile avoids the parameter ordering issue
        // with the map-level forEachTile (layer is the 8th param there)
        beeTileLayer.forEachTile((tile) => {
            if (tile.index > 0) {
                this.beeGroup.create(
                    tile.getCenterX(),
                    tile.getCenterY(),
                    'tilemap_tiles',
                    tile.index - 1
                ).setOrigin(0.5, 0.5);
            }
        });
    }

    /**
     * Iterates the Endgoal tile layer and spawns physics sprites for tiles
     * marked with the Tiled property "endgoal: true".
     * These sprites are for overlap detection only (no physical collision).
     */
    createEndgoalSprites() {
        this.endgoalGroup = this.physics.add.staticGroup();

        // Create the Endgoal tile layer (visible) and iterate it to spawn physics sprites
        const endgoalTileLayer = this.map.createLayer('Endgoal', this.tileset);

        endgoalTileLayer.forEachTile((tile) => {
            if (tile.properties && tile.properties.endgoal === true) {
                // Invisible sprites: tile layer handles visuals, sprites handle physics only
                this.endgoalGroup.create(
                    tile.getCenterX(),
                    tile.getCenterY(),
                    'tilemap_tiles',
                    tile.index - 1
                ).setOrigin(0.5, 0.5).setVisible(false);
            }
        });
    }

    // =====================================================================
    // Player
    // =====================================================================

    createPlayer() {
        this.player = new Player(this, 60, 140);
        this.cursors = this.input.keyboard.createCursorKeys();
    }

    // =====================================================================
    // Camera
    // =====================================================================

    createCamera() {
        const cam = this.cameras.main;
        cam.setBounds(0, 0, this.map.widthInPixels, this.map.heightInPixels);
        // startFollow(target, roundPixels, lerpX, lerpY) — lerp 1 = instant tracking
        cam.startFollow(this.player, true, 1, 1);
        cam.setZoom(2);
        cam.setDeadzone(0, 0);        // No deadzone — camera tracks exactly
    }

    // =====================================================================
    // Particle Emitters
    // =====================================================================

    /**
     * Creates two particle emitters using the kenny-particles atlas:
     * 1. Walking dust — continuous emitter that starts/stops based on movement
     * 2. Jump burst — burst emitter triggered on each jump
     */
    createParticleEmitters() {
        // Walking dust: follows the player's lower-right, emits continuously while walking
        this.dustEmitter = this.add.particles(0, 0, 'kenny-particles', {
            frame: ['dirt_01.png', 'dirt_02.png'],
            scale: { start: 0.02, end: 0.01 },
            maxAliveParticles: 4,
            lifespan: 250,
            gravityY: -400,             // Particles float upward
            alpha: { start: 1, end: 0.1 },
            speedX: 50,                 // Constant rightward drift
            emitting: false             // Start manually each frame while walking
        });

        // Jump burst: 10 particles at player position on jump
        this.jumpEmitter = this.add.particles(0, 0, 'kenny-particles', {
            frame: ['twirl_01.png', 'twirl_02.png'],
            scale: { start: 0.02, end: 0.01 },
            lifespan: 250,
            gravityY: 400,              // Particles fall downward
            alpha: { start: 1, end: 0.1 },
            emitting: false             // Only burst on jump, never continuous
        });
    }

    /**
     * Positions the dust emitter near the player's lower-right region
     * and starts it when the player is walking on the ground.
     * Stops it when the player stops or becomes airborne.
     */
    manageDustEmitter() {
        const onGround = this.player.isOnGround();
        const moving = this.player.isMoving();

        // Update emitter position to follow the player's feet
        this.dustEmitter.x = this.player.x + this.player.displayWidth / 2 - 25;
        this.dustEmitter.y = this.player.y + this.player.displayHeight / 2 - 5;

        if (onGround && moving && !this.player.movementDisabled) {
            this.dustEmitter.emitting = true;
        } else {
            this.dustEmitter.emitting = false;
        }
    }

    // =====================================================================
    // Score Display
    // =====================================================================

    createScoreText() {
        // Score text is counter-scaled against the 2x camera zoom so it
        // appears at normal size regardless of zoom level.
        this.scoreText = this.add.text(16, 16, 'Score: 0', {
            fontSize: '24px',
            color: '#8b5656'
        });
        this.scoreText.setScrollFactor(0);  // Fixed to screen, doesn't scroll
        this.scoreText.setScale(0.5);       // Counteracts 2x camera zoom
    }

    // =====================================================================
    // Physics Colliders & Overlaps
    // =====================================================================

    setupPhysicsColliders() {
        // Player collides with the solid ground/platform tiles
        this.physics.add.collider(this.player, this.groundLayer);
    }

    setupOverlapDetection() {
        // Player overlaps bees (no physical collision, just collection)
        this.physics.add.overlap(this.player, this.beeGroup, this.collectBee, null, this);
        // Player overlaps endgoal (no physical collision, triggers level complete)
        this.physics.add.overlap(this.player, this.endgoalGroup, this.reachEndgoal, null, this);
    }

    /**
     * Callback when the player overlaps a bee sprite.
     * Destroys the bee, increases score, grows the player, and plays SFX.
     */
    collectBee(player, beeSprite) {
        beeSprite.destroy();
        this.score += 10;
        this.player.growFromBee();
        this.sound.play('nomnom');
    }

    /**
     * Callback when the player overlaps an endgoal sprite.
     * Freezes the player, stops BGM, shows "Level Complete", and restarts
     * the scene after a 2-second delay.
     */
    reachEndgoal(player, endgoalSprite) {
        if (this.levelComplete) return; // Prevent multiple triggers
        this.levelComplete = true;

        this.player.freeze();
        this.sound.stopByKey('bgm');

        this.showLevelCompleteText();

        // Restart the scene after 2 seconds
        this.time.delayedCall(2000, () => {
            this.scene.restart();
        });
    }

    /**
     * Displays the "Level Complete" message at camera center with
     * the final score. Fixed to screen, above all other game objects.
     */
    showLevelCompleteText() {
        // With scrollFactor(0), world position maps to canvas as: canvasPos = worldPos * zoom
        // So to center on a 1024×576 canvas at 2× zoom, use world coords (256, 144)
        const worldCenterX = this.scale.width / (2 * this.cameras.main.zoom);
        const worldCenterY = this.scale.height / (2 * this.cameras.main.zoom);

        const text = this.add.text(
            worldCenterX,
            worldCenterY,
            'Level Complete\nScore: ' + this.score,
            {
                fontSize: '48px',
                color: '#8b5656',
                backgroundColor: '#f69d9d',
                padding: { x: 20, y: 20 },
                align: 'center'
            }
        );
        text.setOrigin(0.5, 0.5);
        text.setScrollFactor(0);   // Fixed to screen
        text.setDepth(100);        // Above everything else
    }

    // =====================================================================
    // Fall Death & Audio
    // =====================================================================

    /**
     * If the player's Y position is near the bottom of the map,
     * restart the scene immediately (no delay or feedback).
     * The threshold is derived from the map height minus one tile.
     */
    checkFallDeath() {
        const fallThreshold = this.map.heightInPixels - 16;
        if (this.player.y >= fallThreshold) {
            this.scene.restart();
        }
    }

    /**
     * Plays the background music. Does not loop; stops when the
     * endgoal is reached.
     */
    playBGM() {
        this.bgm = this.sound.add('bgm', { loop: false });
        this.bgm.play();
    }
}