import { createHash } from 'node:crypto'
import {
  createReadStream,
  createWriteStream,
  existsSync,
  readFileSync,
  writeFileSync,
} from 'node:fs'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import type { UpdateReleaseInfo, UpdateState } from '../../shared/types'
import {
  UPDATE_RELEASES_API,
  isNewerVersion,
  parseChecksum,
  parseReleasePayload,
  type GitHubReleasePayload,
} from './updater'

export interface LaunchScriptOptions {
  scriptPath: string
  installerPath: string
  installDir: string
  appExe: string
  version: string
}

export interface UpdateClientOptions {
  currentVersion: string
  updatesDir: string
  fetchImpl: typeof fetch
  platform?: NodeJS.Platform
  arch?: string
  appExe?: string
  installDir?: string
  ownerPid?: number
  emit?: (state: UpdateState) => void
  onQuit?: () => void
  launchScript?: (options: LaunchScriptOptions) => void
  requestTimeoutMs?: number
  now?: () => Date
}

export class UpdateClient {
  private state: UpdateState
  private checkingTask: Promise<UpdateState> | null = null
  private downloadAbort: AbortController | null = null
  private downloadTask: Promise<UpdateState> | null = null
  private readonly arch: string
  private readonly appExe: string
  private readonly installDir: string
  private readonly ownerPid: number
  private readonly requestTimeoutMs: number
  private readonly now: () => Date

  constructor(private readonly options: UpdateClientOptions) {
    this.arch = options.arch ?? process.arch
    this.appExe = options.appExe ?? ''
    this.installDir =
      options.installDir ?? (this.appExe ? path.dirname(this.appExe) : '')
    this.ownerPid = options.ownerPid ?? process.pid
    this.requestTimeoutMs = options.requestTimeoutMs ?? 20000
    this.now = options.now ?? (() => new Date())
    this.state = {
      status: 'idle',
      currentVersion: options.currentVersion,
      release: null,
      progress: 0,
      downloadedBytes: 0,
      totalBytes: 0,
      error: '',
      checkedAt: '',
    }
  }

  getState(): UpdateState {
    return {
      ...this.state,
      release: this.state.release ? { ...this.state.release } : null,
    }
  }

  async check(manual = false): Promise<UpdateState> {
    if (this.downloadTask) return this.getState()
    if (this.checkingTask) return this.checkingTask
    this.checkingTask = this.performCheck(manual).finally(() => {
      this.checkingTask = null
    })
    return this.checkingTask
  }

  private async performCheck(manual: boolean): Promise<UpdateState> {
    this.setState({ status: 'checking', error: '' })
    try {
      const timeoutMs = manual
        ? this.requestTimeoutMs
        : Math.min(this.requestTimeoutMs, 12000)
      const response = await this.fetchWithTimeout(
        UPDATE_RELEASES_API,
        {
          headers: {
            'User-Agent': this.userAgent(),
            Accept: 'application/vnd.github+json',
            'X-GitHub-Api-Version': '2022-11-28',
            'Cache-Control': 'no-cache',
          },
        },
        timeoutMs,
      )
      if (!response.ok) {
        if (response.status === 404) {
          throw new Error('GitHub 上还没有正式发布记录。')
        }
        if (response.status === 403 || response.status === 429) {
          throw new Error('GitHub API 请求过于频繁，请稍后再试。')
        }
        throw new Error(`检查更新失败（HTTP ${response.status}）。`)
      }
      const payload = (await response.json()) as GitHubReleasePayload
      const release = parseReleasePayload(payload, this.arch)
      if (!release) {
        throw new Error('无法解析 GitHub 发布信息，请稍后重试。')
      }
      const checkedAt = this.now().toISOString()
      if (!isNewerVersion(this.options.currentVersion, release.version)) {
        this.setState({
          status: 'up-to-date',
          release: null,
          progress: 0,
          downloadedBytes: 0,
          totalBytes: 0,
          error: '',
          checkedAt,
        })
        return this.getState()
      }
      const cached = this.isCachedInstallerReady(release)
      const total = release.installerSize
      this.setState({
        status: cached ? 'downloaded' : 'available',
        release,
        progress: cached ? 1 : 0,
        downloadedBytes: cached ? total : 0,
        totalBytes: total,
        error: '',
        checkedAt,
      })
      return this.getState()
    } catch (error) {
      this.setState({
        status: 'error',
        error: this.describeError(error),
        checkedAt: this.now().toISOString(),
      })
      return this.getState()
    }
  }

