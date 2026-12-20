// FILE: components/Home.jsx  (route: /)
// The public home page. Visitors read it and choose Log in or Sign up.
// Someone who is already logged in is sent straight to the Feed.
// The card on the right and the Premium price come from the server (GET /api/public/home):
// real totals only, no names, and the price always matches config/plans.js in the backend.
import { useEffect, useState } from "react";
import axios from "axios";
import { useSelector } from "react-redux";
import { Link, Navigate } from "react-router";

const steps = [
  {
    title: "Write a short profile",
    text: "Your name, a line about what you are building, and your skills. It takes about two minutes.",
  },
  {
    title: "Swipe on people you would build with",
    text: "Right means connect, left means pass. Skills you share with someone are highlighted, so you can decide fast.",
  },
  {
    title: "Say hi when it is mutual",
    text: "If they connect back, you are connected and can chat. Nobody gets cold messages from strangers.",
  },
];

const reasons = [
  ["Skills first", "Every card leads with what the person builds and which tools they use, not with a filtered photo."],
  ["Verified people only", "You have to confirm your email before you can send a request, which keeps most of the junk out."],
  ["You are in control", "Block or report anyone. A blocked person disappears from your feed, your requests and your chats."],
  ["Chat that shows who is around", "See who is online and how many unread messages are waiting, without opening every chat."],
];

const makeFaqs = (price) => [
  ["Is it free?", "Yes. Free accounts get 10 connects a day, plus chat with everyone you match."],
  ["What happens when I use all 10?", "Swiping stops for the day, passing included. It starts again tomorrow, or straight away if you go Premium."],
  ["Who is this for?", "Developers and students who want teammates, study partners or someone to build a side project with."],
  ["How does paying work?", `Premium is ${price}. At the moment payments run in test mode, so no real money is charged.`],
  ["Can I get rid of someone who bothers me?", "Yes. Block them and they vanish from everything, or report them and an admin will look at it."],
];

