#!/usr/bin/env python3
"""Procedurally synthesize LORD OF ZE DIH audio and encode compact MP3s.

All output is original synthesis (no third-party samples). Re-run from repo root:
  python3 src/audio/tools/generate_sounds.py
"""

from __future__ import annotations

import math
import subprocess
import wave
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT / "public" / "audio"
TMP = Path("/tmp/lozd-audio-wav")
RNG = np.random.default_rng(0xD1A0)

SFX_SR = 22050
MUSIC_SR = 24000


def midi(n: float) -> float:
    return 440.0 * (2.0 ** ((n - 69.0) / 12.0))


def fade(x: np.ndarray, sr: int, attack: float = 0.004, release: float = 0.02) -> np.ndarray:
    n = len(x)
    a = min(n, max(1, int(sr * attack)))
    r = min(n, max(1, int(sr * release)))
    env = np.ones(n, dtype=np.float64)
    env[:a] *= np.linspace(0.0, 1.0, a)
    env[-r:] *= np.linspace(1.0, 0.0, r)
    return x * env


def env_exp(n: int, sr: int, decay: float) -> np.ndarray:
    t = np.arange(n) / sr
    return np.exp(-t / max(decay, 1e-4))


def noise(n: int) -> np.ndarray:
    return RNG.uniform(-1.0, 1.0, n)


def sine(freq: float, n: int, sr: int, phase: float = 0.0) -> np.ndarray:
    t = np.arange(n) / sr
    return np.sin(2.0 * np.pi * freq * t + phase)


def saw(freq: float, n: int, sr: int) -> np.ndarray:
    t = np.arange(n) / sr
    return 2.0 * ((t * freq) % 1.0) - 1.0


def tri(freq: float, n: int, sr: int) -> np.ndarray:
    t = np.arange(n) / sr
    return 2.0 * np.abs(2.0 * ((t * freq) % 1.0) - 1.0) - 1.0


def lowpass(x: np.ndarray, cutoff: float, sr: int) -> np.ndarray:
    if cutoff <= 0:
        return np.zeros_like(x)
    rc = 1.0 / (2.0 * math.pi * cutoff)
    dt = 1.0 / sr
    a = dt / (rc + dt)
    y = np.empty_like(x)
    acc = 0.0
    for i, v in enumerate(x):
        acc += a * (v - acc)
        y[i] = acc
    return y


def highpass(x: np.ndarray, cutoff: float, sr: int) -> np.ndarray:
    return x - lowpass(x, cutoff, sr)


def bandpass(x: np.ndarray, lo: float, hi: float, sr: int) -> np.ndarray:
    return lowpass(highpass(x, lo, sr), hi, sr)


def resonator(x: np.ndarray, freq: float, sr: int, decay: float = 0.08) -> np.ndarray:
    """Simple feedback delay resonator for metallic / body tones."""
    delay = max(2, int(sr / freq))
    fb = math.exp(-1.0 / (freq * decay))
    y = np.zeros_like(x)
    for i in range(len(x)):
        prev = y[i - delay] if i >= delay else 0.0
        y[i] = x[i] + fb * prev
    peak = np.max(np.abs(y)) or 1.0
    return y / peak


def karplus(freq: float, duration: float, sr: int, decay: float = 0.96, brightness: float = 0.5) -> np.ndarray:
    n = int(sr * duration)
    period = max(2, int(sr / freq))
    buf = noise(period)
    buf = brightness * buf + (1.0 - brightness) * np.convolve(buf, [0.5, 0.5], mode="same")
    out = np.zeros(n)
    idx = 0
    for i in range(n):
        out[i] = buf[idx]
        nxt = (idx + 1) % period
        buf[idx] = decay * 0.5 * (buf[idx] + buf[nxt])
        idx = nxt
    return fade(out, sr, 0.001, min(0.08, duration * 0.3))


def soft_clip(x: np.ndarray, drive: float = 1.2) -> np.ndarray:
    return np.tanh(x * drive)


def normalize(x: np.ndarray, peak: float = 0.89) -> np.ndarray:
    m = float(np.max(np.abs(x))) or 1.0
    return x * (peak / m)


def mix_at(dst: np.ndarray, src: np.ndarray, start: int, gain: float = 1.0) -> None:
    if start >= len(dst) or start < 0:
        return
    end = min(len(dst), start + len(src))
    dst[start:end] += src[: end - start] * gain


