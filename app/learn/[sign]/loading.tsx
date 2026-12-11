export default function Loading() {
  return (
    <div className="mx-auto max-w-6xl px-5 py-10" aria-busy="true">
      <div className="h-4 w-16 rounded bg-mist" />
      <div className="mt-4 grid gap-10 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div className="plate aspect-square rounded-[28px] border border-line" />
        <div className="h-32 w-40 rounded-2xl bg-mist" />
      </div>
    </div>
  );
}
