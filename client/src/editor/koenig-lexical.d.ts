// Minimal typings for @tryghost/koenig-lexical 2.5.2 (the package ships none).
declare module '@tryghost/koenig-lexical' {
  import type { ComponentType, ReactNode } from 'react';

  export interface KoenigComposerProps {
    initialEditorState?: string;
    fileUploader?: unknown;
    cardConfig?: unknown;
    darkMode?: boolean;
    isTKEnabled?: boolean;
    onError?: (error: unknown) => void;
    nodes?: unknown[];
    children?: ReactNode;
  }
  export interface KoenigEditorProps {
    onChange?: (serializedState: unknown) => void;
    placeholderText?: string;
    registerAPI?: (api: never) => void;
    cursorDidExitAtTop?: () => void;
    darkMode?: boolean;
    inheritStyles?: boolean;
    children?: ReactNode;
  }
  export const KoenigComposer: ComponentType<KoenigComposerProps>;
  export const KoenigEditor: ComponentType<KoenigEditorProps>;
  export const WordCountPlugin: ComponentType<{ onChange: (count: number) => void }>;
  export const SelectionWordCountPlugin: ComponentType<{ onChange: (count: number | null) => void }>;
  export const TKCountPlugin: ComponentType<{ onChange: (count: number) => void }>;
  export const DEFAULT_NODES: unknown[];
  export const MINIMAL_NODES: unknown[];
}

declare module '@tryghost/koenig-lexical/style.css';