def write_wav(path: Path, samples: np.ndarray, sr: int) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    clipped = np.clip(samples, -1.0, 1.0)
    pcm = (clipped * 32767.0).astype(np.int16)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(pcm.tobytes())


def encode(wav_path: Path, dest: Path, codec_args: list[str]) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    subprocess.check_call(
        [
            "ffmpeg",
            "-y",
            "-hide_banner",
            "-loglevel",
            "error",
            "-i",
            str(wav_path),
            "-ac",
            "1",
            *codec_args,
            str(dest),
        ]
    )


def render(name: str, samples: np.ndarray, sr: int, folder: str, bitrate: str, peak: float = 0.89) -> None:
    samples = normalize(fade(samples, sr, 0.002, 0.03), peak)
    wav_tmp = TMP / folder / f"{name}.wav"
    write_wav(wav_tmp, samples, sr)
    if folder == "music":
        m4a = OUT / folder / f"{name}.m4a"
        mp3 = OUT / folder / f"{name}.mp3"
        encode(wav_tmp, m4a, ["-codec:a", "aac", "-b:a", bitrate])
        encode(wav_tmp, mp3, ["-codec:a", "libmp3lame", "-b:a", bitrate])
        print(
            f"  {folder}/{name}.m4a  {m4a.stat().st_size / 1024:.1f} KiB  "
            f"{folder}/{name}.mp3  {mp3.stat().st_size / 1024:.1f} KiB  {len(samples)/sr:.2f}s"
        )
        return
    wav = OUT / folder / f"{name}.wav"
    wav.write_bytes(wav_tmp.read_bytes())
    print(f"  {folder}/{name}.wav  {wav.stat().st_size / 1024:.1f} KiB  {len(samples)/sr:.2f}s")


# --- UI ---

def ui_click() -> np.ndarray:
    sr, dur = SFX_SR, 0.07
    n = int(sr * dur)
    click = highpass(noise(n), 1800, sr) * env_exp(n, sr, 0.012)
    tone = sine(2100, n, sr) * env_exp(n, sr, 0.018) * 0.35
    body = sine(420, n, sr) * env_exp(n, sr, 0.03) * 0.18
    return click * 0.7 + tone + body


def ui_hover() -> np.ndarray:
    sr, dur = SFX_SR, 0.045
    n = int(sr * dur)
    return sine(2480, n, sr) * env_exp(n, sr, 0.016) * 0.22 + highpass(noise(n), 3000, sr) * env_exp(n, sr, 0.01) * 0.08


def panel_open() -> np.ndarray:
    sr, dur = SFX_SR, 0.22
    n = int(sr * dur)
    t = np.arange(n) / sr
    whoosh = bandpass(noise(n), 400, 2400, sr) * np.linspace(0.15, 1.0, n) * env_exp(n, sr, 0.12)
    sweep = np.sin(2 * np.pi * (380 + 520 * t) * t) * env_exp(n, sr, 0.1) * 0.25
    wood = sine(190, n, sr) * env_exp(n, sr, 0.06) * 0.2
    return whoosh * 0.55 + sweep + wood


def panel_close() -> np.ndarray:
    sr, dur = SFX_SR, 0.18
    n = int(sr * dur)
    t = np.arange(n) / sr
    whoosh = bandpass(noise(n), 300, 1800, sr) * np.linspace(1.0, 0.1, n) * env_exp(n, sr, 0.1)
    sweep = np.sin(2 * np.pi * (720 - 380 * t) * t) * env_exp(n, sr, 0.08) * 0.22
    thud = sine(140, n, sr) * env_exp(n, sr, 0.05) * 0.28
    return whoosh * 0.5 + sweep + thud


# --- Economy / buildings ---

def building_placed() -> np.ndarray:
    sr, dur = SFX_SR, 0.38
    n = int(sr * dur)
    thud = lowpass(noise(n), 280, sr) * env_exp(n, sr, 0.09)
    wood = resonator(noise(n) * env_exp(n, sr, 0.04), 165, sr, 0.05) * 0.45
    stone = sine(92, n, sr) * env_exp(n, sr, 0.12) * 0.55
    grit = bandpass(noise(n), 800, 2200, sr) * env_exp(n, sr, 0.05) * 0.18
    return thud * 0.7 + wood + stone + grit


