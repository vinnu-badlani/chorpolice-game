# CHOR POLICE: Gully Ka Don

*Pakad Sake Toh Pakad Le!* A 3D browser chase game set in an Indian mohalla. Play the chor or the police, on phone or desktop. No backend, no downloads, no external assets.

## Run it

Needs Node 22 or newer.

```bash
npm install
npm run dev       # development server
npm run build     # type-check + production build into dist/
npm run preview   # serve the production build
npm test          # rules, physics, navigation and full bot-played rounds
npm run balance   # 240 simulated matches with win rates per difficulty
```

## Deploy on Vercel

**From GitHub:** push this folder to a repository, choose *Add New > Project* on Vercel, import it, press *Deploy*. `vercel.json` already sets the framework, build command and output folder.

**From the terminal:** `npx vercel` for a preview, `npx vercel --prod` for production.

No environment variables are needed. Paths are relative, so it also works from a sub-folder or any static host.

## Modes

| Mode | Side | Goal |
| --- | --- | --- |
| Quick Chase | Either | 120 seconds. Chor: take 8 pieces of loot, then reach an open exit. Police: arrest the chor first. |
| Survival | Chor | A new officer every 24 seconds, up to 7. |
| Police Patrol | Police | Catch as many as you can. +12 s per arrest, -10 s per escape. |
| Championship | Alternates | Five rounds, each harder. Two losses end it. |
| Time Challenge | Chor | Start with 45 seconds, +7 per loot, escape once you have 8. |
| Practice | Either | No timer and no defeat. Leave from the pause menu. |

Every mode can be played at **Shaam** (evening), **Raat** (night: officers see less, except under lamps) or **Barsaat** (monsoon: footsteps carry less).

## Controls

| | Desktop | Phone |
| --- | --- | --- |
| Move | WASD / arrows | Left thumb joystick |
| Camera | Mouse (click to lock, or drag) | Drag on the right |
| Sprint / Jump | Shift / Space | Buttons (or drag the joystick far out to sprint) |
| Hide, dance, search, dive, arrest | E (hold to arrest) | Context button |
| Chor: smoke, samosa | Q, F | Buttons |
| Police: whistle, radio, road block | Q, F, R | Buttons |
| Crouch / slide (chor) | C or left Ctrl (tap while sprinting to slide) | Crouch button |
| Climb drainpipe (chor) | E or Space at a yellow pipe | Context button |
| Vault | Sprint or jump at a low obstacle | Same |
| Pause | Esc / P | Pause button |

## How it is put together

```
src/game/     Simulation. Pure TypeScript, fixed 60 Hz step, seeded, no Three.js or React.
  map.ts      The mohalla as an ASCII grid plus props. Rendering, collisions, nav and minimap all read it.
  physics.ts  Character controller against boxes in a spatial hash, plus raycasts.
  nav.ts      Two-layer A* (streets, stairs, terraces, planks, one-way roof drops).
  sim.ts      Rules, abilities, police and thief state machines, neighbours, random events.
src/render/   Procedural world, characters, animation, effects. One draw call per street block or character.
src/audio/    Synthesised music, effects and voices (Web Audio).
src/ui/       HUD, menus, touch controls. src/state/ has saves, XP, coins, unlocks, daily challenges.
src/engine.ts Input, loop, camera; connects the simulation to everything else.
tests/        Unit tests and bots that play whole rounds.
```

- **Fair AI:** officers act on what they see (range, view cone, line of sight, smoke, darkness) and otherwise on the last known position. Hidden or dancing players are not visible to them. The thief AI senses you the same way.
- **No Rapier or Howler:** the world is only boxes and every sound is generated, so a small custom controller and Web Audio replace both and save a large download.
- **Stealth:** officers hear footsteps (sprinting carries furthest, crouching hardly at all). Crouching lets low clutter block their view. Yellow gully pipes stop officers but not a crouched chor.
- **Graphics:** Low renders directly. Medium adds bloom and colour grading; High adds ambient occlusion, physically based materials and sky lighting; Ultra raises occlusion and shadow resolution. Auto picks Low on phones and High elsewhere, and lowers resolution when the frame rate drops.
- **Voices:** if the device has a Hindi text-to-speech voice, neighbours speak their lines. Otherwise they babble.

## Credits

Fonts: Modak and Baloo 2 (SIL Open Font License), bundled through Fontsource. `.claude/skills/` holds ten skills from [awesome-gamedev-agent-skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills) (Apache 2.0, licence included) for anyone extending the game with an AI coding agent. They are not part of the build.
