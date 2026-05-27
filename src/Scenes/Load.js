// LoadScene: Preloads all assets (tilemaps, sprites, audio, particles)
// and defines player animations before transitioning to the game scene.
class LoadScene extends Phaser.Scene {
    constructor() {
        super('loadScene');
    }

    preload() {
        this.loadTilemapAssets();
        this.loadPlayerSprites();
        this.loadParticleAtlas();
        this.loadAudio();
        this.loadTilemapJSON();
    }

    create() {
        this.createPlayerAnimations();
        // Immediately transition to the gameplay scene after loading
        this.scene.start('platformerScene');
    }

    // --- Asset loading helpers ---

    loadTilemapAssets() {
        // Packed spritesheet: 16x16 tiles, 10 columns, 60 total frames
        this.load.spritesheet('tilemap_tiles', 'assets/tilemap_packed.png', {
            frameWidth: 16,
            frameHeight: 16
        });
    }

    loadPlayerSprites() {
        // Three standalone images for the player's visual states
        this.load.image('player', 'assets/tile_0055.png');
        this.load.image('player_walk', 'assets/tile_0056.png');
        this.load.image('player_jump', 'assets/tile_0058.png');
    }

    loadParticleAtlas() {
        // Multi-page texture atlas (Phaser loads all referenced image pages)
        this.load.multiatlas('kenny-particles', 'assets/kenny-particles.json', 'assets/');
    }

    loadAudio() {
        this.load.audio('nomnom', 'assets/footstep_grass_001.ogg');
        this.load.audio('bgm', 'assets/fluffingaduck.mp3');
    }

    loadTilemapJSON() {
        // Tiled JSON export for the level layout
        this.load.tilemapTiledJSON('platformer-level-1', 'assets/platformer-level-1.tmj');
    }

    // --- Animation definitions ---
    // Defined here so they persist across scene restarts (global animation registry)

    createPlayerAnimations() {
        // Walk: alternates between walk frame and idle frame at 15fps, loops
        this.anims.create({
            key: 'walk',
            frames: [
                { key: 'player_walk' },
                { key: 'player' }
            ],
            frameRate: 15,
            repeat: -1
        });

        // Idle: single-frame static animation, loops (effectively just shows player image)
        this.anims.create({
            key: 'idle',
            frames: [{ key: 'player' }],
            frameRate: 1,
            repeat: -1
        });

        // Jump: single-frame animation, does NOT repeat (played once per jump)
        this.anims.create({
            key: 'jump',
            frames: [{ key: 'player_jump' }],
            frameRate: 1,
            repeat: 0
        });
    }
}