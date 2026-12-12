import { type ChildProcess, spawn } from "node:child_process"

/** 検算に使う MCP の版。ai-rotom の SDK が受ける版から選ぶ */
const PROTOCOL_VERSION = "2025-06-18"

const JSON_RPC_VERSION = "2.0"
const FIRST_REQUEST_ID = 1

const INITIALIZE_TIMEOUT_MS = 30_000

/** MCP のツールが返した本文。content の先頭の text だけを使う */
export interface ToolResult {
    readonly isError: boolean
    readonly text: string
}

export interface McpClient {
    callTool(
        name: string,
        args: Readonly<Record<string, unknown>>,
    ): Promise<ToolResult>
    close(): void
}

interface PendingRequest {
    resolve(result: unknown): void
    reject(error: Error): void
}

/**
 * 受け取った文字列を改行で区切り、行ごとに onLine を呼ぶ。
 * stdio のチャンクは行の途中で切れるので、改行の来ていない残りは次のチャンクへ持ち越す。
 */
export const createLineReader = (onLine: (line: string) => void) => {
    let rest = ""
    return (chunk: string): void => {
        const lines = (rest + chunk).split("\n")
        rest = lines.pop() ?? ""
        for (const line of lines) {
            if (line.trim() !== "") onLine(line)
        }
    }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null

const toToolResult = (result: unknown): ToolResult => {
    if (!isRecord(result) || !Array.isArray(result.content))
        throw new Error(`Invalid tool result: ${JSON.stringify(result)}`)
    const [first] = result.content
    if (!isRecord(first) || typeof first.text !== "string")
        throw new Error(`Invalid tool result: ${JSON.stringify(result)}`)
    return { isError: result.isError === true, text: first.text }
}

/**
 * ja: 標準入出力で話す MCP サーバーを起動し、初期化を済ませたクライアントを返します。
 * en: Spawns an MCP server over stdio and returns an initialized client.
 */
export const startMcpServer = async (
    command: string,
    args: readonly string[],
): Promise<McpClient> => {
    const child: ChildProcess = spawn(command, args, {
        stdio: ["pipe", "pipe", "inherit"],
    })
    const { stdin, stdout } = child
    if (stdin === null || stdout === null)
        throw new Error("MCP server has no stdio")
    const pending = new Map<number, PendingRequest>()
    let nextId = FIRST_REQUEST_ID
    let brokenError: Error | undefined

    const rejectAll = (error: Error) => {
        brokenError = error
        for (const request of pending.values()) request.reject(error)
        pending.clear()
    }
    child.on("error", rejectAll)
    stdin.on("error", rejectAll)
    child.on("exit", (code, signal) =>
        rejectAll(
            new Error(`MCP server exited: code=${code} signal=${signal}`),
        ),
    )

    stdout.setEncoding("utf8")
    stdout.on(
        "data",
        createLineReader((line) => {
            let message: unknown
            try {
                message = JSON.parse(line)
            } catch {
                // stdout は JSON-RPC だけを流す約束なので、ほかの出力が混ざったら以降の応答も信用しない
                rejectAll(new Error(`Invalid MCP message: ${line}`))
                return
            }
            // サーバーからの要求と通知は method を持ち、id がこちらの要求と重なることがある
            if (
                !isRecord(message) ||
                typeof message.id !== "number" ||
                "method" in message
            )
                return
            const request = pending.get(message.id)
            if (request === undefined) return
            pending.delete(message.id)
            if (isRecord(message.error))
                request.reject(
                    new Error(`MCP error: ${JSON.stringify(message.error)}`),
                )
            else request.resolve(message.result)
        }),
    )

    const send = (message: Record<string, unknown>) => {
        stdin.write(
            `${JSON.stringify({ jsonrpc: JSON_RPC_VERSION, ...message })}\n`,
        )
    }
    const request = (method: string, params: unknown): Promise<unknown> => {
        if (brokenError !== undefined) return Promise.reject(brokenError)
        const id = nextId++
        return new Promise((resolve, reject) => {
            pending.set(id, { resolve, reject })
            send({ id, method, params })
        })
    }

    const close = () => {
        child.removeAllListeners("exit")
        stdin.end()
        child.kill()
    }
    let timer: NodeJS.Timeout | undefined
    try {
        await Promise.race([
            request("initialize", {
                protocolVersion: PROTOCOL_VERSION,
                capabilities: {},
                clientInfo: { name: "cross-check", version: "0.0.0" },
            }),
            new Promise((_, reject) => {
                timer = setTimeout(
                    () => reject(new Error("MCP server did not initialize")),
                    INITIALIZE_TIMEOUT_MS,
                )
            }),
        ])
    } catch (error) {
        close()
        throw error
    } finally {
        clearTimeout(timer)
    }
    send({ method: "notifications/initialized" })

    return {
        callTool: async (name, toolArgs) =>
            toToolResult(
                await request("tools/call", { name, arguments: toolArgs }),
            ),
        close,
    }
}
