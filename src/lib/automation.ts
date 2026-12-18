/*
 * VAEM - Asset manager
 * Copyright (C) 2026  Wouter van de Molengraft
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <https://www.gnu.org/licenses/>.
 */

import { dirname, extname } from 'node:path'
import type { FileDocument, IFile } from '#~/model/File/index.js'
import { File } from '#~/model/File/index.js'

const MEDIA_EXT_RE = /(?:\.cfpr)?\.(?:mxf|mp4|mov|mkv|ts|avi|webm|m4v)$/i
const ALL_ASSET_EXT_RE
  = /(?:\.cfpr)?\.(?:mxf|mp4|mov|mkv|ts|avi|webm|m4v|mpg|mpeg|264|vob|890|stl|pac|srt|vtt|itt|ttml|dfxp|xml|sub|idx|sup)$/i

const CATALOG_INVERTED_RE
  = /^(?:(?:VERSIE\d+|RADAR)?(?:Cineart|Lumiere)_|(?:\d+_)?OI-\d+-)/i

const DISTRIBUTOR_PREFIX_RE = new RegExp(
  '^(?:'
  + '\\d+_OI-\\d+-TranscodeGeneric-'
  + '|OI-\\d+-VDM_\\d+_'
  + '|(?:VERSIE\\d+|RADAR)?(?:Cineart|Lumiere)_'
  + '|(?:SEA|SEP|HOM|PAR|ITA|DFW|WLD|SPL|BRO|PER)(?:_\\d+)?_'
  + '|FFS\\d+[_\\s]+'
  + '|\\d{4,6}_(?:HD_)?'
  + '|\\d+[A-Z]\\d+_'
  + '|subbed\\d*-'
  + ')',
  'i',
)

const TRAILER_RE = /(?:^|[_\-\s.|([])(?:TRA|TLR|TRL|TR|trailer)(?:$|[_\-\s.|)\]])/i
const TEASER_RE = /(?:^|[_\-\s.|([])teaser(?:$|[_\-\s.|)\]])/i
const CLIP_RE = /(?:^|[_\-\s.|([])clip(?:$|[_\-\s.|)\]])/i

const CUT_TOKEN_CI_RE = new RegExp(
  '^(?:'
  + 'mov|ftr|fe|tra|tlr|trl|tr|clip|shr|feature|trailer|teaser|program|mezz'
  + '|cinetree|surround|mxf|xdcam.*|prores.*|prhq|h264|mpeg4|422hq|bc|ov\\d*'
  + '|1080[pi]\\d*|2160p|720p|\\d{3,4}x\\d{3,4}|hd\\d*p?|sd|pal|16x9|4x3|169|43'
  + '|ltrt|lrclfelsrs|r128|srgb|rec709|bluray|clean|nosubs|nldsubs|nlsubs|nlot|hardsubbed|subbed'
  + '|20|51|2051|\\dch|\\d{2,4}fps|\\d{2}p|v\\d+'
  + '|(?:en|nl|fr|de|it|es|pt|da|sv|pl|ro|ar|he|ja|tr|no|hi|uk)(?:20|51|-[a-z]{2})'
  + '|169-\\d+|51-20|20-51|nl-be|en-nl|hi-nl|pe-nl'
  + '|\\d{8}|\\d+min'
  + ')$',
  'i',
)

const LANG_3_RE
  = /^(?:ENG|NLD|FRA|FRE|DEU|GER|ITA|SPA|POR|DAN|SWE|FIN|POL|RON|ARA|HEB|JAP|CAT|VLS|UKR|AFR|HIN|INT|NED|TUR|NOR)$/

const TRAILING_ARTICLES = new Set([
  'the', 'a', 'an',
  'le', 'la', 'les', 'un', 'une',
  'de', 'het', 'een',
  'der', 'die', 'das',
  'il', 'el',
])

const MINOR_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'of', 'in', 'on', 'at', 'to', 'for', 'with', 'by', 'from', 'as',
  'de', 'du', 'des', 'la', 'le', 'les', 'un', 'une', 'et', 'en',
  'van', 'het', 'een', 'op',
  'der', 'die', 'das', 'und',
  'y', 'el', 'di', 'da', 'aka', 'vs',
])

const NON_ACRONYM_SHORT_WORDS = new Set([
  'the', 'and', 'for', 'aka', 'les', 'des', 'une', 'das', 'die', 'der', 'het', 'een',
])

function restoreLeadingArticle(phrase: string): string {
  const words = phrase.trim().split(' ')
  if (words.length < 2) return phrase.trim()

  const last = words[words.length - 1]
  const lowerLast = last.toLowerCase()

  if (TRAILING_ARTICLES.has(lowerLast)) {
    return `${last} ${words.slice(0, -1).join(' ')}`
  }
  if (lowerLast === 'l') {
    return `L'${words.slice(0, -1).join(' ')}`
  }
  return phrase.trim()
}

