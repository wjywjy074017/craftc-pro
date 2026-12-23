import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import type { UpdateState } from '../../shared/types'

interface UpdateDialogProps {
  state: UpdateState
  onClose: () => void
  onSkip: () => void
  onDownload: () => void
  onInstall: () => void
  onCancelDownload: () => void
  onOpenRelease: (url: string) => void
}

function formatSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function formatDate(value: string): string {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
}

export function UpdateDialog({
  state,
  onClose,
  onSkip,
  onDownload,
  onInstall,
  onCancelDownload,
  onOpenRelease,
}: UpdateDialogProps) {
  const release = state.release
  if (!release) return null
  const installing = state.status === 'installing'
  const downloading = state.status === 'downloading'
  const downloaded = state.status === 'downloaded'
  const percent = Math.round(Math.max(0, Math.min(1, state.progress)) * 100)
  const published = formatDate(release.publishedAt)

  return (
    <div className="modal-backdrop">
      <section
        className="update-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={`发现新版本 v${release.version}`}
      >
        <header className="modal-header">
          <div>
            <span className="panel-kicker">SOFTWARE UPDATE</span>
            <h2>发现新版本 v{release.version}</h2>
          </div>
          <button
            className="icon-button"
            onClick={onClose}
            disabled={installing}
            aria-label="关闭"
          >
            ×
          </button>
        </header>

        <div className="update-body">
          <div className="update-summary">
            <span className="update-version-pill">
              v{state.currentVersion} → v{release.version}
            </span>
            {published && <span>发布于 {published}</span>}
            {release.installerSize > 0 && (
              <span>安装包 {formatSize(release.installerSize)}</span>
            )}
            <button
              className="update-link-button"
              onClick={() => onOpenRelease(release.htmlUrl)}
              disabled={installing}
            >
              查看 GitHub 发布页
            </button>
          </div>

          {installing ? (
            <div className="update-installing">
              <span className="update-spinner" aria-hidden="true" />
              <div>
                <strong>正在安装 CraftC Pro {release.version}</strong>
                <p>
                  应用即将自动关闭并重新启动，请稍候片刻，不要手动结束安装进程。
                </p>
              </div>
            </div>
          ) : (
            <section className="update-notes-section">
              <h3>更新内容</h3>
              <div className="update-notes">
                {release.notes.trim() ? (
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>
                    {release.notes}
                  </ReactMarkdown>
                ) : (
                  <p>本次更新包含稳定性与使用体验改进。</p>
                )}
              </div>
            </section>
          )}

          {downloading && (
            <div className="update-progress">
              <div className="update-progress-track">
                <div
                  className="update-progress-bar"
                  style={{ width: `${percent}%` }}
                />
              </div>
              <div className="update-progress-meta">
                <span>正在下载更新包 … {percent}%</span>
                <span>
                  {formatSize(state.downloadedBytes)} /{' '}
                  {formatSize(state.totalBytes || release.installerSize)}
                </span>
              </div>
            </div>
          )}

          {downloaded && (
            <div className="update-ready">
              更新包已下载并通过 SHA-256 校验。点击“立即安装并重启”，应用会自动关闭、静默安装新版本并重新打开。
            </div>
          )}

          {state.status === 'error' && (
            <div className="update-error">
              {state.error || '更新失败，请稍后重试。'}
            </div>
          )}
        </div>

        <footer className="update-footer">
          {installing ? (
            <span className="update-footer-hint">正在安装，应用即将自动重启…</span>
          ) : downloading ? (
            <>
              <span className="update-footer-hint">
                关闭窗口后会在后台继续下载。
              </span>
              <div className="update-footer-actions">
                <button className="secondary-button" onClick={onClose}>
                  后台下载
                </button>
                <button className="secondary-button" onClick={onCancelDownload}>
                  取消下载
                </button>
              </div>
            </>
          ) : downloaded ? (
            <>
              <span className="update-footer-hint" />
              <div className="update-footer-actions">
                <button className="secondary-button" onClick={onClose}>
                  稍后安装
                </button>
                <button className="primary-button" onClick={onInstall}>
                  立即安装并重启
                </button>
              </div>
            </>
          ) : state.status === 'error' ? (
            <>
              <button className="update-skip-button" onClick={onSkip}>
                跳过此版本
              </button>
              <div className="update-footer-actions">
                <button className="secondary-button" onClick={onClose}>
                  稍后提醒
                </button>
                <button className="primary-button" onClick={onDownload}>
                  重新下载
                </button>
              </div>
            </>
          ) : (
            <>
              <button className="update-skip-button" onClick={onSkip}>
                跳过此版本
              </button>
              <div className="update-footer-actions">
                <button className="secondary-button" onClick={onClose}>
                  稍后提醒
                </button>
                <button className="primary-button" onClick={onDownload}>
                  立即更新
                </button>
              </div>
            </>
          )}
        </footer>
      </section>
    </div>
  )
}
