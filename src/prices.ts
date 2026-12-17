/** Matching OCR'd reward names to poe.ninja prices, and showing them in the chosen currency. */

import { defaultPoeItem, getItemIcon, type PriceEntry } from '@scalpelpoe/plugin-sdk'

export const CURRENCIES = ['auto', 'exalted', 'chaos', 'divine'] as const
export type Currency = (typeof CURRENCIES)[number]
export type Unit = Exclude<Currency, 'auto'>

export const CURRENCY_LABEL: Record<Currency, string> = {
  auto: 'Auto (the currency each item trades in most)',
  exalted: 'Exalted Orb',
  chaos: 'Chaos Orb',
  divine: 'Divine Orb',
}

export const UNIT_SHORT: Record<Unit, string> = { exalted: 'ex', chaos: 'c', divine: 'div' }

const UNIT_NAME: Record<Unit, string> = { exalted: 'Exalted Orb', chaos: 'Chaos Orb', divine: 'Divine Orb' }

/** 32x32 PoE2 currency orb icons from web.poecdn.com, used when getItemIcon returns null (e.g. annotation overlays). */
const FALLBACK_ICONS: Record<Unit, string> = {
  exalted:
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAMAAABEpIrGAAADAFBMVEVMaXEHBQMGBQQIBwYCAgQUFBEFAwIAAAAfFgsGBAQGBg0HBgQEBAIHDgcEBAMDAwIGBAIAAgQDAwNSPyZmWVMAAAABAQAeIB9BPzkyNTlWRCtYRi1EPiuEc13ZxqcDAwMPCAEMCQouKiYzKyIyMi5pWD0gGRY7ODIpIxkuKShNRjxlSSWJbENdTz1VRjCEdl5fWEkwLShdRzRkW05PVFFFTFFCRUVTQyxcTTVPRjtqXUldV08CAABqVDl+b1WBbVJ3VCWfj2Xz87+8lViIiIxxaVm6oXPi0rGjjWWVjXPSv5/ItI9td3QiGw2Ajp5fYWMjKzIXHCNmY1cgIiM9QT9JR0FsVzxMNxqUiHCnmX6Xl3+uk2etnH/Xv2pTRS+Of2achF9sTieDdGBLPzGIdVpkVT1FOy3Hqo9YQiPCuaJwY01bXWGQfl14cGKZhmndzqbVw6yYhnW9rZeYhXDe2Lxqa2atoI2RfGCDeWfZ29mqknO4q5TLxrTErIkREyddUUAaGBQyKyBOQCtENSEgHRZHNh82LyUlHRFiTjATDQdCMhw7Ni0qKCMzJhVZTTxJOyYZFAwuJxtGOilCNyctIxVcTDReVEB9bE84LSB0bmQqKSkMCwgcGxlLPSg7MyclJCElHxdEPC8/MiBpWUVyYkV7Z0iKc1EjIR5SOxsVExBfRiRcUkYVFRVwYk6CcVRhWEg4Khg/OjIrLzI+NSY+LhmThnFUTUMfFw01Mi3ItZpoUDOwmmqKeF53Z1FkUTZtXklcWVV3ZEWRgmlnWT19cFudiGt+dmzs3b6yoof+/vn//OpKNRlKSkdaZ2xXPyGdg1ZURzlyVzGEf2mzmmx6XDmWhmlQRDKXgF6slHCji13n1rD/9s3lxHvDroDr15++qoJwXjugloaijW2gknzZzLrUvpW8oXuMaiO8mkaYfUpoYFrKwaebh11/YjpaXWS6rZXdx46qkGaTf1v/9sNRQjKzjlPdwIT//+BrUS3y4L2knoqzl3aTj4izlGa9sJwyKBuXEN33AAAAxnRSTlMADRUSCAQKAgEGIxkPBS8dICcc/gYrKR/9/f7+Cv77LTM5PKUUR1OS/TJ0/v7+/t9k/iD+rvr92N3D1a3+/jKd/j0K/kH9+2n+/f79bUmz5Uesr8rC2veFVugggizJovCt/Iz1ysraoPxu8IPU8c37mv39bf3yUbTriZna/H4tMv////////////////////////////////////////////////////////////////////////////////////////////50ATwOAAAACXBIWXMAAAsSAAALEgHS3X78AAADvklEQVQ4y2WTZXBbRxCAT3qgZz2xLDPEjh0zh5kbaFJm5pSZ2xkxM0u2wBYYZE7MGLMdZmYoM3NPbSaTaffHzc183+ze7O0CcD0IjEaU4wBLQWMweAX/CYKGxWLvXn57FRWgKP5/haDFgrXvp01tvlBSGp9FQIVJu1EhCCwFvHd1/aYPXFOXnit5mBPDgIVuMGiQf7hh8/T0zOWK8dRg6CmSGTUI4nr9FHDTxY0z0zNXro4NjYdT+xdm4wiOXstBYBgAb72jEF259OfkH7/pmw8FK5pLHsSzKND4pzy2Oq/0zZay38MqVTjtrH1n4eHI+r7Fy1EGBWVGORO8kjaxLvLrmfP1jYZzp48VtQQCwUHXIw+U4xQUCrHg9VNvvLZpKhQaVU04m4+bP+1pDgQ6I5GO+1ahFPgAsDztl1cnJ6T64EiCU+Srdh//9qvwkMPRtHvhLIQBYINWnHp5vMcl14oHOipa5D7N4Dc/ne11jaxJXXQ/DwFYLP7SyY2pTcUnju23JYfPHJSaQ0dOfv1j04UDazpKqSTAaOUvdjv7hzuLC5Nk6gP77PX9oZ/P/fBd3+GRlR+voLIBCvITG4smW47qZfxWidgiFDk8ovYTp53W3mUfPURnAxw871/6fcPgF8odaonH7K00eZLEQk1fq82pbCjIJgHs8ZhieNjOV0sMHoNZqqrqtii7jJ+LayQS/gIWB8SsfkG8YeBLl0sPsUXUqLD6q2tydY7zBb3SRdlxdACe/WydLqkmcc+eBI08t0qokHlsNknX0X0rk5WPcmEGsKS7zCs2dDW2t7t9Wp9QoW5VKq3SNodavLPwXjoHoFlzckeT91qFte5at1solHotMpu/vmygwVbccA/JATga/7Rcslck11YZjSpVZb3cLFEaFMGLBTL+gi0cHkCRmBzLYzUar8+o01lNJqmwWrxjuxYeticzuXQSoAw8M6muus1faVTX7apTbzdLx5p0ntFtocWZrDg2FTBxPO/ugEYoUnSJnH9J6mR6R+SIRPbJtoTZAhadhJ+FUig3335boqVW4xOZ/NZd/EPKqoN2XU5GRjqXTWUAjIkzcATZaq+sV0mlCpN2aJl+/5Kc/DyWIMpxOPAojsSz194iVy0VCU1l7vnenmdYAgFLQOdBjkZHHqUgPPLWuzoTi8Ta+bs1TzzOypiVzuWQUY5FBVgEGoK58xL0bfPmzp4TF8U8KkKJLgYcWmjAHCSPzL/zDki56aw4OptEGHh0hYl/9woaDJJNjadzuKz0KKYyKNfW92/ybWKSgGpWkgAAAABJRU5ErkJggg==',
  chaos:
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAMAAABEpIrGAAADAFBMVEVMaXEIBQQHBwYCAQEGBgYKCgoEAwIEBAQODg8AAAAFBQcAAAALBgIAAQIGAwMAAABuZFoBAQEKCgYDAwMGCQoAAAA2Lh5FNyVURC4AAAU7NjGwnXipkm4LCAZvVDIUExQ8MCRKNR8xKSIzMixPT0+spJR3b1xnXEduc2OIemPTr27d4+jVy7KbjHAQEAw7LyYbHB6AcFSei2u7m2Y/NiyNfFdZSDQ8Ozh+aExpW0ZzZUIrKCRlW0lOPydPQC2pn5F3aVVmYV4eFgykknWrn4u5p4l9eW+WhGd8c1/XwZtcUUXApnfFqYStlmaMakC4m3AfGREmJiYgGRMkIiOlhExjSCtnTTMmHxdMOytiSzI/MSQuJhxvWDgZEgllWUZPQC/KtY5XSTlGOzCdmYNZSz+PfFhFOjLg2so6OjNgWUyAeWeikXiJfmo2NDSgi2myk2CVgWDg17BkUjWTiXnIwrlnXlV7alFxYUXbzK1tZl1qd2+IbUShh2FyeWzDs5aci2y9sZZ7bF6wmXQwJhssJBwKBgNEOy4fFgxLPy6Pd1AwKh8gHRk9NCcRDAhuX0c+Ny46MCIbFxMmIx5NRTo+MSA2Kx1lUzRqVjYZEwtgTC8qIBVTRzYkGxF7aUhANSM6NSxnVzw0LSVeTzdHNRxwYk5kUTNxWzl5ZEBHOylTQSgtIRE1JxUsJyOEclVcVEk1MStLPiibjnolHxdxaFxYSTKEbUdvXT+PdEegf1CqiVO5mGGAcl4oIRguJSBXTEBjU0FIQz2SdkhZRionJydCOShJQjVcSS12WzWIdlNgWFFdTTBqWj1CQEF+ZDtEPjZQRTJpWUJUUEpbTzqjh1oWGBp6blY7NTNWSziRelt+aUGYeUmdhl6XfFe3oX5LORxhUz5nZFlIPjKTe1B9bVHFtZ6QgW6poZGqkFzk1bemk3Z0aEgSEhSHbU5aUUVKOSQ8QUhKR0MeHx+JhHd2dHGzl23x3KpuaGayoYhRTER0Yj+VhFahjGg8MR6/sojFs3lmXlVneNZqAAAAyXRSTlMADhIbBwknAwIFCxYQLQ0kBiEeIysfBP7+GEn+/jL9pf4I+pP+O3f+EP7+Dpn+F2hwfPBQKBeK/f50Qp/A/v4c+v78zfvd7v2Q/Zn5/v7+/atP/e2c0k/7o8XZffGM07Zv7+9pgE51XEFNxprZ+5qpNXX7/VT5SMvD/Zz5ySjV/uba8/////////////////////////////////////////////////////////////////////////////////////////////5jkpBQAAAACXBIWXMAAAsSAAALEgHS3X78AAAD50lEQVQ4yz2TZXQbRxSFR6vd1UoWVJa9tsx2zBDmxAGHuUwpMzNzK2aWjLIly8zMzMwMYU5TZjiddXL6fs2Z9827M2fuBYAqgiDuoopJwkJJAhDBwSSDAbf/b99eoRiGEiBm91ubAMHCUJKxQlCnQcyLr8bGvh0TyYr8/OjXXx058ObzgMAwJoOgjkPsvdfKLl795fiBfR998c2i/Nurh372e2NDJBcOgQBJhMXuvxy1/9A7UZd/O77ke2rR2PCl74m4Y08RCAsFsL/7YFnZu5cqpK5LH/vO+p2a95spvOY3HqFdH8ZlY4BAweGK90191+LUJtfvDUtL9a6b1Tdmbxa7por20d1ogARhewf7pir2ah3pEUWuhoWphSrppG7iwsh4UZwPGwEoON0X6pj+taxfZyocLPb9o1iRrjU60jJStnpHPYusBhg4Wvx66GBHRpVquLi1pHJ8xHl9wKDO86q0xSu2udEhsHlsy7Sxw+CtnFTL5fpS7+qc6+nK7qyc7HjrOqE7BJ6TNo2cSy+ZUZZ0tWjT0qqr6trsXrXnFdXepnA6BbwgVUp1JtMZZYdO3tOWNjdkrbHZaxcXao4cfIkHAXTjM849P1U0R9i3fH/2x9kLvYor0W3q+tqJgIs7OTgdoGzmjsoAaWeGVv9d6NkihUJRVz+RY8lK1SRoP6QAJo3YkZ2gkUhylT+ojO3d1qT+8gTlraREu3j4MA4BkoX5PG1ItkjOiST5+RJZ1t+azAGJV07qjPPTD3CeEJAYEvykulCsadZLUnYlTjZkWczWRP0VS2n2se04XwgYKA3d3BJSXtjSaSwXq6b9bElD3ZmqaFtv3WceHp5u8LNY2HZba6suJTdlbEwqOmHLrldYDP8m5WR/IvCgI4BgYuxND4gcqubSAvmwuMR37tb8SZnmn7Tl0XABTgEM+ND7zQ8ZBvJS8wuSHX/NmXuWZYlya+ael3GBkA0dxeSiG/IMektmarJIfUOWVFOzLJNXncx4hQOvwIWeJTE2+xFxbnq7LFkkH7X9WVc7lGi2dmnDeVCBBSgNGvZgUHmTRtIoFgWNDlS29xSUd8qf8OdABYxyPZOFsB4WBelEqSJVk1e/tTIv37nLuQ3nuLtxUbCiQUM2PposkmnEYsuZ893e8QZ7wE6OP49OuZrSgCO4Pl7qkHsbC1O2Rvd2NZrnH/PxwD3daBi5kiwGyl3NXSPOXb/qPmOQWbrq8cyQ0ziHL4QDGLejycRoQmTN3esE9wQGBq7l+K/14XkI6AgXI++kl4Gy2EIEoXNwvkDA8+fweTifjrBXsgnuiEDC3R02YPEEAk+6EOFCAYL4D4sGeVsQ8zb6AAAAAElFTkSuQmCC',
  divine:
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAMAAABEpIrGAAADAFBMVEVMaXEEBAQJCAgDAwMAAAAKCgoAAAAAAAAIBgYAAAADAwMBAQILCwsWFhQDAwMEAwMxKSYJBwcBAQEBAQELCwsGBARraG1eVU0BAgIOCwsoIydCRk+QgohaSUdJQESDd3Gwkp4jGxdHPT0xNCpdU0xMQjdLQ0uNclVzV0aumJVvX1CJgIhrZGPLuLlrXFJ2cXVQRDtdT0mXi3x7aneclJdUT2FUR0Z4Zmm5oaJ4Z1qijZp2a3uCa23vydD819seGRUQEA1BNzA2LSxbTk4JBgYiGxU3LC5dUVa22v4JBweejo6vloQ3MSVZVVBnY2ODfn3k390nHSdjW1aNfoR4cWvEwKrEuKx0a2JrYmZRRz13Z12Jc3iupLCShX3hz82dj3+bkJUHBglOSl9VQTeJkIlCNCdaR1JxW1uzq7hZUFlDNSxnVmSiiZywmrC9rLEzLDZ+bXtrX2V/a3GfkZxzZVerlqxvZXrFr7pSR0RoV0B0ZmQ/MyRVTD9sXExFOCxMPi2LemM5LSAlHxhnWEtsYXEzLCcjGxNKPTcyKBpcTj5fSzdSRzsrIhlxZVqJdl0NCgdkUz4XFBJSRDOxlW5sYVYsJSNbT0NXSDRNSEpCPECTgWN7a1V3Yk6mkXFIREE8Mys2KxxjW1V4XlJEODlIPC96cG1PPzExLjCbjI6IeGlDOjOfhY9PSEDCqLc5MjB+cl1uXUeHcFlNQTWOf3GReF5XUEg9NS9oWmeIb22bi3BYTltRSFgvJBdYSjxtWlpoTjiDcXowJR2JgXNcUkdxXWCJenaReXw9NDh9YlrCspSrj5SAc2aihXaOc3bm06jAqIJlUFOpnZdgUkBBPlKxjILQra/fws+DcYiDaWZoUUSTiJmDa011bmdyXVPKs8SVj4itm6uOdn+bf1wkHiVtVkSZjoSSelV5ZUqjiJ7s0py9n7F5aWQ9PjnJu6hwbWqKfIudnI+yn3mWhH7t2LutnH+8qZCbiIPrxr2ggWnLpKaii5W8mqSZiXKSfmtqW1aLfGj3kFGGAAAA1nRSTlMABRMgBgkLAQMCDxsSCBUYBi4oKw0lK/4ylj8a/v7+/v28ZyZakC/9/v3+D/1S/mil8v7+dP7+/P78ofjM/v6MTvGn4VP5c8gHbE/Ggc/K54ka99/4OWlT6d3UsPTh3v73+/tOJdlE0WJ+9vx3r6fB1qhwW/vV/t33/f3//////////////////////////////////////////////////////v///////////////////////////////////v/////////////////////////////+1TMGqwAAAAlwSFlzAAALEgAACxIB0t1+/AAAA3xJREFUOMtVk2d4FFUUhu/slHtndmcm2czuJiGNEkqQKj2CFbsUe1ewK4oVH5jtNW3Te++9kN4IvfcOCihgVxAVRVB+cGeT7BPun/vjfM95z3fvdwDwHxYRAQjfBE0gBCEEtx0IUQCCgB81Xv8w4BmKYFl4WxlSCNBjH39i6dNPLpk2mZV4AktGCFgKCNEvzDCUZZY51jtefA5xNE+wfgyEASD0rfRG49SZr7XXeQ3Z3mcpFaMohusUeOP9gchsx7bGmGyT17vOsHUKofErIEuA8TPWzp+ZmdtZ1Wk0ZmV13ZH3yjMcViCfgkUUmB7zeXFxTWLv5T3tVqt3m2F27qt6DYf9wkHAe87Mrsgjl5ILPKaDe/JNdaawld8skwTsRREgoI/tl/P/+bvYKP++b/3Wffu7s3ZUOZ8aK3AMga1iB6u6w3f25nTVRNT1Hjr0R7Up99vkSbXPB6pxC4RHDAALuudHhpmzO3/rC7ccTays/KEloSki7FFR5HgCAESDT51RV6952qwtDk9zvctubZWrq86+HKpWa2hFwINpf0UdOZzX3tpakP9nQUujK8XtKjn3+jhSrWEIjKDBJzvmbT5We7y8sKPjl4MZ1jJnmrt+Tu0sNamSFAEPpzSsOdZ34nrHhMKE762W9IkNDa6UXeFjSFKQKIygpMlf9M8++e/+HodnS8p3zVsq0qY2OVckTRf9Av6jvtimvKzDB0rTUuoHmvOMOXvPVyRGqwcFLEEzb36cO7fYnDbvR3dSUpw9Nd/Uc6EiZtwQAhK8hn579akrbfbTGbKtrdJYlBy/e+P2x4K0ahVD+cLCqFTchz9/sL2nyJJakJGRHL+pPLbmQZ3WZ1Nh8NJyzbu/Lrxx580cy08XzyTImyZ+/VBwIClyykNBnAeGE/RfLly0t6jwaGl6ujkuoXzzGG0Q6fsLhYF4RsXM+n/RyV1ut8FULdssX90fGqjDBMoXXBZDOGHUXcdPnJpTVBifYy6tHrhPO0hgh0JN0Brps9NR/5lcdlucLS7+3nsUDxKFhmLLEhQjcAt2R/R7jJXyBnPi3cMNhoOPWyiQA3PNSTZZ7hodjCdQGvh3ByL8GIL+nZ2TJqTKJbiuJYWRDZQpeEkQdC9t3GBfHBIcGESK2AKCI5YTQyRRFB8JCXlAh+sYwBMj9xcqEE5QC4JIBulw3QeAANwCQrQXXde8UpsAAAAASUVORK5CYII=',
}