function toTitleCase(text: string): string {
  const words = text.split(' ').filter(Boolean)
  return words
    .map((word, idx) => {
      const lower = word.toLowerCase()
      const isEdge = idx === 0 || idx === words.length - 1

      if (!isEdge && MINOR_WORDS.has(lower)) {
        return lower
      }
      if (word === word.toUpperCase() && word.length <= 3 && !NON_ACRONYM_SHORT_WORDS.has(lower)) {
        return word
      }
      if (word.includes('\'')) {
        const [prefix, ...rest] = word.split('\'')
        const suffix = rest.join('\'')
        if (prefix.length === 1 && ['l', 'd', 'j'].includes(prefix.toLowerCase()) && suffix) {
          const formattedPrefix = idx === 0 ? prefix.toUpperCase() : prefix.toLowerCase()
          return `${formattedPrefix}'${suffix[0].toUpperCase()}${suffix.slice(1).toLowerCase()}`
        }
      }
      return word[0].toUpperCase() + word.slice(1).toLowerCase()
    })
    .join(' ')
}

export function filenameToTitle(filename: string): string {
  // 1. Extract basename and URL-decode if needed
  let name = filename.replace(/\\/g, '/').split('/').pop() ?? filename
  if (name.includes('%')) {
    try {
      name = decodeURIComponent(name)
    }
    catch {
      // Leave as-is if malformed percent-encoding
    }
  }

  // 2. Strip file extension and trailing copy counter like "(1)"
  name = name.replace(MEDIA_EXT_RE, '').trim()
  name = name.replace(/\s*\(\d+\)\s*$/, '')

  // 3. Detect asset role before stripping metadata
  const isTrailer = TRAILER_RE.test(name)
  const isTeaser = !isTrailer && TEASER_RE.test(name)
  const isClip = !isTrailer && !isTeaser && CLIP_RE.test(name)

  // 4. Strip bracketed IDs/tags ([GIUUrBF4e5k], [1169654786]) and technical parentheticals
  name = name
    .replace(/\s*\[[^\]]*\]\s*/g, ' ')
    .replace(/\s*\([^)]*(?:subs?|caps?|1080p|2160p|720p|prores|h264|no\s*subs?)[^)]*\)\s*/gi, ' ')
    .trim()

  // 5. Handle YouTube pipe titles ("Bombshell ｜ trailer ｜ ...") and promo dash suffixes
  if (name.includes('|') || name.includes('｜')) {
    name = name.split(/\s*[|｜]\s*/)[0].trim()
  }
  name = name.replace(
    /\s+-\s+(?:vanaf\b|offici[eë]le\b|official\b|trailer\b|teaser\b|nl\s*subs?\b|eng?\s*subs?\b).*$/i,
    '',
  )

  // 6. Strip distributor / ingest prefix
  const isCatalogInverted = CATALOG_INVERTED_RE.test(name)
  name = name.replace(DISTRIBUTOR_PREFIX_RE, '')

  // 7. Cut VDM/OI mezzanine suffixes, scene-release year+resolution, and inline hyphenated tech markers
  name = name.split(/--(?:Program|Mezz|MEZZ)|-(?:MEZZ|Mezz|MOV-ProRes)\b/)[0]
  name = name.replace(
    /[.\s]\(?(?:19|20)\d{2}\)?(?=[.\s]+(?:1080|720|2160|BluRay|WEB|ORIGINAL|FRENCH|SPANISH|ENGLISH|DUTCH|GERMAN|TRAILER)).*$/i,
    '',
  )
  name = name.replace(
    /-(?:trailer|feature|teaser|ftr|tlr|trl|tra|cem|blurred-version)(?=[_\-\s.]|$).*$/i,
    '',
  )

  // 8. Tokenize according to dominant separator and stop at first technical token
  let tokens: string[]
  if (!name.includes('_') && !name.includes(' ') && (name.match(/\./g)?.length ?? 0) >= 2) {
    tokens = name.split('.')
  }
  else if (name.includes('_')) {
    tokens = name.split(/_+/)
  }
  else if (name.includes('-') && !name.includes(' ')) {
    tokens = name.split('-')
  }
  else {
    tokens = name.split(/\s+/)
  }

  const kept: string[] = []
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]
    if (!token) continue
    if (
      i > 0
      && (CUT_TOKEN_CI_RE.test(token)
        || LANG_3_RE.test(token)
        || /^(?:trailer|feature|teaser|film)(?:-|$)/i.test(token))
    ) {
      break
    }
    kept.push(token)
  }

  let title = kept.join(' ').replace(/\s*[-–—]\s*$/, '').trim()

  if (isCatalogInverted && title.includes('-')) {
    title = title.replace(/-/g, ' ')
  }

  // 9. Split CamelCase & word-number boundaries (e.g. "TheCoriolisEffect", "Mid90s")
  title = title
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/([a-zA-Z])(\d{2,}s?)\b/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim()

  // 10. Restore inverted trailing articles for Cineart / Lumiere / OI catalog names
  if (isCatalogInverted) {
    if (/\bAKA\b/i.test(title)) {
      title = title
        .split(/\s+\bAKA\b\s+/i)
        .map(restoreLeadingArticle)
        .join(' aka ')
    }
    else {
      title = restoreLeadingArticle(title)
    }
  }

  // 11. Format casing and append role suffix if detected
  title = toTitleCase(title)

  if (isTrailer && !/\btrailer\b/i.test(title)) {
    title = `${title} Trailer`
  }
  else if (isTeaser && !/\bteaser\b/i.test(title)) {
    title = `${title} Teaser`
  }
  else if (isClip && !/\bclip\b/i.test(title)) {
    title = `${title} Clip`
  }

  return title.trim()
}

