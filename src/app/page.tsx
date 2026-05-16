export default function Home() {
  return (
    <main className="min-h-screen bg-cadence text-cadence-text antialiased">
      <section className="flex min-h-screen items-center justify-center px-6 py-20">
        <div className="w-full max-w-2xl rounded-[28px] border border-white/10 bg-[#14181D]/75 p-10 shadow-[0_40px_120px_rgba(0,0,0,0.45)] backdrop-blur-xl">
          <p className="mb-4 text-xs font-bold uppercase tracking-[0.16em] text-[#38C172]">
            Playable interpretation engine
          </p>

          <h1 className="mb-5 text-6xl font-semibold tracking-[-0.06em] text-[#F4F5F7]">
            Cadence
          </h1>

          <p className="max-w-xl text-lg leading-relaxed text-[#F4F5F7]/70">
            A music intelligence workspace that helps musicians turn audio into
            playable chord interpretations, with clear confidence signals,
            setup assumptions, and human review where it matters.
          </p>

          <div className="mt-8 flex flex-wrap gap-3">
            <span className="rounded-full border border-[#38C172]/30 bg-[#38C172]/10 px-4 py-2 text-sm font-semibold text-[#38C172]">
              High confidence
            </span>

            <span className="rounded-full border border-[#B9782A]/35 bg-[#B9782A]/10 px-4 py-2 text-sm font-semibold text-[#B9782A]">
              Needs review
            </span>

            <span className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm font-semibold text-[#F4F5F7]/75">
              Capo 4 detected
            </span>
          </div>
        </div>
      </section>
    </main>
  );
}