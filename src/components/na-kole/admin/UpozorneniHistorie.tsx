/** Samostatné upozornění. Není to červená chyba neuloženého místa. */
export function UpozorneniHistorie({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <p
      className="mt-2 border-t border-text-velmiJemny/30 pt-2 text-sm font-medium text-text"
      role="status"
    >
      {text}
    </p>
  );
}
