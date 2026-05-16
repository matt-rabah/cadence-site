"use client";

import { FormEvent, useState } from "react";
import { supabase } from "@/lib/supabase";

export default function Home() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<
    "idle" | "loading" | "success" | "duplicate" | "error"
  >("idle");

  async function handleWaitlistSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const normalizedEmail = email.trim().toLowerCase();

    if (!normalizedEmail || !normalizedEmail.includes("@")) {
      setStatus("error");
      return;
    }

    setStatus("loading");

    const { error } = await supabase.from("waitlist").insert({
      email: normalizedEmail,
      source: "homepage",
    });

    if (!error) {
      setStatus("success");
      setEmail("");
      return;
    }

    if (error.code === "23505") {
      setStatus("duplicate");
      return;
    }

    setStatus("error");
  }

  return (
    <main className="min-h-screen bg-cadence text-[#F4F5F7] antialiased">
      <section className="flex min-h-screen items-center px-6 py-16">
        <div className="mx-auto grid w-full max-w-6xl gap-14 lg:grid-cols-[1fr_0.95fr] lg:items-center">
          <div>
            <p className="mb-5 text-[12px] font-semibold uppercase leading-none tracking-[0.20em] text-[#38C172]">
              Playable interpretation engine
            </p>

            <h1 className="max-w-[680px] text-[48px] font-semibold leading-[1.08] tracking-[-0.02em] text-[#F4F5F7] md:text-[60px] lg:text-[68px]">
              From detected chords to playable songs.
            </h1>

            <p className="mt-7 max-w-[640px] text-[18px] font-normal leading-[1.65] tracking-[-0.005em] text-[#F4F5F7]/68 md:text-[20px]">
              Cadence helps musicians move from “what chord is this?” to “how do
              I actually play this?” by exposing capo, tuning, voicing, timing,
              and confidence assumptions in one workflow.
            </p>

            <div className="mt-8 flex flex-wrap gap-3">
              <a
                href="#waitlist"
                className="rounded-full bg-[#38C172] px-5 py-3 text-sm font-bold text-[#0A0C10] transition hover:bg-[#4ED184]"
              >
                Join the waitlist
              </a>

              <a
                href="#workflow"
                className="rounded-full border border-white/12 bg-white/5 px-5 py-3 text-sm font-bold text-[#F4F5F7]/85 transition hover:bg-white/10"
              >
                See the workflow
              </a>
            </div>
          </div>

          <div className="rounded-[32px] border border-white/10 bg-[#14181D]/75 p-6 shadow-[0_40px_120px_rgba(0,0,0,0.45)] backdrop-blur-xl">
            <div className="rounded-[24px] border border-white/10 bg-[#0A0C10]/70 p-5">
              <div className="mb-5 flex items-center justify-between border-b border-white/10 pb-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#F4F5F7]/45">
                    Current read
                  </p>

                  <h2 className="mt-2 text-2xl font-semibold tracking-[-0.035em]">
                    Missing You · Guitar Stem
                  </h2>
                </div>

                <span className="rounded-full border border-[#38C172]/30 bg-[#38C172]/10 px-3 py-1 text-xs font-bold text-[#38C172]">
                  High confidence
                </span>
              </div>

              <div className="space-y-3">
                {[
                  ["Setup", "Capo 4 · standard tuning"],
                  ["Likely shape family", "G · D · Em · C"],
                  ["Output", "Playable first draft"],
                  ["Review flag", "Possible suspended color"],
                ].map(([label, value]) => (
                  <div
                    key={label}
                    className="flex items-center justify-between rounded-2xl border border-white/8 bg-white/[0.035] px-4 py-3"
                  >
                    <span className="text-sm text-[#F4F5F7]/45">
                      {label}
                    </span>

                    <span className="text-sm font-semibold text-[#F4F5F7]/85">
                      {value}
                    </span>
                  </div>
                ))}
              </div>

              <div className="mt-5 grid grid-cols-4 gap-2">
                {["G", "D/F#", "Em", "Cadd9"].map((chord) => (
                  <div
                    key={chord}
                    className="rounded-2xl border border-white/10 bg-white/[0.04] px-3 py-5 text-center text-lg font-semibold"
                  >
                    {chord}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="workflow" className="border-t border-white/10 px-6 py-24">
        <div className="mx-auto max-w-6xl">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#38C172]">
            Workflow
          </p>

          <h2 className="mt-4 max-w-3xl text-4xl font-semibold tracking-[-0.035em] md:text-5xl">
            Built around the decisions musicians actually need to make.
          </h2>

          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {[
              [
                "Upload audio",
                "Start from a song, stem, rehearsal clip, or reference recording.",
              ],
              [
                "Confirm setup",
                "Review capo, tuning, likely shapes, and confidence before trusting the chart.",
              ],
              [
                "Export playable chart",
                "Move from detected chords to a practical first draft you can play.",
              ],
            ].map(([title, body]) => (
              <div
                key={title}
                className="rounded-[28px] border border-white/10 bg-[#14181D]/65 p-6"
              >
                <h3 className="text-xl font-semibold tracking-[-0.02em]">
                  {title}
                </h3>

                <p className="mt-4 leading-relaxed text-[#F4F5F7]/62">
                  {body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="waitlist" className="border-t border-white/10 px-6 py-24">
        <div className="mx-auto max-w-3xl rounded-[32px] border border-white/10 bg-[#14181D]/70 p-8 text-center shadow-[0_40px_120px_rgba(0,0,0,0.35)] md:p-12">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#38C172]">
            Early access
          </p>

          <h2 className="mt-4 text-4xl font-semibold tracking-[-0.035em]">
            Join the Cadence waitlist.
          </h2>

          <p className="mx-auto mt-5 max-w-xl leading-relaxed text-[#F4F5F7]/65">
            The first version will focus on guitar-based playable
            interpretation, setup confirmation, and exportable chord drafts.
          </p>

          <form
            onSubmit={handleWaitlistSubmit}
            className="mx-auto mt-8 flex max-w-xl flex-col gap-3 sm:flex-row"
          >
            <label htmlFor="waitlist-email" className="sr-only">
              Email address
            </label>

            <input
              id="waitlist-email"
              type="email"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                if (status !== "idle") {
                  setStatus("idle");
                }
              }}
              placeholder="Email address"
              required
              className="min-h-12 flex-1 rounded-full border border-white/10 bg-white/5 px-5 text-sm text-[#F4F5F7] outline-none placeholder:text-[#F4F5F7]/35 focus:border-[#38C172]/60"
            />

            <button
              type="submit"
              disabled={status === "loading"}
              className="min-h-12 rounded-full bg-[#38C172] px-6 text-sm font-bold text-[#0A0C10] transition hover:bg-[#4ED184] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {status === "loading" ? "Submitting..." : "Request access"}
            </button>
          </form>

          <div className="mt-4 min-h-6 text-sm font-medium">
            {status === "success" && (
              <p className="text-[#38C172]">
                You’re on the list. I’ll share updates as Cadence develops.
              </p>
            )}

            {status === "duplicate" && (
              <p className="text-[#F4F5F7]/65">
                That email is already on the waitlist.
              </p>
            )}

            {status === "error" && (
              <p className="text-[#B9782A]">
                Something went wrong. Check the email address and try again.
              </p>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}