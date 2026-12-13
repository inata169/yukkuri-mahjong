"""Optional offline regeneration: pyopenjtalk-plus==0.4.1.post10, numpy, ffmpeg.
Voice credits and license in public/licenses/Mei.txt. No runtime TTS service.
"""
import base64
import json
from pathlib import Path
import subprocess

import numpy as np
import pyopenjtalk

clips = {}
for suit, ending in zip("萬筒索", ("マン", "ピン", "ソウ")):
    for digit, reading in enumerate("アカウー イー リャン サン スー ウー ロー チー パー キュー".split()):
        clips[("赤5" if not digit else str(digit)) + suit] = reading + ending
clips.update(zip("東南西北白發中", "トン ナン シャー ペー ハク ハツ チュン".split()))
clips.update({
    "が第一候補です。": "が第一候補です。",
    "は同じ評価です。": "は同じ評価です。",
    "役やドラの評価が高くなります。": "ヤクやドラの評価が高くなります。",
    "見えている牌から、守備面で有利と見ています。": "見えているハイから、守備面で有利と見ています。",
    "はリーチ者全員に通ります。": "はリーチした全員に通ります。",
    "よりテンパイに近づきます。": "よりテンパイに近づきます。",
    "を切る場合より受け入れが最大": "を切る場合より、受け入れが最大",
    "枚多くなります。": "まい、多くなります。",
    "も有効です。": "も有効です。",
    "切りより受け入れは最大": "ギリより、受け入れは最大",
    "枚少なくなります。": "まい、少なくなります。",
})
for i in [*range(1, 11), *range(20, 100, 10), 100]:
    clips[str(i)] = str(i)


def render(text):
    wave, rate = pyopenjtalk.tts(text)
    active = np.flatnonzero(np.abs(wave) > 0.004 * np.abs(wave).max())
    wave = wave[max(0, active[0] - int(rate * 0.028)):active[-1] + int(rate * 0.063)]
    pcm = (wave * (26000 / np.abs(wave).max())).astype("<i2")
    mp3 = subprocess.run([
        "ffmpeg", "-loglevel", "error", "-f", "s16le", "-ar", str(rate),
        "-ac", "1", "-i", "-", "-ar", "22050", "-b:a", "32k",
        "-write_xing", "0", "-id3v2_version", "0", "-f", "mp3", "-"
    ], input=pcm.tobytes(), capture_output=True, check=True).stdout
    return base64.b64encode(mp3).decode("ascii")


output = Path(__file__).resolve().parents[1] / "src/game/readings.json"
output.write_text(json.dumps({key: render(v) for key, v in clips.items()},
                             ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
