export interface DemuxedSample {
  offset: number;
  size: number;
  timestampUs: number;
  durationUs: number;
  isKeyframe: boolean;
}

export interface DemuxedVideoTrack {
  codec: string;
  width: number;
  height: number;
  description: Uint8Array;
  durationSeconds: number;
  samples: DemuxedSample[];
}

interface Mp4Box {
  type: string;
  start: number;
  dataStart: number;
  end: number;
}

function readFourCC(bytes: Uint8Array, offset: number): string {
  return String.fromCharCode(
    bytes[offset],
    bytes[offset + 1],
    bytes[offset + 2],
    bytes[offset + 3]
  );
}

function readUint64(view: DataView, offset: number): number {
  const high = view.getUint32(offset, false);
  const low = view.getUint32(offset + 4, false);
  return high * 4294967296 + low;
}

function iterBoxes(
  bytes: Uint8Array,
  view: DataView,
  start: number,
  end: number
): Mp4Box[] {
  const boxes: Mp4Box[] = [];
  let pos = start;
  while (pos + 8 <= end) {
    let size = view.getUint32(pos, false);
    const type = readFourCC(bytes, pos + 4);
    let headerSize = 8;
    if (size === 1) {
      if (pos + 16 > end) break;
      size = readUint64(view, pos + 8);
      headerSize = 16;
    } else if (size === 0) {
      size = end - pos;
    }
    if (size < headerSize || pos + size > end) break;
    boxes.push({
      type,
      start: pos,
      dataStart: pos + headerSize,
      end: pos + size,
    });
    pos += size;
  }
  return boxes;
}

function findBox(
  bytes: Uint8Array,
  view: DataView,
  start: number,
  end: number,
  targetType: string
): Mp4Box | null {
  for (const box of iterBoxes(bytes, view, start, end)) {
    if (box.type === targetType) return box;
  }
  return null;
}

function toHex2(value: number): string {
  return value.toString(16).padStart(2, "0");
}

/**
 * Lightweight ISO BMFF (MP4) demuxer for H.264 (avc1/avc3) video tracks.
 * Supports both 32-bit `stco` and 64-bit `co64` chunk offsets and optional `ctts`.
 */
