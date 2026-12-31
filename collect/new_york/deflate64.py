"""Expand a single Deflate64 stream from an IRS archive to its declared size."""

from zipfile import BadZipFile

CODE_ORDER = (16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15)
LENGTH_BASES = (
    3,
    4,
    5,
    6,
    7,
    8,
    9,
    10,
    11,
    13,
    15,
    17,
    19,
    23,
    27,
    31,
    35,
    43,
    51,
    59,
    67,
    83,
    99,
    115,
    131,
    163,
    195,
    227,
    3,
)


class Bits:
    def __init__(self, data):
        self.data = data
        self.position = 0

    def take(self, width):
        start, shift = divmod(self.position, 8)
        self.position += width
        if self.position > 8 * len(self.data):
            raise BadZipFile("Truncated stream")
        value = int.from_bytes(self.data[start : start + 3], "little")
        return (value >> shift) & ((1 << width) - 1)


def codes(widths):
    # Canonical Huffman codes are assigned by width, then by symbol number.
    table = {}
    code = 0
    for width in range(1, 16):
        code <<= 1
        for symbol, length in enumerate(widths):
            if length == width:
                table[width, code] = symbol
                code += 1
    return table


def symbol(bits, table):
    code = 0
    for width in range(1, 16):
        code = (code << 1) | bits.take(1)
        if (width, code) in table:
            return table[width, code]
    raise BadZipFile("Invalid Huffman code")


def dynamic_tables(bits):
    literals = bits.take(5) + 257
    distances = bits.take(5) + 1
    widths = [0] * 19
    for index in CODE_ORDER[: bits.take(4) + 4]:
        widths[index] = bits.take(3)
    alphabet = codes(widths)
    lengths = []
    while len(lengths) < literals + distances:
        value = symbol(bits, alphabet)
        if value < 16:
            lengths.append(value)
        elif value == 16 and lengths:
            lengths.extend([lengths[-1]] * (bits.take(2) + 3))
        elif value == 17:
            lengths.extend([0] * (bits.take(3) + 3))
        elif value == 18:
            lengths.extend([0] * (bits.take(7) + 11))
        else:
            raise BadZipFile("Missing previous code length")
    if len(lengths) != literals + distances:
        raise BadZipFile("Excess code lengths")
    return codes(lengths[:literals]), codes(lengths[literals:])


def copy_run(bits, output, code, distances, limit):
    # Method 9 extends length code 285 and adds two long-distance codes.
    if code > 285:
        raise BadZipFile("Invalid length")
    index = code - 257
    extra = 16 if code == 285 else max(0, index // 4 - 1)
    length = LENGTH_BASES[index] + bits.take(extra)
    distance_code = symbol(bits, distances)
    if distance_code < 4:
        distance = distance_code + 1
    else:
        extra = distance_code // 2 - 1
        distance = 1 + ((2 + distance_code % 2) << extra) + bits.take(extra)
    if distance > len(output) or len(output) + length > limit:
        raise BadZipFile("Invalid back reference")
    for _ in range(length):
        output.append(output[-distance])


def inflate(data, limit):
    bits = Bits(data)
    output = bytearray()
    final = False
    while not final:
        final = bits.take(1)
        kind = bits.take(2)
        if kind == 0:
            bits.take(-bits.position % 8)
            size = bits.take(16)
            if bits.take(16) != size ^ 65535 or len(output) + size > limit:
                raise BadZipFile("Invalid stored block")
            output.extend(bits.take(8) for _ in range(size))
            continue
        if kind == 1:
            literals = codes([8] * 144 + [9] * 112 + [7] * 24 + [8] * 8)
            distances = codes([5] * 32)
        elif kind == 2:
            literals, distances = dynamic_tables(bits)
        else:
            raise BadZipFile("Invalid block type")
        while True:
            code = symbol(bits, literals)
            if code == 256:
                break
            if code < 256:
                if len(output) >= limit:
                    raise BadZipFile("Excess output")
                output.append(code)
            else:
                copy_run(bits, output, code, distances, limit)
    return bytes(output)
