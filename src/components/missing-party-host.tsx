export function MissingPartyHost() {
  return (
    <div className="parchment-surface rounded-3xl p-6">
      <h1 className="font-display text-2xl text-ink-strong">No game server set</h1>
      <p className="mt-2">
        Set <code>NEXT_PUBLIC_PARTYKIT_HOST</code> in <code>.env.local</code>. See <code>.env.example</code>.
      </p>
    </div>
  );
}
