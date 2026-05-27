// Main entry point: configures and creates the Phaser game instance
const config = {
    type: Phaser.CANVAS,
    pixelArt: true,
    roundPixels: true,
    parent: 'phaser-game',
    width: 1024,
    height: 576,
    physics: {
        default: 'arcade',
        arcade: {
            debug: false
        }
    },
    scene: [LoadScene, PlatformerScene]
};

const game = new Phaser.Game(config);