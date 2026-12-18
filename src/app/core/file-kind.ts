export const FILE_KIND = { Image: 'image', Video: 'video', Other: 'other' } as const;
export type FileKind = (typeof FILE_KIND)[keyof typeof FILE_KIND];

const BINARY = 'application/octet-stream';
const MAX_EXTENSION = 10;
const MAX_NAME = 120;

/** Types by extension, also used the other way round: Android does not always give a picked file its extension. */
const TYPES: Readonly<Record<string, string>> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  avif: 'image/avif',
  bmp: 'image/bmp',
  heic: 'image/heic',
  heif: 'image/heif',
  mp4: 'video/mp4',
  m4v: 'video/x-m4v',
  mov: 'video/quicktime',
  webm: 'video/webm',
  mkv: 'video/x-matroska',
  avi: 'video/x-msvideo',
  '3gp': 'video/3gpp',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  pdf: 'application/pdf',
};
/** Pictures a WebView cannot draw. */
const UNDRAWABLE: readonly string[] = ['heic', 'heif'];

export interface FileDescription {
  readonly name: string;
  readonly mime: string;
}

/** What a file is, judged by its name: that also decides which program opens it. */
export class FileKinds {
  public static of(name: string): FileKind {
    const type = TYPES[FileKinds.extension(name)] ?? '';
    if (type.startsWith('image/')) return FILE_KIND.Image;
    if (type.startsWith('video/')) return FILE_KIND.Video;
    return FILE_KIND.Other;
  }

  public static isDrawable(name: string): boolean {
    return FileKinds.of(name) === FILE_KIND.Image && !UNDRAWABLE.includes(FileKinds.extension(name));
  }

  /** Programs may be shared or saved, but never started with a tap. */
  public static isSafeToOpen(name: string): boolean {
    return FileKinds.extension(name) in TYPES;
  }

  /** Completes what the phone says about a picked file. */
  public static describe(name: string, type: string): FileDescription {
    const known = TYPES[FileKinds.extension(name)];
    if (known !== undefined) return { name, mime: known };
    const extension = Object.entries(TYPES).find(([, mime]) => mime === type)?.[0];
    return { name: extension === undefined ? name : `${name}.${extension}`, mime: type || BINARY };
  }

  /**
   * What upload-api, and so MinIO's browser, is told about a file sent in one piece. Never the real name: it would be in
   * an address anyone can open. Types a browser could run, such as pages and SVG, stay binary.
   */
  public static storedAs({ name, mime }: FileDescription): FileDescription {
    const extension = FileKinds.extension(name);
    const plain = /^[a-z0-9]+$/.test(extension) && extension.length <= MAX_EXTENSION;
    return {
      name: `sillybullet.${plain ? extension : 'bin'}`,
      mime: Object.values(TYPES).includes(mime) ? mime : BINARY,
    };
  }

  public static storedPart(): FileDescription {
    return { name: 'sillybullet-part.bin', mime: BINARY };
  }

  /** A name another device chose, made safe to create on this one. */
  public static safeName(name: string): string {
    // Characters file systems refuse, and control characters
    const safe = name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').replace(/^\.+/, '_');
    return (safe === '' ? '_' : safe).slice(-MAX_NAME);
  }

  private static extension(name: string): string {
    const dot = name.lastIndexOf('.');
    return dot <= 0 ? '' : name.slice(dot + 1).toLowerCase();
  }
}
