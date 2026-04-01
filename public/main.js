// Apple Catcher - Phaser 3 loaded via CDN

const SIZES = { width: 600, height: 600 };
const GAME_DURATION = 30;
const BASE_SPEED = 220;
const WIN_SCORE = 10;
const PLAYER_SPEED = 420;

// DOM elements
const gameCanvas = document.querySelector("#gameCanvas");
const gameStartDiv = document.querySelector("#gameStartDiv");
const gameStartBtn = document.querySelector("#gameStartBtn");
const gameEndDiv = document.querySelector("#gameEndDiv");
const gameWinLoseSpan = document.querySelector("#gameWinLoseSpan");
const gameEndScoreSpan = document.querySelector("#gameEndScoreSpan");
const gameEndHighScoreSpan = document.querySelector("#gameEndHighScoreSpan");
const startHighScoreSpan = document.querySelector("#startHighScore");
const playAgainBtn = document.querySelector("#playAgainBtn");

// Show saved high score on start screen
const savedHigh = parseInt(localStorage.getItem("appleGameHighScore") || "0");
startHighScoreSpan.textContent = savedHigh;

class GameScene extends Phaser.Scene {
  constructor() {
    super("scene-game");
    this.player = null;
    this.cursor = null;
    this.apples = [];
    this.points = 0;
    this.combo = 0;
    this.textScore = null;
    this.textTime = null;
    this.textCombo = null;
    this.timedEvent = null;
    this.remainingTime = GAME_DURATION;
    this.coinMusic = null;
    this.bgMusic = null;
    this.moneyEmitter = null;
    this.playerGlow = null;
    this.playerGlowAlpha = 0;
    this.timeBar = null;
    this.timeBarBg = null;
    this.currentSpeed = BASE_SPEED;
    this.activeAppleCount = 1;
    this.floatingLeaves = [];
    this.leafTimer = 0;
  }

  preload() {
    this.load.image("bg", "assets/bg.png");
    this.load.image("basket", "assets/basket.png");
    this.load.image("apple", "assets/apple.png");
    this.load.image("money", "assets/money.png");
    this.load.audio("coin", "assets/coin.mp3");
    this.load.audio("bgMusic", "assets/bgMusic.mp3");
  }

