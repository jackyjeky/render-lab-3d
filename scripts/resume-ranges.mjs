export const RESUME_FRAME_RANGES = Object.freeze([
  Object.freeze([1600, 1799]),
  Object.freeze([2200, 2399]),
  Object.freeze([2600, 2799]),
  Object.freeze([2800, 2999]),
]);

export const calculateResumeSubshards = (ranges = RESUME_FRAME_RANGES, shardSize = 40) => {
  if (!Number.isSafeInteger(shardSize) || shardSize < 1) {
    throw new Error('Resume sub-shard size must be a positive safe integer');
  }
  let previousEnd = -1;
  const subshards = [];
  for (const range of ranges) {
    if (!Array.isArray(range) || range.length !== 2) throw new Error('Resume ranges must be inclusive [start, end] pairs');
    const [start, end] = range;
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end < start || start <= previousEnd) {
      throw new Error(`Invalid or overlapping resume frame range: ${start}-${end}`);
    }
    for (let subshardStart = start; subshardStart <= end; subshardStart += shardSize) {
      subshards.push({start: subshardStart, end: Math.min(subshardStart + shardSize - 1, end)});
    }
    previousEnd = end;
  }
  return subshards;
};