  async download(): Promise<UpdateState> {
    const release = this.state.release
    if (!release) return this.getState()
    if (this.state.status === 'downloaded') return this.getState()
    if (this.downloadTask) return this.downloadTask
    if (this.state.status !== 'available' && this.state.status !== 'error') {
      return this.getState()
    }
    this.downloadTask = this.performDownload(release).finally(() => {
      this.downloadTask = null
      this.downloadAbort = null
    })
    return this.downloadTask
  }

  async cancelDownload(): Promise<UpdateState> {
    if (!this.downloadAbort || !this.downloadTask) return this.getState()
    this.downloadAbort.abort()
    await this.downloadTask.catch(() => undefined)
    return this.getState()
  }

  async install(): Promise<UpdateState> {
    const release = this.state.release
    if (!release || this.state.status !== 'downloaded') return this.getState()
    const installerPath = this.installerPath(release)
    const sidecarPath = this.checksumSidecarPath(release)
    this.setState({ status: 'installing', error: '' })
    try {
      if (!existsSync(installerPath)) {
        throw new Error('更新安装包不存在，请重新下载。')
      }
      const sidecar = await fs.readFile(sidecarPath, 'utf8').catch(() => '')
      const expected = sidecar.trim().split(/\s+/u)[0]?.toLowerCase() ?? ''
      if (!/^[a-f0-9]{64}$/u.test(expected)) {
        throw new Error('缺少安装包校验信息，请重新下载。')
      }
      const actual = await this.sha256File(installerPath)
      if (actual !== expected) {
        throw new Error('安装包校验失败，请重新下载。')
      }
      const installDir = this.installDir
      const appExe = this.appExe || path.join(installDir, 'CraftC Pro.exe')
      if (!installDir) throw new Error('无法确定应用安装目录。')
      const scriptPath = path.join(
        this.options.updatesDir,
        `install-update-${release.version}.ps1`,
      )
      const script = this.buildInstallScript(installerPath, installDir, appExe)
      writeFileSync(scriptPath, `\ufeff${script}`, 'utf8')
      if (!this.options.launchScript) {
        throw new Error('当前环境不支持自动安装更新。')
      }
      this.options.launchScript({
        scriptPath,
        installerPath,
        installDir,
        appExe,
        version: release.version,
      })
      setTimeout(() => this.options.onQuit?.(), 700)
      return this.getState()
    } catch (error) {
      this.setState({ status: 'error', error: this.describeError(error) })
      return this.getState()
    }
  }

  dispose(): void {
    this.downloadAbort?.abort()
  }