type AssetRole = 'feature' | 'trailer' | 'teaser' | 'clip'

interface ParsedAssetName {
  dir: string
  stemLower: string
  role: AssetRole
  distributor: string | null
  catalogId: string | null
  fps: string | null
  compacts: string[]
  compactsNoArticle: string[]
}

const SUB_DISTRIBUTOR_PREFIX_RE = new RegExp(
  '^(?:'
  + '(?:\\d+_)?OI-\\d+-(?:\\d+_OI-\\d+-)?(?:TranscodeGenericSingleFile|TranscodeGeneric|SubtitleConverter)-'
  + '|OI-\\d+-VDM_\\d+_'
  + '|(?:VERSIE\\d+|RADAR)?(?:Cineart|Lumiere)_'
  + '|(?:NL-)?CIN_'
  + '|(?:SEA|SEP|HOM|PAR|ITA|DFW|WLD|SPL|BRO|PER|BEL)(?:_\\d+)?_'
  + '|FFS\\d+[_\\s]+'
  + '|A\\d{6,}_'
  + '|[a-z]{2}-[A-Z]{2}_\\d+_'
  + '|0[1-9]_[A-Z]{2}_(?:FS|\\d)_(?:HD_709_(?:422HQ|H264)_)?\\d{2}_'
  + '|\\d{4,6}[_-](?:HD_)?'
  + '|\\d{2}_(?=[A-Z])'
  + '|\\d+[A-Z]\\d+_'
  + '|subbed\\d*-'
  + '|CT\\s+Original\\s+'
  + '|Masterfile_'
  + '|NO\\s+SUBS\\s*-\\s*'
  + '|screener\\s+'
  + '|Trailer[_\\s]+'
  + ')',
  'i',
)

const EXPLICIT_FEATURE_RE = /(?:^|[_\-\s.|([])(?:FTR|FE|MOV|SHR|feature)(?:$|[_\-\s.|)\]])/i
const SUB_TRAILER_RE = /(?:^|[_\-\s.|([])(?:TRA|TLR|TRL|TrBE|trailer\d*|trailer[A-Z]{2})(?:$|[_\-\s.|)\]])/i
const SUB_TRAILER_TR_RE = /(?:^|[_\-\s.|([])tr(?:$|[_\-\s.|)\]])/i
const SUB_TEASER_RE = /(?:^|[_\-\s.|([])teaser\d*(?:$|[_\-\s.|)\]])/i
const SUB_CLIP_RE = /(?:^|[_\-\s.|([])(?:clip|snippet|preroll|making\s+of)(?:$|[_\-\s.|)\]])/i

const SUB_CUT_TOKEN_CI_RE = new RegExp(
  '^(?:'
  + 'mov|ftr\\d*|fe|tra|tlr|trl|trbe|clip|shr|feature|trailer\\d*|teaser\\d*|program|mezz|raw|master|vod'
  + '|cinetree|surround|mxf|xdcam.*|prores.*|proress|prhq|h264|mpeg4|422hq|bc|ov\\d*|uhd|4k'
  + '|1080[pi](?:@\\d+|\\d*)|2160p|720p|\\d{3,4}x\\d{3,4}|hd\\d*p?|sd\\d*|pal|16x9|4x3|169|43|185|239'
  + '|ltrt|lrclfelsrs|r128|srgb|rec709|bluray|clean|texted|textless|stereo|dualmono'
  + '|nosubs|nldsubs|nlsubs|engsubs|nlot|hardsubbed|subbed|subtitles?|subs?\\d*|full|open|closedcaptions'
  + '|ondertitels.*|ondertiteling|nltit|entit'
  + '|nlfull|nlfn|frfull|enfull|nlftr|(?:nld|eng|fra|fre|deu|ger)partial|regularcommon|nlregularcommon|frregularcommon'
  + '|nederlandse|dutch|english|french|german|spanish|italian|portuguese|arabic|turkish|korean|chinese|japanese|russian|slovenian|norwegian|persian'
  + '|2051|\\dch|\\d{2,4}(?:\\.\\d+)?fps|\\d{2}p|v\\d+|r\\d+|f-\\d+'
  + '|(?:en|nl|fr|de|it|es|pt|da|sv|pl|ro|ar|he|ja|tr|no|hi|uk|fa|th|zh|ml|yue|mne)(?:20|51|-[a-z]{2})'
  + '|169-\\d+|51-20|20-51|nl-be|en-nl|hi-nl|pe-nl|nl-nl|en-en|fr-fr|it-it|th-th|de-de'
  + '|\\d{8}|\\d+min|\\d{5,}|lnl|staytuned|retimed|def|final|edit|online|bioscoop|platform|export'
  + ')$',
  'i',
)

const SUB_LANG_3_UPPER_RE = new RegExp(
  '^(?:'
  + 'ENG|NLD|FRA|FRE|DEU|GER|ITA|SPA|POR|DAN|SWE|FIN|POL|RON|ARA|HEB|JAP|JPN|CAT|VLS|UKR|AFR|HIN|INT|NED|TUR|NOR|DUT'
  + '|GEO|KAT|KOR|CHI|ZHO|RUS|PER|FAS|SLO|SLV|GRE|ELL|CZE|CES|HUN|ICE|BUL|HRV|SRB|BIL'
  + ')$',
)

