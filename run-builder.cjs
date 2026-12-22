// 用独立 node 打包 x64
const { build, Platform, Arch } = require('electron-builder')
process.env.ELECTRON_MIRROR = 'https://npmmirror.com/mirrors/electron/'
process.env.ELECTRON_BUILDER_BINARIES_MIRROR =
  'https://npmmirror.com/mirrors/electron-builder-binaries/'
process.env.CSC_IDENTITY_AUTO_DISCOVERY = 'false'

;(async () => {
  const result = await build({
    targets: Platform.WINDOWS.createTarget('nsis', Arch.x64),
    config: { electronDist: 'node_modules/electron/dist' },
  })
  console.log('ARTIFACTS=' + JSON.stringify(result))
  console.log('BUILD_OK')
})().catch((error) => {
  console.error('BUILD_FAILED: ' + (error && error.message ? error.message : String(error)))
  console.error(error && error.stack ? error.stack : '')
  process.exit(1)
})
