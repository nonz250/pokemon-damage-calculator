import { Command } from "commander"
import { searchCatalog } from "@/cli/id"
import { InputError } from "@/cli/input-error"
import { LANGUAGES, type Language } from "@/cli/language"
import { messagesOf } from "@/cli/messages"
import {
    type CommandResult,
    EXIT_SUCCESS,
    errorResult,
    withUsageErrors,
} from "@/cli/result"
import { CATALOG_KINDS, type CatalogKind } from "@/index"

export interface SearchOptions {
    json?: boolean
}

const parseKind = (raw: string): CatalogKind => {
    const kind = CATALOG_KINDS.find((id) => id === raw)
    if (kind === undefined)
        throw new InputError({
            kind: "unknownChoice",
            field: "kind",
            raw,
            choices: CATALOG_KINDS,
        })
    return kind
}

/**
 * ja: search の処理です。例外は投げず、出力と終了コードにして返します。
 * en: Runs search. Never throws; returns the output and the exit code.
 */
export const runSearch = (
    kind: string,
    query: string | undefined,
    options: SearchOptions,
    language: Language,
): CommandResult => {
    try {
        const entries = searchCatalog(parseKind(kind), query)
        return {
            stdout:
                options.json === true
                    ? JSON.stringify(entries)
                    : entries.length === 0
                      ? messagesOf(language).output.none
                      : entries
                            .map(({ id, name }) =>
                                [
                                    id,
                                    name[language],
                                    ...LANGUAGES.filter(
                                        (other) => other !== language,
                                    ).map((other) => name[other]),
                                ].join("\t"),
                            )
                            .join("\n"),
            stderr: "",
            exitCode: EXIT_SUCCESS,
        }
    } catch (error) {
        return errorResult(error, options.json === true, language)
    }
}

export const createSearchCommand = (language: Language): Command =>
    withUsageErrors(
        new Command("search")
            .description(
                "Find the IDs by an ID, an English name or a Japanese name. Prints the ID, the name in the display language and the name in the other language, tab separated.",
            )
            .argument("<kind>", `One of ${CATALOG_KINDS.join(", ")}.`)
            .argument(
                "[query]",
                "Part of the ID or a name, ignoring loose spelling. Close IDs when nothing contains it. Every ID of the kind when left out.",
            )
            .option("--json", "Print the result and the errors as JSON.")
            .action(
                (
                    kind: string,
                    query: string | undefined,
                    options: SearchOptions,
                ) => {
                    const result = runSearch(kind, query, options, language)
                    if (result.stdout !== "") console.log(result.stdout)
                    if (result.stderr !== "") console.error(result.stderr)
                    process.exitCode = result.exitCode
                },
            ),
        language,
    )