const SUB_LANG_2_UPPER_RE = /^(?:NL|EN|FR|DE|ES|IT|PT|XX|DA|SV|NO|PL|RO|AR|HE|JA|RU|ZH|TH|FA|ML|TR)$/
const SUB_LANG_2_LOWER_RE = /^(?:nl|en|fr|de|es|it|pt|xx|da|sv|no|pl|ro|ar|he|ja|ru|zh|th|fa|ml|tr|nld|eng|dut|ned|fre|fra)$/
const BARE_NUM_CUT_RE = /^(?:20|23|24|25|29|30|51)$/

const LEADING_ARTICLES = new Set([
  'the', 'a', 'an',
  'le', 'la', 'les', 'l', 'un', 'une',
  'de', 'het', 'een',
  'der', 'die', 'das',
  'il', 'el',
])

function stripAssetExtensions(filename: string): string {
  let name = filename.replace(/\\/g, '/').split('/').pop() ?? filename
  if (name.includes('%')) {
    try {
      name = decodeURIComponent(name)
    }
    catch {
      // Leave as-is if malformed percent-encoding
    }
  }
  while (ALL_ASSET_EXT_RE.test(name)) {
    name = name.replace(ALL_ASSET_EXT_RE, '').trim()
  }
  return name
}

function detectAssetRole(stem: string): AssetRole {
  if (/^(?:04|06)_[A-Z]{2}_/.test(stem)) return 'trailer'
  if (/^(?:01|03)_[A-Z]{2}_/.test(stem)) return 'feature'
  if (SUB_TRAILER_RE.test(stem)) return 'trailer'
  if (!EXPLICIT_FEATURE_RE.test(stem) && SUB_TRAILER_TR_RE.test(stem)) return 'trailer'
  if (SUB_TEASER_RE.test(stem)) return 'teaser'
  if (SUB_CLIP_RE.test(stem)) return 'clip'
  return 'feature'
}

function extractDistributorAndCatalogId(stem: string): { distributor: string | null, catalogId: string | null } {
  const distNumMatch = stem.match(/^(SEA|SEP|HOM|PAR|ITA|DFW|WLD|SPL|BRO|PER|BEL)_(\d{4,6})_/i)
  if (distNumMatch) {
    const dist = distNumMatch[1].toLowerCase()
    const num = parseInt(distNumMatch[2], 10)
    return { distributor: dist, catalogId: `${dist}:${num}` }
  }

  const distOnlyMatch = stem.match(/^(?:VERSIE\d+|RADAR)?(Cineart|Lumiere|SEA|SEP|HOM|PAR|ITA|DFW|WLD|SPL|BRO|PER|BEL)_/i)
  if (distOnlyMatch) {
    return { distributor: distOnlyMatch[1].toLowerCase(), catalogId: null }
  }

  if (/^(?:\d+_)?OI-\d+-/i.test(stem)) {
    return { distributor: 'oi', catalogId: null }
  }

  const standaloneIdMatch = stem.match(/^(\d{5})[_-]/)
  if (standaloneIdMatch) {
    return { distributor: null, catalogId: `id:${parseInt(standaloneIdMatch[1], 10)}` }
  }

  return { distributor: null, catalogId: null }
}

function extractFps(stem: string): string | null {
  if (/(?:^|[_\-\s.])(?:23[.\-_]?976|23[.\-_]?98|23p|hd23)(?:fps)?(?:$|[_\-\s.])/i.test(stem)) {
    return '23.98'
  }
  if (/(?:^|[_\-\s.])(?:24fps|24p|hd24|24)(?:$|[_\-\s.])/i.test(stem)) {
    return '24'
  }
  if (/(?:^|[_\-\s.])(?:25fps|25p|hd25|50i|25)(?:$|[_\-\s.])/i.test(stem)) {
    return '25'
  }
  return null
}

function isSubtitleCutToken(tokens: string[], index: number): boolean {
  const token = tokens[index]
  const firstPart = token.split('-')[0]

  if (
    SUB_CUT_TOKEN_CI_RE.test(token)
    || SUB_LANG_3_UPPER_RE.test(token)
    || SUB_LANG_2_UPPER_RE.test(token)
    || token === 'Tr'
    || token === 'TR'
  ) {
    return true
  }

  if (
    token !== firstPart
    && (SUB_CUT_TOKEN_CI_RE.test(firstPart)
      || SUB_LANG_3_UPPER_RE.test(firstPart)
      || SUB_LANG_2_UPPER_RE.test(firstPart))
  ) {
    return true
  }

  if (/^(?:trailer|feature|teaser|film|subtitles?|subs?|ftr|tlr|trl|tra)(?:-|$)/i.test(token)) {
    return true
  }

  if (BARE_NUM_CUT_RE.test(token) || SUB_LANG_2_LOWER_RE.test(token)) {
    if (index === tokens.length - 1) return true
    const next = tokens[index + 1]
    if (
      SUB_CUT_TOKEN_CI_RE.test(next)
      || SUB_LANG_3_UPPER_RE.test(next)
      || SUB_LANG_2_UPPER_RE.test(next)
      || SUB_LANG_2_LOWER_RE.test(next)
      || BARE_NUM_CUT_RE.test(next)
      || next === 'Tr'
      || next === 'TR'
    ) {
      return true
    }
  }

  return false
}

