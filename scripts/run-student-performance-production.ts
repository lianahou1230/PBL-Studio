import { spawn, type ChildProcess } from "child_process"
import { createWriteStream, type WriteStream } from "fs"
import { mkdir, writeFile } from "fs/promises"
import net from "net"
import path from "path"

const HOST = process.env.PERF_HOST ?? "127.0.0.1"
const PORT = Number(process.env.PERF_PORT ?? "3001")
if (!Number.isSafeInteger(PORT) || PORT < 1 || PORT > 65_535) {
  throw new Error(`PERF_PORT must be an integer from 1 to 65535, received: ${process.env.PERF_PORT}`)
}
const BASE_URL = `http://${HOST}:${PORT}`
const OUTPUT_DIRECTORY = path.resolve(
  process.env.PERF_OUTPUT_DIR ?? "performance-results",
)
const SERVER_STDOUT_PATH = path.join(
  OUTPUT_DIRECTORY,
  `production-server-${PORT}.stdout.log`,
)
const SERVER_STDERR_PATH = path.join(
  OUTPUT_DIRECTORY,
  `production-server-${PORT}.stderr.log`,
)
const SERVER_LIFECYCLE_PATH = path.join(
  OUTPUT_DIRECTORY,
  `production-server-${PORT}-lifecycle.json`,
)

type ServerLifecycle = {
  command: string
  host: string
  port: number
  pid: number | null
  startedAt: string | null
  stoppedAt: string | null
  status: "not_started" | "starting" | "running" | "stopped" | "failed"
  error: string | null
}

type ProductionServer = {
  process: ChildProcess
  stdoutStream: WriteStream
  stderrStream: WriteStream
  logErrors: Error[]
}

const lifecycle: ServerLifecycle = {
  command: `${process.execPath} node_modules/next/dist/bin/next start --hostname ${HOST} --port ${PORT}`,
  host: HOST,
  port: PORT,
  pid: null,
  startedAt: null,
  stoppedAt: null,
  status: "not_started",
  error: null,
}

async function saveLifecycle(): Promise<void> {
  await mkdir(OUTPUT_DIRECTORY, { recursive: true })
  await writeFile(
    SERVER_LIFECYCLE_PATH,
    `${JSON.stringify(lifecycle, null, 2)}\n`,
    "utf8",
  )
}

async function assertPortAvailable(): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const probe = net.createServer()
    probe.unref()
    probe.once("error", (error: NodeJS.ErrnoException) => {
      if (error.code === "EADDRINUSE") {
        reject(
          new Error(
            `Port ${PORT} is already occupied; no production server was started`,
          ),
        )
        return
      }
      reject(error)
    })
    probe.listen(PORT, HOST, () => {
      probe.close((error) => (error ? reject(error) : resolve()))
    })
  })
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? `${error.name}: ${error.message}` : String(error)
}

async function waitForStreamOpen(stream: WriteStream): Promise<void> {
  if (!stream.pending) return
  await new Promise<void>((resolve, reject) => {
    const handleOpen = () => {
      cleanup()
      resolve()
    }
    const handleError = (error: Error) => {
      cleanup()
      reject(error)
    }
    const cleanup = () => {
      stream.off("open", handleOpen)
      stream.off("error", handleError)
    }
    stream.once("open", handleOpen)
    stream.once("error", handleError)
  })
}

async function waitForSpawn(server: ChildProcess): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const handleSpawn = () => {
      cleanup()
      resolve()
    }
    const handleError = (error: Error) => {
      cleanup()
      reject(error)
    }
    const cleanup = () => {
      server.off("spawn", handleSpawn)
      server.off("error", handleError)
    }
    server.once("spawn", handleSpawn)
    server.once("error", handleError)
  })
}

async function endLogStream(stream: WriteStream): Promise<void> {
  if (stream.closed) return
  await new Promise<void>((resolve, reject) => {
    let streamError: Error | null = null
    const handleError = (error: Error) => {
      streamError = error
    }
    const handleClose = () => {
      cleanup()
      if (streamError) reject(streamError)
      else resolve()
    }
    const cleanup = () => {
      stream.off("error", handleError)
      stream.off("close", handleClose)
    }
    stream.on("error", handleError)
    stream.once("close", handleClose)
    if (!stream.writableEnded && !stream.destroyed) stream.end()
  })
}

async function closeLogStreams(server: ProductionServer): Promise<void> {
  server.process.stdout?.unpipe(server.stdoutStream)
  server.process.stderr?.unpipe(server.stderrStream)
  await Promise.all([
    endLogStream(server.stdoutStream),
    endLogStream(server.stderrStream),
  ])
}

