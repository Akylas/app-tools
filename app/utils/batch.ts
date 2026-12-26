export function chunk<T>(array: T[], size) {
    return Array.from<T, T[]>({ length: Math.ceil(array.length / size) }, (value, index) => array.slice(index * size, index * size + size));
}

export type BatchHander<T, U> = (T, index: number) => Promise<U>;
export async function doInBatch<T, U = any>(array: T[], handler: BatchHander<T, U>, chunkSize: number = 5) {
    const chunks = chunk(array, chunkSize);
    const result: U[] = [];
    // we use allSettled to wait for all even if one failed
    // that way we are sure we are finished on error and we can handle things correctly
    const promises = chunks.map((chunkItems, chunkIndex) => () => Promise.allSettled(chunkItems.map((value, itemIndex) => handler(value, chunkIndex * chunkSize + itemIndex))));
    for (let index = 0; index < promises.length; index++) {
        const subResult = await promises[index]();
        const firstError = subResult.find((settled) => settled.status === 'rejected')?.['reason'];
        if (firstError) {
            throw firstError;
        }
        const values: U[] = subResult.map((settled) => settled['value']);
        result.push(...values);
    }
    return result;
}
