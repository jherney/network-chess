# Game Brief: Lantern Drift

## In your words
"Make me a game" (no idea given; every question took its default, provisional).

**Pitch:** A lamplighter walks a moonlit field while moths, wisps and wraiths swarm her, and every level-up adds a piece to a lantern build that finally burns the whole crowd away. *(provisional)*

**Genre:** survivors-like (timed run, auto-attack horde) *(provisional)*

**Controls:** WASD or arrow keys to steer; Enter to pick an upgrade (or 1/2/3); P to pause; M to mute. Weapons fire on their own. *(provisional)*

**Question:** Is steering through a growing crowd while your own build grows fun for ten minutes? *(provisional)*

**Hooks:** Your light is your weapon: each upgrade visibly changes the lantern (orbiting flames, a pulsing ring, thrown sparks), and enemies caught in the dark grow bolder while enemies in your light shrivel. *(provisional)*

**Intent:** none.

## Look and references
- Look: moonlit gothic vector at night: deep indigo field, a warm amber lantern glow as the only warm light, enemies drawn as sharp pale-violet silhouettes (moths: wide flutter wings; wisps: teardrop with trailing tail; wraiths: tall hooded cloak with a bright eye). Shadows cooler, lights warmer. Player is the brightest figure. Every figure drawn in code, no emoji, no plain circles. *(guessed)*
- References: Vampire Survivors (the auto-attack loop), Brotato (high legibility). Neither copied.
- View: 2D · Camera: top-down, following the player on a scrolling field.

## First minute
You start in a dark field with one lantern that throws sparks at the nearest moth. A few moths drift in; you steer away and sparks kill them. Gems fall and fly to you; the first level-up arrives around 20 seconds and offers three upgrades, so you pick your first piece of build. By 60 seconds wisps arrive and the lantern's first upgrade visibly changes the screen.

## Challenge
First real trouble at about 1:00 to 1:30, when a ring of wisps closes in; the crowd thickens each minute and a new kind arrives every ~90 seconds. A loss (HP to zero) ends the run and restarts it. Survive 6 minutes to face the Night Warden boss; beating it wins.

## Core loop
- Steer away from the swarm while weapons fire automatically.
- Kills drop gems; gems fill the level bar.
- Level-up pauses and offers 3 upgrades; weapons level up or new ones join.
- The horde grows to meet the build; survive to the boss or die and restart.

## Goal & fail state
- Survive the 6-minute clock and defeat the Night Warden. HP reaching 0 ends the run (hard failure, restart).

## Features
- [x] Steering, scrolling field, HP, and an auto-firing spark lantern
- [x] Gem drops with magnet pull, XP bar and level-up pick of 3 upgrades
- [x] 3 weapons (sparks, orbiting flames, pulse ring) with levels, plus 2 passives (pull range, speed)
- [x] 4 enemy kinds: moth (fast, weak), wisp (shoots), wraith (tough), brute (slow, huge) *(guessed)*
- [ ] Horde ramps by the minute, Night Warden boss at 6:00
- [ ] One evolution: sparks at top level + a passive becomes a stronger weapon, recipe shown
- [ ] Start, pause, game over, results and mute screens

## Your systems
-

## Keep
-

## Avoid
-

## Out of scope
- Multiple characters and stages: grow it
- Permanent upgrades between runs: grow it
- Online play, leaderboards: needs a server: not built yet

## Build order
1. The slice: steer, auto-fire, gems, level-up picks, 4 enemy kinds ramping, boss at 6:00, win or die.

---
**Kill condition:** if steering and the first level-up are not fun after two tuning rounds.

**Who it's for / what they feel:** a solo player who wants power to turn into release against a crowd that once chased them.

**Games you love / don't:** Love Vampire Survivors (the auto-attack loop); don't love clutter that hides danger.
