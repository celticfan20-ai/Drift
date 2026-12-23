// Refreshes the station track shipped with the app (used only when /api/iss cannot be reached): node scripts/update-iss-track.mjs [file]
import { readFileSync, writeFileSync } from 'node:fs'
import { parseOem, packTrack } from '../src/lib/astro/iss.js'
const text = process.argv[2] ? readFileSync(process.argv[2], 'utf8') : await (await fetch('https://nasa-public-data.s3.amazonaws.com/iss-coords/current/ISS_OEM/ISS.OEM_J2K_EPH.txt')).text()
const p = packTrack(parseOem(text)); writeFileSync('public/data/iss-track.json', JSON.stringify(p)); console.log(p.rows.length, 'points from', new Date(p.t0).toISOString())
