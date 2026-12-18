import { Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { FileViewer } from '@capacitor/file-viewer';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

interface SavedFolder {
  readonly directory: Directory;
  readonly path: string;
  /** How people know it. */
  readonly place: string;
}

/** The downloads are what the phone's Files app shows first; some Androids let apps write only into the documents. */
const SAVED_FOLDERS: readonly SavedFolder[] = [
  { directory: Directory.ExternalStorage, path: 'Download/SillyBullet', place: 'Downloads/SillyBullet' },
  { directory: Directory.Documents, path: 'SillyBullet', place: 'Documents/SillyBullet' },
];
export const SAVED_PLACE = SAVED_FOLDERS[0]?.place ?? '';

export interface SavedFile {
  readonly directory: Directory;
  readonly path: string;
  /** To tell the user. */
  readonly place: string;
}

/** Files on the phone. The only place that knows the Capacitor plugins for them; tests use a fake. */
@Injectable({ providedIn: 'root' })
export class OriginalStore {
  /** The size of a cached file, undefined when there is none. */
  public async sizeOf(path: string): Promise<number | undefined> {
    return Filesystem.stat({ path, directory: Directory.Cache }).then(
      ({ size }) => size,
      () => undefined,
    );
  }

  /** Starts an empty file, replacing an old one. */
  public async create(path: string): Promise<void> {
    await Filesystem.writeFile({ path, directory: Directory.Cache, data: '', recursive: true });
  }

  public async append(path: string, bytes: Uint8Array): Promise<void> {
    await Filesystem.appendFile({ path, directory: Directory.Cache, data: OriginalStore.toBase64(bytes) });
  }

  public async rename(from: string, to: string): Promise<void> {
    await Filesystem.rename({ from, to, directory: Directory.Cache });
  }

  public async remove(path: string): Promise<void> {
    await Filesystem.deleteFile({ path, directory: Directory.Cache }).catch(() => undefined);
  }

  /** In the phone's own program for this kind of file. */
  public async open(path: string): Promise<void> {
    if (!Capacitor.isNativePlatform()) return this.downloadInBrowser(path);
    const { uri } = await Filesystem.getUri({ path, directory: Directory.Cache });
    await FileViewer.openDocumentFromLocalPath({ path: decodeURIComponent(uri.replace('file://', '')) });
  }

  public async share(path: string): Promise<void> {
    if (!Capacitor.isNativePlatform()) return this.downloadInBrowser(path);
    const { uri } = await Filesystem.getUri({ path, directory: Directory.Cache });
    // Closing the share sheet without choosing anything is reported as an error.
    await Share.share({ files: [uri] }).catch(() => undefined);
  }

  /** Copies to the phone's downloads. */
  public async save(path: string, name: string): Promise<SavedFile> {
    if (!Capacitor.isNativePlatform()) {
      await this.downloadInBrowser(path);
      return { directory: Directory.Cache, path, place: 'the downloads of this browser' };
    }
    let failure: unknown;
    for (const folder of SAVED_FOLDERS) {
      try {
        return await this.saveIn(folder, path, name);
      } catch (error) {
        failure = error;
      }
    }
    throw failure;
  }

  public async openSaved({ path, directory }: SavedFile): Promise<void> {
    if (!Capacitor.isNativePlatform()) return;
    const { uri } = await Filesystem.getUri({ path, directory });
    await FileViewer.openDocumentFromLocalPath({ path: decodeURIComponent(uri.replace('file://', '')) });
  }

  private async saveIn({ directory, path: folder, place }: SavedFolder, path: string, name: string): Promise<SavedFile> {
    // Fails when the folder is there already.
    await Filesystem.mkdir({ path: folder, directory, recursive: true }).catch(() => undefined);
    const { files } = await Filesystem.readdir({ path: folder, directory });
    const target = `${folder}/${OriginalStore.freeName(name, files.map((file) => file.name))}`;
    await Filesystem.copy({ from: path, directory: Directory.Cache, to: target, toDirectory: directory });
    return { directory, path: target, place };
  }

  /** "film.mp4", or "film (2).mp4" when that is taken: saving never replaces another file. */
  private static freeName(name: string, taken: readonly string[]): string {
    const dot = name.lastIndexOf('.');
    const [base, extension] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ''];
    let candidate = name;
    for (let number = 2; taken.includes(candidate); number += 1) candidate = `${base} (${number})${extension}`;
    return candidate;
  }

  /** `ionic serve` on a computer has no share sheet and no documents folder. */
  private async downloadInBrowser(path: string): Promise<void> {
    const { data } = await Filesystem.readFile({ path, directory: Directory.Cache });
    const blob = data instanceof Blob ? data : await (await fetch(`data:application/octet-stream;base64,${data}`)).blob();
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = path.split('/').at(-1) ?? 'file';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  }

  private static toBase64(bytes: Uint8Array): string {
    const CALL_LIMIT = 0x8000; // arguments of one call
    let binary = '';
    for (let start = 0; start < bytes.length; start += CALL_LIMIT) {
      binary += String.fromCharCode(...bytes.subarray(start, start + CALL_LIMIT));
    }
    return btoa(binary);
  }
}