  private async performDownload(
    release: UpdateReleaseInfo,
  ): Promise<UpdateState> {
    const controller = new AbortController()
    this.downloadAbort = controller
    let activeReader: ReadableStreamDefaultReader<Uint8Array> | null = null
    const cancelActiveReader = () => {
      void activeReader?.cancel().catch(() => undefined)
    }
    controller.signal.addEventListener('abort', cancelActiveReader, {
      once: true,
    })
    const installerPath = this.installerPath(release)
    const tempPath = `${installerPath}.part`
    const sidecarPath = this.checksumSidecarPath(release)
    this.setState({
      status: 'downloading',
      progress: 0,
      downloadedBytes: 0,
      totalBytes: release.installerSize,
      error: '',
    })
    try {
      await fs.mkdir(this.options.updatesDir, { recursive: true })
      await fs.rm(sidecarPath, { force: true }).catch(() => undefined)
      if (!release.checksumsUrl) {
        throw new Error('发布页缺少 SHA256SUMS.txt，无法校验安装包。')
      }
      const checksumResponse = await this.fetchWithTimeout(
        release.checksumsUrl,
        {
          headers: { 'User-Agent': this.userAgent() },
        },
        30000,
        controller.signal,
      )
      if (!checksumResponse.ok) {
        throw new Error(`获取校验文件失败（HTTP ${checksumResponse.status}）。`)
      }
      const expectedChecksum = parseChecksum(
        await checksumResponse.text(),
        release.installerName,
      )
      if (!expectedChecksum) {
        throw new Error('校验文件中没有当前安装包的 SHA-256。')
      }
      const response = await this.fetchWithTimeout(
        release.downloadUrl,
        { headers: { 'User-Agent': this.userAgent() } },
        30000,
        controller.signal,
      )
      if (!response.ok || !response.body) {
        throw new Error(`下载安装包失败（HTTP ${response.status}）。`)
      }
      const headerTotal = Number(response.headers.get('content-length') ?? 0)
      const totalBytes =
        release.installerSize > 0 ? release.installerSize : headerTotal
      this.setState({ totalBytes })

      const hash = createHash('sha256')
      let downloadedBytes = 0
      let lastEmit = 0
      const stream = createWriteStream(tempPath)
      stream.on('error', (error) => {
        void error
      })
      const writeChunk = (chunk: Uint8Array): Promise<void> =>
        new Promise((resolve, reject) => {
          const onError = (error: Error) => {
            cleanup()
            reject(error)
          }
          const onDrain = () => {
            cleanup()
            resolve()
          }
          const cleanup = () => {
            stream.off('error', onError)
            stream.off('drain', onDrain)
          }
          stream.once('error', onError)
          if (stream.write(chunk)) {
            cleanup()
            resolve()
          } else {
            stream.once('drain', onDrain)
          }
        })
      try {
        const reader = response.body.getReader()
        activeReader = reader
        while (true) {
          const { done, value } = await this.readChunk(reader, 60000)
          if (controller.signal.aborted) {
            await reader.cancel().catch(() => undefined)
            throw new Error('下载已取消。')
          }
          if (done) break
          if (!value || value.length === 0) continue
          hash.update(value)
          downloadedBytes += value.length
          await writeChunk(value)
          const timestamp = Date.now()
          const progress =
            totalBytes > 0 ? Math.min(1, downloadedBytes / totalBytes) : 0
          if (timestamp - lastEmit >= 120 || progress >= 1) {
            lastEmit = timestamp
            this.setState({ progress, downloadedBytes, totalBytes })
          }
        }
        await new Promise<void>((resolve, reject) => {
          const cleanup = () => {
            stream.off('error', onError)
            stream.off('close', onClose)
          }
          const onError = (error: Error) => {
            cleanup()
            reject(error)
          }
          const onClose = () => {
            cleanup()
            resolve()
          }
          stream.once('error', onError)
          stream.once('close', onClose)
          stream.end()
        })
      } catch (error) {
        if (!stream.closed) {
          await new Promise<void>((resolve) => {
            stream.once('close', () => resolve())
            stream.destroy()
          })
        }
        throw error
      }
      if (controller.signal.aborted) throw new Error('下载已取消。')
      const actualChecksum = hash.digest('hex')
      if (actualChecksum !== expectedChecksum) {
        await fs.rm(installerPath, { force: true }).catch(() => undefined)
        throw new Error('安装包 SHA-256 校验失败，请重新下载。')
      }
      await fs.rm(installerPath, { force: true }).catch(() => undefined)
      await fs.rename(tempPath, installerPath)
      await fs.writeFile(
        sidecarPath,
        `${actualChecksum}  ${release.installerName}\r\n`,
        'utf8',
      )
      const total = totalBytes || downloadedBytes
      this.setState({
        status: 'downloaded',
        progress: 1,
        downloadedBytes: total,
        totalBytes: total,
        error: '',
      })
      return this.getState()
    } catch (error) {
      await fs.rm(tempPath, { force: true }).catch(() => undefined)
      if (controller.signal.aborted) {
        this.setState({
          status: 'available',
          progress: 0,
          downloadedBytes: 0,
          error: '',
        })
        return this.getState()
      }
      this.setState({ status: 'error', error: this.describeError(error) })
      return this.getState()
    } finally {
      controller.signal.removeEventListener('abort', cancelActiveReader)
    }
  }

