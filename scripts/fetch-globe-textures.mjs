#!/usr/bin/env node
// Download and convert the global maps the Globe does not stream from NASA Trek: Jupiter and Saturn cloud tops.
// (Mars, Moon, Mercury, Venus, Io, Europa and Titan stream from Trek at runtime; their coarse bases are made by
// scripts/bake-globe-base.py.)  Until these two files exist the Globe shows a labelled procedural placeholder.
//
// Usage (needs `npm i -D sharp` once):
//   node scripts/fetch-globe-textures.mjs jupiter <URL-of-an-equirectangular-map>
//   node scripts/fetch-globe-textures.mjs saturn  <URL-of-an-equirectangular-map>
// The map must be a plain equirectangular (cylindrical) image, longitude -180..180 left to right, north up.
// Public-domain candidates: NASA/JPL Photojournal Cassini and Voyager cylindrical maps of Jupiter and Saturn
// (photojournal.jpl.nasa.gov, search "Jupiter map" / "Saturn map") and the Hubble/OPAL global maps (NASA/ESA).
// Check the licence on the page you pick and credit it in the About sheet (src/modes/globe/worlds.js).
import { writeFile, mkdir } from 'node:fs/promises'
const [world, url] = process.argv.slice(2)
if (!['jupiter', 'saturn'].includes(world) || !url) { console.error('usage: node scripts/fetch-globe-textures.mjs jupiter|saturn <image URL>'); process.exit(1) }
let sharp
try { sharp = (await import('sharp')).default } catch { console.error('Install sharp first: npm i -D sharp'); process.exit(1) }
const res = await fetch(url)
if (!res.ok) { console.error('download failed', res.status); process.exit(1) }
const buf = Buffer.from(await res.arrayBuffer())
await mkdir('public/globe', { recursive: true })
await sharp(buf).resize({ width: 4096, height: 2048, fit: 'fill' }).webp({ quality: 84 }).toFile(`public/globe/${world}-color.webp`)
console.log(`wrote public/globe/${world}-color.webp (${(await writeFile.length, 'ok')})`)
