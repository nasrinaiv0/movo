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
import { loadLight, portrait } from './src/companion/rig/stage.js';
import { hasLight } from './src/companion/rig/mesh.js';
import { palettes } from './src/companion/rig/pattern.js';
import { WebGLRenderer } from 'three';
const renderer = new WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});
renderer.setClearColor(0,0);
const picture = document.createElement('canvas');
const paper = picture.getContext('2d');
let actor;
window.signs=Object.keys(palettes);
window.prepare=async sign=>{
  actor?.dispose();
  await loadLight(sign);
  if(!hasLight(sign))throw new Error('Run light.py for '+sign+' first');
  actor=portrait(renderer,sign);
  actor.rig.layers(18);
};
// Drawn at twice the size and scaled down, so fine wool stays smooth at the edges.
window.sample=([action,t,yaw,size,x=.22,y=0])=>{
  if(renderer.domElement.width!==size*2)renderer.setSize(size*2,size*2,false);
  actor.draw(action,t,x,y,false,yaw);
  picture.width=picture.height=size;
  paper.imageSmoothingQuality='high';
  paper.drawImage(renderer.domElement,0,0,size,size);
  return picture.toDataURL().split(',')[1];
};
"""


# Kept in step with WidgetArt.java and Widgets.swift, which cut these tiles out.
TILE = 256


def ffmpeg(*args):
    subprocess.run(["ffmpeg", "-nostdin", "-loglevel", "error", "-n", *args], check=True)


def bake(page, folder, target, signs):
    for sign in signs:
        print(sign, flush=True)
        page.evaluate("prepare", sign)
        rest = folder / "rest.png"
        rest.write_bytes(b64decode(page.evaluate("sample", ["welcome", 3, .12, 384, .28, .13])))
        for frame in range(30):
            data = page.evaluate("sample", ["waving", frame / 15, .12, 208, .28, .13])
            (folder / f"{frame:03d}.png").write_bytes(b64decode(data))
        ffmpeg("-framerate", "15", "-i", folder / "%03d.png", "-vcodec", "libwebp_anim",
               "-q:v", "72", "-loop", "1", "-an", target / f"atelier-{sign}-wave.webp")
        ffmpeg("-i", rest, "-vcodec", "libwebp", "-q:v", "86", target / f"atelier-{sign}-rest.webp")


def widgets(page, folder, target, signs):
    """Six distinct fixed poses. One 3x2 atlas per sign, no animation decoder."""
    poses = [("happy", 1.3, -.17), ("waving", .68, .18), ("celebrate", .78, -.11),
             ("sleeping", .90, .07), ("umbrella", .75, .12), ("garden", .9, -.08)]
    for sign in signs:
        print(sign, flush=True)
        page.evaluate("prepare", sign)
        for idx, pose in enumerate(poses):
            data = page.evaluate("sample", [*pose, TILE])
            (folder / f"{idx:03d}.png").write_bytes(b64decode(data))
        ffmpeg("-i", folder / "%03d.png", "-vf", "tile=3x2", "-frames:v", "1", "-vcodec",
               "libwebp", "-q:v", "82", target / f"atlas_{sign}.webp")


def film(page, folder, target, signs):
    import math
    index = 0
    actions = ["waving", "income", "dancing", "thinking", "celebrate", "garden",
               "transfer", "challenge", "shopping", "sleeping", "umbrella", "happy"]
    for sign, action in zip(signs, actions, strict=False):
        print(sign, action, flush=True)
        page.evaluate("prepare", sign)
        for frame in range(48):
            data = page.evaluate("sample", [action, frame / 24, .34 * math.sin(math.pi * frame / 24), 576])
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
    cli.add_argument("--signs", nargs="+", help="Only these characters, for example to run several at once")
    args = cli.parse_args()
    target = args.output.resolve()
    target.mkdir(exist_ok=False)
    bundle = subprocess.run([args.esbuild, "--bundle", "--loader:.bin=dataurl", "--log-level=error"], input=ENTRY,
                            cwd=ROOT, capture_output=True, text=True, check=True).stdout
    with TemporaryDirectory() as temp, sync_playwright() as runtime:
        browser = runtime.chromium.launch(executable_path=args.chromium, args=["--use-angle=swiftshader",
                                          "--enable-unsafe-swiftshader", "--disable-dev-shm-usage"])
        try:
            page = browser.new_page(offline=True)
            page.add_script_tag(content=bundle)
            signs = [sign for sign in page.evaluate("window.signs") if not args.signs or sign in args.signs]
            (film if args.film else widgets if args.widgets else bake)(page, Path(temp), target, signs)
        finally:
            browser.close()


if __name__ == "__main__":
    main()
