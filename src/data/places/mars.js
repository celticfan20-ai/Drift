// Mars: the places you can stand. Every fact here must be checkable; when in
// doubt the wording is softened ("about", "thought to be").
//
// Panorama fields:
//   files        – { 8192: url, 4096: url } widths shipped in /public/places/mars/
//   imageAspectInv – height / width of the source mosaic (sets the vertical span, equirectangular)
//   horizonV     – fraction down the image (0 top .. 1 bottom) where the horizon sits
//   u0           – heading offset so image column u0 faces +x
//   start*       – where you first look (degrees)
//   zenith/nadir – linear RGB the image fades into above / below its edges
//   hotspots     – u,v are fractions of the panorama image (0..1)

export const MARS_FACTS = {
  gravity: '0.38× Earth', // 3.71 m/s² vs 9.81 m/s²
  temperature: 'Average ≈ −63 °C (−81 °F)', // NASA Mars facts: average temperature about −81 °F
  temperatureNote: 'Day to night swings are large',
}

export const MARS_PLACES = {
  jezero: {
    id: 'jezero',
    world: 'mars',
    name: 'Jezero Crater',
    line: 'Perseverance, Jezero Crater',
    siteLongitudeE: 77.45, // Perseverance landing site, ~18.44°N 77.45°E
    siteLatitude: 18.44,
    intro: 'Where Perseverance landed, on the floor of an ancient lake.',
    status: 'pending-imagery',
  },
  gale: {
    id: 'gale',
    world: 'mars',
    name: 'Gale Crater',
    line: 'Curiosity, Mount Sharp',
    siteLongitudeE: 137.4, // Curiosity, Gale crater floor / lower Mount Sharp, ~4.6°S 137.4°E
    siteLatitude: -4.6,
    intro: 'Curiosity at the foot of a mountain three miles high.',
    status: 'pending-imagery',
  },
}
