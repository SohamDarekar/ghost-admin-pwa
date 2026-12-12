import { useId, useMemo, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { useAllTags } from '../api/hooks';
import type { Tag } from '../api/types';

type MiniTag = Pick<Tag, 'name'> & Partial<Tag>;

/** Token input with autocomplete; unknown names become new tags when the post saves. */
export function TagPicker({ value, onChange }: { value: MiniTag[]; onChange: (tags: MiniTag[]) => void }) {
  const id = useId();
  const { data: all = [] } = useAllTags();
  const [text, setText] = useState('');
  const chosen = new Set(value.map((t) => t.name.toLowerCase()));
  const term = text.trim().toLowerCase();
  const suggestions = useMemo(
    () => all.filter((t) => !chosen.has(t.name.toLowerCase()) && (!term || t.name.toLowerCase().includes(term))).slice(0, 8),
    [all, term, value], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const exact = all.some((t) => t.name.toLowerCase() === term);

  const add = (t: MiniTag) => {
    onChange([...value, t]);
    setText('');
  };
  const remove = (name: string) => onChange(value.filter((t) => t.name !== name));

  return (
    <div className="field">
      <label htmlFor={id} className="field-label">
        Tags
      </label>
      <div className="tag-input">
        {value.map((t, i) => (
          <span key={t.name} className={`tag-token${i === 0 ? ' primary' : ''}`}>
            {t.name}
            <button type="button" onClick={() => remove(t.name)} aria-label={`Remove tag ${t.name}`}>
              <X size={16} aria-hidden />
            </button>
          </span>
        ))}
        <input
          id={id}
          className="tag-input-field"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={value.length ? '' : 'Add tags'}
          autoCapitalize="words"
          enterKeyHint="done"
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ',') && term) {
              e.preventDefault();
              const match = all.find((t) => t.name.toLowerCase() === term);
              if (!chosen.has(term)) add(match ?? { name: text.trim() });
            } else if (e.key === 'Backspace' && !text && value.length) {
              remove(value[value.length - 1].name);
            }
          }}
        />
      </div>
      {(term || suggestions.length > 0) && (
        <div className="suggestions" role="listbox" aria-label="Tag suggestions">
          {suggestions.map((t) => (
            <button key={t.id} type="button" role="option" aria-selected={false} className="chip" onClick={() => add(t)}>
              {t.name}
            </button>
          ))}
          {term && !exact && !chosen.has(term) && (
            <button type="button" className="chip chip-new" onClick={() => add({ name: text.trim() })}>
              <Plus size={16} aria-hidden /> Create “{text.trim()}”
            </button>
          )}
        </div>
      )}
      <p className="field-hint">The first tag is the primary tag.</p>
    </div>
  );
}