  create() {
    this.scene.pause("scene-game");

    // Audio
    this.coinMusic = this.sound.add("coin", { volume: 0.7 });
    this.bgMusic = this.sound.add("bgMusic", { loop: true, volume: 0.3 });

    // Background stretched to fill canvas
    this.add.image(0, 0, "bg").setOrigin(0, 0).setDisplaySize(SIZES.width, SIZES.height);

    // Subtle dark overlay for readability
    const overlay = this.add.graphics();
    overlay.fillStyle(0x000000, 0.2);
    overlay.fillRect(0, 0, SIZES.width, SIZES.height);

    // Decorative sparkle dots in background
    this.createBackgroundSparkles();

    // Player basket
    this.player = this.physics.add.image(
      SIZES.width / 2 - 40,
      SIZES.height - 80,
      "basket"
    ).setOrigin(0, 0);
    this.player.setImmovable(true);
    this.player.body.allowGravity = false;
    this.player.setCollideWorldBounds(true);
    this.player
      .setSize(
        this.player.width - this.player.width / 4,
        this.player.height / 6
      )
      .setOffset(
        this.player.width / 10,
        this.player.height - this.player.height / 10
      );

    // Player glow graphics layer (drawn before player in scene)
    this.playerGlow = this.add.graphics();

    // Apple pool — max 4 apples, start with 1 active
    for (let i = 0; i < 4; i++) {
      const apple = this.physics.add.image(
        this.getRandomX(),
        -80 - i * 180,
        "apple"
      ).setOrigin(0, 0);
      apple.body.allowGravity = false;
      apple.isActive = i === 0;
      apple.rotSpeed = (Math.random() - 0.5) * 3.5;
      apple.setAlpha(i === 0 ? 1 : 0);
      if (i === 0) {
        apple.body.setVelocityY(this.currentSpeed);
      }
      this.apples.push(apple);

      this.physics.add.overlap(
        apple,
        this.player,
        () => this.targetHit(apple),
        null,
        this
      );
    }

    // Cursor keys
    this.cursor = this.input.keyboard.createCursorKeys();

    // --- UI ---

    // Time bar background
    this.timeBarBg = this.add.graphics();
    this.timeBarBg.fillStyle(0x000000, 0.55);
    this.timeBarBg.fillRoundedRect(8, 8, SIZES.width - 16, 18, 7);

    // Time bar fill (drawn each frame)
    this.timeBar = this.add.graphics();
    this.drawTimeBar(1.0);

    // Score (top right)
    this.textScore = this.add.text(SIZES.width - 10, 34, "Score: 0", {
      fontFamily: "'Arial Black', Arial, sans-serif",
      fontSize: "22px",
      color: "#ffffff",
      stroke: "#000000",
      strokeThickness: 4,
      shadow: { offsetX: 2, offsetY: 2, color: "#000", blur: 4, fill: true },
    }).setOrigin(1, 0);

    // Time (top left)
    this.textTime = this.add.text(10, 34, "30s", {
      fontFamily: "'Arial Black', Arial, sans-serif",
      fontSize: "22px",
      color: "#ffffff",
      stroke: "#000000",
      strokeThickness: 4,
      shadow: { offsetX: 2, offsetY: 2, color: "#000", blur: 4, fill: true },
    });

    // Combo text (center, fades out)
    this.textCombo = this.add.text(SIZES.width / 2, 64, "", {
      fontFamily: "'Arial Black', Arial, sans-serif",
      fontSize: "28px",
      color: "#FFD700",
      stroke: "#000000",
      strokeThickness: 5,
    }).setOrigin(0.5, 0).setAlpha(0);

    // Difficulty label (bottom center)
    this.textDifficulty = this.add.text(SIZES.width / 2, SIZES.height - 12, "Level 1", {
      fontFamily: "Arial, sans-serif",
      fontSize: "14px",
      color: "#ffffff",
      stroke: "#000000",
      strokeThickness: 2,
      alpha: 0.7,
    }).setOrigin(0.5, 1);

    // Particle emitter — money coins burst on catch
    this.moneyEmitter = this.add.particles(0, 0, "money", {
      speed: { min: 60, max: 130 },
      angle: { min: 220, max: 320 },
      gravityY: 350,
      scale: { start: 0.1, end: 0.01 },
      alpha: { start: 1, end: 0 },
      lifespan: 700,
      emitting: false,
    });

    // Sparkle emitter — apple fragments on catch
    this.sparkleEmitter = this.add.particles(0, 0, "apple", {
      speed: { min: 40, max: 100 },
      angle: { min: 200, max: 340 },
      gravityY: -80,
      scale: { start: 0.06, end: 0 },
      alpha: { start: 1, end: 0 },
      lifespan: 450,
      emitting: false,
    });

    // Game timers
    this.timedEvent = this.time.delayedCall(
      GAME_DURATION * 1000,
      this.gameOver,
      [],
      this
    );

    // Difficulty ramp: +1 apple and +speed every 10s (twice)
    this.time.addEvent({
      delay: 10000,
      callback: this.increaseDifficulty,
      callbackScope: this,
      repeat: 2,
    });
  }

  createBackgroundSparkles() {
    const g = this.add.graphics();
    for (let i = 0; i < 45; i++) {
      const x = Phaser.Math.Between(0, SIZES.width);
      const y = Phaser.Math.Between(0, SIZES.height);
      const r = Phaser.Math.FloatBetween(0.5, 2.5);
      const a = Phaser.Math.FloatBetween(0.08, 0.35);
      g.fillStyle(0xffffff, a);
      g.fillCircle(x, y, r);
    }
  }

  drawTimeBar(progress) {
    this.timeBar.clear();
    let color;
    if (progress > 0.6) color = 0x22cc55;
    else if (progress > 0.3) color = 0xFFAA00;
    else color = 0xff3333;

    const barWidth = (SIZES.width - 16) * Math.max(progress, 0);
    if (barWidth > 0) {
      this.timeBar.fillStyle(color, 1);
      this.timeBar.fillRoundedRect(8, 8, barWidth, 18, 7);
    }

    // Pulse when under 10s
    if (progress < 0.33) {
      this.timeBar.setAlpha(0.65 + 0.35 * Math.sin(Date.now() * 0.009));
    } else {
      this.timeBar.setAlpha(1);
    }
  }

