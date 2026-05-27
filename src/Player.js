// Player: Encapsulates the player avatar's physics, movement, jump logic,
// animation state, and scale growth from collecting bees.
class Player extends Phaser.Physics.Arcade.Sprite {
    /**
     * @param {Phaser.Scene} scene - The scene this player belongs to
     * @param {number} x - Spawn X position in world coordinates
     * @param {number} y - Spawn Y position in world coordinates
     */
    constructor(scene, x, y) {
        super(scene, x, y, 'player');

        // Add sprite to the scene's display list and physics world
        scene.add.existing(this);
        scene.physics.add.existing(this);

        // --- Physics configuration ---
        this.setCollideWorldBounds(true);
        this.setBounce(0);
        this.setGravityY(1500);
        this.setOrigin(0.5, 0.5);
        this.setScale(1.75);

        // --- Movement constants ---
        this.ACCELERATION = 300;
        this.DRAG = 8000;
        this.JUMP_VELOCITY = -500;
        this.MAX_JUMPS = 2;

        // --- State tracking ---
        this.jumpsRemaining = this.MAX_JUMPS;
        this.wasOnGround = false;
        this.movementDisabled = false;
        this.baseScale = 1.75;
        this.beeCount = 0;

        // Start with idle animation
        this.play('idle');
    }

    /**
     * Handles all player input: horizontal movement (acceleration-based)
     * and jumping (with double-jump support). Returns true if a jump occurred.
     * @param {Phaser.Types.Input.Keyboard.CursorKeys} cursors
     */
    handleInput(cursors) {
        if (this.movementDisabled) return false;

        this.handleHorizontalMovement(cursors);
        const jumped = this.handleJump(cursors);
        this.resetJumpOnLand();
        return jumped;
    }

    /**
     * Horizontal movement: acceleration when key held, drag when released.
     * Drag is only applied when no directional input (snappy stops).
     */
    handleHorizontalMovement(cursors) {
        if (cursors.left.isDown) {
            this.setAccelerationX(-this.ACCELERATION);
            this.setDragX(0);
            this.setFlip(true, false);
        } else if (cursors.right.isDown) {
            this.setAccelerationX(this.ACCELERATION);
            this.setDragX(0);
            this.setFlip(false, false);
        } else {
            // No input: zero acceleration, apply heavy drag for quick stop
            this.setAccelerationX(0);
            this.setDragX(this.DRAG);
        }
    }

    /**
     * Jump logic: supports up to MAX_JUMPS (double jump).
     * First jump requires the player to be on the ground.
     * Double jump can be performed in the air if jumps remain.
     * Uses body.blocked.down for tilemap collision detection.
     */
    handleJump(cursors) {
        const onGround = this.body.blocked.down;

        if (Phaser.Input.Keyboard.JustDown(cursors.up)) {
            if (onGround) {
                // First jump: player is on the ground
                this.setVelocityY(this.JUMP_VELOCITY);
                this.jumpsRemaining = this.MAX_JUMPS - 1;
                return true;
            } else if (this.jumpsRemaining > 0) {
                // Double jump: player is airborne but jumps remain
                this.setVelocityY(this.JUMP_VELOCITY);
                this.jumpsRemaining--;
                return true;
            }
        }
        return false;
    }

    /**
     * When the player transitions from airborne to grounded, reset jump count.
     * Tracked via wasOnGround to detect the landing moment.
     */
    resetJumpOnLand() {
        const onGround = this.body.blocked.down;
        if (onGround && !this.wasOnGround) {
            this.jumpsRemaining = this.MAX_JUMPS;
        }
        this.wasOnGround = onGround;
    }

    /**
     * Selects the correct animation based on the player's current state.
     * Jump animation overrides walk/idle when airborne.
     */
    updateAnimation() {
        if (this.movementDisabled) return;

        const onGround = this.body.blocked.down;
        const moving = this.body.velocity.x !== 0;

        // Airborne state always shows jump animation
        if (!onGround) {
            if (this.anims.currentAnim?.key !== 'jump') {
                this.play('jump');
            }
        } else if (moving) {
            if (this.anims.currentAnim?.key !== 'walk') {
                this.play('walk');
            }
        } else {
            if (this.anims.currentAnim?.key !== 'idle') {
                this.play('idle');
            }
        }
    }

    /**
     * Called when the player collects a bee.
     * Increases the player's scale by 0.1 to visually "grow".
     */
    growFromBee() {
        this.beeCount++;
        this.setScale(this.baseScale + this.beeCount * 0.1);
    }

    /**
     * Freezes the player in place (used when reaching the endgoal).
     * Sets velocity, acceleration, and gravity to zero.
     */
    freeze() {
        this.movementDisabled = true;
        this.setVelocity(0, 0);
        this.setAcceleration(0, 0);
        this.body.setAllowGravity(false);
    }

    /**
     * Whether the player is currently on the ground (touching/blocked below).
     */
    isOnGround() {
        return this.body.blocked.down;
    }

    /**
     * Whether the player is moving horizontally.
     */
    isMoving() {
        return this.body.velocity.x !== 0;
    }
}