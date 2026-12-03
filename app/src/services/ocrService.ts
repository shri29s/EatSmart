import TextRecognition from "@react-native-ml-kit/text-recognition";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";

import { groupIntoRows, rowToPlainText, type OcrWord } from './ocrRows';

/**
 * Rotates an image by the given degrees (0/90/180/270) and returns the new URI.
 * Returns the original URI untouched when rotation is 0.
 */
export async function rotateImage(uri: string, rotationDegrees: number): Promise<string> {
    if (rotationDegrees === 0) return uri;

    const context = ImageManipulator.manipulate(uri);
    context.rotate(rotationDegrees);
    const imageRef = await context.renderAsync();
    const result = await imageRef.saveAsync({ format: SaveFormat.JPEG, compress: 1 });
    return result.uri;
}

/**
 * Runs on-device ML Kit OCR and reconstructs the text as row-ordered lines
 * (words sorted by y then x). Plain text, no column awareness — useful for
 * debugging/logging, or as a fallback when column calibration fails.
 */
export async function extractReceiptText(uri: string): Promise<string> {
    const rows = await recognizeRows(uri);
    return rows.map(rowToPlainText).join("\n");
}

// --- Column-aware structured extraction -------------------------------

export type ReceiptLineItem = {
    hsn: string;
    name: string;
    qty: string;
    rate: string;
    value: string;
    raw: string; // full row text, always kept as a fallback for the review UI
    /** true if qty * rate doesn't reconcile with the printed value — flag for user review */
    amountMismatch: boolean;
};

export type ReceiptOcrResult = {
    items: ReceiptLineItem[];
    /** false if no header row was found — columns fell back to a single "name" bucket */
    columnsCalibrated: boolean;
};

const HEADER_LABELS: { name: keyof typeof EMPTY_CELLS; pattern: RegExp }[] = [
    { name: "hsn", pattern: /^hsn$/i },
    { name: "name", pattern: /particular/i },
    { name: "qty", pattern: /qty|kg/i },
    { name: "rate", pattern: /rate/i },
    { name: "value", pattern: /value/i },
];

const EMPTY_CELLS = { hsn: "", name: "", qty: "", rate: "", value: "" };

type ColumnBound = { name: keyof typeof EMPTY_CELLS; start: number; end: number };

/**
 * Runs OCR and parses rows into columns (HSN / name / qty / rate / value)
 * by calibrating column boundaries from the printed header row's word
 * x-positions, then assigning each subsequent word to the column whose
 * x-range it falls in. Falls back to putting everything in `name` if no
 * header row can be found.
 */
export async function extractReceiptRows(uri: string): Promise<ReceiptOcrResult> {
    const rows = await recognizeRows(uri);
    const bounds = findHeaderColumnBounds(rows);

    const items = rows
        .filter((row) => !bounds || !isHeaderRow(row))
        .map((row) => rowToItem(row, bounds));

    return { items, columnsCalibrated: bounds !== null };
}

async function recognizeRows(uri: string): Promise<OcrWord[][]> {
    const ocrResult = await TextRecognition.recognize(uri);
    const words = flattenWords(ocrResult);
    const slope = estimateLineSlope(ocrResult);
    return groupIntoRows(words, slope);
}

function estimateLineSlope(ocrResult: any): number {
    const slopes: number[] = [];
    for (const block of ocrResult?.blocks ?? []) {
        for (const line of block?.lines ?? []) {
            const els = [...(line?.elements ?? [])]
                .filter((el: any) => el?.frame && typeof el.frame.left === "number" && typeof el.frame.top === "number")
                .sort((a: any, b: any) => a.frame.left - b.frame.left);
            if (els.length < 2) continue;
            const first = els[0];
            const last = els[els.length - 1];
            const h = first.frame.height ?? line.frame?.height ?? 12;
            const dx = last.frame.left - first.frame.left;
            if (dx <= h * 2) continue;
            const y1 = first.frame.top + (first.frame.height ?? h) / 2;
            const y2 = last.frame.top + (last.frame.height ?? h) / 2;
            const slope = (y2 - y1) / dx;
            if (Math.abs(slope) <= 0.35) slopes.push(slope);
        }
    }
    if (slopes.length === 0) return 0;
    slopes.sort((a, b) => a - b);
    return slopes[Math.floor(slopes.length / 2)];
}

