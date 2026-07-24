import { mkdir, readFile, writeFile } from "fs/promises"
import os from "os"
import path from "path"
import { performance } from "perf_hooks"
import {
  chromium,
  type Browser,
  type BrowserContext,
  type Page,
  type Response,
} from "@playwright/test"

const BASE_URL = process.env.PERF_BASE_URL ?? "http://127.0.0.1:3001"
const STUDENT_PASSWORD = process.env.PERF_STUDENT_PASSWORD ?? "student123"
const STUDENT_COUNT = readPositiveInteger(process.env.PERF_STUDENT_COUNT, 100)
const WARMUP_COUNT = readNonNegativeInteger(process.env.PERF_WARMUP_COUNT, 5)
const TIMEOUT_MS = readPositiveInteger(process.env.PERF_TIMEOUT_MS, 60_000)
const CONCURRENCY_LEVELS = readConcurrencyLevels(
  process.env.PERF_CONCURRENCY_LEVELS ?? "1,10,30,50",
)
const OUTPUT_DIRECTORY = path.resolve(
  process.env.PERF_OUTPUT_DIR ?? "performance-results",
)
const SESSION_COOKIE_NAME = "session_token"

const DASHBOARD_ENDPOINTS = [
  { key: "me", path: "/api/auth/me" },
  { key: "todos", path: "/api/me/todos" },
  { key: "courses", path: "/api/me/courses" },
  { key: "projects", path: "/api/me/projects" },
] as const

type DashboardKey = (typeof DASHBOARD_ENDPOINTS)[number]["key"]
type MetricName = "login" | "page_load" | "end_to_end"

type StudentResult = {
  runId: string
  measuredAt: string
  baseUrl: string
  concurrency: number
  studentNumber: number
  email: string
  loginSuccess: boolean
  pageLoadSuccess: boolean
  transactionSuccess: boolean
  loginStatus: number | null
  dashboardStatuses: Partial<Record<DashboardKey, number>>
  loginResponseMs: number | null
  pageLoadMs: number | null
  endToEndMs: number | null
  errorType: string
  errorMessage: string
}

type SummaryRow = {
  concurrency: number
  operation: MetricName
  totalRequests: number
  attemptedRequests: number
  successfulRequests: number
  failedRequests: number
  successRate: number
  errorRate: number
  durationSamples: number
  averageMs: number | null
  p50Ms: number | null
  p95Ms: number | null
  maximumMs: number | null
}

function readPositiveInteger(raw: string | undefined, fallback: number): number {
  if (raw === undefined) return fallback
  const value = Number(raw)
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new Error(`Expected a positive integer, received: ${raw}`)
  }
  return value
}

function readNonNegativeInteger(raw: string | undefined, fallback: number): number {
  if (raw === undefined) return fallback
  const value = Number(raw)
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error(`Expected a non-negative integer, received: ${raw}`)
  }
  return value
}

function readConcurrencyLevels(raw: string): number[] {
  const levels = raw.split(",").map((value) => readPositiveInteger(value.trim(), 1))
  if (new Set(levels).size !== levels.length) {
    throw new Error("Concurrency levels must not contain duplicates")
  }
  return levels
}

function studentEmail(studentNumber: number): string {
  return `student${String(studentNumber).padStart(3, "0")}@example.com`
}

function round(value: number): number {
  return Number(value.toFixed(2))
}

function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds))
}

function errorDetails(error: unknown): { type: string; message: string } {
  if (error instanceof Error) {
    const type =
      error.name === "TimeoutError" || /timeout/i.test(error.message)
        ? "timeout"
        : /HTTP \d{3}/.test(error.message)
          ? "http_error"
          : "runtime_error"
    return { type, message: error.message }
  }
  return { type: "unknown_error", message: String(error) }
}

async function waitForDashboardResponses(
  responses: Map<DashboardKey, Response>,
): Promise<Response[]> {
  const deadline = Date.now() + TIMEOUT_MS

  while (responses.size < DASHBOARD_ENDPOINTS.length && Date.now() < deadline) {
    await sleep(25)
  }

  const missing = DASHBOARD_ENDPOINTS.filter(
    (endpoint) => !responses.has(endpoint.key),
  ).map((endpoint) => endpoint.path)
  if (missing.length > 0) {
    throw new Error(`Timeout waiting for dashboard responses: ${missing.join(", ")}`)
  }

  const completedResponses = DASHBOARD_ENDPOINTS.map(
    (endpoint) => responses.get(endpoint.key) as Response,
  )
  await Promise.all(completedResponses.map((response) => response.finished()))
  return completedResponses
}

