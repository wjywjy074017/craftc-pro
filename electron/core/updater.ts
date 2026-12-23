import type { UpdateReleaseInfo } from '../../shared/types'

export const UPDATE_REPO = 'wjywjy074017/craftc-pro'
export const UPDATE_RELEASES_API = `https://api.github.com/repos/${UPDATE_REPO}/releases/latest`
export const UPDATE_RELEASES_PAGE = `https://github.com/${UPDATE_REPO}/releases`

export interface GitHubReleaseAsset {
  name?: string
  browser_download_url?: string
  size?: number
}

export interface GitHubReleasePayload {
  tag_name?: string
  name?: string
  body?: string
  html_url?: string
  published_at?: string
  draft?: boolean
  prerelease?: boolean
  assets?: GitHubReleaseAsset[]
}

interface ParsedVersion {
  core: number[]
  prerelease: string
}

function parseVersionParts(version: string): ParsedVersion {
  const normalized = version.trim().replace(/^v/iu, '')
  const [corePart = '', ...rest] = normalized.split('-')
  const core = corePart.split('.').map((part) => {
    const match = part.match(/^\d+/u)
    return match ? Number(match[0]) : 0
  })
  while (core.length < 3) core.push(0)
  return { core, prerelease: rest.join('-') }
}

export function normalizeVersion(version: string): string {
  return version.trim().replace(/^v/iu, '')
}

export function compareVersions(left: string, right: string): number {
  const a = parseVersionParts(left)
  const b = parseVersionParts(right)
  const length = Math.max(a.core.length, b.core.length)
  for (let index = 0; index < length; index += 1) {
    const diff = (a.core[index] ?? 0) - (b.core[index] ?? 0)
    if (diff !== 0) return diff > 0 ? 1 : -1
  }
  if (a.prerelease === b.prerelease) return 0
  if (!a.prerelease) return 1
  if (!b.prerelease) return -1
  return a.prerelease.localeCompare(b.prerelease)
}

export function isNewerVersion(current: string, latest: string): boolean {
  return compareVersions(latest, current) > 0
}

export function parseReleasePayload(
  payload: GitHubReleasePayload,
  architecture = 'x64',
): UpdateReleaseInfo | null {
  if (payload.draft || payload.prerelease) return null
  const tagName = (payload.tag_name ?? '').trim()
  const version = normalizeVersion(tagName || payload.name || '')
  if (!version || !/^\d+(?:\.\d+)+/u.test(version)) return null
  const arch = architecture === 'arm64' ? 'arm64' : 'x64'
  const assets = Array.isArray(payload.assets) ? payload.assets : []
  const installer =
    assets.find((asset) =>
      (asset.name ?? '').toLowerCase().endsWith(`setup-${arch}.exe`),
    ) ??
    assets.find((asset) =>
      (asset.name ?? '').toLowerCase().endsWith('setup-x64.exe'),
    )
  if (!installer?.name || !installer.browser_download_url) return null
  const checksums = assets.find((asset) => {
    const name = (asset.name ?? '').toLowerCase()
    return (
      (name === 'sha256sums.txt' || name.endsWith('.sha256')) &&
      Boolean(asset.browser_download_url)
    )
  })
  return {
    version,
    tagName: tagName || `v${version}`,
    name: (payload.name ?? `CraftC Pro ${version}`).trim(),
    notes: payload.body ?? '',
    publishedAt: payload.published_at ?? '',
    htmlUrl: payload.html_url || UPDATE_RELEASES_PAGE,
    installerName: installer.name,
    installerSize: Number(installer.size ?? 0),
    downloadUrl: installer.browser_download_url,
    checksumsUrl: checksums?.browser_download_url ?? '',
  }
}

export function parseChecksum(content: string, fileName: string): string | null {
  const target = fileName.trim().toLowerCase()
  for (const line of content.split(/\r?\n/u)) {
    const match = line.trim().match(/^([a-fA-F0-9]{64})\s+\*?(.+)$/u)
    if (!match) continue
    const listed = match[2]?.trim().split(/[\\/]/u).pop()?.toLowerCase()
    if (listed === target) return match[1]!.toLowerCase()
  }
  return null
}
