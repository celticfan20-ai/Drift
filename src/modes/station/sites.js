// Station sites are data files: add a site here (and nothing else) to add a place to the chooser.
// lat is planetocentric, lonE is System III east longitude (IAU: System III longitude increases westward,
// so east = -west). altKm is the camera height above the 1-bar level.
export const STATION_SITES = {
  'neb-ez': {
    id: 'neb-ez',
    name: 'Equatorial Zone / North Equatorial Belt',
    short: 'EZ/NEB boundary',
    lat: 7.5,
    lonE: -100,
    altKm: 20, // a few km above the ammonia cloud tops (cloud tops ~ +14 km, towers far higher)
    windUp: 105, // mean eastward wind at the site, m/s relative to System III (Cassini/Voyager/Hubble profiles)
    blurb: 'Plumes, strong shear and bright towers where the pale Equatorial Zone meets the brown North Equatorial Belt.',
    ready: true,
  },
  grs: { id: 'grs', name: 'Great Red Spot, northern edge', short: 'GRS north edge', lat: 18, ready: false, blurb: 'Fast collar winds on the edge of the giant storm.' },
  ntb: { id: 'ntb', name: 'North Temperate Belt jet', short: 'NTB jet', lat: 24, ready: false, blurb: 'The fastest jet on the planet, about 140 m/s.' },
  pole: { id: 'pole', name: 'North polar region', short: 'Polar', lat: 80, ready: false, blurb: 'Eight storms around one, seen from above the haze.' },
}
export const DEFAULT_SITE = 'neb-ez'
