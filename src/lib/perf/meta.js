// Build + device facts that go into every report.
export const buildInfo = () => ({
  commit: typeof __COMMIT__ !== 'undefined' ? __COMMIT__ : 'dev', // eslint-disable-line no-undef
  built: typeof __BUILT__ !== 'undefined' ? __BUILT__ : '', // eslint-disable-line no-undef
})

export function deviceShort(d) {
  if (!d) return 'unknown device'
  const os = /OS (\d+)[_.](\d+)/.exec(d.ua || '')
  return `${/iPhone/.test(d.ua || '') ? 'iPhone' : /iPad/.test(d.ua || '') ? 'iPad' : (d.ua || '').includes('Headless') ? 'headless' : 'device'}${os ? ` iOS ${os[1]}.${os[2]}` : ''} · ${d.viewport} @${d.dpr}x · ${d.standalone ? 'PWA' : 'Safari tab'}`
}

export function buildMeta(device) {
  return { ...buildInfo(), deviceShort: deviceShort(device) }
}
