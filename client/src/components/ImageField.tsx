import { useId, useRef, useState } from 'react';
import { ImagePlus, Trash2 } from 'lucide-react';
import { fileTypes, uploadFile, validateExtension } from '../api/upload';
import { useToast } from './feedback';

/** Image picker that uploads to Ghost and shows a preview. Works with the iOS photo picker. */
export function ImageField({
  label,
  value,
  onChange,
  aspect = '16 / 9',
  hint,
  round,
}: {
  label: string;
  value: string | null | undefined;
  onChange: (url: string | null) => void;
  aspect?: string;
  hint?: string;
  round?: boolean;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const toast = useToast();

  const pick = async (file: File | undefined) => {
    if (!file) return;
    const invalid = validateExtension('image', file.name);
    if (invalid) {
      toast.error(invalid);
      return;
    }
    setProgress(0);
    try {
      const url = await uploadFile('image', file, { onProgress: setProgress });
      onChange(url);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setProgress(null);
      if (input.current) input.current.value = '';
    }
  };

  return (
    <div className="field">
      <span className="field-label" id={`${id}-label`}>
        {label}
      </span>
      <div className={`image-field${round ? ' round' : ''}`} style={{ aspectRatio: round ? '1' : aspect }}>
        {value ? (
          <img src={value} alt="" />
        ) : (
          <button type="button" className="image-field-empty" onClick={() => input.current?.click()} aria-labelledby={`${id}-label`}>
            <ImagePlus size={28} aria-hidden />
            <span>Add image</span>
          </button>
        )}
        {progress !== null && (
          <div className="image-field-progress" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="Uploading">
            <div style={{ width: `${progress}%` }} />
          </div>
        )}
        {value && progress === null && (
          <div className="image-field-actions">
            <button type="button" className="chip" onClick={() => input.current?.click()}>
              Replace
            </button>
            <button type="button" className="chip chip-danger" onClick={() => onChange(null)} aria-label={`Remove ${label.toLowerCase()}`}>
              <Trash2 size={18} aria-hidden />
            </button>
          </div>
        )}
      </div>
      {hint && <p className="field-hint">{hint}</p>}
      <input
        ref={input}
        type="file"
        hidden
        accept={fileTypes.image.mimeTypes.join(',')}
        onChange={(e) => pick(e.target.files?.[0])}
      />
    </div>
  );
}