  increaseDifficulty() {
    this.currentSpeed += 65;
    this.activeAppleCount = Math.min(this.activeAppleCount + 1, 4);

    // Activate next dormant apple
    const next = this.apples.find(a => !a.isActive);
    if (next) {
      next.isActive = true;
      next.setAlpha(1);
      next.setX(this.getRandomX());
      next.setY(-60);
      next.body.setVelocityY(this.currentSpeed);
    }

    // Refresh speed for all active apples
    for (const apple of this.apples) {
      if (apple.isActive) {
        apple.body.setVelocityY(this.currentSpeed);
      }
    }

    this.textDifficulty.setText(`Level ${this.activeAppleCount}`);
    this.showBanner("SPEED UP! +1 Apple", "#FF6600");
    this.cameras.main.flash(280, 255, 130, 0, false);
  }

  showBanner(message, color) {
    const banner = this.add.text(SIZES.width / 2, SIZES.height / 2 - 20, message, {
      fontFamily: "'Arial Black', Arial, sans-serif",
      fontSize: "30px",
      color: color || "#FFD700",
      stroke: "#000000",
      strokeThickness: 6,
    }).setOrigin(0.5).setDepth(10);

    this.tweens.add({
      targets: banner,
      y: SIZES.height / 2 - 110,
      alpha: 0,
      scaleX: 1.5,
      scaleY: 1.5,
      duration: 1300,
      ease: "Power2",
      onComplete: () => banner.destroy(),
    });
  }

  update(time, delta) {
    this.remainingTime = this.timedEvent.getRemainingSeconds();

    // Update time display
    const timeInt = Math.ceil(this.remainingTime);
    this.textTime.setText(`${timeInt}s`);
    this.drawTimeBar(this.remainingTime / GAME_DURATION);

    // Pulse + red tint time text in final 10s
    if (this.remainingTime < 10) {
      const pulse = 0.85 + 0.15 * Math.sin(Date.now() * 0.012);
      this.textTime.setScale(pulse);
      this.textTime.setColor("#FF4444");
    }

    // Decay player glow
    if (this.playerGlowAlpha > 0) {
      this.playerGlowAlpha -= delta * 0.004;
      if (this.playerGlowAlpha <= 0) {
        this.playerGlowAlpha = 0;
        this.playerGlow.clear();
      } else {
        this.drawPlayerGlow();
      }
    }

    // Fade combo text
    if (this.textCombo.alpha > 0) {
      this.textCombo.setAlpha(Math.max(0, this.textCombo.alpha - delta * 0.0018));
    }

    // Update apples
    for (const apple of this.apples) {
      if (!apple.isActive) continue;
      apple.angle += apple.rotSpeed;
      if (apple.y >= SIZES.height + 50) {
        this.missApple(apple);
      }
    }

    // Player movement
    const { left, right } = this.cursor;
    if (left.isDown) {
      this.player.setVelocityX(-PLAYER_SPEED);
    } else if (right.isDown) {
      this.player.setVelocityX(PLAYER_SPEED);
    } else {
      this.player.setVelocityX(0);
    }
  }

  drawPlayerGlow() {
    this.playerGlow.clear();
    const a = this.playerGlowAlpha;
    this.playerGlow.lineStyle(3 + a * 4, 0xFFD700, a);
    this.playerGlow.strokeRect(
      this.player.x - 6,
      this.player.y - 6,
      this.player.width + 12,
      this.player.height + 12
    );
    this.playerGlow.lineStyle(2, 0xFFFFAA, a * 0.45);
    this.playerGlow.strokeRect(
      this.player.x - 13,
      this.player.y - 13,
      this.player.width + 26,
      this.player.height + 26
    );
  }

  getRandomX() {
    return Phaser.Math.Between(0, SIZES.width - 60);
  }

