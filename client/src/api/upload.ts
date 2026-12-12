import { apiUrl, getAcceptVersion, GhostError } from './client';

// Mirrors Ghost Admin's koenigFileUploadTypes (clients/admin-x-framework/src/hooks/use-koenig-file-upload.ts).
export const fileTypes = {
  image: {
    mimeTypes: ['image/gif', 'image/jpg', 'image/jpeg', 'image/png', 'image/svg+xml', 'image/webp'],
    extensions: ['gif', 'jpg', 'jpeg', 'png', 'svg', 'svgz', 'webp'],
    endpoint: '/images/upload/',
    method: 'POST',
    resourceName: 'images',
  },
  video: {
    mimeTypes: ['video/mp4', 'video/webm', 'video/ogg'],
    extensions: ['mp4', 'webm', 'ogv'],
    endpoint: '/media/upload/',
    method: 'POST',
    resourceName: 'media',
  },
  audio: {
    mimeTypes: ['audio/mp3', 'audio/mpeg', 'audio/ogg', 'audio/wav', 'audio/vnd.wav', 'audio/wave', 'audio/x-wav', 'audio/mp4', 'audio/x-m4a'],
    extensions: ['mp3', 'wav', 'ogg', 'm4a'],
    endpoint: '/media/upload/',
    method: 'POST',
    resourceName: 'media',
  },
  mediaThumbnail: {
    mimeTypes: ['image/gif', 'image/jpg', 'image/jpeg', 'image/png', 'image/webp'],
    extensions: ['gif', 'jpg', 'jpeg', 'png', 'webp'],
    endpoint: '/media/thumbnail/upload/',
    method: 'PUT', // Ghost Admin uses PUT here, not POST
    resourceName: 'media',
  },
  file: {
    mimeTypes: [] as string[],
    extensions: [] as string[],
    endpoint: '/files/upload/',
    method: 'POST',
    resourceName: 'files',
  },
} as const;

export type UploadType = keyof typeof fileTypes;

/** Upload one file with progress via XHR (fetch has no upload progress). */
export function uploadFile(
  type: UploadType,
  file: File | Blob,
  opts: { fileName?: string; formData?: Record<string, string | Blob>; onProgress?: (pct: number) => void } = {},
): Promise<string> {
  const spec = fileTypes[type];
  return new Promise((resolve, reject) => {
    const form = new FormData();
    const name = opts.fileName || (file instanceof File ? file.name : 'upload');
    form.append('file', file, name);
    for (const [k, v] of Object.entries(opts.formData || {})) form.append(k, v);

    const xhr = new XMLHttpRequest();
    xhr.open(spec.method, apiUrl(spec.endpoint));
    xhr.withCredentials = true;
    xhr.setRequestHeader('Accept-Version', getAcceptVersion());
    xhr.setRequestHeader('Accept', 'application/json');
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) opts.onProgress?.(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onerror = () => reject(new GhostError(0, "You're offline. The upload didn't finish."));
    xhr.onload = () => {
      let body: Record<string, unknown> | null = null;
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        /* ignore */
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        const list = body?.[spec.resourceName] as Array<{ url: string }> | undefined;
        if (list?.[0]?.url) return resolve(list[0].url);
        return reject(new GhostError(xhr.status, 'Upload finished but Ghost returned no URL.'));
      }
      const first = (body?.errors as Array<{ message?: string; context?: string }> | undefined)?.[0];
      const msg = first?.context || first?.message || (xhr.status === 413 ? 'That file is too large to upload.' : 'Upload failed. Try again.');
      reject(new GhostError(xhr.status, msg));
    };
    xhr.send(form);
  });
}

export function validateExtension(type: UploadType, name: string): string | null {
  if (type === 'file') return null;
  const exts = fileTypes[type].extensions as readonly string[];
  const ext = /(?:\.([^.]+))?$/.exec(name)?.[1]?.toLowerCase();
  if (!ext || !exts.includes(ext)) {
    return `That file type isn't supported. Use ${exts.map((e) => '.' + e.toUpperCase()).join(', ')}.`;
  }
  return null;
}
