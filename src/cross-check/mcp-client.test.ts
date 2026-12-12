import { afterEach, describe, expect, it } from "vitest"
import { createLineReader, type McpClient, startMcpServer } from "./mcp-client"

describe("createLineReader", () => {
    it("改行ごとに 1 行ずつ渡すこと", () => {
        const lines: string[] = []
        createLineReader((line) => lines.push(line))("a\nb\n")
        expect(lines).toStrictEqual(["a", "b"])
    })

    it("行の途中で切れたチャンクは次のチャンクとつないでから渡すこと", () => {
        const lines: string[] = []
        const read = createLineReader((line) => lines.push(line))
        read('{"id":')
        expect(lines).toStrictEqual([])
        read('1}\n{"id"')
        read(":2}\n")
        expect(lines).toStrictEqual(['{"id":1}', '{"id":2}'])
    })

    it("空の行は渡さないこと", () => {
        const lines: string[] = []
        createLineReader((line) => lines.push(line))("\n \na\n\n")
        expect(lines).toStrictEqual(["a"])
    })
})

/**
 * 受け取った要求に応じて返すだけの MCP サーバー。
 * tools/call の name が "echo" なら引数を JSON にして返し、"fail" なら JSON-RPC のエラーを返し、
 * "exit" なら応答せずに終わる。"close-stdin" なら標準入力を閉じてから応答し、終わらずに残る。"banner" なら JSON でない行を出し、"server-request" なら同じ id で
 * サーバーからの要求を送ってから応答する。起動の引数が "init-error" なら初期化をエラーにする。
 */
const FAKE_SERVER = `
const readline = require("node:readline")
const rl = readline.createInterface({ input: process.stdin })
const KEEP_ALIVE_INTERVAL_MS = 1000
const reply = (message) => process.stdout.write(JSON.stringify({ jsonrpc: "2.0", ...message }) + "\\n")
rl.on("line", (line) => {
    const message = JSON.parse(line)
    if (message.id === undefined) return
    if (message.method === "initialize")
        return process.argv[1] === "init-error"
            ? reply({ id: message.id, error: { code: -32600, message: "unsupported" } })
            : reply({ id: message.id, result: {} })
    const { name, arguments: args } = message.params
    if (name === "echo") return reply({ id: message.id, result: { content: [{ type: "text", text: JSON.stringify(args) }, { type: "text", text: "hint" }] } })
    if (name === "tool-error") return reply({ id: message.id, result: { isError: true, content: [{ type: "text", text: "bad input" }] } })
    if (name === "no-content") return reply({ id: message.id, result: {} })
    if (name === "fail") return reply({ id: message.id, error: { code: -32602, message: "unknown tool" } })
    if (name === "exit") process.exit(1)
    if (name === "close-stdin") {
        rl.close()
        process.stdin.on("error", () => {})
        require("node:fs").closeSync(0)
        reply({ id: message.id, result: { content: [{ type: "text", text: "closed" }] } })
        return setInterval(() => {}, KEEP_ALIVE_INTERVAL_MS)
    }
    if (name === "banner") return process.stdout.write("starting...\\n")
    if (name === "server-request") {
        reply({ id: message.id, method: "ping" })
        return reply({ id: message.id, result: { content: [{ type: "text", text: "after ping" }] } })
    }
})
`

describe("startMcpServer", () => {
    let client: McpClient | undefined

    afterEach(() => {
        client?.close()
        client = undefined
    })

    const start = async () => {
        client = await startMcpServer(process.execPath, ["-e", FAKE_SERVER])
        return client
    }

    it("ツールの応答の先頭の本文を返すこと", async () => {
        const server = await start()
        expect(await server.callTool("echo", { a: 1 })).toStrictEqual({
            isError: false,
            text: '{"a":1}',
        })
    })

    it("ツールが入力の誤りを返したら isError を立てて本文を返すこと", async () => {
        const server = await start()
        expect(await server.callTool("tool-error", {})).toStrictEqual({
            isError: true,
            text: "bad input",
        })
    })

    it("本文の無い応答は例外にすること", async () => {
        const server = await start()
        await expect(server.callTool("no-content", {})).rejects.toThrow(
            "Invalid tool result",
        )
    })

    it("JSON-RPC のエラーは例外にすること", async () => {
        const server = await start()
        await expect(server.callTool("fail", {})).rejects.toThrow(
            "unknown tool",
        )
    })

    it("応答する前にサーバーが終わったら例外にし、以降の呼び出しも例外にすること", async () => {
        const server = await start()
        await expect(server.callTool("exit", {})).rejects.toThrow(
            "MCP server exited",
        )
        await expect(server.callTool("echo", {})).rejects.toThrow(
            "MCP server exited",
        )
    })

    it("サーバーが標準入力を閉じたあとの書き込みの誤りを例外にし、以降の呼び出しも例外にすること", async () => {
        const server = await start()
        await server.callTool("close-stdin", {})
        await expect(server.callTool("echo", {})).rejects.toThrow("EPIPE")
        await expect(server.callTool("echo", {})).rejects.toThrow("EPIPE")
    })

    it("JSON でない行が出たら待っている要求を例外にし、以降の呼び出しも例外にすること", async () => {
        const server = await start()
        await expect(server.callTool("banner", {})).rejects.toThrow(
            "Invalid MCP message: starting...",
        )
        await expect(server.callTool("echo", {})).rejects.toThrow(
            "Invalid MCP message",
        )
    })

    it("同じ id のサーバーからの要求を応答と取り違えないこと", async () => {
        const server = await start()
        expect(await server.callTool("server-request", {})).toStrictEqual({
            isError: false,
            text: "after ping",
        })
    })

    it("初期化がエラーになったら例外にすること", async () => {
        await expect(
            startMcpServer(process.execPath, ["-e", FAKE_SERVER, "init-error"]),
        ).rejects.toThrow("unsupported")
    })
})
