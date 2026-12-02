type PripravenaSekceProps = {
  nadpis: string;
  popis: string;
};

/** Prázdná sekce bez provozních údajů. */
export function NaKolePripravenaSekce({ nadpis, popis }: PripravenaSekceProps) {
  return (
    <section className="space-y-2" aria-labelledby="na-kole-admin-sekce-nadpis">
      <h2 id="na-kole-admin-sekce-nadpis" className="brana-nadpis-sekce text-text">
        {nadpis}
      </h2>
      <p className="brana-text-jemny">Připravuje se.</p>
      <p className="brana-text-jemny">{popis}</p>
    </section>
  );
}