async function captureSessionToken(
  context: BrowserContext,
  sessionTokens: Set<string>,
): Promise<void> {
  const cookies = await context.cookies(BASE_URL)
  const sessionCookie = cookies.find((cookie) => cookie.name === SESSION_COOKIE_NAME)
  if (sessionCookie?.value) sessionTokens.add(sessionCookie.value)
}

async function runStudent(
  browser: Browser,
  runId: string,
  concurrency: number,
  studentNumber: number,
  sessionTokens: Set<string>,
): Promise<StudentResult> {
  const email = studentEmail(studentNumber)
  const result: StudentResult = {
    runId,
    measuredAt: new Date().toISOString(),
    baseUrl: BASE_URL,
    concurrency,
    studentNumber,
    email,
    loginSuccess: false,
    pageLoadSuccess: false,
    transactionSuccess: false,
    loginStatus: null,
    dashboardStatuses: {},
    loginResponseMs: null,
    pageLoadMs: null,
    endToEndMs: null,
    errorType: "",
    errorMessage: "",
  }
  const dashboardResponses = new Map<DashboardKey, Response>()
  const serverFailures: string[] = []
  const pageErrors: string[] = []
  let context: BrowserContext | null = null
  let flowStartedAt: number | null = null
  let loginCompletedAt: number | null = null

  try {
    context = await browser.newContext({ baseURL: BASE_URL })
    const page = await context.newPage()
    page.setDefaultTimeout(TIMEOUT_MS)

    page.on("pageerror", (error) => pageErrors.push(error.message))
    page.on("response", (response) => {
      const url = new URL(response.url())
      const endpoint = DASHBOARD_ENDPOINTS.find(
        (candidate) =>
          response.request().method() === "GET" && url.pathname === candidate.path,
      )
      if (endpoint) dashboardResponses.set(endpoint.key, response)
      if (response.status() >= 500) {
        serverFailures.push(`${response.status()} ${url.pathname}`)
      }
    })

    await page.goto("/login", { waitUntil: "domcontentloaded" })
    await page.getByRole("button", { name: "Student", exact: true }).click()
    const signInPanel = page.getByRole("tabpanel", { name: "Sign in" })
    await signInPanel.getByPlaceholder("Email address").fill(email)
    await signInPanel.getByPlaceholder("Password").fill(STUDENT_PASSWORD)

    flowStartedAt = performance.now()
    const [loginResponse] = await Promise.all([
      page.waitForResponse(
        (response) =>
          response.request().method() === "POST" &&
          new URL(response.url()).pathname === "/api/auth/login",
        { timeout: TIMEOUT_MS },
      ),
      signInPanel
        .getByRole("button", { name: "Sign in", exact: true })
        .click(),
    ])
    await loginResponse.finished()
    loginCompletedAt = performance.now()
    result.loginStatus = loginResponse.status()
    result.loginResponseMs = round(loginCompletedAt - flowStartedAt)
    result.loginSuccess = loginResponse.status() === 200
    if (!result.loginSuccess) {
      throw new Error(`Login returned HTTP ${loginResponse.status()}`)
    }

    await page.waitForURL((url) => url.pathname === "/", {
      timeout: TIMEOUT_MS,
    })
    const completedResponses = await waitForDashboardResponses(dashboardResponses)
    for (const response of completedResponses) {
      const endpoint = DASHBOARD_ENDPOINTS.find(
        (candidate) => new URL(response.url()).pathname === candidate.path,
      )
      if (endpoint) result.dashboardStatuses[endpoint.key] = response.status()
      if (response.status() !== 200) {
        throw new Error(
          `${new URL(response.url()).pathname} returned HTTP ${response.status()}`,
        )
      }
    }

    await page
      .getByRole("heading", { name: "My projects", level: 2 })
      .waitFor({ state: "visible", timeout: TIMEOUT_MS })

    if (serverFailures.length > 0) {
      throw new Error(`Server errors observed: ${serverFailures.join("; ")}`)
    }
    if (pageErrors.length > 0) {
      throw new Error(`Page errors observed: ${pageErrors.join("; ")}`)
    }

    const pageCompletedAt = performance.now()
    result.pageLoadMs = round(pageCompletedAt - loginCompletedAt)
    result.endToEndMs = round(pageCompletedAt - flowStartedAt)
    result.pageLoadSuccess = true
    result.transactionSuccess = true
  } catch (error) {
    const failedAt = performance.now()
    if (flowStartedAt !== null) {
      result.endToEndMs = round(failedAt - flowStartedAt)
    }
    if (loginCompletedAt !== null && result.pageLoadMs === null) {
      result.pageLoadMs = round(failedAt - loginCompletedAt)
    }
    const details = errorDetails(error)
    result.errorType = details.type
    result.errorMessage = details.message
  } finally {
    if (context) {
      await captureSessionToken(context, sessionTokens).catch(() => undefined)
      await context.close()
    }
  }

  return result
}

