import SFVReader from 'helpers/SFVReader';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';


const readSFV = async (data: Buffer) => {
  const directory = await mkdtemp(path.join(tmpdir(), 'sfv-'));
  try {
    await writeFile(path.join(directory, 'test.sfv'), data);
    const reader = SFVReader(directory);
    await reader.load('test.sfv');
    return reader.content;
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
};

describe('SFV reader', () => {
  test('should load file', async () => {
    const reader = SFVReader(path.join(__dirname, 'data'));
    await reader.load('test.sfv');

    expect(reader.content).toEqual({
      valid1: 'f8d45d01',
      valid2: 'f8d45d01',
    });
  });

  const name = '03-kenneth_&_the_knutters-änglabåge_(änglahund)-gripp.mp3';
  const line = name + ' f8d45d01\r\n';
  const bom = Buffer.from([0xef, 0xbb, 0xbf]);
  const ansi = Buffer.from(line + 'ö-\x80.mp3 ABCD1234', 'latin1');

  test.each([
    ['UTF-8', Buffer.from(line)],
    ['UTF-8 with BOM', Buffer.from('\uFEFF' + line)],
    ['UTF-16 LE with BOM', Buffer.from('\uFEFF' + line, 'utf16le')],
    ['UTF-16 BE with BOM', Buffer.from('\uFEFF' + line, 'utf16le').swap16()],
  ] as const)('should read %s', async (_, data) => {
    expect(await readSFV(data)).toEqual({ [name]: 'f8d45d01' });
  });

  test.each([
    ['Windows-1252', ansi],
    ['Windows-1252 with a misleading UTF-8 BOM', Buffer.concat([bom, ansi])],
  ] as const)('should read %s', async (_, data) => {
    expect(await readSFV(data)).toEqual({
      [name]: 'f8d45d01',
      'ö-€.mp3': 'ABCD1234',
    });
  });

  test('should reject empty files', async () => {
    const reader = SFVReader(path.join(__dirname, 'data'));
    await expect(reader.load('empty.sfv')).rejects.toThrow('No valid lines were parsed from the SFV file');
  });

  test('should reject files without valid entries', async () => {
    const data = Buffer.from('; comment f8d45d01\nsub\\file f8d45d01\ninvalid 1234');
    await expect(readSFV(data)).rejects.toThrow('No valid lines were parsed from the SFV file');
  });
});
