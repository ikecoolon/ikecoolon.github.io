import { execSync } from 'node:child_process'

const targetPort = Number(process.argv[2]) || 8080

function getPidsOnPort(port) {
  const isWindows = process.platform === 'win32'

  if (isWindows) {
    try {
      const output = execSync(`netstat -ano -p tcp`, { encoding: 'utf8' })
      const lines = output.split('\n')
      const pids = new Set()

      for (const line of lines) {
        // 匹配包含 :port 且为 LISTENING 状态的行
        if (line.includes(`:${port}`) && line.includes('LISTENING')) {
          const parts = line.trim().split(/\s+/)
          const pid = Number(parts[parts.length - 1])
          if (!Number.isNaN(pid) && pid > 0) {
            pids.add(pid)
          }
        }
      }
      return Array.from(pids)
    } catch {
      return []
    }
  }

  // macOS / Linux: 严格匹配处于 LISTEN 状态的 TCP 端口
  try {
    const output = execSync(`lsof -ti tcp:${port} -sTCP:LISTEN`, {
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'ignore']
    })
    return output
      .trim()
      .split('\n')
      .map(line => Number(line.trim()))
      .filter(pid => !Number.isNaN(pid) && pid > 0 && pid !== process.pid)
  } catch {
    return []
  }
}

function killPort(port) {
  const pids = getPidsOnPort(port)

  if (pids.length === 0) {
    console.log(`[kill-port] 端口 ${port} 未被占用`)
    return
  }

  console.log(`[kill-port] 发现端口 ${port} 被进程 (${pids.join(', ')}) 占用，正在释放...`)

  for (const pid of pids) {
    try {
      if (process.platform === 'win32') {
        execSync(`taskkill /F /PID ${pid}`, { stdio: 'ignore' })
      } else {
        process.kill(pid, 'SIGKILL')
      }
      console.log(`[kill-port] 已终止进程 PID: ${pid}`)
    } catch (err) {
      console.warn(`[kill-port] 终止进程 PID ${pid} 失败: ${err.message}`)
    }
  }

  // 预留短暂时间确保操作系统回收 socket
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 300)
  console.log(`[kill-port] 端口 ${port} 已就绪`)
}

killPort(targetPort)