def construction_complete() -> np.ndarray:
    sr = SFX_SR
    n = int(sr * 0.7)
    out = np.zeros(n)
    for i, (note, t0) in enumerate(((72, 0.0), (79, 0.14), (84, 0.28))):
        tone = karplus(midi(note), 0.42, sr, decay=0.985, brightness=0.35)
        mix_at(out, tone, int(t0 * sr), 0.55 - i * 0.05)
        bell = sine(midi(note) * 2.01, int(sr * 0.35), sr) * env_exp(int(sr * 0.35), sr, 0.12)
        mix_at(out, bell, int(t0 * sr), 0.12)
    return out


def unit_trained() -> np.ndarray:
    sr, dur = SFX_SR, 0.48
    n = int(sr * dur)
    drum = lowpass(noise(n), 180, sr) * env_exp(n, sr, 0.07) * 0.7
    drum += sine(78, n, sr) * env_exp(n, sr, 0.09) * 0.45
    horn_n = int(sr * 0.32)
    horn = (saw(midi(55), horn_n, sr) * 0.25 + sine(midi(55), horn_n, sr) * 0.5) * env_exp(horn_n, sr, 0.16)
    horn = lowpass(horn, 900, sr)
    out = drum
    mix_at(out, horn, int(sr * 0.06), 0.55)
    return out


def gold_tick() -> np.ndarray:
    sr, dur = SFX_SR, 0.09
    n = int(sr * dur)
    ping = sine(1760, n, sr) * env_exp(n, sr, 0.028)
    ping += sine(2640, n, sr) * env_exp(n, sr, 0.018) * 0.35
    ping += sine(3520, n, sr) * env_exp(n, sr, 0.012) * 0.12
    return ping * 0.35


def gem_pickup() -> np.ndarray:
    sr = SFX_SR
    n = int(sr * 0.42)
    out = np.zeros(n)
    for i, note in enumerate((76, 83, 88, 91)):
        length = int(sr * 0.18)
        spark = sine(midi(note), length, sr) * env_exp(length, sr, 0.06)
        spark += sine(midi(note) * 2.0, length, sr) * env_exp(length, sr, 0.04) * 0.25
        mix_at(out, spark, int(i * 0.055 * sr), 0.4)
    shimmer = highpass(noise(n), 4000, sr) * env_exp(n, sr, 0.12) * 0.08
    return out + shimmer


# --- Combat ---

def sword_clash(variant: int) -> np.ndarray:
    sr, dur = SFX_SR, 0.34
    n = int(sr * dur)
    base = (860, 1040, 1240, 1480, 1720)[variant]
    metal = highpass(noise(n), 1200, sr) * env_exp(n, sr, 0.035)
    ring = np.zeros(n)
    for i, ratio in enumerate((1.0, 1.47, 2.13, 2.76, 3.41)):
        freq = base * ratio * (1.0 + 0.01 * variant)
        ring += sine(freq, n, sr) * env_exp(n, sr, 0.07 + i * 0.015) * (0.28 / (i + 1))
    body = resonator(noise(n) * env_exp(n, sr, 0.02), base * 0.5, sr, 0.04) * 0.35
    scrape = bandpass(noise(n), 2500, 6000, sr) * env_exp(n, sr, 0.02) * 0.2
    clang = sine(base * 0.5, n, sr) * env_exp(n, sr, 0.05) * 0.22
    return soft_clip(metal * 0.55 + ring + body + scrape + clang, 1.55)


