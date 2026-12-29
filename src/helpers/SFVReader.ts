import eol from 'eol';

import fs from 'node:fs/promises';
import path from 'node:path';

const crc32Reg = /\s(\w{8})$/;


const decodeSFV = (data: Buffer) => {
  if (data[0] === 0xff && data[1] === 0xfe) {
    return new TextDecoder('utf-16le').decode(data);
  }

  if (data[0] === 0xfe && data[1] === 0xff) {
    return new TextDecoder('utf-16be').decode(data);
  }

  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(data);
  } catch (error) {
    if (error.code !== 'ERR_ENCODING_INVALID_ENCODED_DATA') {
      throw error;
    }

    // A UTF-8 BOM may precede invalid UTF-8. Don't decode it as part of the filename.
    const hasBOM = data[0] === 0xef && data[1] === 0xbb && data[2] === 0xbf;
    return new TextDecoder('windows-1252').decode(hasBOM ? data.subarray(3) : data);
  }
};

const reduceContent = (reduced: { [key in string]: string }, line: string) => {
  const tokens = line.split(crc32Reg);
  if (tokens[0] && tokens.length > 1) {
    let name = tokens[0].trim();

    // Quoted filename?
    if (name.startsWith('"') && name.endsWith('"')) {
      name = name.substring(1, name.length - 1);
    }
    
    reduced[name] = tokens[1];
  }

  return reduced;
};

// Remove lines that have been commented out or contain subdirectories
const filterLines = (line: string) => {
  return line && !line.includes(';') && !line.includes('\\');
};

const SFVReader = (directoryPath: string) => {
  const content = {};

  const load = async (sfvName: string) => {
    const filePath = path.join(directoryPath, sfvName);
    const stat = await fs.stat(filePath);

    const sizeMb = stat.size / (1.0*1024.0*1024.0);
    if (sizeMb > 1) {
      throw new Error(`SFV file is too large (${sizeMb} MiB)`);
    }

    const file = decodeSFV(await fs.readFile(filePath));
    const loaded = eol.split(file)
      .filter(filterLines)
      .reduce((accumulator, element) => reduceContent(accumulator, element), {});

    if (!Object.keys(loaded).length) {
      throw new Error(`No valid lines were parsed from the SFV file`);
    }

    Object.assign(content, loaded);
  };

  return {
    load,
    content,
  };
};

export default SFVReader;
