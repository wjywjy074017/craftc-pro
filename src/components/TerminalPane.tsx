import { FitAddon } from '@xterm/addon-fit'
import { Terminal } from '@xterm/xterm'
import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
} from 'react'
import type { ResolvedTheme } from '../theme'

export interface TerminalHandle {
  write(data: string): void
  clear(): void
  focus(): void
  zoomIn(): void
  zoomOut(): void
  syncSize(): void
}

interface TerminalPaneProps {
  onInput: (data: string) => void
  onStop: () => void
  onResize: (cols: number, rows: number) => void
  interactive: boolean
  rawInput: boolean
  theme: ResolvedTheme
}

function terminalTheme(theme: ResolvedTheme) {
  if (theme === 'light') {
    return {
      background: '#f8fafc',
      foreground: '#1f2937',
      cursor: '#0f9f75',
      selectionBackground: '#bae6fd',
      black: '#1f2937',
      red: '#c9362b',
      green: '#087f5b',
      yellow: '#9a6700',
      blue: '#1d4ed8',
      magenta: '#7e22ce',
      cyan: '#0e7490',
      white: '#f8fafc',
      brightBlack: '#64748b',
      brightRed: '#dc2626',
      brightGreen: '#059669',
      brightYellow: '#b45309',
      brightBlue: '#2563eb',
      brightMagenta: '#9333ea',
      brightCyan: '#0891b2',
      brightWhite: '#ffffff',
    }
  }
  return {
    background: '#080b10',
    foreground: '#c9d1d9',
    cursor: '#63e6be',
    selectionBackground: '#264f78',
    black: '#0d1117',
    red: '#ff7b72',
    green: '#7ee787',
    yellow: '#d29922',
    blue: '#79c0ff',
    magenta: '#d2a8ff',
    cyan: '#56d4dd',
    white: '#f0f6fc',
    brightBlack: '#6e7681',
    brightRed: '#ffa198',
    brightGreen: '#aff5b4',
    brightYellow: '#e3b341',
    brightBlue: '#a5d6ff',
    brightMagenta: '#e2c5ff',
    brightCyan: '#76e3ea',
    brightWhite: '#ffffff',
  }
}

export const TerminalPane = forwardRef<TerminalHandle, TerminalPaneProps>(
  function TerminalPane(
    { onInput, onStop, onResize, interactive, rawInput, theme },
    ref,
  ) {
    const containerRef = useRef<HTMLDivElement>(null)
    const terminalRef = useRef<Terminal | null>(null)
    const fitRef = useRef<FitAddon | null>(null)
    const inputRef = useRef(onInput)
    const stopRef = useRef(onStop)
    const resizeRef = useRef(onResize)
    const interactiveRef = useRef(interactive)
    const rawInputRef = useRef(rawInput)
    const themeRef = useRef(theme)
    const inputLineRef = useRef('')
    inputRef.current = onInput
    stopRef.current = onStop
    resizeRef.current = onResize
    interactiveRef.current = interactive
    rawInputRef.current = rawInput
    themeRef.current = theme

    useImperativeHandle(ref, () => ({
      write(data: string) {
        terminalRef.current?.write(data)
      },
      clear() {
        terminalRef.current?.clear()
        terminalRef.current?.write('\x1b[2J\x1b[H')
      },
      focus() {
        terminalRef.current?.focus()
      },
      zoomIn() {
        if (!terminalRef.current) return
        terminalRef.current.options.fontSize = Math.min(
          28,
          (terminalRef.current.options.fontSize ?? 14) + 1,
        )
        fitRef.current?.fit()
        resizeRef.current(
          terminalRef.current.cols,
          terminalRef.current.rows,
        )
      },
      zoomOut() {
        if (!terminalRef.current) return
        terminalRef.current.options.fontSize = Math.max(
          10,
          (terminalRef.current.options.fontSize ?? 14) - 1,
        )
        fitRef.current?.fit()
        resizeRef.current(
          terminalRef.current.cols,
          terminalRef.current.rows,
        )
      },
      syncSize() {
        const fit = fitRef.current
        const terminal = terminalRef.current
        if (!fit || !terminal) return
        fit.fit()
        resizeRef.current(terminal.cols, terminal.rows)
      },
    }))

    useEffect(() => {
      if (!containerRef.current) return
      const terminal = new Terminal({
        cursorBlink: true,
        // 子进程使用管道而不是 PTY，编译器诊断通常只发送 LF。
        // 必须由前端补回车，否则每一行都会向右阶梯式错位。
        convertEol: true,
        disableStdin: !interactiveRef.current,
        allowProposedApi: true,
        scrollback: 8000,
        fontFamily:
          "'Cascadia Mono', 'JetBrains Mono', Consolas, monospace",
        fontSize: 13,
        lineHeight: 1.15,
        theme: terminalTheme(themeRef.current),
      })
      const fit = new FitAddon()
      terminal.loadAddon(fit)
      terminal.open(containerRef.current)
      fit.fit()
      resizeRef.current(terminal.cols, terminal.rows)
      terminal.writeln('\x1b[38;5;244mCraftC Pro Terminal — 输出保持原始 ANSI 序列\x1b[0m')
      const dataDisposable = terminal.onData((data) => {
        if (!interactiveRef.current) return
        if (rawInputRef.current) {
          inputRef.current(data)
          return
        }
        if (data === '\u0003') {
          terminal.write('^C\r\n')
          inputLineRef.current = ''
          stopRef.current()
          return
        }
        if (data === '\r' || data === '\n') {
          terminal.write('\r\n')
          inputRef.current(`${inputLineRef.current}\n`)
          inputLineRef.current = ''
          return
        }
        if (data === '\u007f' || data === '\b') {
          if (inputLineRef.current.length === 0) return
          inputLineRef.current = inputLineRef.current.slice(0, -1)
          terminal.write('\b \b')
          return
        }
        if (data.includes('\r') || data.includes('\n')) {
          const parts = data.replaceAll('\r\n', '\n').split('\n')
          for (let index = 0; index < parts.length; index += 1) {
            inputLineRef.current += parts[index] ?? ''
            terminal.write(parts[index] ?? '')
            if (index < parts.length - 1) {
              terminal.write('\r\n')
              inputRef.current(`${inputLineRef.current}\n`)
              inputLineRef.current = ''
            }
          }
          return
        }
        if ([...data].some((character) => character < ' ')) return
        inputLineRef.current += data
        terminal.write(data)
      })
      const resizeObserver = new ResizeObserver(() => {
        requestAnimationFrame(() => {
          fit.fit()
          resizeRef.current(terminal.cols, terminal.rows)
        })
      })
      resizeObserver.observe(containerRef.current)
      terminalRef.current = terminal
      fitRef.current = fit

      return () => {
        resizeObserver.disconnect()
        dataDisposable.dispose()
        terminal.dispose()
        terminalRef.current = null
        fitRef.current = null
      }
    }, [])

    useEffect(() => {
      if (terminalRef.current) {
        terminalRef.current.options.theme = terminalTheme(theme)
      }
    }, [theme])

    useEffect(() => {
      if (!terminalRef.current) return
      terminalRef.current.options.disableStdin = !interactive
      if (interactive) {
        terminalRef.current.focus()
        requestAnimationFrame(() => {
          fitRef.current?.fit()
          if (terminalRef.current) {
            resizeRef.current(
              terminalRef.current.cols,
              terminalRef.current.rows,
            )
          }
        })
      } else {
        inputLineRef.current = ''
      }
    }, [interactive])

    return <div className="terminal-host" ref={containerRef} />
  },
)