async function startProductionServer(): Promise<ProductionServer> {
  const stdoutStream = createWriteStream(SERVER_STDOUT_PATH, { flags: "a" })
  const stderrStream = createWriteStream(SERVER_STDERR_PATH, { flags: "a" })
  const logErrors: Error[] = []
  let server: ChildProcess | null = null

  try {
    server = spawn(
      process.execPath,
      [
        "node_modules/next/dist/bin/next",
        "start",
        "--hostname",
        HOST,
        "--port",
        String(PORT),
      ],
      {
        cwd: process.cwd(),
        windowsHide: true,
        stdio: ["ignore", "pipe", "pipe"],
      },
    )

    if (!server.stdout || !server.stderr) {
      throw new Error("Production server stdout or stderr pipe was not created")
    }
    server.stdout.pipe(stdoutStream, { end: false })
    server.stderr.pipe(stderrStream, { end: false })

    await Promise.all([
      waitForSpawn(server),
      waitForStreamOpen(stdoutStream),
      waitForStreamOpen(stderrStream),
    ])
    if (!server.pid) {
      throw new Error("Production server spawned without a process ID")
    }

    stdoutStream.on("error", (error) => logErrors.push(error))
    stderrStream.on("error", (error) => logErrors.push(error))
    return { process: server, stdoutStream, stderrStream, logErrors }
  } catch (error) {
    if (server?.pid && server.exitCode === null) {
      await stopExactProcess(server).catch(() => undefined)
    }
    await Promise.allSettled([
      endLogStream(stdoutStream),
      endLogStream(stderrStream),
    ])
    throw error
  }
}

async function waitForHealthyServer(server: ChildProcess): Promise<void> {
  const deadline = Date.now() + 30_000
  let spawnError: Error | null = null
  const recordSpawnError = (error: Error) => {
    spawnError = error
  }
  server.once("error", recordSpawnError)

  try {
    while (Date.now() < deadline) {
      if (spawnError) throw spawnError
      if (server.exitCode !== null) {
        throw new Error(
          `Production server PID ${server.pid ?? "unknown"} exited before becoming healthy`,
        )
      }
      try {
        const response = await fetch(`${BASE_URL}/api/auth/me`)
        if (response.status === 200 || response.status === 401) return
      } catch {
        // The process can accept connections a little after it is spawned.
      }
      await new Promise((resolve) => setTimeout(resolve, 250))
    }
  } finally {
    server.off("error", recordSpawnError)
  }

  throw new Error(`Production server did not become healthy at ${BASE_URL}`)
}

async function stopExactProcess(server: ChildProcess): Promise<void> {
  if (!server.pid || server.exitCode !== null || server.signalCode !== null) return

  const exited = new Promise<void>((resolve) => {
    if (server.exitCode !== null || server.signalCode !== null) resolve()
    else server.once("exit", () => resolve())
  })
  server.kill("SIGTERM")
  const stoppedGracefully = await Promise.race([
    exited.then(() => true),
    new Promise<boolean>((resolve) =>
      setTimeout(() => resolve(false), 5_000),
    ),
  ])
  if (
    !stoppedGracefully &&
    server.exitCode === null &&
    server.signalCode === null
  ) {
    server.kill("SIGKILL")
    const stoppedForcefully = await Promise.race([
      exited.then(() => true),
      new Promise<boolean>((resolve) =>
        setTimeout(() => resolve(false), 5_000),
      ),
    ])
    if (!stoppedForcefully) {
      throw new Error(`Production server PID ${server.pid} did not exit`)
    }
  }
}

async function runBenchmark(): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const benchmark = spawn(
      process.execPath,
      ["node_modules/tsx/dist/cli.mjs", "scripts/run-student-performance.ts"],
      {
        cwd: process.cwd(),
        windowsHide: true,
        stdio: "inherit",
        env: {
          ...process.env,
          PERF_BASE_URL: BASE_URL,
        },
      },
    )
    benchmark.once("error", reject)
    benchmark.once("exit", (code, signal) => {
      if (code === 0) {
        resolve()
        return
      }
      reject(
        new Error(
          `Performance collector exited with code=${code ?? "null"}, signal=${signal ?? "none"}`,
        ),
      )
    })
  })
}

async function main(): Promise<void> {
  let productionServer: ProductionServer | null = null

  await mkdir(OUTPUT_DIRECTORY, { recursive: true })
  await assertPortAvailable()

  try {
    lifecycle.status = "starting"
    lifecycle.startedAt = new Date().toISOString()
    productionServer = await startProductionServer()
    lifecycle.pid = productionServer.process.pid ?? null
    await saveLifecycle()

    await waitForHealthyServer(productionServer.process)
    lifecycle.status = "running"
    await saveLifecycle()

    await runBenchmark()
  } catch (error) {
    lifecycle.status = "failed"
    lifecycle.error = errorMessage(error)
    throw error
  } finally {
    const finalizationErrors: string[] = []
    if (productionServer) {
      try {
        await stopExactProcess(productionServer.process)
      } catch (error) {
        finalizationErrors.push(`Process shutdown failed: ${errorMessage(error)}`)
      }
      try {
        await closeLogStreams(productionServer)
      } catch (error) {
        finalizationErrors.push(`Log stream shutdown failed: ${errorMessage(error)}`)
      }
      finalizationErrors.push(
        ...productionServer.logErrors.map(
          (error) => `Log stream error: ${errorMessage(error)}`,
        ),
      )
    }
    if (finalizationErrors.length > 0) {
      lifecycle.status = "failed"
      lifecycle.error = [lifecycle.error, ...finalizationErrors]
        .filter(Boolean)
        .join("; ")
    }
    lifecycle.stoppedAt = new Date().toISOString()
    if (lifecycle.status !== "failed") lifecycle.status = "stopped"
    await saveLifecycle()
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
