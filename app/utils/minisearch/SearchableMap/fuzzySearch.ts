/* eslint-disable no-labels */
import { LEAF } from './TreeIterator';
import { RadixTree } from './types';

export type FuzzyResult<T> = [T, number];

export type FuzzyResults<T> = Map<string, FuzzyResult<T>>;

/**
 * @ignore
 */
export const fuzzySearch = <T = any>(node: RadixTree<T>, query: string, maxDistance: number): FuzzyResults<T> => {
    const results: FuzzyResults<T> = new Map();
    if (query === undefined) return results;

    // Number of columns in the Levenshtein matrix.
    const columns = query.length + 1;

    // Matching terms can never be longer than N + maxDistance.
    const maxRows = columns + maxDistance;

    // Fill first matrix row and column with numbers: 0 1 2 3 ...
    const matrix = new Uint8Array(maxRows * columns).fill(maxDistance + 1);
    for (let column = 0; column < columns; ++column) matrix[column] = column;
    for (let row = 1; row < maxRows; ++row) matrix[row * columns] = row;

    recurse(node, query, maxDistance, results, matrix, 1, columns, '');

    return results;
};

// Modified version of http://stevehanov.ca/blog/?id=114

// This builds a Levenshtein matrix for a given query and continuously updates
// it for nodes in the radix tree that fall within the given maximum edit
// distance. Keeping the same matrix around is beneficial especially for larger
// edit distances.
//
//           k   a   t   e   <-- query
//       0   1   2   3   4
//   c   1   1   2   3   4
//   a   2   2   1   2   3
//   t   3   3   2   1  [2]  <-- edit distance
//   ^
//   ^ term in radix tree, rows are added and removed as needed

const recurse = <T = any>(node: RadixTree<T>, query: string, maxDistance: number, results: FuzzyResults<T>, matrix: Uint8Array, rows: number, columns: number, prefix: string): void => {
    const offset = rows * columns;

    key: for (const key of node.keys()) {
        if (key === LEAF) {
            // We've reached a leaf node. Check if the edit distance acceptable and
            // store the result if it is.
            const distance = matrix[offset - 1];
            if (distance <= maxDistance) {
                results.set(prefix, [node.get(key), distance]);
            }
        } else {
            // Iterate over all characters in the key. Update the Levenshtein matrix
            // and check if the minimum distance in the last row is still within the
            // maximum edit distance. If it is, we can recurse over all child nodes.
            let row = rows;
            for (let pos = 0; pos < key.length; ++pos, ++row) {
                const char = key[pos];
                const thisRowOffset = columns * row;
                const prevRowOffset = thisRowOffset - columns;

                // Set the first column based on the previous row, and initialize the
                // minimum distance in the current row.
                let minDistance = matrix[thisRowOffset];

                const columnMin = Math.max(0, row - maxDistance - 1);
                const columnMax = Math.min(columns - 1, row + maxDistance);

                // Iterate over remaining columns (characters in the query).
                for (let column = columnMin; column < columnMax; ++column) {
                    const different = char !== query[column];

                    // It might make sense to only read the matrix positions used for
                    // deletion/insertion if the characters are different. But we want to
                    // avoid conditional reads for performance reasons.
                    const rpl = matrix[prevRowOffset + column] + +different;
                    const del = matrix[prevRowOffset + column + 1] + 1;
                    const ins = matrix[thisRowOffset + column] + 1;

                    const dist = (matrix[thisRowOffset + column + 1] = Math.min(rpl, del, ins));

                    if (dist < minDistance) minDistance = dist;
                }

                // Because distance will never decrease, we can stop. There will be no
                // matching child nodes.
                if (minDistance > maxDistance) {
                    continue key;
                }
            }

            recurse(node.get(key), query, maxDistance, results, matrix, row, columns, prefix + key);
        }
    }
};

export default fuzzySearch;