function flattenWords(ocrResult: any): OcrWord[] {
    return ocrResult.blocks.flatMap((block: any) =>
        block.lines.flatMap((line: any) =>
            line.elements.map((el: any) => ({
                text: el.text as string,
                x: el.frame?.left ?? -1,
                y: (el.frame?.top ?? line.frame?.top ?? 0) + (el.frame?.height ?? line.frame?.height ?? 12) / 2,
                height: el.frame?.height ?? line.frame?.height ?? 12,
                width: el.frame?.width,
            }))
        )
    );
}

/** Looks for a row containing at least 3 of the 5 header labels; uses their
 *  x-positions as column anchors, with boundaries at the midpoints between them. */
function findHeaderColumnBounds(rows: OcrWord[][]): ColumnBound[] | null {
    for (const row of rows) {
        const anchors = HEADER_LABELS.map((label) => {
            const word = row.find((w) => label.pattern.test(w.text));
            return word ? { name: label.name, x: word.x } : null;
        }).filter((a): a is { name: keyof typeof EMPTY_CELLS; x: number } => a !== null);

        if (anchors.length < 3) continue;

        anchors.sort((a, b) => a.x - b.x);
        return anchors.map((a, i) => ({
            name: a.name,
            start: i === 0 ? -Infinity : (anchors[i - 1].x + a.x) / 2,
            end: i === anchors.length - 1 ? Infinity : (a.x + anchors[i + 1].x) / 2,
        }));
    }
    return null;
}

function isHeaderRow(row: OcrWord[]): boolean {
    const matches = HEADER_LABELS.filter((label) => row.some((w) => label.pattern.test(w.text)));
    return matches.length >= 3;
}

function columnFor(x: number, bounds: ColumnBound[]): keyof typeof EMPTY_CELLS {
    return bounds.find((b) => x >= b.start && x < b.end)?.name ?? "name";
}

function rowToItem(row: OcrWord[], bounds: ColumnBound[] | null): ReceiptLineItem {
    const raw = rowToPlainText(row);
    const cells: Record<keyof typeof EMPTY_CELLS, string[]> = {
        hsn: [], name: [], qty: [], rate: [], value: [],
    };

    for (const word of row) {
        const col = bounds ? columnFor(word.x, bounds) : "name";
        cells[col].push(word.text);
    }

    const qty = parseAmount(cells.qty.join(""));
    const rate = parseAmount(cells.rate.join(""));
    const value = parseAmount(cells.value.join(""));
    const amountMismatch =
        qty != null && rate != null && value != null && Math.abs(qty * rate - value) > 0.5;

    return {
        hsn: cells.hsn.join(""),
        name: cells.name.join(" ").trim() || raw,
        qty: cells.qty.join(" "),
        rate: cells.rate.join(" "),
        value: cells.value.join(" "), // always the printed value — never overwritten by qty*rate
        raw,
        amountMismatch,
    };
}

/** OCR sometimes misreads "." as "-" or ",". Best-effort numeric cleanup;
 *  returns null (never a guess) if the result isn't a plausible number. */
function parseAmount(text: string): number | null {
    if (!text) return null;
    const cleaned = text.replace(/[^\d.,-]/g, "").replace(/[,-]/g, ".");
    const parts = cleaned.split(".");
    const normalized =
        parts.length > 1 ? parts.slice(0, -1).join("") + "." + parts[parts.length - 1] : cleaned;
    const n = parseFloat(normalized);
    return Number.isFinite(n) ? n : null;
}
