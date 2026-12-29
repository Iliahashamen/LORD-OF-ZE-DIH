# Audio

`src/audio` owns playback. `engine.ts` keeps the core `AudioEngine` API (`unlock`, `apply`, `play`) so `src/main.ts` does not need changes. Settings sliders already call `audio.apply(settings)` with master / music / SFX / mute.

## Game wiring

`main.ts` already plays:

| Core call | Sound |
| --- | --- |
| `play('click')` | `ui_click` |
| `play('place')` | `building_placed` |
| `play('built')` | `construction_complete` |
| `play('train')` | `unit_trained` |
| `play('sword', x, listenerX)` | `sword_clash` |
| `play('arrow', x, listenerX)` | `arrow_shot` + `arrow_hit` |
| `play('gold', x, listenerX)` | `gold_tick` |
| `play('level')` | `hero_level_up` |
| `play('alert')` | `under_attack` |
| `play('victory'/'defeat')` | stingers + music |

`onGameCue` is also subscribed, using the cue names in `src/game/events.ts` (`building_complete`, `unit_trained`, `gem`, `levelup`, `under_attack`, …). If `main.ts` both plays a sound and emits the matching cue, the engine drops the duplicate within 40 ms.

Music: menu loop after unlock. Battle starts both the calm build-up bed and the combat bed together; `setBattleIntensity` crossfades them. Victory/defeat stingers play at match end.

Announcer lines live in `public/audio/vo/en` and `public/audio/vo/ru`. `audio.apply(settings)` picks the language from settings. Lines are throttled.

Stub cues the core can emit: `resource_attack`, `power_ready`, `fire_arrow`, `heavy_step`, `body_fling`, `building_collapse`. Fire shots also play if a cue detail `kind` is `fire`. Heavy hits play footstep and body-fling when `kind` is `heavy`.

## Mix rules

- Separate music / SFX / UI gains, master gain, global mute
- Master `DynamicsCompressor` limiter
- Voice pool, default sword clash cooldown 120 ms, gold tick 250 ms
- UI WAV loads first; battle WAV + music M4A/MP3 lazy-load

## Demo / tests

Dev server: `/src/audio/demo.html` while `npm run dev` is running.

```bash
node --experimental-strip-types --test src/audio/tests/*.test.ts
```