function normalizePhraseToKeys(phrase: string): { compact: string, compactNoArticle: string } {
  const norm = phrase
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
  const words = norm.match(/[a-z0-9]+/g) ?? []
  const compact = words.join('')
  const firstWord = words[0]
  const noArticleWords = words.length >= 2 && firstWord && LEADING_ARTICLES.has(firstWord) ? words.slice(1) : words
  const compactNoArticle = noArticleWords.join('')
  return { compact, compactNoArticle }
}

function parseAssetFilename(filename: string): ParsedAssetName {
  const normalizedPath = filename.replace(/\\/g, '/')
  const dir = dirname(normalizedPath)
  const stem = stripAssetExtensions(normalizedPath)
  const role = detectAssetRole(stem)
  const { distributor, catalogId } = extractDistributorAndCatalogId(stem)
  const fps = extractFps(stem)

  let name = stem.replace(/\s*\(\d+\)\s*$/, '')
  name = name.replace(/\.(?:nl|en|fr|de|es|it|pt|eng|nld|ned|dut|fre|fra)$/i, '')

  if (/^[a-z]{2}-[A-Z]{2}_\d+_/.test(name)) {
    name = name.replace(/039/g, '\'')
  }

  name = name
    .replace(/\s*\[[^\]]*\]\s*/g, ' ')
    .replace(/\s*\([^)]*(?:subs?|caps?|1080p|2160p|720p|prores|h264|no\s*subs?|start\s*at|bluray|source)[^)]*\)\s*/gi, ' ')
    .trim()

  if (name.includes('|') || name.includes('｜')) {
    name = name.split(/\s*[|｜]\s*/)[0].trim()
  }
  name = name.replace(
    /\s+-\s+(?:vanaf\b|offici[eë]le\b|official\b|trailer\b|teaser\b|nl\s*subs?\b|eng?\s*subs?\b|pro\s*res\b|final\s*edit\b|stereo\b|lange\s*trailer\b|no\s*subs?\b|prores\w*|[A-Z]{2}\d{4,}\b).*$/i,
    '',
  )
  name = name.replace(/-(?:Dutch|English|French|German|Spanish|Italian|Nederlands)\s*$/i, '')

  const isCatalogInverted = CATALOG_INVERTED_RE.test(name)
  name = name.replace(SUB_DISTRIBUTOR_PREFIX_RE, '')
  name = name.replace(/^\d{4,5}\s+/, '')

  name = name.split(/--(?:Program|Mezz|MEZZ|Raw)|-(?:MEZZ|Mezz|MOV-ProRes|Full-(?:DUT|ENG|NLD|FRE))\b/)[0]
  name = name.replace(
    /[.\s]\(?(?:19|20)\d{2}\)?(?=[.\s]+(?:1080|720|2160|BluRay|WEB|ORIGINAL|FRENCH|SPANISH|ENGLISH|DUTCH|GERMAN|TRAILER|DVDRip|BDRip)).*$/i,
    '',
  )
  name = name.replace(
    /-(?:trailer|feature|teaser|ftr|tlr|trl|tra|fe|tr|cem|blurred-version|nl|en|nld|eng)(?=[_\-\s.]|$).*$/i,
    '',
  )

  const commaArticleMatch = name.trim().match(/^(.+),\s*(The|A|An|Le|La|Les|De|Het|Een|Der|Die|Das|Il|El)$/i)
  if (commaArticleMatch) {
    name = `${commaArticleMatch[2]} ${commaArticleMatch[1]}`
  }

  let tokens: string[]
  if (!name.includes('_') && !name.includes(' ') && (name.match(/\./g)?.length ?? 0) >= 2) {
    tokens = name.split('.').filter(Boolean)
  }
  else if (name.includes('_') || name.includes(' ')) {
    tokens = name.split(/[_\s]+/).filter(t => Boolean(t) && t !== '-' && t !== '–' && t !== '—')
  }
  else if (name.includes('-')) {
    tokens = name.split('-').filter(Boolean)
  }
  else {
    tokens = name ? [name] : []
  }

  const kept: string[] = []
  for (let i = 0; i < tokens.length; i++) {
    if (i > 0 && isSubtitleCutToken(tokens, i)) {
      break
    }
    kept.push(tokens[i])
  }

  let title = kept.join(' ').replace(/\s*[-–—]\s*$/, '').trim()
  if (isCatalogInverted && title.includes('-')) {
    title = title.replace(/-/g, ' ')
  }

  title = title
    .replace(/(?<=[a-z])subs\d*$/i, '')
    .replace(/(?<=[a-z])(?:NL|EN|FR|DE)$/, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/([a-zA-Z])(\d{2,}s?)\b/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim()

  const phrases = /\bAKA\b/i.test(title)
    ? title.split(/\s+\bAKA\b\s+/i)
    : [title]

  const compacts: string[] = []
  const compactsNoArticle: string[] = []
  for (const rawPhrase of phrases) {
    const restored = isCatalogInverted ? restoreLeadingArticle(rawPhrase) : rawPhrase
    const { compact, compactNoArticle } = normalizePhraseToKeys(restored)
    if (compact) compacts.push(compact)
    if (compactNoArticle) compactsNoArticle.push(compactNoArticle)
  }

  return {
    dir,
    stemLower: stem.toLowerCase(),
    role,
    distributor,
    catalogId,
    fps,
    compacts,
    compactsNoArticle,
  }
}