export function demuxMp4VideoTrack(buffer: ArrayBuffer): DemuxedVideoTrack {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);

  const moov = findBox(bytes, view, 0, bytes.byteLength, "moov");
  if (!moov) {
    throw new Error("MP4 moov atom not found");
  }

  const traks = iterBoxes(bytes, view, moov.dataStart, moov.end).filter(
    (b) => b.type === "trak"
  );

  for (const trak of traks) {
    const mdia = findBox(bytes, view, trak.dataStart, trak.end, "mdia");
    if (!mdia) continue;

    const hdlr = findBox(bytes, view, mdia.dataStart, mdia.end, "hdlr");
    if (!hdlr || hdlr.dataStart + 12 > hdlr.end) continue;
    const handlerType = readFourCC(bytes, hdlr.dataStart + 8);
    if (handlerType !== "vide") continue;

    const mdhd = findBox(bytes, view, mdia.dataStart, mdia.end, "mdhd");
    if (!mdhd || mdhd.dataStart + 4 > mdhd.end) {
      throw new Error("MP4 mdhd atom not found");
    }
    const mdhdVersion = bytes[mdhd.dataStart];
    const mdhdMinBytes = mdhdVersion === 1 ? 32 : 20;
    if (mdhd.dataStart + mdhdMinBytes > mdhd.end) {
      throw new Error("MP4 mdhd atom truncated");
    }
    const timescale =
      mdhdVersion === 1
        ? view.getUint32(mdhd.dataStart + 20, false)
        : view.getUint32(mdhd.dataStart + 12, false);
    if (timescale <= 0) {
      throw new Error("Invalid MP4 video timescale");
    }
    const mdhdDuration =
      mdhdVersion === 1
        ? readUint64(view, mdhd.dataStart + 24)
        : view.getUint32(mdhd.dataStart + 16, false);

    const minf = findBox(bytes, view, mdia.dataStart, mdia.end, "minf");
    if (!minf) throw new Error("MP4 minf atom not found");
    const stbl = findBox(bytes, view, minf.dataStart, minf.end, "stbl");
    if (!stbl) throw new Error("MP4 stbl atom not found");

    const stsd = findBox(bytes, view, stbl.dataStart, stbl.end, "stsd");
    if (!stsd || stsd.dataStart + 16 > stsd.end) {
      throw new Error("MP4 stsd atom not found");
    }
    const entryBox = iterBoxes(bytes, view, stsd.dataStart + 8, stsd.end)[0];
    if (!entryBox || (entryBox.type !== "avc1" && entryBox.type !== "avc3")) {
      throw new Error(`Unsupported MP4 video codec entry: ${entryBox?.type ?? "none"}`);
    }

    const width = view.getUint16(entryBox.start + 32, false);
    const height = view.getUint16(entryBox.start + 34, false);
    const avccBox = findBox(bytes, view, entryBox.start + 86, entryBox.end, "avcC");
    if (!avccBox || avccBox.end - avccBox.dataStart < 5) {
      throw new Error("MP4 avcC configuration box not found");
    }

    const description = bytes.slice(avccBox.dataStart, avccBox.end);
    const codec = `${entryBox.type}.${toHex2(description[1])}${toHex2(
      description[2]
    )}${toHex2(description[3])}`;

    // Sample sizes (stsz)
    const stsz = findBox(bytes, view, stbl.dataStart, stbl.end, "stsz");
    if (!stsz || stsz.dataStart + 12 > stsz.end) {
      throw new Error("MP4 stsz atom not found");
    }
    const constantSize = view.getUint32(stsz.dataStart + 4, false);
    const sampleCount = view.getUint32(stsz.dataStart + 8, false);
    if (constantSize === 0 && stsz.dataStart + 12 + sampleCount * 4 > stsz.end) {
      throw new Error("MP4 stsz sample table truncated");
    }
    const sampleSizes = new Uint32Array(sampleCount);
    if (constantSize > 0) {
      sampleSizes.fill(constantSize);
    } else {
      for (let i = 0; i < sampleCount; i += 1) {
        sampleSizes[i] = view.getUint32(stsz.dataStart + 12 + i * 4, false);
      }
    }

    // Decoding durations (stts)
    const stts = findBox(bytes, view, stbl.dataStart, stbl.end, "stts");
    if (!stts || stts.dataStart + 8 > stts.end) {
      throw new Error("MP4 stts atom not found");
    }
    const sttsCount = view.getUint32(stts.dataStart + 4, false);
    if (stts.dataStart + 8 + sttsCount * 8 > stts.end) {
      throw new Error("MP4 stts table truncated");
    }
    const sampleDurations = new Uint32Array(sampleCount);
    let sampleIdx = 0;
    for (let i = 0; i < sttsCount; i += 1) {
      const count = view.getUint32(stts.dataStart + 8 + i * 8, false);
      const delta = view.getUint32(stts.dataStart + 12 + i * 8, false);
      for (let j = 0; j < count && sampleIdx < sampleCount; j += 1) {
        sampleDurations[sampleIdx] = delta;
        sampleIdx += 1;
      }
    }

    // Optional composition time offsets (ctts)
    const ctts = findBox(bytes, view, stbl.dataStart, stbl.end, "ctts");
    const cttsOffsets = new Int32Array(sampleCount);
    if (ctts && ctts.dataStart + 8 <= ctts.end) {
      const cttsVersion = bytes[ctts.dataStart];
      const cttsCount = view.getUint32(ctts.dataStart + 4, false);
      if (ctts.dataStart + 8 + cttsCount * 8 > ctts.end) {
        throw new Error("MP4 ctts table truncated");
      }
      let idx = 0;
      for (let i = 0; i < cttsCount; i += 1) {
        const count = view.getUint32(ctts.dataStart + 8 + i * 8, false);
        const offsetVal =
          cttsVersion === 1
            ? view.getInt32(ctts.dataStart + 12 + i * 8, false)
            : view.getUint32(ctts.dataStart + 12 + i * 8, false);
        for (let j = 0; j < count && idx < sampleCount; j += 1) {
          cttsOffsets[idx] = offsetVal;
          idx += 1;
        }
      }
    }

    // Keyframes (stss): 1-based sample indices; if absent, every sample is a keyframe
    const stss = findBox(bytes, view, stbl.dataStart, stbl.end, "stss");
    const keyframeSet = new Set<number>();
    const hasStss = Boolean(stss);
    if (stss) {
      if (stss.dataStart + 8 > stss.end) {
        throw new Error("MP4 stss atom truncated");
      }
      const stssCount = view.getUint32(stss.dataStart + 4, false);
      if (stss.dataStart + 8 + stssCount * 4 > stss.end) {
        throw new Error("MP4 stss table truncated");
      }
      for (let i = 0; i < stssCount; i += 1) {
        keyframeSet.add(view.getUint32(stss.dataStart + 8 + i * 4, false) - 1);
      }
    }

    // Chunk offsets (stco or co64)
    const stco = findBox(bytes, view, stbl.dataStart, stbl.end, "stco");
    const co64 = findBox(bytes, view, stbl.dataStart, stbl.end, "co64");
    const chunkOffsets: number[] = [];
    if (stco) {
      if (stco.dataStart + 8 > stco.end) {
        throw new Error("MP4 stco atom truncated");
      }
      const count = view.getUint32(stco.dataStart + 4, false);
      if (stco.dataStart + 8 + count * 4 > stco.end) {
        throw new Error("MP4 stco table truncated");
      }
      for (let i = 0; i < count; i += 1) {
        chunkOffsets.push(view.getUint32(stco.dataStart + 8 + i * 4, false));
      }
    } else if (co64) {
      if (co64.dataStart + 8 > co64.end) {
        throw new Error("MP4 co64 atom truncated");
      }
      const count = view.getUint32(co64.dataStart + 4, false);
      if (co64.dataStart + 8 + count * 8 > co64.end) {
        throw new Error("MP4 co64 table truncated");
      }
      for (let i = 0; i < count; i += 1) {
        chunkOffsets.push(readUint64(view, co64.dataStart + 8 + i * 8));
      }
    } else {
      throw new Error("MP4 chunk offset table (stco/co64) not found");
    }

    // Sample-to-chunk mapping (stsc)
    const stsc = findBox(bytes, view, stbl.dataStart, stbl.end, "stsc");
    if (!stsc || stsc.dataStart + 8 > stsc.end) {
      throw new Error("MP4 stsc atom not found");
    }
    const stscCount = view.getUint32(stsc.dataStart + 4, false);
    if (stsc.dataStart + 8 + stscCount * 12 > stsc.end) {
      throw new Error("MP4 stsc table truncated");
    }
    const stscEntries: Array<{ firstChunk: number; samplesPerChunk: number }> = [];
    for (let i = 0; i < stscCount; i += 1) {
      stscEntries.push({
        firstChunk: view.getUint32(stsc.dataStart + 8 + i * 12, false),
        samplesPerChunk: view.getUint32(stsc.dataStart + 12 + i * 12, false),
      });
    }

    const samples: DemuxedSample[] = [];
    let currentSample = 0;
    let dts = 0;
    let stscIdx = 0;

    for (let chunkIdx = 0; chunkIdx < chunkOffsets.length; chunkIdx += 1) {
      const chunkNumber = chunkIdx + 1;
      while (
        stscIdx + 1 < stscEntries.length &&
        stscEntries[stscIdx + 1].firstChunk <= chunkNumber
      ) {
        stscIdx += 1;
      }
      const samplesInChunk = stscEntries[stscIdx]?.samplesPerChunk ?? 0;
      let byteOffset = chunkOffsets[chunkIdx];

      for (let s = 0; s < samplesInChunk && currentSample < sampleCount; s += 1) {
        const size = sampleSizes[currentSample];
        if (byteOffset < 0 || byteOffset + size > bytes.byteLength) {
          throw new Error("MP4 sample exceeds buffer bounds");
        }
        const duration = sampleDurations[currentSample];
        const pts = dts + cttsOffsets[currentSample];
        samples.push({
          offset: byteOffset,
          size,
          timestampUs: Math.round((pts / timescale) * 1_000_000),
          durationUs: Math.round((duration / timescale) * 1_000_000),
          isKeyframe: hasStss ? keyframeSet.has(currentSample) : true,
        });
        byteOffset += size;
        dts += duration;
        currentSample += 1;
      }
    }

    if (samples.length !== sampleCount) {
      throw new Error(
        `MP4 demux mismatch: decoded ${samples.length} of ${sampleCount} samples`
      );
    }

    return {
      codec,
      width,
      height,
      description,
      durationSeconds: timescale > 0 ? mdhdDuration / timescale : 0,
      samples,
    };
  }

  throw new Error("No video track found in MP4");
}
