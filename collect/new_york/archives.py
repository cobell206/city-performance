"""Read individual IRS ZIP members over HTTP ranges, including Deflate64 entries."""

import io
import struct
from binascii import crc32
from zipfile import BadZipFile

from collect.common import download
from collect.new_york.deflate64 import inflate


class RemoteArchive(io.RawIOBase):
    def __init__(self, url):
        self.url = url
        with download(url, method="HEAD") as response:
            self.size = int(response.headers["Content-Length"])
        self.position = 0
        self.start = 0
        self.buffer = b""

    def seekable(self):
        return True

    def readable(self):
        return True

    def tell(self):
        return self.position

    def seek(self, offset, whence=io.SEEK_SET):
        origin = (0, self.position, self.size)[whence]
        self.position = origin + offset
        if self.position < 0:
            raise ValueError("Negative archive offset")
        return self.position

    def read(self, size=-1):
        remaining = max(0, self.size - self.position)
        size = remaining if size < 0 else min(size, remaining)
        if not size:
            return b""
        offset = self.position - self.start
        if offset < 0 or offset + size > len(self.buffer):
            end = min(self.size, self.position + max(size, 16384)) - 1
            headers = {"Range": f"bytes={self.position}-{end}"}
            with download(self.url, headers=headers) as response:
                if response.status != 206:
                    raise OSError("IRS server did not honor the byte range")
                self.buffer = response.read()
            if len(self.buffer) != end - self.position + 1:
                raise OSError("Incomplete IRS archive range")
            self.start = self.position
            offset = 0
        self.position += size
        return self.buffer[offset : offset + size]


def extract(archive, name):
    entry = archive.getinfo(name)
    if entry.compress_type != 9:
        return archive.read(name)
    # zipfile can index method 9 but cannot decompress it.
    source = archive.fp
    source.seek(entry.header_offset)
    header = source.read(30)
    name_size, extra_size = struct.unpack_from("<HH", header, 26)
    source.seek(name_size + extra_size, io.SEEK_CUR)
    content = inflate(source.read(entry.compress_size), entry.file_size)
    if len(content) != entry.file_size or crc32(content) != entry.CRC:
        raise BadZipFile(name)
    return content