function boundedLevenshtein(a: string, b: string, maxDist: number): number {
  if (Math.abs(a.length - b.length) > maxDist) return maxDist + 1
  if (a === b) return 0

  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const curr = [i]
    let rowMin = i
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      const val = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost)
      curr.push(val)
      if (val < rowMin) rowMin = val
    }
    if (rowMin > maxDist) return maxDist + 1
    prev = curr
  }
  return prev[b.length]
}

function scoreSubtitleMatch(video: ParsedAssetName, sub: ParsedAssetName): number {
  if (video.role !== sub.role) return 0

  let baseScore = 0

  // 1. Exact stem or stem-prefix match (e.g. "Movie.mov" <-> "Movie.mov.srt" or "Movie_Subtitle NL.srt")
  if (
    video.stemLower.length >= 4
    && (sub.stemLower === video.stemLower
      || (sub.stemLower.startsWith(video.stemLower)
        && /^[_\-\s.]/.test(sub.stemLower.slice(video.stemLower.length))))
  ) {
    baseScore = 100
  }

  // 2. Same distributor catalog ID (e.g. SEP_000387, BRO_00095 / BRO_000095, 43878)
  if (baseScore < 95 && video.catalogId && video.catalogId === sub.catalogId) {
    baseScore = 95
  }

  // 3. Exact normalized compact title match (including AKA aliases)
  if (baseScore < 90 && video.compacts.some(vc => sub.compacts.includes(vc))) {
    baseScore = 90
  }

  // 4. Exact article-stripped normalized title match
  if (
    baseScore < 85
    && video.compactsNoArticle.some(vc => vc.length >= 3 && sub.compactsNoArticle.includes(vc))
  ) {
    baseScore = 85
  }

  // 5. High-similarity fuzzy match for minor typos / spelling differences / stripped diacritics
  if (baseScore === 0) {
    const videoKeys = [...video.compactsNoArticle, ...video.compacts]
    const subKeys = [...sub.compactsNoArticle, ...sub.compacts]
    let bestFuzzy = 0

    for (const vk of videoKeys) {
      for (const sk of subKeys) {
        const maxLen = Math.max(vk.length, sk.length)
        if (maxLen < 7) continue
        const maxDist = maxLen >= 18 ? 3 : maxLen >= 10 ? 2 : 1
        const dist = boundedLevenshtein(vk, sk, maxDist)
        if (dist <= maxDist) {
          const similarity = 1 - dist / maxLen
          if (similarity >= 0.82) {
            const score = Math.round(70 + (similarity - 0.82) * 80)
            if (score > bestFuzzy) bestFuzzy = score
          }
        }
      }
    }

    baseScore = bestFuzzy
  }

  if (baseScore === 0) return 0

  // Tie-breaker bonuses to rank the closest ingest/format first
  let bonus = 0
  if (video.distributor && video.distributor === sub.distributor) bonus += 5
  if (video.catalogId && video.catalogId === sub.catalogId) bonus += 3
  if (video.dir !== '.' && video.dir === sub.dir) bonus += 3
  if (video.fps && video.fps === sub.fps) bonus += 2

  return baseScore + bonus
}

export interface MatchedSubtitleFilename {
  language: string | null
  file: string
}

export interface GuessedSubtitleFile {
  language: string | null
  file: FileDocument
}

const SUBTITLE_LANGUAGE_MAP: Record<string, string> = {
  nl: 'nl', nld: 'nl', ned: 'nl', dut: 'nl', dutch: 'nl', nederlands: 'nl', nederlandse: 'nl', vls: 'nl',
  en: 'en', eng: 'en', english: 'en', engels: 'en', engelse: 'en', uk: 'en',
  fr: 'fr', fra: 'fr', fre: 'fr', french: 'fr', frans: 'fr', franse: 'fr',
  de: 'de', deu: 'de', ger: 'de', german: 'de', duits: 'de', duitse: 'de',
  es: 'es', spa: 'es', spanish: 'es', spaans: 'es',
  it: 'it', ita: 'it', italian: 'it', italiaans: 'it',
  pt: 'pt', por: 'pt', portuguese: 'pt',
  da: 'da', dan: 'da', danish: 'da',
  sv: 'sv', swe: 'sv', swedish: 'sv',
  no: 'no', nor: 'no', norwegian: 'no',
  fi: 'fi', fin: 'fi', finnish: 'fi',
  pl: 'pl', pol: 'pl', polish: 'pl',
  ro: 'ro', ron: 'ro', romanian: 'ro',
  tur: 'tr', turkish: 'tr',
  ar: 'ar', ara: 'ar', arabic: 'ar',
  he: 'he', heb: 'he', hebrew: 'he',
  ja: 'ja', jap: 'ja', jpn: 'ja', japanese: 'ja',
  zh: 'zh', chi: 'zh', zho: 'zh', chinese: 'zh',
  ko: 'ko', kor: 'ko', korean: 'ko',
  ru: 'ru', rus: 'ru', russian: 'ru',
  ukr: 'uk', ukrainian: 'uk',
  fa: 'fa', per: 'fa', fas: 'fa', persian: 'fa',
  el: 'el', gre: 'el', ell: 'el', greek: 'el',
  cs: 'cs', cze: 'cs', ces: 'cs', czech: 'cs',
  hu: 'hu', hun: 'hu', hungarian: 'hu',
}

