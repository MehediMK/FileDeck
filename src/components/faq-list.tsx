export type FaqEntry = {
  id: string;
  question: string;
  answer: string;
};

export function FaqList({ items }: { items: readonly FaqEntry[] }) {
  return (
    <div className="divide-y divide-border">
      {items.map((item) => (
        <details key={item.id} className="group">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 py-4 text-left font-medium text-foreground [&::-webkit-details-marker]:hidden">
            <span>{item.question}</span>
            <PlusIcon />
          </summary>
          <p className="max-w-2xl pr-8 pb-5 text-sm leading-relaxed text-muted-foreground">
            {item.answer}
          </p>
        </details>
      ))}
    </div>
  );
}

function PlusIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-45"
      fill="none"
    >
      <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}
