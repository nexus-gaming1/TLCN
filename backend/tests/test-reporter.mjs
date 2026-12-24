import { Readable } from 'node:stream';
import { spec } from 'node:test/reporters';

export default async function* (source) {
    const reporter = new spec();

    Readable.from(source, { objectMode: true })
        .pipe(reporter);

    let buffer = '';
    let showSummary = false;

    for await (const chunk of reporter) {
        buffer += chunk.toString();

        const lines = buffer.split('\n');
        buffer = lines.pop();

        for (const line of lines) {
            const plain = line.replace(
                /\x1B\[[0-9;]*m/g,
                ''
            ).trim();

            // Bắt đầu từ phần summary của Node.js
            if (
                /^ℹ\s+(tests|suites|pass|fail|cancelled|skipped|todo|duration_ms)\b/.test(plain)
            ) {
                showSummary = true;
            }

            if (showSummary) {
                yield `${line}\n`;
            }
        }
    }

    if (showSummary && buffer) {
        yield buffer;
    }
}