// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is steering through a growing crowd while your own build grows fun for ten minutes?
// Date: 2026-11-25
// Every tuning value lives here, each with value, min, max and step. The game reads them live
// through tune.<name> (index.html); the tweak panel, an add-on, writes them back here.
const v = (value, min, max, step) => ({ value, min, max, step });
window.CONFIG = {
  seed: 1, // every gameplay random call reads rng(), seeded from this (or ?seed= in the address)
  volume: v(0.5, 0, 1, 0.05),

  // Player
  player_speed: v(190, 100, 320, 5),        // px/s
  player_hp: v(100, 20, 300, 5),            // starting max HP
  invuln_time: v(0.6, 0.1, 2, 0.05),        // s of immunity after a hit
  magnet_radius: v(90, 30, 300, 5),         // px, gems start flying to you
  gem_fly_speed: v(430, 150, 900, 10),      // px/s
  xp_base: v(5, 2, 20, 1),                  // gems for level 2
  xp_step: v(4, 0, 15, 1),                  // extra gems per later level
  light_radius: v(180, 80, 400, 10),        // px, enemies in the light slow and shrivel
  light_slow: v(0.75, 0.3, 1, 0.05),        // enemy speed multiplier inside the light
  dark_boost: v(1.12, 1, 1.6, 0.02),        // enemy speed multiplier in the dark

  // Run
  boss_time: v(360, 60, 900, 10),           // s until the Night Warden arrives
  max_enemies: v(260, 60, 600, 10),
  spawn_base: v(1.1, 0.2, 5, 0.1),          // enemies per second at 0:00
  spawn_ramp: v(1.5, 0, 6, 0.1),            // extra enemies per second, each minute
  spawn_dist: v(700, 600, 900, 10),         // px from the player
  wisp_from: v(60, 0, 300, 5),              // s when wisps first arrive
  wraith_from: v(150, 0, 400, 5),           // s when wraiths first arrive
  brute_from: v(240, 0, 500, 5),            // s when brutes first arrive
  ring_every: v(45, 15, 120, 5),            // s between closing rings of enemies
  ring_size: v(10, 4, 30, 1),

  // Enemies: hp, speed (px/s), contact damage, radius
  moth_hp: v(6, 1, 60, 1), moth_speed: v(115, 40, 250, 5), moth_dmg: v(6, 1, 40, 1), moth_r: v(11, 6, 30, 1),
  wisp_hp: v(10, 1, 80, 1), wisp_speed: v(75, 30, 200, 5), wisp_dmg: v(5, 1, 40, 1), wisp_r: v(12, 6, 30, 1),
  wisp_cd: v(2.2, 0.8, 6, 0.1), wisp_shot_speed: v(190, 80, 400, 10), wisp_shot_dmg: v(8, 1, 40, 1),
  wraith_hp: v(40, 5, 300, 5), wraith_speed: v(70, 30, 200, 5), wraith_dmg: v(12, 1, 60, 1), wraith_r: v(17, 8, 40, 1),
  brute_hp: v(160, 20, 800, 10), brute_speed: v(42, 20, 150, 2), brute_dmg: v(20, 1, 80, 1), brute_r: v(28, 12, 60, 1),
  boss_hp: v(1800, 300, 8000, 100), boss_speed: v(58, 20, 150, 2), boss_dmg: v(25, 1, 80, 1), boss_r: v(48, 24, 90, 2),
  boss_ring_cd: v(6, 2, 20, 0.5),           // s between the Warden's moth rings

  // Sparks (lantern), Lv1..5; evolves into Comet Lantern
  spark_cd: v(0.8, 0.2, 3, 0.05),           // s between volleys at Lv1
  spark_dmg: v(8, 1, 60, 1),
  spark_dmg_lv: v(3, 0, 20, 1),             // extra damage per level
  spark_speed: v(430, 150, 900, 10),
  spark_life: v(1.2, 0.3, 3, 0.1),
  comet_dmg: v(22, 5, 120, 1),
  comet_cd: v(0.7, 0.2, 3, 0.05),

  // Flames (orbiting)
  flame_dmg: v(5, 1, 40, 1),
  flame_radius: v(80, 40, 200, 5),
  flame_spin: v(2.3, 0.5, 6, 0.1),          // rad/s
  flame_hit_cd: v(0.4, 0.1, 2, 0.05),       // s before the same enemy is burned again

  // Pulse (ring)
  pulse_cd: v(4.2, 1, 12, 0.2),
  pulse_dmg: v(12, 1, 80, 1),
  pulse_radius: v(150, 60, 400, 10),
  pulse_time: v(0.5, 0.2, 2, 0.05),

  // Passives
  wick_bonus: v(0.45, 0.1, 1.5, 0.05),      // magnet radius gain per level
  boots_bonus: v(0.12, 0.02, 0.4, 0.02),    // speed gain per level
  heart_bonus: v(25, 5, 100, 5),
};
