'use client';

import { useRef, useState } from 'react';
import { buttonClass } from '@/components/button-link';

type FileDropProps = {
  accept: string;
  onFile?: (file: File) => void;
  onFiles?: (files: File[]) => void;
  multiple?: boolean;
  title: string;
  hint: string;
  buttonLabel: string;
  activeLabel: string;
  disabled?: boolean;
};

export function FileDrop({
  accept,
  onFile,
  onFiles,
  multiple = false,
  title,
  hint,
  buttonLabel,
  activeLabel,
  disabled = false,
}: FileDropProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [active, setActive] = useState(false);

  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();
        if (!disabled) setActive(true);
      }}
      onDragLeave={(event) => {
        event.preventDefault();
        if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
        setActive(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setActive(false);
        if (disabled) return;
        const picked = Array.from(event.dataTransfer.files);
        if (onFiles) onFiles(picked);
        else {
          const file = picked[0];
          if (file && onFile) onFile(file);
        }
      }}
      className={`rounded-card border-2 border-dashed p-6 text-center transition-colors sm:p-10 ${
        active ? 'border-primary bg-sea-100/60 dark:bg-sea-950/60' : 'border-border bg-surface'
      }`}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        aria-label={buttonLabel}
        className="sr-only"
        disabled={disabled}
        onChange={(event) => {
          const picked = Array.from(event.target.files ?? []);
          if (onFiles) onFiles(picked);
          else {
            const file = picked[0];
            if (file && onFile) onFile(file);
          }
          event.target.value = '';
        }}
      />

      <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-sea-100 text-sea-800 dark:bg-sea-950 dark:text-sea-100">
        <UploadIcon />
      </span>
      <p className="mt-4 text-base font-semibold text-foreground">{active ? activeLabel : title}</p>
      <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-muted-foreground">
        {hint}
      </p>
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={disabled}
        className={buttonClass('secondary', 'mt-5')}
      >
        {buttonLabel}
      </button>
    </div>
  );
}

function UploadIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none">
      <path
        d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5M5 15v3.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V15"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