def arrow_shot() -> np.ndarray:
    sr, dur = SFX_SR, 0.22
    n = int(sr * dur)
    twang = karplus(196, 0.16, sr, decay=0.97, brightness=0.7)
    whoosh = bandpass(noise(n), 700, 3500, sr) * np.concatenate(
        [np.linspace(0.2, 1.0, n // 3), np.linspace(1.0, 0.0, n - n // 3)]
    )
    out = whoosh * 0.45
    mix_at(out, twang, 0, 0.55)
    return out


def arrow_hit() -> np.ndarray:
    sr, dur = SFX_SR, 0.2
    n = int(sr * dur)
    thud = lowpass(noise(n), 500, sr) * env_exp(n, sr, 0.04) * 0.7
    thud += sine(110, n, sr) * env_exp(n, sr, 0.05) * 0.4
    tick = highpass(noise(n), 2000, sr) * env_exp(n, sr, 0.012) * 0.35
    shaft = sine(640, n, sr) * env_exp(n, sr, 0.03) * 0.15
    return thud + tick + shaft


def catapult_impact() -> np.ndarray:
    sr, dur = SFX_SR, 0.85
    n = int(sr * dur)
    boom = sine(48, n, sr) * env_exp(n, sr, 0.22)
    boom += sine(72, n, sr) * env_exp(n, sr, 0.16) * 0.5
    rumble = lowpass(noise(n), 160, sr) * env_exp(n, sr, 0.28)
    debris = bandpass(noise(n), 400, 1800, sr) * env_exp(n, sr, 0.18) * 0.35
    crack = highpass(noise(n), 1500, sr) * env_exp(n, sr, 0.04) * 0.25
    return soft_clip(boom * 0.8 + rumble * 0.7 + debris + crack, 1.3)


def building_collapse() -> np.ndarray:
    sr, dur = SFX_SR, 1.35
    n = int(sr * dur)
    rumble = lowpass(noise(n), 140, sr) * env_exp(n, sr, 0.55)
    rumble += sine(42, n, sr) * env_exp(n, sr, 0.4) * 0.45
    out = rumble * 0.75
    for i, t0 in enumerate((0.05, 0.18, 0.34, 0.52, 0.74, 0.98)):
        length = int(sr * 0.16)
        crack = bandpass(noise(length), 300, 2400, sr) * env_exp(length, sr, 0.05)
        mix_at(out, crack, int(t0 * sr), 0.45 - i * 0.04)
        stone = sine(70 + i * 8, length, sr) * env_exp(length, sr, 0.07)
        mix_at(out, stone, int(t0 * sr), 0.25)
    dust = bandpass(noise(n), 800, 3000, sr) * env_exp(n, sr, 0.4) * 0.12
    return out + dust


def hero_level_up() -> np.ndarray:
    sr = SFX_SR
    n = int(sr * 0.95)
    out = np.zeros(n)
    notes = (67, 71, 74, 79, 83)
    for i, note in enumerate(notes):
        length = int(sr * 0.38)
        brass = (saw(midi(note), length, sr) * 0.22 + sine(midi(note), length, sr) * 0.55) * env_exp(length, sr, 0.16)
        brass = lowpass(brass, 1800, sr)
        mix_at(out, brass, int(i * 0.09 * sr), 0.42)
    sparkle = highpass(noise(n), 3500, sr) * env_exp(n, sr, 0.25) * 0.07
    return out + sparkle


def ability_cast() -> np.ndarray:
    sr, dur = SFX_SR, 0.55
    n = int(sr * dur)
    t = np.arange(n) / sr
    sweep = np.sin(2 * np.pi * (220 + 880 * t) * t) * env_exp(n, sr, 0.22) * 0.4
    choir = sine(midi(64), n, sr) * env_exp(n, sr, 0.2) * 0.18
    choir += sine(midi(71), n, sr) * env_exp(n, sr, 0.18) * 0.12
    air = bandpass(noise(n), 600, 2800, sr) * env_exp(n, sr, 0.18) * 0.22
    spark = highpass(noise(n), 4500, sr) * env_exp(n, sr, 0.1) * 0.08
    return sweep + choir + air + spark


def under_attack() -> np.ndarray:
    sr = SFX_SR
    n = int(sr * 1.05)
    out = np.zeros(n)
    # Two-note war horn
    for t0, note, length_s in ((0.0, 50, 0.42), (0.38, 53, 0.55)):
        length = int(sr * length_s)
        horn = saw(midi(note), length, sr) * 0.28 + sine(midi(note), length, sr) * 0.55
        horn += sine(midi(note) * 2.0, length, sr) * 0.12
        horn = lowpass(horn, 1100, sr)
        env = np.minimum(1.0, np.arange(length) / (sr * 0.04)) * env_exp(length, sr, 0.28)
        mix_at(out, horn * env, int(t0 * sr), 0.7)
    return out


# --- Stingers & music ---

def brass_note(note: float, duration: float, sr: int, gain: float = 0.5) -> np.ndarray:
    n = int(sr * duration)
    f = midi(note)
    tone = saw(f, n, sr) * 0.22 + sine(f, n, sr) * 0.55 + sine(f * 2.0, n, sr) * 0.1
    tone = lowpass(tone, 1600, sr)
    attack = min(n, int(sr * 0.03))
    env = env_exp(n, sr, duration * 0.45)
    env[:attack] *= np.linspace(0.0, 1.0, attack)
    return tone * env * gain


def pad_chord(notes: list[float], duration: float, sr: int, gain: float = 0.18) -> np.ndarray:
    n = int(sr * duration)
    out = np.zeros(n)
    for note in notes:
        f = midi(note)
        voice = sine(f, n, sr) * 0.6 + tri(f * 0.5, n, sr) * 0.2 + sine(f * 1.003, n, sr) * 0.25
        out += voice
    out = lowpass(out, 900, sr)
    a = int(sr * 0.4)
    r = int(sr * 0.5)
    env = np.ones(n)
    env[:a] *= np.linspace(0.0, 1.0, a)
    env[-r:] *= np.linspace(1.0, 0.0, r)
    return out * env * gain / max(1, len(notes))


def drum_hit(kind: str, sr: int) -> np.ndarray:
    if kind == "kick":
        n = int(sr * 0.22)
        t = np.arange(n) / sr
        freq = 90 * np.exp(-t * 18) + 38
        phase = np.cumsum(2 * np.pi * freq / sr)
        body = np.sin(phase) * env_exp(n, sr, 0.09)
        click = highpass(noise(n), 800, sr) * env_exp(n, sr, 0.012) * 0.15
        return body * 0.9 + click
    if kind == "snare":
        n = int(sr * 0.16)
        body = sine(190, n, sr) * env_exp(n, sr, 0.04) * 0.35
        rattle = bandpass(noise(n), 800, 4500, sr) * env_exp(n, sr, 0.06)
        return body + rattle * 0.55
    # frame / tom
    n = int(sr * 0.18)
    body = sine(140, n, sr) * env_exp(n, sr, 0.07) * 0.45
    skin = lowpass(noise(n), 900, sr) * env_exp(n, sr, 0.05) * 0.4
    return body + skin


def loop_crossfade(x: np.ndarray, sr: int, fade_s: float = 0.35) -> np.ndarray:
    fade_n = int(sr * fade_s)
    if fade_n * 2 >= len(x):
        return x
    head = x[:fade_n]
    tail = x[-fade_n:]
    w = np.linspace(0.0, 1.0, fade_n)
    x = x.copy()
    x[:fade_n] = tail * (1.0 - w) + head * w
    return x[:-fade_n]


def victory_stinger() -> np.ndarray:
    sr = MUSIC_SR
    n = int(sr * 3.4)
    out = np.zeros(n)
    fanfare = ((0.0, 67, 0.28), (0.22, 71, 0.28), (0.44, 74, 0.32), (0.72, 79, 0.7), (1.15, 83, 0.9))
    for t0, note, dur in fanfare:
        mix_at(out, brass_note(note, dur, sr, 0.55), int(t0 * sr))
        mix_at(out, brass_note(note - 12, dur, sr, 0.28), int(t0 * sr))
    mix_at(out, pad_chord([55, 59, 62, 67], 2.2, sr, 0.22), int(sr * 1.1))
    for i, t0 in enumerate((0.0, 0.44, 0.72, 1.15)):
        mix_at(out, drum_hit("kick", sr), int(t0 * sr), 0.55)
        if i % 2 == 1:
            mix_at(out, drum_hit("snare", sr), int(t0 * sr), 0.35)
    return out


def defeat_stinger() -> np.ndarray:
    sr = MUSIC_SR
    n = int(sr * 3.6)
    out = np.zeros(n)
    line = ((0.0, 62, 0.5), (0.45, 58, 0.55), (0.95, 55, 0.7), (1.55, 50, 1.4))
    for t0, note, dur in line:
        mix_at(out, brass_note(note, dur, sr, 0.42), int(t0 * sr))
        mix_at(out, brass_note(note - 12, dur, sr, 0.22), int(t0 * sr))
    mix_at(out, pad_chord([50, 53, 57], 2.4, sr, 0.2), int(sr * 1.0))
    mix_at(out, drum_hit("kick", sr), 0, 0.4)
    mix_at(out, drum_hit("tom", sr), int(sr * 0.95), 0.35)
    return out


def render_music_menu() -> np.ndarray:
    sr = MUSIC_SR
    bpm = 76
    beat = 60.0 / bpm
    bars = 8
    beats = bars * 4
    extra = 0.4
    n = int(sr * (beats * beat + extra))
    out = np.zeros(n)

    # D dorian: Dm - C - Bb - F
    progression = [
        [50, 53, 57, 62],
        [48, 52, 55, 60],
        [46, 50, 53, 58],
        [45, 48, 53, 57],
    ]
    melody = [74, 72, 69, 67, 69, 72, 74, 76, 74, 72, 69, 65, 67, 69, 65, 62]

    for bar in range(bars):
        chord = progression[bar % 4]
        t0 = bar * 4 * beat
        mix_at(out, pad_chord(chord, 4 * beat + 0.15, sr, 0.2), int(t0 * sr))
        bass = karplus(midi(chord[0] - 12), 1.6, sr, decay=0.992, brightness=0.25)
        mix_at(out, bass, int(t0 * sr), 0.28)
        mix_at(out, bass, int((t0 + 2 * beat) * sr), 0.2)

    for i, note in enumerate(melody):
        t0 = i * (beat * 0.5) + 0.02
        pluck = karplus(midi(note), 0.55, sr, decay=0.986, brightness=0.42)
        mix_at(out, pluck, int(t0 * sr), 0.34)
        if i % 4 == 0:
            mix_at(out, drum_hit("tom", sr), int(i * beat * 0.5 * sr), 0.12)

    # light frame drum on 1 and 3
    for b in range(beats):
        if b % 2 == 0:
            mix_at(out, drum_hit("tom", sr), int(b * beat * sr), 0.16)

    return loop_crossfade(out, sr, 0.4)


def choir(note: float, duration: float, sr: int, gain: float = 0.12) -> np.ndarray:
    n = int(sr * duration)
    f = midi(note)
    voice = sine(f, n, sr) * 0.55 + sine(f * 1.004, n, sr) * 0.3 + tri(f * 0.5, n, sr) * 0.15
    voice = lowpass(voice, 1400, sr)
    a = min(n, int(sr * 0.25))
    r = min(n, int(sr * 0.3))
    env = np.ones(n)
    env[:a] *= np.linspace(0.0, 1.0, a)
    env[-r:] *= np.linspace(1.0, 0.0, r)
    return voice * env * gain


def render_music_battle(intense: bool) -> np.ndarray:
    """Same tempo and length so calm and intense beds can crossfade in sync."""
    sr = MUSIC_SR
    bpm = 112
    beat = 60.0 / bpm
    bars = 8
    beats = bars * 4
    extra = 0.3
    n = int(sr * (beats * beat + extra))
    out = np.zeros(n)

    roots = [38, 41, 36, 37]
    ostinato = [62, 65, 69, 65, 62, 60, 62, 65]

    for bar in range(bars):
        root = roots[bar % 4]
        t_bar = bar * 4 * beat
        mix_at(out, pad_chord([root + 12, root + 15, root + 19, root + 24], 4 * beat + 0.12, sr, 0.2 if not intense else 0.16), int(t_bar * sr))
        mix_at(out, choir(root + 24, 4 * beat, sr, 0.08 if not intense else 0.14), int(t_bar * sr))
        for b in range(4):
            t0 = t_bar + b * beat
            bass = karplus(midi(root), beat * 0.92, sr, decay=0.99, brightness=0.18)
            mix_at(out, bass, int(t0 * sr), 0.3 if not intense else 0.36)
            mix_at(out, drum_hit("kick", sr), int(t0 * sr), 0.42 if not intense else 0.78)
            if b in (1, 3):
                mix_at(out, drum_hit("snare", sr), int(t0 * sr), 0.22 if not intense else 0.55)
            if intense:
                mix_at(out, drum_hit("tom", sr), int((t0 + beat * 0.5) * sr), 0.28)
                mix_at(out, drum_hit("snare", sr), int((t0 + beat * 0.75) * sr), 0.16)

    step = beat * 0.5
    steps = int(beats * 2)
    for i in range(steps):
        note = ostinato[i % len(ostinato)]
        if intense and i % 8 >= 4:
            note += 3
        if not intense:
            pluck = karplus(midi(note), 0.32, sr, decay=0.98, brightness=0.4)
            mix_at(out, pluck, int(i * step * sr), 0.16)
        else:
            mix_at(out, brass_note(note, 0.24, sr, 0.2), int(i * step * sr))
            if i % 4 == 0:
                mix_at(out, brass_note(note - 12, 0.28, sr, 0.22), int(i * step * sr))

    if intense:
        for bar in range(bars):
            mix_at(out, brass_note(roots[bar % 4] + 24, beat * 1.8, sr, 0.2), int(bar * 4 * beat * sr))
            mix_at(out, choir(roots[bar % 4] + 31, beat * 2.2, sr, 0.1), int((bar * 4 + 2) * beat * sr))

    return loop_crossfade(out, sr, 0.28)


def fire_whoosh() -> np.ndarray:
    sr, dur = SFX_SR, 0.38
    n = int(sr * dur)
    t = np.arange(n) / sr
    flame = bandpass(noise(n), 500, 4200, sr) * np.concatenate(
        [np.linspace(0.15, 1.0, n // 3), np.linspace(1.0, 0.05, n - n // 3)]
    )
    crackle = highpass(noise(n), 2500, sr) * env_exp(n, sr, 0.12) * 0.35
    body = np.sin(2 * np.pi * (180 + 90 * t) * t) * env_exp(n, sr, 0.16) * 0.2
    return flame * 0.7 + crackle + body


def fire_burst() -> np.ndarray:
    sr, dur = SFX_SR, 0.55
    n = int(sr * dur)
    boom = sine(62, n, sr) * env_exp(n, sr, 0.14) * 0.7
    boom += sine(98, n, sr) * env_exp(n, sr, 0.1) * 0.35
    roar = bandpass(noise(n), 200, 1800, sr) * env_exp(n, sr, 0.2)
    spit = highpass(noise(n), 2200, sr) * env_exp(n, sr, 0.08) * 0.4
    return soft_clip(boom + roar * 0.55 + spit, 1.35)


def heavy_step() -> np.ndarray:
    sr, dur = SFX_SR, 0.42
    n = int(sr * dur)
    thud = sine(46, n, sr) * env_exp(n, sr, 0.16)
    thud += sine(72, n, sr) * env_exp(n, sr, 0.1) * 0.45
    dirt = lowpass(noise(n), 180, sr) * env_exp(n, sr, 0.12) * 0.55
    grit = bandpass(noise(n), 300, 900, sr) * env_exp(n, sr, 0.05) * 0.18
    return soft_clip(thud * 0.95 + dirt + grit, 1.25)


def body_fling() -> np.ndarray:
    sr, dur = SFX_SR, 0.48
    n = int(sr * dur)
    whoosh = bandpass(noise(n), 250, 1600, sr) * np.linspace(0.2, 1.0, n) * env_exp(n, sr, 0.2)
    impact_n = int(sr * 0.22)
    impact = np.zeros(n)
    hit = lowpass(noise(impact_n), 400, sr) * env_exp(impact_n, sr, 0.07)
    hit += sine(70, impact_n, sr) * env_exp(impact_n, sr, 0.08) * 0.6
    mix_at(impact, hit, int(sr * 0.16), 0.9)
    return whoosh * 0.4 + impact


ANNOUNCER = {
    "en": {
        "resource_attack": "They're pissing on our gold, you idiots!",
        "base_under_attack": "Our base is under attack! Move your arses!",
        "building_complete": "Building's up. Try not to burn it down.",
        "unit_ready": "Unit's ready. Point them at something expensive.",
        "hero_level": "The hero leveled. Don't waste it, genius.",
        "power_ready": "Power's ready. Use it before you forget, dumbass.",
        "victory": "Victory! The enemy can lick the mud.",
        "defeat": "Defeat. Sit down and think about what you did.",
    },
    "ru": {
        "resource_attack": "Нашу шахту долбят, болваны!",
        "base_under_attack": "Базу атакуют! Шевелитесь, черти!",
        "building_complete": "Здание готово. Не спалите его, гении.",
        "unit_ready": "Боец готов. Гоните его в драку.",
        "hero_level": "Герой вырос. Не просрите это.",
        "power_ready": "Сила готова. Жмите, пока не забыли.",
        "victory": "Победа! Пусть враг жрет пыль.",
        "defeat": "Поражение. Сядьте и подумайте, олухи.",
    },
}


def render_announcer() -> None:
    print("VO")
    for lang, lines in ANNOUNCER.items():
        voice = "en-us" if lang == "en" else "ru"
        for key, text in lines.items():
            wav = TMP / "vo" / lang / f"{key}.wav"
            wav.parent.mkdir(parents=True, exist_ok=True)
            subprocess.check_call(
                ["espeak-ng", "-v", voice, "-s", "138", "-p", "28", "-a", "140", "-w", str(wav), text]
            )
            mp3 = OUT / "vo" / lang / f"{key}.mp3"
            mp3.parent.mkdir(parents=True, exist_ok=True)
            # Darken the synth into a battlefield announcer: lower, compressed, band-limited.
            subprocess.check_call(
                [
                    "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
                    "-i", str(wav),
                    "-af", "asetrate=22050*0.92,aresample=22050,highpass=f=120,lowpass=f=4200,acompressor=threshold=-18dB:ratio=4:attack=8:release=80,volume=1.6",
                    "-ac", "1", "-codec:a", "libmp3lame", "-b:a", "48k",
                    str(mp3),
                ]
            )
            print(f"  vo/{lang}/{key}.mp3  {mp3.stat().st_size / 1024:.1f} KiB")


def main() -> None:
    TMP.mkdir(parents=True, exist_ok=True)
    for folder in ("ui", "sfx", "music"):
        (OUT / folder).mkdir(parents=True, exist_ok=True)

    print("UI")
    render("ui_click", ui_click(), SFX_SR, "ui", "48k", peak=0.72)
    render("ui_hover", ui_hover(), SFX_SR, "ui", "40k", peak=0.38)
    render("panel_open", panel_open(), SFX_SR, "ui", "48k", peak=0.7)
    render("panel_close", panel_close(), SFX_SR, "ui", "48k", peak=0.68)

    print("SFX")
    render("building_placed", building_placed(), SFX_SR, "sfx", "56k", peak=0.86)
    render("construction_complete", construction_complete(), SFX_SR, "sfx", "56k", peak=0.8)
    render("unit_trained", unit_trained(), SFX_SR, "sfx", "56k", peak=0.82)
    render("gold_tick", gold_tick(), SFX_SR, "sfx", "40k", peak=0.32)
    render("gem_pickup", gem_pickup(), SFX_SR, "sfx", "56k", peak=0.78)
    render("sword_clash_1", sword_clash(0), SFX_SR, "sfx", "56k", peak=0.88)
    render("sword_clash_2", sword_clash(1), SFX_SR, "sfx", "56k", peak=0.88)
    render("sword_clash_3", sword_clash(2), SFX_SR, "sfx", "56k", peak=0.88)
    render("sword_clash_4", sword_clash(3), SFX_SR, "sfx", "56k", peak=0.9)
    render("sword_clash_5", sword_clash(4), SFX_SR, "sfx", "56k", peak=0.9)
    render("arrow_shot", arrow_shot(), SFX_SR, "sfx", "56k", peak=0.8)
    render("arrow_hit", arrow_hit(), SFX_SR, "sfx", "56k", peak=0.84)
    render("fire_arrow_shot", fire_whoosh(), SFX_SR, "sfx", "56k", peak=0.86)
    render("fire_arrow_hit", fire_burst(), SFX_SR, "sfx", "56k", peak=0.92)
    render("heavy_step", heavy_step(), SFX_SR, "sfx", "56k", peak=0.9)
    render("body_fling", body_fling(), SFX_SR, "sfx", "56k", peak=0.88)
    render("catapult_impact", catapult_impact(), SFX_SR, "sfx", "56k", peak=0.9)
    render("building_collapse", building_collapse(), SFX_SR, "sfx", "56k", peak=0.92)
    render("hero_level_up", hero_level_up(), SFX_SR, "sfx", "64k", peak=0.84)
    render("ability_cast", ability_cast(), SFX_SR, "sfx", "56k", peak=0.8)
    render("under_attack", under_attack(), SFX_SR, "sfx", "64k", peak=0.86)

    print("MUSIC")
    render("menu", render_music_menu(), MUSIC_SR, "music", "56k", peak=0.78)
    render("battle_calm", render_music_battle(False), MUSIC_SR, "music", "56k", peak=0.8)
    render("battle_intense", render_music_battle(True), MUSIC_SR, "music", "56k", peak=0.82)
    render("victory", victory_stinger(), MUSIC_SR, "music", "64k", peak=0.86)
    render("defeat", defeat_stinger(), MUSIC_SR, "music", "64k", peak=0.82)
    render_announcer()

    total = sum(p.stat().st_size for p in OUT.rglob("*") if p.is_file())
    print(f"TOTAL {total / 1024:.1f} KiB ({total / (1024 * 1024):.2f} MiB)")


if __name__ == "__main__":
    main()
