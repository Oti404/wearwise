'use strict';

/**
 * Metadata stripping on hand-built JPEG and WebP files. Pure functions: no database needed.
 */

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { stripImageMetadata, readOrientation } = require('../../services/imageMetadata');

const segment = (marker, payload) => {
  const head = Buffer.from([0xff, marker, 0, 0]);
  head.writeUInt16BE(payload.length + 2, 2);
  return Buffer.concat([head, payload]);
};

/** Little-endian EXIF with Orientation and a GPS IFD holding a latitude reference "N". */
function exifPayload(orientation) {
  const tiff = Buffer.alloc(8 + 2 + 24 + 4 + 2 + 12 + 4);
  tiff.write('II', 0, 'binary');
  tiff.writeUInt16LE(42, 2);
  tiff.writeUInt32LE(8, 4);
  tiff.writeUInt16LE(2, 8); // IFD0: two entries
  tiff.writeUInt16LE(0x0112, 10); tiff.writeUInt16LE(3, 12); tiff.writeUInt32LE(1, 14); tiff.writeUInt16LE(orientation, 18);
  const gpsIfd = 8 + 2 + 24 + 4;
  tiff.writeUInt16LE(0x8825, 22); tiff.writeUInt16LE(4, 24); tiff.writeUInt32LE(1, 26); tiff.writeUInt32LE(gpsIfd, 30);
  tiff.writeUInt32LE(0, 34);
  tiff.writeUInt16LE(1, gpsIfd); // GPS IFD: GPSLatitudeRef = "N"
  tiff.writeUInt16LE(0x0001, gpsIfd + 2); tiff.writeUInt16LE(2, gpsIfd + 4); tiff.writeUInt32LE(2, gpsIfd + 6); tiff.write('N\0', gpsIfd + 10, 'binary');
  return Buffer.concat([Buffer.from('Exif\0\0', 'binary'), tiff]);
}

const SOI = Buffer.from([0xff, 0xd8]);
const APP0 = segment(0xe0, Buffer.from('JFIF\0\x01\x01\0\0\x01\0\x01\0\0', 'binary'));
const XMP = segment(0xe1, Buffer.from('http://ns.adobe.com/xap/1.0/\0<x:xmpmeta>secret</x:xmpmeta>', 'binary'));
const COMMENT = segment(0xfe, Buffer.from('taken at home', 'latin1'));
const DQT = segment(0xdb, Buffer.alloc(65, 1));
const SCAN = Buffer.from([0xff, 0xda, 0x00, 0x02, 0x12, 0x34, 0x56, 0xff, 0xd9]);

describe('imageMetadata', () => {
  it('should drop EXIF GPS, XMP and comments from a JPEG but keep the orientation', () => {
    const jpeg = Buffer.concat([SOI, APP0, segment(0xe1, exifPayload(6)), XMP, COMMENT, DQT, SCAN]);
    const out = stripImageMetadata(jpeg, 'jpg');

    assert.ok(!out.includes(Buffer.from('xmpmeta')));
    assert.ok(!out.includes(Buffer.from('taken at home')));
    assert.ok(!out.includes(Buffer.from([0x25, 0x88])), 'GPS IFD pointer tag must be gone');
    assert.ok(out.subarray(0, 2).equals(SOI));
    assert.ok(out.subarray(2, 2 + APP0.length).equals(APP0), 'JFIF stays first');
    assert.ok(out.includes(DQT) && out.subarray(out.length - SCAN.length).equals(SCAN));

    const exifAt = out.indexOf(Buffer.from('Exif\0\0', 'binary'));
    assert.ok(exifAt > 0);
    assert.equal(readOrientation(out.subarray(exifAt)), 6);
  });

  it('should not add an EXIF block when the orientation is normal', () => {
    const jpeg = Buffer.concat([SOI, segment(0xe1, exifPayload(1)), DQT, SCAN]);
    assert.deepEqual(stripImageMetadata(jpeg, 'jpg'), Buffer.concat([SOI, DQT, SCAN]));
  });

  it('should reject a truncated JPEG', () => {
    const jpeg = Buffer.concat([SOI, APP0, DQT.subarray(0, 10)]);
    assert.throws(() => stripImageMetadata(jpeg, 'jpg'), { statusCode: 400 });
  });

  it('should drop EXIF and XMP chunks from a WebP and fix the header', () => {
    const chunk = (fourcc, data) => {
      const head = Buffer.alloc(8);
      head.write(fourcc, 0, 'latin1');
      head.writeUInt32LE(data.length, 4);
      return Buffer.concat([head, data, Buffer.alloc(data.length % 2)]);
    };
    const vp8x = chunk('VP8X', Buffer.from([0x0c, 0, 0, 0, 0, 0, 0, 0, 0, 0]));
    const image = chunk('VP8L', Buffer.from([0x2f, 0, 0, 0, 0]));
    const body = Buffer.concat([vp8x, image, chunk('EXIF', exifPayload(1)), chunk('XMP ', Buffer.from('secret'))]);
    const riff = Buffer.alloc(12);
    riff.write('RIFF', 0, 'latin1');
    riff.writeUInt32LE(4 + body.length, 4);
    riff.write('WEBP', 8, 'latin1');

    const out = stripImageMetadata(Buffer.concat([riff, body]), 'webp');
    assert.ok(!out.includes(Buffer.from('EXIF')) && !out.includes(Buffer.from('secret')));
    assert.equal(out.readUInt32LE(4), out.length - 8);
    assert.equal(out[20] & 0x0c, 0, 'EXIF/XMP flags cleared');
    assert.ok(out.includes(image));
  });
});
