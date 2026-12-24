import { inspect } from 'node:util';

function formatError(error) {
    if (!error) {
        return 'Unknown error';
    }

    const output = [];

    if (error.stack) {
        output.push(error.stack);
    } else {
        output.push(
            inspect(error, {
                depth: 10,
                colors: false
            })
        );
    }

    if (
        error.expected !== undefined ||
        error.actual !== undefined
    ) {
        output.push(
            `Expected: ${inspect(error.expected, {
                depth: 10,
                colors: false
            })}`
        );

        output.push(
            `Actual: ${inspect(error.actual, {
                depth: 10,
                colors: false
            })}`
        );
    }

    if (error.cause) {
        output.push('\nCaused by:');
        output.push(formatError(error.cause));
    }

    return output.join('\n');
}

export default async function* (source) {
    let summary;

    for await (const event of source) {
        if (event.type === 'test:fail') {
            const { name, file, line, column, details } = event.data;

            const error = details?.error;

            if (details?.type === 'suite') {
                continue;
            }

            yield '\n========================================\n';
            yield `❌ FAIL: ${name}\n`;
            yield `📁 File: ${file ?? 'Unknown'}\n`;
            yield `📍 Line: ${line ?? 'Unknown'}\n`;
            yield `📍 Column: ${column ?? 'Unknown'}\n`;
            yield '----------------------------------------\n';
            yield `${formatError(error)}\n`;
            yield '========================================\n';
        }

        if (
            event.type === 'test:summary' &&
            event.data.file === undefined
        ) {
            summary = event.data;
        }
    }

    if (summary) {
        const { counts, duration_ms } = summary;

        yield '\n========== TEST SUMMARY ==========\n';
        yield `Total:     ${counts.tests}\n`;
        yield `Passed:    ${counts.passed}\n`;
        yield `Failed:    ${counts.failed}\n`;
        yield `Suites:    ${counts.suites}\n`;
        yield `Cancelled: ${counts.cancelled}\n`;
        yield `Skipped:   ${counts.skipped}\n`;
        yield `Todo:      ${counts.todo}\n`;
        yield `Duration:  ${(duration_ms / 1000).toFixed(2)}s\n`;
        yield '==================================\n';
    }
}