/**
 * Guess the ISO 639-1 subtitle language code from a subtitle filename, or null if unknown.
 */
export function guessSubtitleLanguage(filename: string): string | null {
  const stem = stripAssetExtensions(filename)

  // 1. Explicit locale tags (e.g. nl-NL, nl-BE, de-DE, en-US, fr-FR) and numbered-prefix tags (e.g. 03_NL_FS_24_...)
  const localeMatch = stem.match(
    /(?:^|[_\-\s.])(nl|en|fr|de|es|it|pt|da|sv|no|fi|pl|ro|ar|he|ja|zh|ko|ru|fa)-(?:NL|BE|US|GB|EN|FR|DE|ES|IT|PT|BR|AT|CH|CA)(?:$|[_\-\s.])/,
  )
  if (localeMatch) {
    return SUBTITLE_LANGUAGE_MAP[localeMatch[1].toLowerCase()] ?? null
  }

  const numberedPrefixMatch = stem.match(/^0[1-9]_([A-Z]{2})_/)
  if (numberedPrefixMatch) {
    return SUBTITLE_LANGUAGE_MAP[numberedPrefixMatch[1].toLowerCase()] ?? null
  }

  // 2. Compound subtitle markers (e.g. nlFULL, nlFN, nlRegular, nlRegularCommon, NLDpartial, FullNL, Lnl, Subtitle NL, OndertitelsNL)
  const compoundPrefixMatch = stem.match(
    /(?:^|[_\-\s.])(nl|en|fr|de|es|it|pt|nld|eng|fra|fre|deu|ger)(?:FULL|FN|Regular(?:Common)?|partial|subs?|FTR)(?:$|[_\-\s.])/i,
  )
  if (compoundPrefixMatch) {
    return SUBTITLE_LANGUAGE_MAP[compoundPrefixMatch[1].toLowerCase()] ?? null
  }

  const compoundSuffixMatch = stem.match(
    /(?:^|[_\-\s.])(?:Full|Ondertitels|Subtitle|Subtitles|subs)[_\-\s]*(nl|en|fr|de|es|it|pt|nld|eng|ned|dut|fra|fre|deu|ger|dutch|english|french|german|spanish|italian|nederlandse?)(?:$|[_\-\s.])/i,
  )
  if (compoundSuffixMatch) {
    return SUBTITLE_LANGUAGE_MAP[compoundSuffixMatch[1].toLowerCase()] ?? null
  }

  const lLangMatch = stem.match(/(?:^|[_\-\s.])L(nl|en|fr|de)(?:$|[_\-\s.])/)
  if (lLangMatch) {
    return SUBTITLE_LANGUAGE_MAP[lLangMatch[1].toLowerCase()] ?? null
  }

  // 3. Full language names as standalone tokens (e.g. Dutch, English, Nederlandse)
  const fullNameMatch = stem.match(
    /(?:^|[_\-\s.])(dutch|english|french|german|spanish|italian|portuguese|turkish|arabic|japanese|chinese|korean|russian|polish|swedish|danish|norwegian|finnish|nederlandse?|engelse?|franse?|duitse?)(?:$|[_\-\s.])/i,
  )
  if (fullNameMatch) {
    return SUBTITLE_LANGUAGE_MAP[fullNameMatch[1].toLowerCase()] ?? null
  }

  // 4. Audio-subtitle pair (e.g. ES-NL, EN-NL, KA-NL, OV-NL -> second code is subtitle language)
  const pairMatch = stem.match(
    /(?:^|[_\-\s.])(?:EN|NL|FR|DE|ES|IT|PT|AR|KA|JA|ZH|TR|RU|NO|DA|SV|PL|RO|HI|PE|OV)-(NL|EN|FR|DE|ES|IT|PT|NLD|ENG)(?:$|[_\-\s.])/i,
  )
  if (pairMatch) {
    return SUBTITLE_LANGUAGE_MAP[pairMatch[1].toLowerCase()] ?? null
  }

  // 5. Trailing dot-language suffix before extension (e.g. Movie.nl.vtt, Movie.nl(1).vtt, Movie.ENG.srt)
  const dotSuffixMatch = stem.match(
    /\.(nl|en|fr|de|es|it|pt|nld|eng|ned|dut|fra|fre|deu|ger)(?:\s*\(\d+\))?$/i,
  )
  if (dotSuffixMatch) {
    return SUBTITLE_LANGUAGE_MAP[dotSuffixMatch[1].toLowerCase()] ?? null
  }

  // Strip distributor prefix before scanning generic 2/3-letter codes so prefixes like ITA_/PER_ aren't misread
  const withoutDist = stem.replace(SUB_DISTRIBUTOR_PREFIX_RE, '')

  // 6. 3-letter ISO codes (prefer last match; checks both uppercase and common lowercase subtitle tags)
  const upper3Matches = [
    ...withoutDist.matchAll(/(?:^|[_\-\s.])(NLD|NED|DUT|ENG|FRA|FRE|DEU|GER|ITA|SPA|POR|DAN|SWE|NOR|POL|RON|TUR|ARA|HEB|JAP|JPN|CHI|ZHO|KOR|RUS|UKR|PER|FAS|VLS)(?=$|[_\-\s.])/g),
  ]
  if (upper3Matches.length > 0) {
    return SUBTITLE_LANGUAGE_MAP[upper3Matches[upper3Matches.length - 1][1].toLowerCase()] ?? null
  }

  const lower3Matches = [
    ...withoutDist.matchAll(/(?:^|[_\-\s.])(nld|ned|dut|eng|fra|fre|deu|ger)(?=$|[_\-\s.])/gi),
  ]
  if (lower3Matches.length > 0) {
    return SUBTITLE_LANGUAGE_MAP[lower3Matches[lower3Matches.length - 1][1].toLowerCase()] ?? null
  }

  // 7. 2-letter uppercase codes (prefer last match; excludes TR which denotes trailer)
  const upper2Matches = [
    ...withoutDist.matchAll(/(?:^|[_\-\s.])(NL|EN|FR|DE|ES|IT|PT|DA|SV|NO|PL|RO|AR|HE|JA|ZH|KO|RU|UK|FA)(?=$|[_\-\s.])/g),
  ]
  if (upper2Matches.length > 0) {
    return SUBTITLE_LANGUAGE_MAP[upper2Matches[upper2Matches.length - 1][1].toLowerCase()] ?? null
  }

  // 8. Lowercase 2-letter codes at the end or adjacent to technical tokens
  const lowerBeforeTech = withoutDist.match(
    /(?:^|[_\-\s.])(nl|en|fr|de|es|it|pt)(?:$|[_\-\s.](?:23|24|25|23\.976|23\.98|fps|subs?|v\d|tr|ftr|tlr|staytuned|retimed))/i,
  )
  if (lowerBeforeTech) {
    return SUBTITLE_LANGUAGE_MAP[lowerBeforeTech[1].toLowerCase()] ?? null
  }

  const lowerAfterTech = withoutDist.match(
    /(?:24|25|23\.976|23\.98|fps|ftr|tlr|trl|feature|trailer|fe|tr|full)[_\-\s.](nl|en|fr|de|es|it|pt)(?:$|[_\-\s.])/i,
  )
  if (lowerAfterTech) {
    return SUBTITLE_LANGUAGE_MAP[lowerAfterTech[1].toLowerCase()] ?? null
  }

  return null
}

