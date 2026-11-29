import { Buffer } from 'node:buffer'
import { spawn } from 'node:child_process'
import process from 'node:process'

interface Tool {
  cmd: string
  args: string[]
  encode?: (s: string) => Buffer
}

function tools(): Tool[] {
  const env = process.env
  switch (process.platform) {
    case 'win32':
      // clip.exe auto-detects UTF-16LE (no BOM: it would be copied as a character), which keeps kanji intact.
      return [
        {
          cmd: 'clip.exe',
          args: [],
          encode: s => Buffer.from(s, 'utf16le'),
        },
      ]
    case 'darwin':
      return [
        { cmd: 'pbcopy', args: [] },
      ]
    default: {
      const list: Tool[] = []
      if (env.WAYLAND_DISPLAY)
        list.push({ cmd: 'wl-copy', args: [] })
      list.push({
        cmd: 'xclip',
        args: ['-selection', 'clipboard'],
      })
      list.push({
        cmd: 'xsel',
        args: ['--clipboard', '--input'],
      })
      if (!env.WAYLAND_DISPLAY)
        list.push({ cmd: 'wl-copy', args: [] })
      return list
    }
  }
}

function run(tool: Tool, text: string): Promise<boolean> {
  return new Promise((resolve) => {
    let child
    try {
      child = spawn(tool.cmd, tool.args, {
        stdio: ['pipe', 'ignore', 'ignore'],
        windowsHide: true,
      })
    }
    catch {
      resolve(false)
      return
    }
    child.on('error', () => resolve(false))
    child.on('close', code => resolve(code === 0))
    child.stdin.on('error', () => {})
    child.stdin.end(tool.encode
      ? tool.encode(text)
      : text)
  })
}

/** OSC 52: asks the terminal itself to set the clipboard. Works over SSH in supporting terminals. */
function osc52(text: string): boolean {
  const stream = process.stdout.isTTY
    ? process.stdout
    : process.stderr.isTTY ? process.stderr : null
  if (!stream)
    return false
  stream.write(`\x1B]52;c;${Buffer.from(text, 'utf8').toString('base64')}\x07`)
  return true
}

/** Copy text to the system clipboard. Resolves to the method used, or `null` if none worked. */
export async function copyToClipboard(text: string): Promise<string | null> {
  for (const tool of tools()) {
    if (await run(tool, text))
      return tool.cmd
  }
  return osc52(text)
    ? 'OSC 52'
    : null
}
