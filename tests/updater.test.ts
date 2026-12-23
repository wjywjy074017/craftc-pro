import { createHash } from 'node:crypto'
import {
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
} from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { UpdateClient, type LaunchScriptOptions } from '../electron/core/UpdateClient'
import {
  compareVersions,
  isNewerVersion,
  parseChecksum,
  parseReleasePayload,
  type GitHubReleasePayload,
} from '../electron/core/updater'

const tempDirs: string[] = []

function makeTempDir(): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'craftc-updater-'))
  tempDirs.push(dir)
  return dir
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()
    if (dir) rmSync(dir, { recursive: true, force: true })
  }
})

function releasePayload(): GitHubReleasePayload {
  return {
    tag_name: 'v0.5.5',
    name: 'CraftC Pro 0.5.5',
    body: '## 新增\n- 检查更新弹窗',
    html_url: 'https://github.com/wjywjy074017/craftc-pro/releases/tag/v0.5.5',
    published_at: '2026-12-23T08:00:00Z',
    draft: false,
    prerelease: false,
    assets: [
      {
        name: 'CraftC-Pro-0.5.5-Setup-x64.exe',
        browser_download_url: 'https://downloads.example/installer.exe',
        size: 14,
      },
      {
        name: 'SHA256SUMS.txt',
        browser_download_url: 'https://downloads.example/SHA256SUMS.txt',
        size: 120,
      },
    ],
  }
}

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

describe('updater version helpers', () => {
  it('比较版本并识别更新', () => {
    expect(compareVersions('0.5.5', '0.5.4')).toBe(1)
    expect(compareVersions('0.5.4', '0.5.5')).toBe(-1)
    expect(compareVersions('v0.5.5', '0.5.5')).toBe(0)
    expect(compareVersions('0.5.10', '0.5.9')).toBe(1)
    expect(compareVersions('0.6.0', '0.6.0-beta')).toBe(1)
    expect(isNewerVersion('0.5.4', '0.5.5')).toBe(true)
    expect(isNewerVersion('0.5.5', '0.5.5')).toBe(false)
  })

  it('解析正式发布、资产与校验信息', () => {
    const release = parseReleasePayload(releasePayload(), 'x64')
    expect(release).toMatchObject({
      version: '0.5.5',
      tagName: 'v0.5.5',
      installerName: 'CraftC-Pro-0.5.5-Setup-x64.exe',
      installerSize: 14,
      checksumsUrl: 'https://downloads.example/SHA256SUMS.txt',
    })
    expect(release?.notes).toContain('检查更新弹窗')
    expect(
      parseChecksum(
        'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa  CraftC-Pro-0.5.5-Setup-x64.exe\r\n',
        'CraftC-Pro-0.5.5-Setup-x64.exe',
      ),
    ).toHaveLength(64)
  })

  it('拒绝草稿、预发布和缺少安装包的发布', () => {
    expect(parseReleasePayload({ ...releasePayload(), draft: true })).toBeNull()
    expect(parseReleasePayload({ ...releasePayload(), prerelease: true })).toBeNull()
    expect(parseReleasePayload({ ...releasePayload(), assets: [] })).toBeNull()
  })
})

