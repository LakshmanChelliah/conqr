export function MissingPartyHost() {
  return (
    <div className="rounded-xl border border-[color:var(--wax-red)]/45 bg-[color:var(--wax-red)]/10 p-6 text-base text-[color:var(--ink-strong)] md:text-sm">
      Set{" "}
      <code className="font-mono text-[color:var(--wax-red)]">NEXT_PUBLIC_PARTYKIT_HOST</code> in{" "}
      <code className="font-mono text-[color:var(--wax-red)]">.env.local</code> (see{" "}
      <code className="font-mono text-[color:var(--wax-red)]">.env.example</code>).
    </div>
  );
}
