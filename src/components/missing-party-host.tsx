export function MissingPartyHost() {
  return (
    <div className="rounded-xl border border-red-500/30 bg-red-950/40 p-6 text-base text-red-200 backdrop-blur-md md:text-sm">
      Set <code className="font-mono text-red-100">NEXT_PUBLIC_PARTYKIT_HOST</code> in{" "}
      <code className="font-mono text-red-100">.env.local</code> (see{" "}
      <code className="font-mono text-red-100">.env.example</code>).
    </div>
  );
}