describe('UpdateClient', () => {
  it('检测到新版本，下载校验并生成安装脚本', async () => {
    const dir = makeTempDir()
    const installerBytes = new TextEncoder().encode('fake-installer')
    const digest = createHash('sha256').update(installerBytes).digest('hex')
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('/releases/latest')) return jsonResponse(releasePayload())
      if (url.endsWith('SHA256SUMS.txt')) {
        return new Response(`${digest}  CraftC-Pro-0.5.5-Setup-x64.exe\n`)
      }
      return new Response(installerBytes, {
        status: 200,
        headers: { 'content-length': String(installerBytes.length) },
      })
    }) as unknown as typeof fetch
    let launched: LaunchScriptOptions | null = null
    const onQuit = vi.fn()
    const client = new UpdateClient({
      currentVersion: '0.5.4',
      updatesDir: dir,
      fetchImpl,
      arch: 'x64',
      appExe: 'D:\\Apps\\CraftC Pro\\CraftC Pro.exe',
      installDir: 'D:\\Apps\\CraftC Pro',
      ownerPid: 4321,
      launchScript: (options) => {
        launched = options
      },
      onQuit,
    })

    const checked = await client.check(true)
    expect(checked.status).toBe('available')
    expect(checked.release?.version).toBe('0.5.5')

    const downloaded = await client.download()
    expect(downloaded.status).toBe('downloaded')
    expect(downloaded.progress).toBe(1)
    expect(downloaded.downloadedBytes).toBe(installerBytes.length)
    expect(
      readFileSync(path.join(dir, 'CraftC-Pro-0.5.5-Setup-x64.exe')),
    ).toEqual(Buffer.from(installerBytes))

    const installing = await client.install()
    expect(installing.status).toBe('installing')
    expect(launched).not.toBeNull()
    const scriptBytes = readFileSync(launched!.scriptPath)
    expect([...scriptBytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf])
    const script = scriptBytes.toString('utf8')
    expect(script).toContain('Start-Process -FilePath $installer')
    expect(script).toContain("'/D='")
    expect(script).toContain('Wait-Process -Id 4321 -Timeout 45')
    await new Promise((resolve) => setTimeout(resolve, 750))
    expect(onQuit).toHaveBeenCalledTimes(1)
  })

  it('下载后再次检查直接复用已校验安装包', async () => {
    const dir = makeTempDir()
    const installerBytes = new TextEncoder().encode('cached-installer')
    const digest = createHash('sha256').update(installerBytes).digest('hex')
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('/releases/latest')) return jsonResponse(releasePayload())
      if (url.endsWith('SHA256SUMS.txt')) {
        return new Response(`${digest}  CraftC-Pro-0.5.5-Setup-x64.exe\n`)
      }
      return new Response(installerBytes)
    }) as unknown as typeof fetch
    const client = new UpdateClient({
      currentVersion: '0.5.4',
      updatesDir: dir,
      fetchImpl,
      arch: 'x64',
    })
    await client.check()
    expect((await client.download()).status).toBe('downloaded')
    const rechecked = await client.check()
    expect(rechecked.status).toBe('downloaded')
    expect(rechecked.progress).toBe(1)
    expect(
      fetchImpl.mock.calls.filter(([input]) =>
        String(input).endsWith('installer.exe'),
      ),
    ).toHaveLength(1)
  })

  it('校验失败时不保留安装包', async () => {
    const dir = makeTempDir()
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('/releases/latest')) return jsonResponse(releasePayload())
      if (url.endsWith('SHA256SUMS.txt')) {
        return new Response(
          `${'0'.repeat(64)}  CraftC-Pro-0.5.5-Setup-x64.exe\n`,
        )
      }
      return new Response(new TextEncoder().encode('corrupted-file'))
    }) as unknown as typeof fetch
    const client = new UpdateClient({
      currentVersion: '0.5.4',
      updatesDir: dir,
      fetchImpl,
      arch: 'x64',
    })
    await client.check()
    const result = await client.download()
    expect(result.status).toBe('error')
    expect(result.error).toContain('SHA-256 校验失败')
    expect(readdirSync(dir)).toEqual([])
  })

  it('已是最新版本时不提示更新，并将网络错误转为中文文案', async () => {
    const dir = makeTempDir()
    const fetchImpl = vi.fn(async () =>
      jsonResponse(releasePayload()),
    ) as unknown as typeof fetch
    const client = new UpdateClient({
      currentVersion: '0.5.5',
      updatesDir: dir,
      fetchImpl,
      arch: 'x64',
    })
    const latest = await client.check()
    expect(latest.status).toBe('up-to-date')
    expect(latest.release).toBeNull()

    const offline = new UpdateClient({
      currentVersion: '0.5.4',
      updatesDir: dir,
      fetchImpl: (async () => {
        throw new TypeError('Failed to fetch')
      }) as unknown as typeof fetch,
      arch: 'x64',
    })
    const failed = await offline.check()
    expect(failed.status).toBe('error')
    expect(failed.error).toContain('无法连接 GitHub')
  })
})