async function runWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>,
  onCompleted?: (completed: number, total: number) => void,
): Promise<R[]> {
  const results = new Array<R>(items.length)
  let nextIndex = 0
  let completed = 0

  async function consume(): Promise<void> {
    while (true) {
      const currentIndex = nextIndex
      nextIndex += 1
      if (currentIndex >= items.length) return
      results[currentIndex] = await worker(items[currentIndex], currentIndex)
      completed += 1
      onCompleted?.(completed, items.length)
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, () => consume()),
  )
  return results
}

function nearestRank(values: number[], percentile: number): number | null {
  if (values.length === 0) return null
  const sorted = [...values].sort((left, right) => left - right)
  const index = Math.max(0, Math.ceil(percentile * sorted.length) - 1)
  return round(sorted[index])
}

function summarizeDurations(values: number[]) {
  if (values.length === 0) {
    return {
      averageMs: null,
      p50Ms: null,
      p95Ms: null,
      maximumMs: null,
    }
  }
  return {
    averageMs: round(values.reduce((sum, value) => sum + value, 0) / values.length),
    p50Ms: nearestRank(values, 0.5),
    p95Ms: nearestRank(values, 0.95),
    maximumMs: round(Math.max(...values)),
  }
}

function buildSummary(results: StudentResult[]): SummaryRow[] {
  const summary: SummaryRow[] = []

  for (const concurrency of CONCURRENCY_LEVELS) {
    const levelResults = results.filter((result) => result.concurrency === concurrency)
    const operations: Array<{
      name: MetricName
      attempted: (result: StudentResult) => boolean
      successful: (result: StudentResult) => boolean
      duration: (result: StudentResult) => number | null
    }> = [
      {
        name: "login",
        attempted: () => true,
        successful: (result) => result.loginSuccess,
        duration: (result) => result.loginResponseMs,
      },
      {
        name: "page_load",
        attempted: (result) => result.loginSuccess,
        successful: (result) => result.pageLoadSuccess,
        duration: (result) => result.pageLoadMs,
      },
      {
        name: "end_to_end",
        attempted: () => true,
        successful: (result) => result.transactionSuccess,
        duration: (result) => result.endToEndMs,
      },
    ]

    for (const operation of operations) {
      const attempted = levelResults.filter(operation.attempted)
      const successful = attempted.filter(operation.successful)
      const durations = attempted
        .map(operation.duration)
        .filter((value): value is number => value !== null)
      const totalRequests = levelResults.length
      const attemptedRequests = attempted.length
      const successfulRequests = successful.length
      const failedRequests = totalRequests - successfulRequests
      const rates = totalRequests
        ? {
            successRate: round((successfulRequests / totalRequests) * 100),
            errorRate: round((failedRequests / totalRequests) * 100),
          }
        : { successRate: 0, errorRate: 0 }

      summary.push({
        concurrency,
        operation: operation.name,
        totalRequests,
        attemptedRequests,
        successfulRequests,
        failedRequests,
        ...rates,
        durationSamples: durations.length,
        ...summarizeDurations(durations),
      })
    }
  }

  return summary
}

