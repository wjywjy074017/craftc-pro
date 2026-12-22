import { spawn } from 'node:child_process'
import path from 'node:path'
import { app, net, shell } from 'electron'
import type { UpdateState } from '../../shared/types'
import { UpdateClient } from './UpdateClient'

const RELEASE_PAGE_PREFIX = 'https://github.com/wjywjy074017/craftc-pro/'

export class UpdateService {
  private readonly client: UpdateClient

  constructor(
    currentVersion: string,
    options: { emit: (state: UpdateState) => void; onQuit: () => void },
  ) {
    const appExe = app.getPath('exe')
    this.client = new UpdateClient({
      currentVersion,
      updatesDir: path.join(app.getPath('userData'), 'updates'),
      fetchImpl: ((input: string | URL | Request, init?: RequestInit) =>
        net.fetch(String(input), init as never)) as unknown as typeof fetch,
      platform: process.platform,
      arch: process.arch,
      appExe,
      installDir: path.dirname(appExe),
      ownerPid: process.pid,
      emit: options.emit,
      onQuit: options.onQuit,
      launchScript: ({ scriptPath }) => {
        const helper = spawn(
          'powershell.exe',
          [
            '-NoProfile',
            '-ExecutionPolicy',
            'Bypass',
            '-WindowStyle',
            'Hidden',
            '-File',
            scriptPath,
          ],
          {
            detached: true,
            stdio: 'ignore',
            windowsHide: true,
          },
        )
        if (!helper.pid) {
          throw new Error('无法启动更新安装脚本，请稍后重试。')
        }
        helper.unref()
      },
    })
  }

  getState(): UpdateState {
    return this.client.getState()
  }

  check(manual = false): Promise<UpdateState> {
    return this.client.check(manual)
  }

  download(): Promise<UpdateState> {
    return this.client.download()
  }

  cancelDownload(): Promise<UpdateState> {
    return this.client.cancelDownload()
  }

  install(): Promise<UpdateState> {
    return this.client.install()
  }

  dispose(): void {
    this.client.dispose()
  }

  async openReleasePage(url: string): Promise<void> {
    let safe = false
    try {
      const parsed = new URL(url)
      const prefix = new URL(RELEASE_PAGE_PREFIX)
      safe =
        parsed.protocol === 'https:' &&
        parsed.hostname === prefix.hostname &&
        parsed.pathname.startsWith(prefix.pathname)
    } catch {
      safe = false
    }
    if (!safe) throw new Error('仅支持打开 CraftC Pro 的 GitHub 发布页面。')
    await shell.openExternal(url)
  }
}