  targetHit(apple) {
    this.coinMusic.play();

    // Particle bursts at apple position
    const ax = apple.x + 30;
    const ay = apple.y + 30;
    this.moneyEmitter.explode(10, ax, ay);
    this.sparkleEmitter.explode(7, ax, ay);

    // Reset apple
    apple.setY(-60);
    apple.setX(this.getRandomX());
    apple.body.setVelocityY(this.currentSpeed);
    apple.rotSpeed = (Math.random() - 0.5) * 3.5;

    // Combo & scoring
    this.combo++;
    let bonus = 1;
    if (this.combo >= 8) bonus = 4;
    else if (this.combo >= 5) bonus = 3;
    else if (this.combo >= 3) bonus = 2;

    this.points += bonus;
    this.textScore.setText(`Score: ${this.points}`);

    // Combo banner
    if (this.combo >= 2) {
      this.textCombo.setText(`${this.combo}x COMBO!  +${bonus}`);
      this.textCombo.setAlpha(1);
      this.tweens.add({
        targets: this.textCombo,
        scaleX: 1.25,
        scaleY: 1.25,
        duration: 90,
        yoyo: true,
        ease: "Power2",
      });
    }

    // Floating score popup
    this.showScorePopup(ax, ay, `+${bonus}`);

    // Basket glow
    this.playerGlowAlpha = 1.0;

    // Score text bounce
    this.tweens.add({
      targets: this.textScore,
      scaleX: 1.2,
      scaleY: 1.2,
      duration: 80,
      yoyo: true,
    });

    // Subtle catch flash (yellow)
    this.cameras.main.flash(90, 255, 255, 160, false);
  }

  missApple(apple) {
    apple.setY(-60);
    apple.setX(this.getRandomX());
    apple.body.setVelocityY(this.currentSpeed);

    if (this.combo > 0) {
      this.combo = 0;
      this.textCombo.setAlpha(0);
    }

    // Brief red flash on miss
    this.cameras.main.flash(110, 180, 40, 40, false);
  }

  showScorePopup(x, y, text) {
    const popup = this.add.text(x, y, text, {
      fontFamily: "'Arial Black', Arial, sans-serif",
      fontSize: "30px",
      color: "#FFD700",
      stroke: "#000000",
      strokeThickness: 4,
    }).setOrigin(0.5).setDepth(5);

    this.tweens.add({
      targets: popup,
      y: y - 75,
      alpha: 0,
      scaleX: 1.35,
      scaleY: 1.35,
      duration: 950,
      ease: "Power2Out",
      onComplete: () => popup.destroy(),
    });
  }

  gameOver() {
    const oldHigh = parseInt(localStorage.getItem("appleGameHighScore") || "0");
    const isNewHigh = this.points > oldHigh;
    if (isNewHigh) {
      localStorage.setItem("appleGameHighScore", this.points.toString());
    }

    const finalScore = this.points;
    const displayHigh = Math.max(finalScore, oldHigh);

    this.sys.game.destroy(true);

    gameEndScoreSpan.textContent = finalScore;
    gameEndHighScoreSpan.textContent = displayHigh;

    if (finalScore >= WIN_SCORE) {
      gameWinLoseSpan.textContent = isNewHigh ? "You Win! NEW BEST!" : "You Win!";
      gameEndDiv.classList.add("win");
    } else {
      gameWinLoseSpan.textContent = "You Lose";
      gameEndDiv.classList.add("lose");
    }

    gameEndDiv.style.display = "flex";
  }
}

const config = {
  type: Phaser.AUTO,
  width: SIZES.width,
  height: SIZES.height,
  canvas: gameCanvas,
  backgroundColor: "#1a1a2e",
  physics: {
    default: "arcade",
    arcade: {
      gravity: { y: 0 },
      debug: false,
    },
  },
  scene: [GameScene],
};

const game = new Phaser.Game(config);

gameStartBtn.addEventListener("click", () => {
  gameStartDiv.style.display = "none";
  const scene = game.scene.getScene("scene-game");
  game.scene.resume("scene-game");
  scene.bgMusic.play();
});

playAgainBtn.addEventListener("click", () => {
  window.location.reload();
});