  private buildInstallScript(
    installerPath: string,
    installDir: string,
    appExe: string,
  ): string {
    const single = (value: string): string => value.replaceAll("'", "''")
    return [
      "$ErrorActionPreference = 'SilentlyContinue'",
      `try { Wait-Process -Id ${this.ownerPid} -Timeout 45 } catch {}`,
      `$installer = '${single(installerPath)}'`,
      `$installDir = '${single(installDir)}'`,
      `$appExe = '${single(appExe)}'`,
      "$arguments = @('/S', ('/D=' + $installDir))",
      '$needsAdmin = $installDir.StartsWith($env:ProgramFiles, [System.StringComparison]::OrdinalIgnoreCase)',
      "$pf86 = [Environment]::GetEnvironmentVariable('ProgramFiles(x86)')",
      'if ($pf86 -and $installDir.StartsWith($pf86, [System.StringComparison]::OrdinalIgnoreCase)) { $needsAdmin = $true }',
      'if ($needsAdmin) { Start-Process -FilePath $installer -ArgumentList $arguments -Verb RunAs -Wait } else { Start-Process -FilePath $installer -ArgumentList $arguments -WindowStyle Hidden -Wait }',
      'Start-Process -FilePath $appExe -WorkingDirectory $installDir',
      'Remove-Item -LiteralPath $MyInvocation.MyCommand.Path -Force',
    ].join('\r\n') + '\r\n'
  }

  private installerPath(release: UpdateReleaseInfo): string {
    return path.join(this.options.updatesDir, release.installerName)
  }

  private checksumSidecarPath(release: UpdateReleaseInfo): string {
    return `${this.installerPath(release)}.sha256`
  }

  private isCachedInstallerReady(release: UpdateReleaseInfo): boolean {
    const installerPath = this.installerPath(release)
    if (!existsSync(installerPath)) return false
    try {
      const content = readFileSync(
        this.checksumSidecarPath(release),
        'utf8',
      ).trim()
      const [checksum = '', listedName = ''] = content.split(/\s+/u)
      if (!/^[a-f0-9]{64}$/iu.test(checksum)) return false
      return (
        !listedName ||
        listedName.toLowerCase() === release.installerName.toLowerCase()
      )
    } catch {
      return false
    }
  }

  private async sha256File(filePath: string): Promise<string> {
    const hash = createHash('sha256')
    await new Promise<void>((resolve, reject) => {
      const stream = createReadStream(filePath)
      stream.on('data', (chunk) => hash.update(chunk))
      stream.once('end', () => resolve())
      stream.once('error', reject)
    })
    return hash.digest('hex')
  }

  private userAgent(): string {
    return `CraftC-Pro/${this.options.currentVersion}`
  }

  private async fetchWithTimeout(
    url: string,
    init: RequestInit,
    timeoutMs: number,
    externalSignal?: AbortSignal,
  ): Promise<Response> {
    const controller = new AbortController()
    let timedOut = false
    const signal = externalSignal
      ? AbortSignal.any([controller.signal, externalSignal])
      : controller.signal
    const timer = setTimeout(() => {
      timedOut = true
      controller.abort()
    }, Math.max(1000, timeoutMs))
    try {
      return await this.options.fetchImpl(url, {
        ...init,
        signal,
      })
    } catch (error) {
      if (timedOut) {
        throw new Error('连接 GitHub 超时，请检查网络或代理后重试。')
      }
      throw error
    } finally {
      clearTimeout(timer)
    }
  }

  private async readChunk(
    reader: ReadableStreamDefaultReader<Uint8Array>,
    timeoutMs: number,
  ): Promise<ReadableStreamReadResult<Uint8Array>> {
    let timer: ReturnType<typeof setTimeout> | undefined
    try {
      return await Promise.race([
        reader.read(),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            void reader.cancel().catch(() => undefined)
            reject(new Error('下载超时，请检查网络后重试。'))
          }, timeoutMs)
        }),
      ])
    } finally {
      if (timer) clearTimeout(timer)
    }
  }

  private describeError(error: unknown): string {
    const message = error instanceof Error ? error.message : String(error)
    if (/aborted|AbortError/iu.test(message)) return '下载已取消。'
    if (
      /Failed to fetch|net::|ERR_|ECONN|ENOTFOUND|ETIMEDOUT|EAI_AGAIN/iu.test(
        message,
      )
    ) {
      return '无法连接 GitHub，请检查网络或代理后重试。'
    }
    return message || '更新失败，请稍后重试。'
  }

  private setState(patch: Partial<UpdateState>): void {
    this.state = { ...this.state, ...patch }
    this.options.emit?.(this.getState())
  }
}
