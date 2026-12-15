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
    setToast(`Pelanggaran tercatat (${d.violations}${d.maxViolations ? "/" + d.maxViolations : ""}). Ujian otomatis dikumpulkan jika batas tercapai.`);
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

  if (phase === "loading") return <div className="center-page"><p className="muted">Memuat ujian...</p></div>;
  if (phase === "error") return (
    <div className="center-page"><div className="card center">
      <div className="modal" style={{ boxShadow: "none", padding: 0 }}><div className="big" style={{ background: "var(--bad-soft)" }}>⚠️</div></div>
      <h2>Tidak bisa membuka ujian</h2><p className="muted">{errorMsg}</p>
      <a className="btn pri" href="/">Kembali ke halaman masuk</a>
    </div></div>
  );
  if (phase === "locked") return (
    <div className="center-page"><div className="card center">
      <div className="modal" style={{ boxShadow: "none", padding: 0 }}><div className="big" style={{ background: "var(--warn-soft)" }}>🔒</div></div>
      <h2>Ujian dibuka di tab atau perangkat lain</h2>
      <p className="muted">Halaman ini dikunci dan kejadian ini sudah dicatat sebagai pelanggaran. Lanjutkan ujian hanya di satu tab.</p>
      <button className="btn pri" onClick={() => location.reload()}>Lanjutkan di tab ini</button>
    </div></div>
  );
  if (phase === "done") {
    const r = result?.result;
    const pct = r ? Math.max(0, Math.min(100, r.score)) : 100;
    const color = !r ? "var(--ok)" : pct >= 75 ? "var(--ok)" : pct >= 50 ? "var(--warn)" : "var(--bad)";
    return (
      <div className="center-page"><div className="card center">
        {r ? (
          <div className="score-ring" style={{ background: `conic-gradient(${color} ${pct * 3.6}deg, var(--soft) 0)` }}><div style={{ color }}>{r.score}</div></div>
        ) : (
          <div className="modal" style={{ boxShadow: "none", padding: 0 }}><div className="big" style={{ background: "var(--ok-soft)" }}>✓</div></div>
        )}
        <h1>Ujian selesai</h1>
        <p className="muted">Jawaban kamu sudah tersimpan dan terkirim ke guru.</p>
        {r && <p><b>{r.correct}</b> benar dari <b>{r.total}</b> soal</p>}
        {result?.reason && <span className="badge">{result.reason}</span>}
        <p className="muted small" style={{ marginTop: 20 }}>Kamu boleh menutup halaman ini.</p>
      </div></div>
    );
  }

  const qs = data.questions;
  if (phase === "intro") {
    return (
      <div className="center-page"><div className="card" style={{ maxWidth: 640 }}>
        <span className="badge pri">Siap mengerjakan</span>
        <h1 style={{ marginTop: 12 }}>{data.title}</h1>
        <p className="muted" style={{ marginTop: 0 }}>Peserta: <b style={{ color: "var(--ink)" }}>{data.name}</b> · NIS {data.nis}</p>
        <div className="info-grid">
          <div><b>{qs.length}</b><span className="muted small">Soal</span></div>
          <div><b>{Math.max(0, Math.round((data.deadline - (Date.now() + offset.current)) / 60000))}</b><span className="muted small">Menit tersisa</span></div>
          <div><b>{data.maxViolations || "∞"}</b><span className="muted small">Batas pelanggaran</span></div>
        </div>
        <h3>Aturan ujian</h3>
        <ul className="rules">
          <li><span>🖥️</span><span>Ujian berjalan dalam <b>layar penuh</b>. Jangan keluar dari layar penuh.</span></li>
          <li><span>🚫</span><span>Jangan pindah tab, membuka aplikasi lain, atau membuka ujian di perangkat lain.</span></li>
          <li><span>📋</span><span>Copy, paste, klik kanan, print, dan screenshot diblokir dan dicatat.</span></li>
          <li><span>⚠️</span><span>Setiap pelanggaran dilaporkan ke guru.{data.maxViolations > 0 && <> Setelah <b>{data.maxViolations} pelanggaran</b>, ujian otomatis dikumpulkan.</>}</span></li>
          <li><span>💾</span><span>Jawaban tersimpan otomatis. Tandai <b>Ragu-ragu</b> untuk soal yang ingin kamu cek lagi.</span></li>
        </ul>
        {viol > 0 && <div className="error">Pelanggaran tercatat sejauh ini: {viol}</div>}
        <button className="btn pri lg block" style={{ marginTop: 16 }} onClick={start}>Saya mengerti, mulai ujian</button>
      </div></div>
    );
  }

  const q = qs[cur];
  const answered = qs.filter((x) => answers[x.id] !== undefined).length;
  const raguCount = qs.filter((x) => ragu[x.id]).length;
  const mm = remaining == null ? "--:--" : `${String(Math.floor(remaining / 60000)).padStart(2, "0")}:${String(Math.floor((remaining % 60000) / 1000)).padStart(2, "0")}`;
  const marks = Array.from({ length: 60 }, (_, i) => <span key={i}>{data.name} · {data.nis}</span>);

  return (
    <div className="exam">
      <div className="watermark" aria-hidden>{marks}</div>
      <header className="topbar">
        <div className="topbar-in">
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 800, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{data.title}</div>
            <div className="muted small">{data.name} · {answered}/{qs.length} terjawab</div>
          </div>
          <div className="row" style={{ flex: "none" }}>
            <span className={"badge " + (viol ? "bad" : "ok")}><span className="dot" />{viol ? `${viol}${data.maxViolations ? "/" + data.maxViolations : ""} pelanggaran` : "Aman"}</span>
            <div className={"timer" + (remaining != null && remaining < 60000 ? " low" : "")}>⏱ {mm}</div>
          </div>
        </div>
        <div className="progress"><div style={{ width: `${(answered / qs.length) * 100}%` }} /></div>
      </header>
      <div className="exam-grid">
        <section className="card">
          <div className="qhead">
            <div className="qnum"><b>{cur + 1}</b> dari {qs.length} soal</div>
            {ragu[q.id] && <span className="badge warn">Ragu-ragu</span>}
          </div>
          <div className="q">{q.text}</div>
          {q.options.map((o, i) => (
            <div key={i} className={"opt" + (answers[q.id] === i ? " sel" : "")} onClick={() => choose(q.id, i)}>
              <span className="let">{LETTERS[i]}</span><span>{o}</span>
            </div>
          ))}
          <div className="qfoot">
            <button className="btn" disabled={cur === 0} onClick={() => setCur(cur - 1)}>← Sebelumnya</button>
            <button className={"btn " + (ragu[q.id] ? "warn" : "")} onClick={() => toggleRagu(q.id)}>{ragu[q.id] ? "✓ Ragu-ragu" : "Ragu-ragu"}</button>
            {cur < qs.length - 1
              ? <button className="btn pri" onClick={() => setCur(cur + 1)}>Berikutnya →</button>
              : <button className="btn pri" onClick={() => setConfirmSubmit(true)}>Selesai ✓</button>}
          </div>
        </section>
        <aside className="card side">
          <h3>Navigasi soal</h3>
          <div className="nav">
            {qs.map((x, i) => (
              <button key={x.id} className={(ragu[x.id] ? "ragu " : answers[x.id] !== undefined ? "done " : "") + (i === cur ? "cur" : "")} onClick={() => setCur(i)}>{i + 1}</button>
            ))}
          </div>
          <div className="legend">
            <span><i style={{ background: "var(--pri)", borderColor: "var(--pri)" }} />Dijawab</span>
            <span><i style={{ background: "var(--warn)", borderColor: "var(--warn)" }} />Ragu-ragu</span>
            <span><i />Belum</span>
          </div>
          <button className="btn bad block" style={{ marginTop: 18 }} onClick={() => setConfirmSubmit(true)}>Kumpulkan ujian</button>
        </aside>
      </div>
      {fsOut && (
        <div className="overlay"><div className="modal">
          <div className="big" style={{ background: "var(--bad-soft)" }}>⛶</div>
          <h2>Kamu keluar dari layar penuh</h2>
          <p className="muted">Ini dicatat sebagai pelanggaran. Soal disembunyikan sampai kamu kembali ke layar penuh.</p>
          <button className="btn pri lg block" onClick={enterFs}>Kembali ke layar penuh</button>
        </div></div>
      )}
      {confirmSubmit && (
        <div className="overlay"><div className="modal">
          <div className="big" style={{ background: "var(--pri-soft)" }}>📤</div>
          <h2>Kumpulkan ujian?</h2>
          <div className="info-grid">
            <div><b style={{ color: "var(--pri)" }}>{answered}</b><span className="muted small">Dijawab</span></div>
            <div><b style={{ color: "var(--warn)" }}>{raguCount}</b><span className="muted small">Ragu-ragu</span></div>
            <div><b style={{ color: "var(--bad)" }}>{qs.length - answered}</b><span className="muted small">Kosong</span></div>
          </div>
          <p className="muted">Setelah dikumpulkan, jawaban tidak bisa diubah lagi.</p>
          <div className="row"><button className="btn grow" onClick={() => setConfirmSubmit(false)}>Periksa lagi</button><button className="btn pri grow" onClick={doSubmit}>Ya, kumpulkan</button></div>
        </div></div>
      )}
      {toast && <div className="toast">⚠️ {toast}</div>}
    </div>
  );
}