/** Resolve icon URLs for the core currency orbs from Scalpel's item icon cache, falling back to bundled PoE2 icons. */
export function currencyIcons(poeVersion: 1 | 2): Record<Unit, string> {
  const icons = { ...FALLBACK_ICONS }
  for (const u of Object.keys(UNIT_NAME) as Unit[]) {
    try {
      const url = getItemIcon(
        defaultPoeItem({ name: UNIT_NAME[u], baseType: UNIT_NAME[u], rarity: 'Currency', itemClass: 'Stackable Currency' }, poeVersion),
      )
      if (url) icons[u] = url
    } catch {
      // @scalpelpoe/plugin-sdk is a throwing stub outside Scalpel (e.g. vitest).
    }
  }
  return icons
}

/** Letters and digits only, lower case: what OCR gets right most often. */
export function normName(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, '')
}

/** Edit distance (insertions, deletions, substitutions). */
export function levenshtein(a: string, b: string): number {
  if (a === b) return 0
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    prev = cur
  }
  return prev[b.length]
}

export interface Match {
  /** The poe.ninja name. */
  name: string
  /** Price of one item, in the snapshot's base currency. */
  value: number
}

export interface PriceBook {
  /** The snapshot's base currency: exalted on PoE2, chaos on PoE1. */
  base: Unit
  /** Base-currency value of one of each unit, when the snapshot has it. */
  rates: Partial<Record<Unit, number>>
  /** The priced item an OCR'd name stands for, or null. */
  find(name: string): Match | null
}

