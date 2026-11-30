import { useEffect, useRef, useState } from "react";
import type { CSSProperties, MouseEvent } from "react";
import { content } from "./content";
import type { Engine } from "../three/engine";

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const pad = (n: number) => String(n).padStart(2, "0");
/** section height in viewport-heights (only used once the 3D journey is on) */
const tall = (vh: number) => ({ "--h": vh }) as CSSProperties;

/*
 * The scroll timeline. `u` = section index + progress through that section:
 * 0 hello · 1 approach · 2 hi · 3 work · 4 dive · 5 experience · 6 skills · 7 contact
 * Layers fade with data-fade="in0 in1 out0 out1" in the same units, and
 * three/engine.ts keys the camera to the same numbers.
 */
const NAV = [
  { label: "Work", id: "work", u: 3.2 },
  { label: "Experience", id: "experience", u: 5.12 },
  { label: "Skills", id: "skills", u: 6.6 },
  { label: "Contact", id: "contact", u: 8 },
];
const WORK_FROM = 3.08;
const WORK_SPAN = 0.9;

function sectionAt(u: number) {
  if (u < 2.92) return "hello";
  if (u < 4.3) return "work";
  if (u < 6.1) return "experience";
  if (u < 7.05) return "skills";
  return "contact";
}

export function Portfolio() {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cursorRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const goRef = useRef<((u: number) => void) | null>(null);
  const [section, setSection] = useState("hello");
  const [project, setProject] = useState(0);
  const [role, setRole] = useState(0);
  const [pct, setPct] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [clock, setClock] = useState("--:--");
  const [openIdx, setOpenIdx] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const { projects, experience, skills } = content;

  useEffect(() => {
    const root = rootRef.current!;
    const canvas = canvasRef.current!;
    const cursor = cursorRef.current!;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const mobile = window.matchMedia("(max-width: 767px)").matches;
    const sections = Array.from(root.querySelectorAll<HTMLElement>("section[data-section]"));
    const layers = Array.from(root.querySelectorAll<HTMLElement>("[data-fade]")).map((el) => ({
      el,
      f: (el.dataset.fade ?? "").split(" ").map(Number),
    }));
    let tops: number[] = [];
    let spans: number[] = [];
    let engine: Engine | null = null;
    let lenis: { destroy(): void; scrollTo(y: number, o?: object): void } | null = null;
    let disposed = false;
    let immersive = false;
    let ready = false;
    let raf = 0;
    const seen = { section: "", project: -1, role: -1 };

    const measure = () => {
      const y = window.scrollY;
      const vh = window.innerHeight;
      tops = sections.map((s) => s.getBoundingClientRect().top + y);
      spans = sections.map((s, i) =>
        i === sections.length - 1 ? Math.max(1, s.offsetHeight - vh) : s.offsetHeight,
      );
    };

    const update = () => {
      if (!immersive) return;
      const y = window.scrollY;
      let u = 0;
      for (let i = 0; i < sections.length; i++) {
        if (y >= tops[i]) u = i + clamp((y - tops[i]) / spans[i]);
      }
      engine?.setProgress(u);
      for (const { el, f } of layers) {
        const o = Math.min(clamp((u - f[0]) / (f[1] - f[0])), 1 - clamp((u - f[2]) / (f[3] - f[2])));
        el.style.opacity = o.toFixed(3);
        el.style.visibility = o < 0.004 ? "hidden" : "visible";
      }
      root.style.setProperty("--dive", clamp((u - 4) / 0.3).toFixed(3));
      const max = document.documentElement.scrollHeight - window.innerHeight;
      root.style.setProperty("--p", (max > 0 ? y / max : 0).toFixed(4));

      const s = sectionAt(u);
      if (s !== seen.section) setSection((seen.section = s));
      const p = clamp(Math.floor(((u - WORK_FROM) / WORK_SPAN) * projects.length), 0, projects.length - 1);
      if (p !== seen.project) setProject((seen.project = p));
      const r = clamp(Math.floor((u - 5) * experience.length), 0, experience.length - 1);
      if (r !== seen.role) setRole((seen.role = r));
    };

    const onResize = () => {
      measure();
      engine?.resize();
      update();
    };
    const onPointer = (e: PointerEvent) => {
      engine?.setPointer(e.clientX / window.innerWidth, e.clientY / window.innerHeight);
      if (e.pointerType !== "mouse") return;
      cursor.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;
      cursor.dataset.on = "true";
      const target = e.target as Element | null;
      cursor.dataset.big = String(!!target?.closest?.("a, button"));
    };

    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", onResize);
    window.addEventListener("pointermove", onPointer, { passive: true });

    // loader counter: creeps towards 88 while loading, then runs to 100
    // (paced by elapsed time, so a slow or throttled device is not kept waiting)
    let shown = 0;
    let prev = performance.now();
    const tick = (now: number) => {
      const dt = now - prev;
      prev = now;
      const target = ready ? 100 : 88;
      shown = Math.min(target, shown + (target - shown) * (1 - Math.exp(-dt / 230)) + dt * 0.02);
      setPct(Math.floor(shown));
      if (shown < 100) raf = requestAnimationFrame(tick);
      else window.setTimeout(() => !disposed && setLoaded(true), 250);
    };
    raf = requestAnimationFrame(tick);

    (async () => {
      try {
        const { createEngine } = await import("../three/engine");
        if (disposed) return;
        engine = createEngine({
          canvas,
          reducedMotion: reduced,
          mobile,
          roles: experience.length,
          skills,
          name: content.name,
          tagline: content.tagline,
          email: content.email,
        });
        root.dataset.mode = "immersive";
        immersive = true;
        if (!reduced) {
          const Lenis = (await import("lenis")).default;
          if (disposed) return;
          lenis = new Lenis({ autoRaf: true });
        }
        goRef.current = (u: number) => {
          const i = Math.min(Math.floor(u), sections.length - 1);
          const y = tops[i] + (u - i) * spans[i];
          if (lenis) lenis.scrollTo(y, { duration: 1.6 });
          else window.scrollTo({ top: y });
        };
        measure();
        update();
        void document.fonts?.ready.then(() => !disposed && onResize());
      } catch (err) {
        // no WebGL (or the 3D bundle failed): the plain page underneath stays as it is
        console.warn("3D journey unavailable, showing the plain page", err);
      } finally {
        ready = true;
      }
    })();

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", onPointer);
      lenis?.destroy();
      engine?.dispose();
      goRef.current = null;
      delete root.dataset.mode;
    };
  }, [projects.length, experience.length]);

  useEffect(() => {
    const set = () => setClock(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
    set();
    const id = window.setInterval(set, 30_000);
    return () => window.clearInterval(id);
  }, []);

  const go = (u: number) => (e: MouseEvent) => {
    if (!goRef.current) return; // plain page: let the #anchor do its job
    e.preventDefault();
    goRef.current(u);
  };
  const goProject = (i: number) => goRef.current?.(WORK_FROM + ((i + 0.5) / projects.length) * WORK_SPAN);
  const openProject = (i: number) => {
    setOpenIdx(i);
    dialogRef.current?.showModal();
  };
  const copyEmail = async () => {
    try {
      await navigator.clipboard.writeText(content.email);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      window.location.href = `mailto:${content.email}`;
    }
  };
  const open = openIdx === null ? null : projects[openIdx];

  return (
    <div className="pf" ref={rootRef}>
      <canvas ref={canvasRef} className="pf-canvas" aria-hidden="true" />

      <div className="pf-loader" data-done={loaded} aria-hidden="true">
        <div className="pix">
          <p>LOADING...</p>
          <div className="pix-bar">
            <div className="pix-track">
              <i style={{ width: `${pct}%` }} />
            </div>
          </div>
          <p>{pct}%</p>
        </div>
      </div>
      <noscript>
        <style>{".pf-loader{display:none}"}</style>
      </noscript>

      <header className="pf-nav">
        <a className="pf-logo" href="#hello" onClick={go(0)}>
          talib<em>_{section}</em>
        </a>
        <nav aria-label="Sections">
          <ul>
            {NAV.map((n) => (
              <li key={n.id}>
                <a href={`#${n.id}`} onClick={go(n.u)} aria-current={section === n.id ? "true" : undefined}>
                  {n.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </header>

      <main>
        <section id="hello" data-section style={tall(100)}>
          <div className="layer hero" data-fade="-1 -0.5 0.3 0.8">
            <p className="eyebrow">
              <b>01</b> / hello
            </p>
            <h1>{content.name}</h1>
            <p className="hero-tag">{content.tagline}</p>
            <p className="scroll-hint" aria-hidden="true">
              scroll <i />
            </p>
          </div>
        </section>

        <section data-section aria-hidden="true" style={tall(140)} />

        <section data-section style={tall(130)}>
          <p className="sr-only">
            Hi, I'm {content.name}, a {content.tagline}.
          </p>
        </section>

        <section id="work" data-section style={tall(60 + projects.length * 85)}>
          <div className="layer desk" data-fade="3 3.08 4 4.3">
            <div className="desk-bar">
              <span>talib os</span>
              <span>~/work</span>
              <span>{clock}</span>
            </div>
            <div className="desk-body">
              <div className="desk-files">
                <p className="eyebrow">
                  <b>02</b> / selected work
                </p>
                <h2>On the screen.</h2>
                <ol>
                  {projects.map((p, i) => (
                    <li key={p.slug}>
                      <button type="button" data-active={i === project} onClick={() => goProject(i)}>
                        <span>{pad(i + 1)}</span>
                        {p.title}
                      </button>
                    </li>
                  ))}
                </ol>
              </div>
              <div className="desk-stage">
                {projects.map((p, i) => (
                  <article className="win" key={p.slug} data-active={i === project}>
                    <header className="win-bar">
                      <i />
                      <i />
                      <i />
                      <span>{p.slug}.app</span>
                    </header>
                    <div className="win-body">
                      <div className="win-art" aria-hidden="true">
                        <span>Project</span>
                        <b>{pad(i + 1)}</b>
                        <i>{p.year}</i>
                      </div>
                      <div className="win-copy">
                        <p className="mono">{p.year}</p>
                        <h3>{p.title}</h3>
                        <p>{p.summary}</p>
                        <ul className="tags">
                          {p.tags.map((t) => (
                            <li key={t}>{t}</li>
                          ))}
                        </ul>
                        <div className="win-actions">
                          <button type="button" className="btn-solid" onClick={() => openProject(i)}>
                            Read more
                          </button>
                          {p.liveUrl && (
                            <a className="link-line" href={p.liveUrl} target="_blank" rel="noreferrer">
                              Live site
                            </a>
                          )}
                          {p.repoUrl && (
                            <a className="link-line" href={p.repoUrl} target="_blank" rel="noreferrer">
                              Code
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </div>
            <div className="desk-status" aria-hidden="true">
              <span>scroll to browse</span>
              <span>
                {pad(project + 1)} / {pad(projects.length)}
              </span>
            </div>
          </div>
        </section>

        <section data-section aria-hidden="true" style={tall(110)} />

        <section id="experience" data-section style={tall(experience.length * 110)}>
          <div className="layer side exp" data-fade="4.72 4.96 5.97 6.08">
            <div className="col">
              <p className="eyebrow">
                <b>03</b> / experience
              </p>
              <h2>Experience trail</h2>
              <ol>
                {experience.map((r, i) => (
                  <li key={r.role} data-active={i === role}>
                    <p className="mono">
                      {r.start === r.end ? r.start : `${r.start} to ${r.end}`} · {r.company}
                    </p>
                    <h3>{r.role}</h3>
                    <ul>
                      {r.points.map((pt) => (
                        <li key={pt}>{pt}</li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ol>
              <p className="mono alt" aria-hidden="true">
                waypoint {pad(role + 1)} / {pad(experience.length)}
              </p>
            </div>
          </div>
        </section>

        <section id="skills" data-section style={tall(220)}>
          <div className="layer side skills" data-fade="6.2 6.45 6.94 7.04">
            <div className="col">
              <p className="eyebrow">
                <b>04</b> / skills
              </p>
              <h2>Skills and expertise</h2>
              <dl>
                {skills.map((g) => (
                  <div key={g.category}>
                    <dt>{g.category}</dt>
                    <dd>
                      <ul className="tags">
                        {g.items.map((s) => (
                          <li key={s}>{s}</li>
                        ))}
                      </ul>
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </section>

        <section id="contact" data-section style={tall(220)}>
          <div className="layer blackout" data-fade="6.98 7.08 7.1 7.26" aria-hidden="true" />
          <div className="layer side contact" data-fade="7.45 7.75 9 10">
            <div className="col">
              <p className="eyebrow">
                <b>05</b> / contact
              </p>
              <h2>Let's build something.</h2>
              <button type="button" className="mail" onClick={copyEmail}>
                {content.email}
                <span aria-live="polite">{copied ? "copied" : "click to copy"}</span>
              </button>
              <ul className="socials">
                {content.socials.map((s) => (
                  <li key={s.label}>
                    <a className="link-line" href={s.url} target="_blank" rel="noreferrer">
                      {s.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
            <footer>
              <span>© {new Date().getFullYear()} {content.name}</span>
              <span>built with three.js</span>
            </footer>
          </div>
        </section>
      </main>

      <div className="pf-rail" aria-hidden="true">
        <i />
      </div>
      <div className="pf-cursor" ref={cursorRef} aria-hidden="true" />

      <dialog ref={dialogRef} className="pf-dialog" data-lenis-prevent onClose={() => setOpenIdx(null)}>
        {open && (
          <>
            <p className="mono">
              {open.year} · {open.tags.join(" · ")}
            </p>
            <h2>{open.title}</h2>
            <p>{open.summary}</p>
            <p>{open.details}</p>
            <div className="win-actions">
              {open.liveUrl && (
                <a className="link-line" href={open.liveUrl} target="_blank" rel="noreferrer">
                  Live site
                </a>
              )}
              {open.repoUrl && (
                <a className="link-line" href={open.repoUrl} target="_blank" rel="noreferrer">
                  Code
                </a>
              )}
              <button type="button" className="btn-solid" onClick={() => dialogRef.current?.close()}>
                Close
              </button>
            </div>
          </>
        )}
      </dialog>
    </div>
  );
}