const SUBTITLE_EXTENSION_PREFERENCE = ['.vtt', '.srt', '.pac', '.stl']

function getSubtitleExtensionRank(filename: string): number {
  const rank = SUBTITLE_EXTENSION_PREFERENCE.indexOf(extname(filename).toLowerCase())
  return rank === -1 ? SUBTITLE_EXTENSION_PREFERENCE.length : rank
}

/**
 * Match candidate subtitle filenames that likely belong to the given video filename,
 * sorted from highest to lowest confidence (preferring vtt, srt, pac, stl on ties),
 * along with their guessed language.
 */
export function matchSubtitleFilenames(
  videoFilename: string,
  subtitleFilenames: string[],
): MatchedSubtitleFilename[] {
  const parsedVideo = parseAssetFilename(videoFilename)
  if (!parsedVideo.compacts.length && !parsedVideo.catalogId) return []

  const scored: { file: string, score: number }[] = []
  for (const file of subtitleFilenames) {
    const score = scoreSubtitleMatch(parsedVideo, parseAssetFilename(file))
    if (score > 0) {
      scored.push({ file, score })
    }
  }

  scored.sort((a, b) =>
    b.score - a.score
    || getSubtitleExtensionRank(a.file) - getSubtitleExtensionRank(b.file)
    || a.file.localeCompare(b.file),
  )
  return scored.map(({ file }) => ({
    language: guessSubtitleLanguage(file),
    file,
  }))
}

/**
 * Guess the subtitle files in the File collection that are linked to a video file,
 * sorted from highest to lowest confidence (preferring vtt, srt, pac, stl on ties),
 * along with their guessed language.
 */
export async function guessSubtitleFiles(
  videoFile: string | Pick<IFile, 'name'>,
): Promise<GuessedSubtitleFile[]> {
  const videoFilename = typeof videoFile === 'string' ? videoFile : videoFile.name
  const parsedVideo = parseAssetFilename(videoFilename)
  if (!parsedVideo.compacts.length && !parsedVideo.catalogId) return []

  const subtitleFiles = await File.find({ type: 'subtitle' })
  const scored: { file: FileDocument, score: number }[] = []

  for (const file of subtitleFiles) {
    const score = scoreSubtitleMatch(parsedVideo, parseAssetFilename(file.name))
    if (score > 0) {
      scored.push({ file, score })
    }
  }

  scored.sort((a, b) =>
    b.score - a.score
    || getSubtitleExtensionRank(a.file.name) - getSubtitleExtensionRank(b.file.name)
    || a.file.name.localeCompare(b.file.name),
  )
  return scored.map(({ file }) => ({
    language: guessSubtitleLanguage(file.name),
    file,
  }))
}