function csvValue(value: unknown): string {
  if (value === null || value === undefined) return ""
  const text = String(value)
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

function toCsv(rows: Array<Record<string, unknown>>): string {
  if (rows.length === 0) return ""
  const headers = Object.keys(rows[0])
  return [
    headers.join(","),
    ...rows.map((row) => headers.map((header) => csvValue(row[header])).join(",")),
  ].join("\n")
}

function rawCsvRows(results: StudentResult[]): Array<Record<string, unknown>> {
  return results.map((result) => ({
    run_id: result.runId,
    measured_at: result.measuredAt,
    base_url: result.baseUrl,
    concurrency: result.concurrency,
    student_number: result.studentNumber,
    email: result.email,
    login_success: result.loginSuccess,
    page_load_success: result.pageLoadSuccess,
    transaction_success: result.transactionSuccess,
    login_status: result.loginStatus,
    me_status: result.dashboardStatuses.me,
    todos_status: result.dashboardStatuses.todos,
    courses_status: result.dashboardStatuses.courses,
    projects_status: result.dashboardStatuses.projects,
    login_response_ms: result.loginResponseMs,
    page_load_ms: result.pageLoadMs,
    end_to_end_ms: result.endToEndMs,
    error_type: result.errorType,
    error_message: result.errorMessage,
  }))
}

function summaryCsvRows(summary: SummaryRow[]): Array<Record<string, unknown>> {
  return summary.map((row) => ({
    concurrency: row.concurrency,
    operation: row.operation,
    total_requests: row.totalRequests,
    attempted_requests: row.attemptedRequests,
    successful_requests: row.successfulRequests,
    failed_requests: row.failedRequests,
    success_rate_pct: row.successRate,
    error_rate_pct: row.errorRate,
    duration_samples: row.durationSamples,
    average_ms: row.averageMs,
    p50_ms: row.p50Ms,
    p95_ms: row.p95Ms,
    maximum_ms: row.maximumMs,
  }))
}

function metricCell(row: SummaryRow | undefined): string {
  if (!row || row.averageMs === null) return "—"
  return `${row.averageMs.toFixed(2)} / ${row.p50Ms?.toFixed(2)} / ${row.p95Ms?.toFixed(2)} / ${row.maximumMs?.toFixed(2)}`
}

function buildPaperTable(
  runId: string,
  browserVersion: string,
  results: StudentResult[],
  summary: SummaryRow[],
): string {
  const cpu = os.cpus()[0]?.model ?? "Unknown CPU"
  const memoryGb = (os.totalmem() / 1024 ** 3).toFixed(2)
  const lines = [
    "# 100名学生登录与页面加载性能测试结果",
    "",
    `- 运行编号：${runId}`,
    `- 测试地址：${BASE_URL}`,
    `- 浏览器：Chromium ${browserVersion}（无头模式）`,
    `- 运行环境：${os.platform()} ${os.release()}；${cpu}；${os.cpus().length} 逻辑处理器；${memoryGb} GB 内存`,
    `- 样本设计：每个并发级别使用 student001–student${String(STUDENT_COUNT).padStart(3, "0")} 共 ${STUDENT_COUNT} 个独立浏览器上下文；预热 ${WARMUP_COUNT} 次，不计入统计。`,
    "- 登录响应时间：点击登录至 `POST /api/auth/login` 响应体接收完成。",
    "- 页面加载时间：登录响应完成至 Dashboard 的用户、待办、课程、项目四个真实接口均完成且“我的项目”区域可见。",
    "- P50/P95 使用 nearest-rank（最近秩）法；响应时间仅统计已获得时长的请求。",
    "",
    "| 并发用户数 | 总用户数 | 成功数 | 失败数 | 成功率 | 错误率 | 登录 平均/P50/P95/最大 (ms) | 页面加载 平均/P50/P95/最大 (ms) | 端到端 平均/P50/P95/最大 (ms) |",
    "|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
  ]

  for (const concurrency of CONCURRENCY_LEVELS) {
    const levelResults = results.filter((result) => result.concurrency === concurrency)
    if (levelResults.length === 0) continue
    const successful = levelResults.filter((result) => result.transactionSuccess).length
    const failed = levelResults.length - successful
    const successRate = (successful / levelResults.length) * 100
    const login = summary.find(
      (row) => row.concurrency === concurrency && row.operation === "login",
    )
    const pageLoad = summary.find(
      (row) => row.concurrency === concurrency && row.operation === "page_load",
    )
    const endToEnd = summary.find(
      (row) => row.concurrency === concurrency && row.operation === "end_to_end",
    )
    lines.push(
      `| ${concurrency} | ${levelResults.length} | ${successful} | ${failed} | ${successRate.toFixed(2)}% | ${(100 - successRate).toFixed(2)}% | ${metricCell(login)} | ${metricCell(pageLoad)} | ${metricCell(endToEnd)} |`,
    )
  }

  const failures = results.filter((result) => !result.transactionSuccess)
  lines.push("", "## 错误分布", "")
  if (failures.length === 0) {
    lines.push("全部测量事务成功，未记录错误。")
  } else {
    const counts = new Map<string, number>()
    for (const failure of failures) {
      const key = failure.errorType || "unspecified"
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
    lines.push("| 错误类型 | 数量 |", "|---|---:|")
    for (const [type, count] of counts) lines.push(`| ${type} | ${count} |`)
  }

  return `${lines.join("\n")}\n`
}

async function writeOutputs(
  runId: string,
  browserVersion: string,
  results: StudentResult[],
): Promise<void> {
  const summary = buildSummary(results)
  await mkdir(OUTPUT_DIRECTORY, { recursive: true })
  await Promise.all([
    writeFile(
      path.join(OUTPUT_DIRECTORY, "student-performance-raw.csv"),
      `${toCsv(rawCsvRows(results))}\n`,
      "utf8",
    ),
    writeFile(
      path.join(OUTPUT_DIRECTORY, "student-performance-summary.csv"),
      `${toCsv(summaryCsvRows(summary))}\n`,
      "utf8",
    ),
    writeFile(
      path.join(OUTPUT_DIRECTORY, "student-performance-paper-table.md"),
      buildPaperTable(runId, browserVersion, results, summary),
      "utf8",
    ),
  ])
}

async function cleanupSessions(sessionTokens: Set<string>): Promise<void> {
  const tokens = [...sessionTokens]
  if (tokens.length === 0) return

  if (!process.env.DATABASE_URL) {
    const environmentText = await readFile(path.resolve(".env"), "utf8")
    const databaseLine = environmentText
      .split(/\r?\n/)
      .find((line) => line.trimStart().startsWith("DATABASE_URL="))
    if (!databaseLine) throw new Error("DATABASE_URL was not found in .env")
    process.env.DATABASE_URL = databaseLine
      .slice(databaseLine.indexOf("=") + 1)
      .trim()
      .replace(/^(["'])(.*)\1$/, "$2")
  }

  const { PrismaClient } = await import("@prisma/client")
  const prisma = new PrismaClient()
  try {
    const results = await runWithConcurrency(tokens, 10, async (token) => {
      const session = await prisma.session.findUnique({
        where: { token },
        select: { token: true },
      })
      if (!session) return true
      await prisma.session.delete({ where: { token } })
      return true
    })
    const failed = results.filter((cleaned) => !cleaned).length
    console.log(
      `Session cleanup: removed=${results.length - failed}, failed=${failed}`,
    )
  } finally {
    await prisma.$disconnect()
  }
}

async function main(): Promise<void> {
  const runId = new Date().toISOString().replaceAll(/[:.]/g, "-")
  const sessionTokens = new Set<string>()
  const measuredResults: StudentResult[] = []
  const browser = await chromium.launch({ headless: true })
  const browserVersion = browser.version()

  try {
    if (WARMUP_COUNT > 0) {
      console.log(`Warm-up: ${WARMUP_COUNT} students (excluded from results)`)
      const warmupStudents = Array.from(
        { length: Math.min(WARMUP_COUNT, STUDENT_COUNT) },
        (_, index) => index + 1,
      )
      await runWithConcurrency(
        warmupStudents,
        Math.min(5, warmupStudents.length),
        (number) => runStudent(browser, runId, 0, number, sessionTokens),
      )
    }

    const students = Array.from({ length: STUDENT_COUNT }, (_, index) => index + 1)
    for (const concurrency of CONCURRENCY_LEVELS) {
      console.log(`Concurrency ${concurrency}: starting ${STUDENT_COUNT} students`)
      const levelResults = await runWithConcurrency(
        students,
        concurrency,
        (number) => runStudent(browser, runId, concurrency, number, sessionTokens),
        (completed, total) => {
          if (completed % 10 === 0 || completed === total) {
            console.log(`Concurrency ${concurrency}: ${completed}/${total}`)
          }
        },
      )
      measuredResults.push(...levelResults)
      await writeOutputs(runId, browserVersion, measuredResults)
      const successCount = levelResults.filter(
        (result) => result.transactionSuccess,
      ).length
      console.log(
        `Concurrency ${concurrency}: success=${successCount}, error=${levelResults.length - successCount}`,
      )
      await sleep(1_000)
    }
  } finally {
    await browser.close()
    await cleanupSessions(sessionTokens).catch((error) => {
      console.error("Session cleanup failed", error)
    })
  }

  await writeOutputs(runId, browserVersion, measuredResults)
  console.log(`Results written to ${OUTPUT_DIRECTORY}`)
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
