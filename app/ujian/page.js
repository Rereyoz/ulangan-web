"use client";
import { useCallback, useEffect, useRef, useState } from "react";

const LETTERS = "ABCDEFGH";

function getClientId() {
  // Refresh memakai id yang sama; tab duplikat/baru mendapat id baru (agar terdeteksi server).
  try {
    const id = sessionStorage.getItem("ujian_cid");
    const closed = sessionStorage.getItem("ujian_closed") === "1";
    sessionStorage.removeItem("ujian_closed");
    if (id && closed) return id;
    const n = crypto.randomUUID();
    sessionStorage.setItem("ujian_cid", n);
    return n;
  } catch { return crypto.randomUUID(); }
}

const fsElement = () => document.fullscreenElement || document.webkitFullscreenElement;
const fsSupported = () => !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
async function enterFs() {
  const el = document.documentElement;
  try { if (el.requestFullscreen) await el.requestFullscreen({ navigationUI: "hide" }); else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen(); } catch {}
}
function exitFs() { try { if (fsElement()) (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch {} }

export default function Ujian() {
  const [phase, setPhase] = useState("loading"); // loading | intro | exam | done | locked | error
  const [data, setData] = useState(null);
  const [answers, setAnswers] = useState({});
  const [cur, setCur] = useState(0);
  const [viol, setViol] = useState(0);
  const [toast, setToast] = useState("");
  const [fsOut, setFsOut] = useState(false);
  const [remaining, setRemaining] = useState(null);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [result, setResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [ragu, setRagu] = useState({});
  const [navOpen, setNavOpen] = useState(false);
  const cid = useRef(null);
  const offset = useRef(0);
  const lastViol = useRef(0);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  const finish = useCallback((d) => {
    setResult({ result: d.result, reason: d.reason });
    setPhase("done");
    exitFs();
  }, []);

  const handleState = useCallback((res, d) => {
    if (res.status === 423) { setPhase("locked"); exitFs(); return false; }
    if (res.status === 401) { setErrorMsg(d.error); setPhase("error"); return false; }
    if (d.serverNow) offset.current = d.serverNow - Date.now();
    if (typeof d.violations === "number") setViol(d.violations);
    if (d.status === "submitted") { finish(d); return false; }
    return true;
  }, [finish]);

  const post = useCallback(async (url, payload) => {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ clientId: cid.current, ...payload }), keepalive: true });
    const d = await res.json().catch(() => ({}));
    return { res, d };
  }, []);

  // Muat sesi
  useEffect(() => {
    cid.current = getClientId();
    const onHide = () => { try { sessionStorage.setItem("ujian_closed", "1"); } catch {} };
    window.addEventListener("pagehide", onHide);
    (async () => {
      const { res, d } = await post("/api/session", {});
      if (!res.ok) { setErrorMsg(d.error || "Gagal memuat ujian."); setPhase("error"); return; }
      setData(d);
      offset.current = d.serverNow - Date.now();
      if (d.status === "submitted") return finish(d);
      setAnswers(d.answers || {});
      try { setRagu(JSON.parse(localStorage.getItem("ragu_" + d.nis + "_" + d.title) || "{}")); } catch {}
      setViol(d.violations || 0);
      setPhase("intro");
    })();
    return () => window.removeEventListener("pagehide", onHide);
  }, [post, finish]);

  const report = useCallback(async (type, detail) => {
    if (phaseRef.current !== "exam") return;
    const now = Date.now();
    if (now - lastViol.current < 2000) return; // gabungkan kejadian beruntun (blur + pindah tab)
    lastViol.current = now;
    const { res, d } = await post("/api/event", { type, detail });
    if (!handleState(res, d)) return;
    setToast(`Pelanggaran tercatat (${d.violations}${d.maxViolations ? "/" + d.maxViolations : ""}). Pada batas pelanggaran, ujian langsung dikumpulkan.`);
    setTimeout(() => setToast(""), 4000);
  }, [post, handleState]);

  // Deteksi kecurangan selama ujian
  useEffect(() => {
    if (phase !== "exam") return;
    const block = (e) => { e.preventDefault(); };
    const onCopy = (e) => { e.preventDefault(); report("copy", e.type); };
    const onVis = () => { if (document.visibilityState === "hidden") report("tab_hidden"); };
    const onBlur = () => { setTimeout(() => { if (phaseRef.current === "exam" && document.visibilityState === "visible" && !document.hasFocus()) report("blur"); }, 300); };
    const onFs = () => {
      if (!fsSupported()) return;
      if (!fsElement()) { setFsOut(true); report("fullscreen_exit"); } else setFsOut(false);
    };
    const onKey = (e) => {
      const k = (e.key || "").toLowerCase();
      const mod = e.ctrlKey || e.metaKey;
      if (k === "f12" || (mod && e.shiftKey && ["i", "j", "c", "k"].includes(k)) || (mod && e.altKey && ["i", "j", "c"].includes(k))) { e.preventDefault(); report("devtools", "shortcut"); return; }
      if (mod && ["c", "v", "x", "a", "p", "s", "u", "f", "g"].includes(k)) { e.preventDefault(); report(k === "p" ? "print" : "shortcut", `Ctrl+${k.toUpperCase()}`); return; }
      if (k === "printscreen") { e.preventDefault(); try { navigator.clipboard?.writeText(""); } catch {} report("print", "PrintScreen"); }
      if (k === "f5" || (mod && k === "r")) e.preventDefault();
    };
    const onBefore = (e) => { e.preventDefault(); e.returnValue = ""; };
    const onPrint = () => report("print", "print");

    let devOpen = false;
    const devCheck = setInterval(() => {
      const mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
      if (mobile) return;
      const open = window.outerWidth - window.innerWidth > 200 || window.outerHeight - window.innerHeight > 260;
      if (open && !devOpen) report("devtools", "ukuran jendela");
      devOpen = open;
    }, 1500);

    document.addEventListener("contextmenu", block);
    document.addEventListener("selectstart", block);
    document.addEventListener("dragstart", block);
    ["copy", "cut", "paste"].forEach((t) => document.addEventListener(t, onCopy));
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("blur", onBlur);
    document.addEventListener("fullscreenchange", onFs);
    document.addEventListener("webkitfullscreenchange", onFs);
    window.addEventListener("keydown", onKey, true);
    const onKeyUp = (e) => { if ((e.key || "").toLowerCase() === "printscreen") onKey(e); };
    window.addEventListener("keyup", onKeyUp, true);
    window.addEventListener("beforeunload", onBefore);
    window.addEventListener("beforeprint", onPrint);
    return () => {
      clearInterval(devCheck);
      document.removeEventListener("contextmenu", block);
      document.removeEventListener("selectstart", block);
      document.removeEventListener("dragstart", block);
      ["copy", "cut", "paste"].forEach((t) => document.removeEventListener(t, onCopy));
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("fullscreenchange", onFs);
      document.removeEventListener("webkitfullscreenchange", onFs);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("keyup", onKeyUp, true);
      window.removeEventListener("beforeunload", onBefore);
      window.removeEventListener("beforeprint", onPrint);
    };
  }, [phase, report]);

  // Detak (heartbeat) ke server tiap 10 detik
  useEffect(() => {
    if (phase !== "exam") return;
    const h = setInterval(async () => { const { res, d } = await post("/api/event", {}); handleState(res, d); }, 10000);
    return () => clearInterval(h);
  }, [phase, post, handleState]);

  const doSubmit = useCallback(async () => {
    setConfirmSubmit(false);
    const { d } = await post("/api/submit", {});
    finish(d);
  }, [post, finish]);

  // Timer (berdasarkan jam server)
  useEffect(() => {
    if (phase !== "exam" || !data) return;
    setRemaining(Math.max(0, data.deadline - (Date.now() + offset.current)));
    const t = setInterval(() => {
      const left = data.deadline - (Date.now() + offset.current);
      setRemaining(Math.max(0, left));
      if (left <= 0) { clearInterval(t); doSubmit(); }
    }, 500);
    return () => clearInterval(t);
  }, [phase, data, doSubmit]);

  async function start() {
    if (fsSupported()) await enterFs();
    setPhase("exam");
  }

  async function choose(qid, idx) {
    const prev = answers[qid];
    setAnswers((a) => ({ ...a, [qid]: idx }));
    const { res, d } = await post("/api/answer", { qid, choice: idx });
    if (!res.ok) {
      setAnswers((a) => ({ ...a, [qid]: prev }));
      if (res.status === 423) { setPhase("locked"); exitFs(); }
      else if (res.status === 409) { const s = await post("/api/event", {}); handleState(s.res, s.d); }
      else { setToast(d.error || "Jawaban gagal disimpan, coba lagi."); setTimeout(() => setToast(""), 3000); }
    }
  }

  function toggleRagu(qid) {
    const n = { ...ragu, [qid]: !ragu[qid] };
    setRagu(n);
    try { localStorage.setItem("ragu_" + data.nis + "_" + data.title, JSON.stringify(n)); } catch {}
  }
  const go = (i) => { setCur(i); setNavOpen(false); window.scrollTo({ top: 0 }); };

  if (phase === "loading") return <div className="solo"><p className="muted">Memuat ujian...</p></div>;
  if (phase === "error") return (
    <div className="solo"><div className="card">
      <p className="eyebrow">Tidak bisa dibuka</p>
      <h1 className="mt8">Sesi ujian tidak ditemukan</h1>
      <p className="muted mt12">{errorMsg}</p>
      <a className="btn pri mt24" href="/">Kembali ke halaman masuk</a>
    </div></div>
  );
  if (phase === "locked") return (
    <div className="solo"><div className="card">
      <p className="eyebrow">Dikunci</p>
      <h1 className="mt8">Ujian terbuka di tempat lain</h1>
      <p className="muted mt12">Ujian ini dibuka di tab atau perangkat lain, jadi halaman ini dikunci. Kejadian ini sudah dicatat. Lanjutkan di satu tab saja.</p>
      <button className="btn pri mt24" onClick={() => location.reload()}>Lanjutkan di tab ini</button>
    </div></div>
  );
  if (phase === "done") {
    const r = result?.result;
    return (
      <div className="solo"><div className="card">
        <p className="eyebrow">Selesai</p>
        <h1 className="mt8">Jawabanmu sudah terkirim.</h1>
        {r ? (
          <>
            <div className="grade" style={{ color: r.score >= 75 ? "var(--ok)" : r.score >= 50 ? "var(--warn)" : "var(--bad)" }}>{r.score}</div>
            <p className="muted">{r.correct} benar dari {r.total} soal</p>
          </>
        ) : <p className="muted mt12">Nilai akan diumumkan oleh guru.</p>}
        {result?.reason && result.reason !== "Dikumpulkan siswa" && <p className="mt16"><span className="tag warn">{result.reason}</span></p>}
        <hr />
        <p className="small muted">Kamu boleh menutup halaman ini.</p>
      </div></div>
    );
  }

  const qs = data.questions;
  if (phase === "intro") {
    return (
      <div className="solo"><div className="card">
        <p className="eyebrow">Lembar ujian</p>
        <h1 className="mt8">{data.title}</h1>
        <p className="muted mt8">{data.name} · NIS {data.nis}</p>
        <div className="facts">
          <div><span className="xs muted">Soal</span><b>{qs.length}</b></div>
          <div><span className="xs muted">Sisa waktu</span><b>{Math.max(0, Math.round((data.deadline - (Date.now() + offset.current)) / 60000))}<span className="small"> mnt</span></b></div>
          <div><span className="xs muted">Maks. pelanggaran</span><b>{data.maxViolations || "–"}</b></div>
        </div>
        <h3>Sebelum mulai</h3>
        <ol className="rules">
          <li>Ujian dibuka dalam layar penuh. Keluar dari layar penuh dihitung pelanggaran.</li>
          <li>Jangan pindah tab, membuka aplikasi lain, atau membuka ujian di perangkat lain.</li>
          <li>Salin, tempel, klik kanan, cetak, dan tangkapan layar diblokir dan dicatat.</li>
          <li>Semua pelanggaran dilaporkan ke guru.{data.maxViolations > 0 && <> Pada pelanggaran ke-{data.maxViolations}, ujian langsung dikumpulkan.</>}</li>
          <li>Tandai <b>Ragu</b> untuk soal yang ingin kamu periksa lagi.</li>
        </ol>
        {viol > 0 && <div className="alert">Sudah tercatat {viol} pelanggaran.</div>}
        <button className="btn pri block mt24" onClick={start}>Mulai ujian</button>
      </div></div>
    );
  }

  const q = qs[cur];
  const answered = qs.filter((x) => answers[x.id] !== undefined).length;
  const raguCount = qs.filter((x) => ragu[x.id]).length;
  const mm = remaining == null ? "--:--" : `${String(Math.floor(remaining / 60000)).padStart(2, "0")}:${String(Math.floor((remaining % 60000) / 1000)).padStart(2, "0")}`;
  const marks = Array.from({ length: 70 }, (_, i) => <span key={i}>{data.name} {data.nis}</span>);
  const last = cur === qs.length - 1;

  return (
    <div className="exam">
      <div className="watermark" aria-hidden>{marks}</div>
      <header className="bar">
        <div className="bar-in">
          <div className="bar-title">
            <b>{data.title}</b>
            <span className="xs muted">{answered}/{qs.length} dijawab{viol ? ` · ${viol} pelanggaran` : ""}</span>
          </div>
          <div className={"clock" + (remaining != null && remaining < 60000 ? " low" : "")} aria-label="Sisa waktu">{mm}</div>
        </div>
        <div className="meter"><div style={{ width: `${(answered / qs.length) * 100}%` }} /></div>
      </header>

      <div className="exam-body">
        <section className="paper">
          <div className="qno">
            <span>Soal {cur + 1} / {qs.length}</span>
            {ragu[q.id] && <span className="tag warn">Ragu</span>}
          </div>
          <div className="qtext">{q.text}</div>
          {q.options.map((o, i) => (
            <button key={i} type="button" className={"opt" + (answers[q.id] === i ? " sel" : "")} onClick={() => choose(q.id, i)}>
              <span className="k">{LETTERS[i]}</span><span>{o}</span>
            </button>
          ))}
          <div className="qactions">
            <button className="btn" disabled={cur === 0} onClick={() => go(cur - 1)}>Sebelumnya</button>
            <button className={"btn" + (ragu[q.id] ? " on" : "")} onClick={() => toggleRagu(q.id)}>{ragu[q.id] ? "Ragu ✓" : "Ragu"}</button>
            <span className="spacer" />
            {last ? <button className="btn pri" onClick={() => setConfirmSubmit(true)}>Selesai</button> : <button className="btn pri" onClick={() => go(cur + 1)}>Berikutnya</button>}
          </div>
        </section>

        {navOpen && <div className="scrim" style={{ zIndex: 44 }} onClick={() => setNavOpen(false)} />}
        <aside className={"card side" + (navOpen ? " open" : "")}>
          <div className="sheet-title row between" style={{ marginBottom: 12 }}><h3>Daftar soal</h3><button className="btn ghost sm sheet-close" onClick={() => setNavOpen(false)}>Tutup</button></div>
          <div className="grid-nav">
            {qs.map((x, i) => (
              <button key={x.id} className={(ragu[x.id] ? "ragu " : answers[x.id] !== undefined ? "done " : "") + (i === cur ? "cur" : "")} onClick={() => go(i)}>{i + 1}</button>
            ))}
          </div>
          <div className="key"><span><i style={{ background: "var(--acc)", borderColor: "var(--acc)" }} />Dijawab</span><span><i style={{ background: "var(--warn-soft)", borderColor: "#e2c591" }} />Ragu</span><span><i />Kosong</span></div>
          <hr />
          <button className="btn bad block" onClick={() => { setNavOpen(false); setConfirmSubmit(true); }}>Kumpulkan ujian</button>
        </aside>
      </div>

      <nav className="dock" aria-label="Navigasi soal">
        <button className="btn" disabled={cur === 0} onClick={() => go(cur - 1)} aria-label="Soal sebelumnya">‹</button>
        <button className={"btn" + (ragu[q.id] ? " on" : "")} onClick={() => toggleRagu(q.id)}>{ragu[q.id] ? "Ragu ✓" : "Ragu"}</button>
        <button className="btn" onClick={() => setNavOpen(true)}><span className="mono">{cur + 1}/{qs.length}</span></button>
        {last ? <button className="btn pri" onClick={() => setConfirmSubmit(true)} aria-label="Selesai">✓</button> : <button className="btn pri" onClick={() => go(cur + 1)} aria-label="Soal berikutnya">›</button>}
      </nav>

      {fsOut && (
        <div className="scrim"><div className="dialog">
          <p className="eyebrow" style={{ color: "var(--bad)" }}>Pelanggaran tercatat</p>
          <h2 className="mt8">Kamu keluar dari layar penuh</h2>
          <p className="muted">Soal disembunyikan sampai kamu kembali ke layar penuh.</p>
          <button className="btn pri block mt24" onClick={enterFs}>Kembali ke layar penuh</button>
        </div></div>
      )}
      {confirmSubmit && (
        <div className="scrim"><div className="dialog">
          <h2>Kumpulkan sekarang?</h2>
          <p className="muted small">Setelah dikumpulkan, jawaban tidak bisa diubah.</p>
          <div className="tally">
            <div><b>{answered}</b><span className="xs muted">Dijawab</span></div>
            <div><b style={{ color: raguCount ? "var(--warn)" : undefined }}>{raguCount}</b><span className="xs muted">Ragu</span></div>
            <div><b style={{ color: qs.length - answered ? "var(--bad)" : undefined }}>{qs.length - answered}</b><span className="xs muted">Kosong</span></div>
          </div>
          <div className="row"><button className="btn grow" onClick={() => setConfirmSubmit(false)}>Periksa lagi</button><button className="btn pri grow" onClick={doSubmit}>Kumpulkan</button></div>
        </div></div>
      )}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
