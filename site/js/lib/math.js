export function median(values, minimum = 1) {
  const sorted = values.filter((value) => value != null).sort((x, y) => x - y);
  if (sorted.length < minimum) return null;
  const middle = Math.floor(sorted.length / 2);
  if (sorted.length % 2) return sorted[middle];
  return (sorted[middle - 1] + sorted[middle]) / 2;
}

export function overlaps(first, second) {
  return (
    first[0] < second[2] && first[2] > second[0] && first[1] < second[3] && first[3] > second[1]
  );
}
