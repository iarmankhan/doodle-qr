# Doodle QR

Type a link and get a QR code drawn in marker. The lettering and doodles are the code itself, not a picture placed on top of it, and it scans with an ordinary phone camera.

Try it at **[qr.arman.wtf](https://qr.arman.wtf)**.

Already have a QR code? Use the QR icon at the right of the link field to select an image. The browser reads its text locally so you can redraw it in either style.

There are two styles, five inks, and you can save the result as a PNG, an SVG or a video of the code being drawn. The whole thing is one HTML file that runs in your browser. Your link is never sent anywhere.

| Doodle                                                                   | Icons                                                                    |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------ |
| ![The page with a code made of handwriting and doodles](docs/doodle.png) | ![The page with a code made of a grid of coloured icons](docs/icons.png) |

## How it works

A QR code is a grid of dark and light squares, called modules. Three facts leave room for drawing:

1. **Scanners look at the middle of each module.** A pen line that covers the centre of a dark module and stays off the centres of light ones reads the same as a full square, so the lines between centres can go where the drawing needs them.
2. **Much of a code is padding.** A short link does not fill its code, and what follows the end of the link is ignored. The solver picks those bits, and the error correction that follows from them, so that the dark modules land where the drawing wants them. This is the idea behind Russ Cox's QArt codes.
3. **Codes can repair damage.** The solver may also get a few bytes deliberately wrong where that helps the drawing. The Doodle style uses at most half of what a scanner can repair. The Icons style uses one byte per block, out of nine or more. The rest is left for bad light and shaky hands.

The page tries many layouts in background workers and keeps the best one; in the Doodle style it then goes on improving it. Next it nudges the lines by a fraction of a module, breaks a line where a light module sits right under it, and turns leftover dark modules into dots, hearts and stars. Before you see a code, it is read back with a QR decoder in every ink, both sharp and as small, blurred, tilted and washed-out copies. If it fails, the page looks for another.

## Limits

- **Test the code on a real phone before you print it.** The built-in check uses one decoder and simulated bad pictures. Your camera, paper and lighting are not part of it.
- **Print it larger than you would a plain code.** The marks are thinner than full modules, so small prints fail sooner. This matters most for the Icons style, which packs in more modules.
- Keep the white margin, and do not put the code on a dark or busy background.
- Long links leave little room to draw. Past a certain length the page asks for a shorter one.
- The handwriting covers basic Latin letters, digits and common punctuation. Other characters in the message are skipped. The link itself can contain anything.

## Build, test, deploy

You need Node 22.19 or later. Building has no dependencies:

```sh
npm run build        # writes dist/index.html, which you can open directly
```

The tests solve codes in every size, then decode them with ZXing and compare their fixed parts with another encoder. They need Python 3:

```sh
python3 -m venv .venv
.venv/bin/pip install -r test/requirements.txt
PYTHON=.venv/bin/python npm test
```

They check the QR solver. The finished drawings are checked by the page itself, as described above.

To deploy to Cloudflare:

```sh
npm install
npm run deploy                 # add `-- --dry-run` to build without uploading
```

For your own copy, change the Worker name and domain in `cloudflare.config.ts`, and the address in `src/page/index.html` and `src/page/app.js`.

Cloudflare Web Analytics is optional. If you set `BEACON_TOKEN`, or put a token in `deploy/beacon-token` (ignored by git), the deployed page includes the analytics script. Without one it does not. The file from `npm run build` never does.

## Layout

```
src/engine/   the solver, the drawings and both styles; no DOM, runs in Node and in workers
src/page/     the page: markup, styles, controls, scan check, video
scripts/      build and deploy
test/         solver tests
vendor/       third-party code and fonts, with their licenses
public/       files published next to the page
```

In `src/engine`, start with `qr.js` (the solver), then `doodle-page.js` or `icon-page.js` (one page in each style). The drawings are plain text in `doodle-art.js` and `icon-art.js`, in a small path format explained at the top of `ink.js`.

## Credits

- The idea was inspired by [rebane2001](https://x.com/rebane2001)'s doodled QR code.
- The padding trick comes from [QArt Codes](https://research.swtch.com/qart) by Russ Cox.
- [jsQR](https://github.com/cozmo/jsQR) reads the codes back (Apache-2.0).
- [mp4-muxer](https://github.com/Vanilagy/mp4-muxer) by Vanilagy writes the videos (MIT).
- [Andika](https://software.sil.org/andika/) by SIL International is the typeface (SIL Open Font License 1.1).

## License

[MIT](LICENSE). The files in `vendor/` keep their own licenses, which are next to them.
