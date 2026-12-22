import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { RuntimeRegistry } from '../electron/core/RuntimeRegistry'

describe('RuntimeRegistry', () => {
  it('即使 appPath 是 app.asar 文件也能探测内置运行时', async () => {
    const projectRoot = path.resolve('.')
    const registry = new RuntimeRegistry(
      path.join(projectRoot, 'resources', 'app.asar'),
      projectRoot,
    )
    const runtimes = await registry.list(true)
    expect(runtimes.every((runtime) => runtime.available)).toBe(true)
  }, 30_000)
})
