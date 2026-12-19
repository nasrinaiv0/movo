"""Bake transparent widget poses, mobile fallback clips and a review film from MOVO's rig.

Uses an offline Chromium context, a local esbuild binary, Python Playwright and ffmpeg.
Output is a new directory. Never rewrites application files in place.
"""
import argparse
from base64 import b64decode
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
ENTRY = """
import { portrait } from './src/companion/rig/stage.js';
import { palettes } from './src/companion/rig/pattern.js';
import { WebGLRenderer } from 'three';
const renderer = new WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});
let actor;
window.signs=Object.keys(palettes);
window.prepare=([sign,size])=>{
  actor?.dispose();
  renderer.setSize(size,size);
  actor=portrait(renderer,sign);
};
window.sample=([action,t,yaw])=>{
  actor.draw(action,t,.22,0,false,yaw);
  return renderer.domElement.toDataURL().split(',')[1];
};
"""


def ffmpeg(*args):
    subprocess.run(["ffmpeg", "-nostdin", "-loglevel", "error", "-n", *args], check=True)


def bake(page, folder, target):
    for sign in page.evaluate("window.signs"):
        print(sign, flush=True)
        page.evaluate("prepare", [sign, 176])
        for frame in range(30):
            data = page.evaluate("sample", ["waving", frame / 15, .17])
            (folder / f"{frame:03d}.png").write_bytes(b64decode(data))
        ffmpeg("-framerate", "15", "-i", folder / "%03d.png", "-vcodec", "libwebp_anim",
               "-q:v", "77", "-loop", "1", "-an", target / f"atelier-{sign}-wave.webp")
        ffmpeg("-i", folder / "029.png", "-vcodec", "libwebp", "-q:v", "91", target / f"atelier-{sign}-rest.webp")


def widgets(page, folder, target):
    """Six distinct fixed poses. One 3x2 atlas per sign, no animation decoder."""
    poses = [("happy", 1.3, -.17), ("waving", .68, .18), ("celebrate", .78, -.11),
             ("sleeping", .90, .07), ("umbrella", .75, .12), ("garden", .9, -.08)]
    for sign in page.evaluate("window.signs"):
        print(sign, flush=True)
        page.evaluate("prepare", [sign, 176])
        for idx, pose in enumerate(poses):
            data = page.evaluate("sample", list(pose))
            (folder / f"{idx:03d}.png").write_bytes(b64decode(data))
        ffmpeg("-i", folder / "%03d.png", "-vf", "tile=3x2", "-frames:v", "1", "-vcodec",
               "libwebp", "-q:v", "87", target / f"atlas_{sign}.webp")


def film(page, folder, target):
    import math
    index = 0
    actions = ["waving", "income", "dancing", "thinking", "celebrate", "garden",
               "transfer", "challenge", "shopping", "sleeping", "umbrella", "happy"]
    for sign, action in zip(page.evaluate("window.signs"), actions, strict=True):
        print(sign, action, flush=True)
        page.evaluate("prepare", [sign, 576])
        for frame in range(48):
            data = page.evaluate("sample", [action, frame / 24, .34 * math.sin(math.pi * frame / 24)])
            (folder / f"{index:04d}.png").write_bytes(b64decode(data))
            index += 1
    ffmpeg("-framerate", "24", "-i", folder / "%04d.png", "-filter_complex",
           "color=c=0xdef2e7:s=576x576:r=24[bg];[bg][0:v]overlay=shortest=1:format=auto,format=yuv420p",
           "-threads", "4", "-c:v", "libx264", "-crf", "16", "-movflags", "faststart", target / "zodiac.mp4")


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("output", type=Path)
    cli.add_argument("--esbuild", default="esbuild")
    cli.add_argument("--chromium")
    mode = cli.add_mutually_exclusive_group()
    mode.add_argument("--film", action="store_true")
    mode.add_argument("--widgets", action="store_true")
    args = cli.parse_args()
    target = args.output.resolve()
    target.mkdir(exist_ok=False)
    bundle = subprocess.run([args.esbuild, "--bundle", "--log-level=error"], input=ENTRY,
                            cwd=ROOT, capture_output=True, text=True, check=True).stdout
    with TemporaryDirectory() as temp, sync_playwright() as runtime:
        browser = runtime.chromium.launch(executable_path=args.chromium, args=["--use-angle=swiftshader",
                                          "--enable-unsafe-swiftshader", "--disable-dev-shm-usage"])
        try:
            page = browser.new_page(offline=True)
            page.add_script_tag(content=bundle)
            (film if args.film else widgets if args.widgets else bake)(page, Path(temp), target)
        finally:
            browser.close()


if __name__ == "__main__":
    main()