/** A price book over the host's snapshot. `poeVersion` picks the base
 *  currency: Scalpel's `chaosValue` holds exalted on PoE2. */
export function priceBook(entries: readonly PriceEntry[], poeVersion: 1 | 2): PriceBook {
  const base: Unit = poeVersion === 2 ? 'exalted' : 'chaos'
  // One price per name: the currency entry wins (the host lists the core
  // currencies there), then the first one seen.
  const byNorm = new Map<string, Match & { currency: boolean }>()
  for (const e of entries) {
    if (!(e.chaosValue > 0)) continue
    const key = normName(e.name)
    if (!key) continue
    const currency = e.category === 'currency'
    const had = byNorm.get(key)
    if (!had || (currency && !had.currency)) byNorm.set(key, { name: e.name, value: e.chaosValue, currency })
  }
  const rates: Partial<Record<Unit, number>> = { [base]: 1 }
  for (const u of Object.keys(UNIT_NAME) as Unit[]) {
    if (u === base) continue
    const m = byNorm.get(normName(UNIT_NAME[u]))
    if (m) rates[u] = m.value
  }
  const keys = [...byNorm.keys()]
  const cache = new Map<string, Match | null>()

  const find = (name: string): Match | null => {
    const q = normName(name)
    if (q.length < 3) return null
    if (cache.has(q)) return cache.get(q)!
    let best: Match | null = null
    const exact = byNorm.get(q)
    if (exact) best = exact
    else {
      // The closest name within a tenth of its length, for OCR slips. No more:
      // an item without a price would show another's ("Lesser Charging Rune"
      // is 4 letters from "Greater Charging Rune"). Digits must agree exactly:
      // "(Level 19)" and "(Level 18)" are different items.
      const slips = (k: string) => Math.max(1, Math.floor(k.length / 10))
      const digits = q.replace(/\D/g, '')
      let bestD = Infinity
      for (const k of keys) {
        if (Math.abs(k.length - q.length) > slips(k)) continue
        if (k.replace(/\D/g, '') !== digits) continue
        const d = levenshtein(q, k)
        if (d <= slips(k) && d < bestD) {
          bestD = d
          best = byNorm.get(k)!
        }
      }
    }
    const out = best && { name: best.name, value: best.value }
    cache.set(q, out)
    return out
  }
  return { base, rates, find }
}

/** `value` (in the book's base currency) in the unit to show. 'auto' shows
 *  divines from one divine up, else the base currency. When the snapshot has
 *  no rate for the unit, the value stays in the base currency. */
export function convert(book: PriceBook, value: number, currency: Currency): { amount: number; unit: Unit } {
  let unit: Unit = currency === 'auto' ? book.base : currency
  if (currency === 'auto' && book.rates.divine && value >= book.rates.divine) unit = 'divine'
  const rate = book.rates[unit]
  if (!rate) return { amount: value, unit: book.base }
  return { amount: value / rate, unit }
}

/** "35", "5.8", "0.42", "1.2k". */
export function formatAmount(n: number): string {
  if (n >= 10000) return `${(n / 1000).toFixed(0)}k`
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k`
  if (n >= 100) return n.toFixed(0)
  if (n >= 10) return n.toFixed(1).replace(/\.0$/, '')
  if (n >= 0.01) return n.toFixed(2).replace(/\.?0+$/, '')
  return n > 0 ? '<0.01' : '0'
}