function Home() {
  const user = useSelector((store) => store.user);
  const [info, setInfo] = useState(null);   // { developers, topSkills, premium } from the server

  useEffect(() => {
    axios.get("/api/public/home").then((res) => { if (res.data && res.data.premium) setInfo(res.data); }).catch(() => {});
  }, []);

  if (user) return <Navigate to="/feed" replace />;

  const rupees = info ? "Rs " + info.premium.rupees : "Rs --";
  const days = info ? info.premium.days : "--";
  const faqs = makeFaqs(rupees + " for " + days + " days");

  return (
    <div>
      {/* Hero */}
      <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-14 lg:grid-cols-2 lg:py-24">
        <div>
          <p className="eyebrow">A matching app for people who write code</p>
          <h1 className="mt-3 font-serif text-4xl leading-[1.1] sm:text-5xl lg:text-6xl">
            Find the developer you will <em className="text-primary">actually</em> ship with.
          </h1>
          <p className="mt-5 max-w-xl text-lg text-base-content/75">
            Every profile on MatchStack lists real skills. You see who shares your stack, swipe on the ones you would
            build with, and chat the moment it is mutual.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link to="/login?mode=signup" className="btn btn-primary btn-lg">Create your profile</Link>
            <Link to="/login" className="btn btn-ghost btn-lg">I already have an account</Link>
          </div>
          <p className="mt-4 text-sm text-base-content/60">Free to start. No card needed.</p>
        </div>

        {/* Live numbers from the server: totals only, no one's name or photo */}
        <div className="relative mx-auto h-[26rem] w-full max-w-sm">
          <div className="absolute inset-0 -rotate-6 rounded-3xl border border-base-content/15 bg-neutral" aria-hidden="true" />
          <div className="absolute inset-0 rotate-3 rounded-3xl border border-base-content/20 bg-base-200" aria-hidden="true" />
          <div className="absolute inset-0 flex flex-col justify-end overflow-hidden rounded-3xl border border-base-content/20 bg-base-300 p-6 shadow-xl">
            <p className="eyebrow">Right now on MatchStack</p>
            <p className="mt-3 font-serif text-7xl leading-none">{info ? info.developers : "--"}</p>
            <p className="mt-1 text-base-content/70">developers have joined</p>
            <p className="mt-6 text-sm text-base-content/60">Most common skills</p>
            <div className="mt-2 flex flex-wrap gap-1.5 font-mono text-[11px]">
              {info
                ? info.topSkills.map((k, i) => (
                    <span key={k.name} className={"rounded-md px-2 py-0.5 " + (i < 3 ? "bg-primary text-primary-content" : "bg-base-100")}>
                      {k.name} <span className="opacity-70">{k.people}</span>
                    </span>
                  ))
                : <span className="text-base-content/50">Counting...</span>}
            </div>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="border-t border-base-content/10 bg-base-200">
        <div className="mx-auto max-w-6xl px-5 py-16">
          <h2 className="font-serif text-3xl sm:text-4xl"><span className="eyebrow mb-2 block">(01) The basics</span>How it works</h2>
          <ol className="mt-10 grid gap-10 md:grid-cols-3">
            {steps.map((s, i) => (
              <li key={s.title}>
                <span className="font-serif text-6xl leading-none text-primary">{i + 1}</span>
                <h3 className="mt-3 text-lg font-semibold">{s.title}</h3>
                <p className="mt-2 text-base-content/75">{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Why it is different */}
      <section className="mx-auto max-w-6xl px-5 py-16">
        <h2 className="font-serif text-3xl sm:text-4xl"><span className="eyebrow mb-2 block">(02) Why this one</span>What is different here</h2>
        <div className="mt-10 grid gap-x-12 gap-y-8 sm:grid-cols-2">
          {reasons.map(([title, text]) => (
            <div key={title} className="border-l-2 border-secondary pl-5">
              <h3 className="text-lg font-semibold">{title}</h3>
              <p className="mt-1 text-base-content/75">{text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Plans */}
      <section className="border-t border-base-content/10 bg-base-200">
        <div className="mx-auto max-w-4xl px-5 py-16">
          <h2 className="font-serif text-3xl sm:text-4xl"><span className="eyebrow mb-2 block">(03) Pricing</span>Free is enough to start. Premium removes the limit.</h2>
          <div className="mt-10 grid gap-6 md:grid-cols-2">
            <div className="rounded-box border border-base-content/15 p-7">
              <h3 className="text-lg font-semibold">Free</h3>
              <p className="mt-1 font-serif text-4xl">Rs 0</p>
              <ul className="mt-5 space-y-2 text-base-content/80">
                <li>10 connects a day</li>
                <li>Chat with everyone you match</li>
                <li>Block and report</li>
              </ul>
              <Link to="/login?mode=signup" className="btn btn-outline mt-7 w-full">Start free</Link>
            </div>
            <div className="relative rounded-box border-2 border-primary bg-base-100 p-7">
              <span className="absolute -top-3 left-7 rounded-full bg-primary px-3 py-0.5 text-xs font-semibold text-primary-content">Most people pick this</span>
              <h3 className="text-lg font-semibold">Premium</h3>
              <p className="mt-1 font-serif text-4xl">{rupees} <span className="font-sans text-base text-base-content/60">for {days} days</span></p>
              <ul className="mt-5 space-y-2 text-base-content/80">
                <li>Unlimited swipes</li>
                <li>Search people by skill</li>
                <li>A Premium badge on your profile</li>
              </ul>
              <Link to="/login?mode=signup" className="btn btn-primary mt-7 w-full">Sign up, then go Premium</Link>
            </div>
          </div>
        </div>
      </section>

      {/* Questions */}
      <section className="mx-auto max-w-3xl px-5 py-16">
        <h2 className="font-serif text-3xl sm:text-4xl"><span className="eyebrow mb-2 block">(04) Questions</span>Questions people ask</h2>
        <div className="mt-8 divide-y divide-base-content/15 border-y border-base-content/15">
          {faqs.map(([q, a]) => (
            <details key={q} className="group py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">
                {q}
                <span className="text-xl text-primary transition group-open:rotate-45">+</span>
              </summary>
              <p className="mt-2 text-base-content/75">{a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Last call */}
      <section className="border-t border-base-content/10 bg-base-200">
        <div className="mx-auto max-w-3xl px-5 py-16 text-center">
          <h2 className="font-serif text-3xl sm:text-4xl">Your next project partner is probably already here.</h2>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link to="/login?mode=signup" className="btn btn-primary btn-lg">Create your profile</Link>
            <Link to="/login" className="btn btn-ghost btn-lg">Log in</Link>
          </div>
        </div>
      </section>
    </div>
  );
}

export default Home;
