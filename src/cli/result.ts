export const EXIT_SUCCESS = 0
export const EXIT_FAILURE = 1

export interface CommandResult {
    stdout: string
    stderr: string
    exitCode: number
}
