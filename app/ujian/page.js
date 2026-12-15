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

  if (phase === "loading") return <main className="wrap"><p>Memuat ujian...</p></main>;
  if (phase === "error") return <main className="wrap"><div className="card"><h2>Tidak bisa membuka ujian</h2><p className="error">{errorMsg}</p><a href="/">Kembali ke halaman masuk</a></div></main>;
  if (phase === "locked") return <main className="wrap"><div className="card"><h2>Ujian dibuka di tab atau perangkat lain</h2><p>Halaman ini dikunci dan kejadian ini sudah dicatat sebagai pelanggaran. Lanjutkan di satu tab saja.</p><button onClick={() => location.reload()}>Lanjutkan di tab ini</button></div></main>;
  if (phase === "done") {
    const r = result?.result;
    return <main className="wrap"><div className="card"><h1>Ujian selesai</h1><p>Jawaban kamu sudah tersimpan dan dikirim ke guru.</p>
      {result?.reason && <p className="muted">Keterangan: {result.reason}</p>}
      {r && <p style={{ fontSize: "1.4rem" }}>Nilai: <b>{r.score}</b> <span className="muted">({r.correct} benar dari {r.total} soal)</span></p>}
      <p className="muted">Kamu boleh menutup halaman ini.</p></div></main>;
  }

  const qs = data.questions;
  if (phase === "intro") {
    return (
      <main className="wrap"><div className="card">
        <h1>{data.title}</h1>
        <p>Peserta: <b>{data.name}</b> ({data.nis})</p>
        <p>Jumlah soal: {qs.length}. Sisa waktu dihitung sejak kamu masuk.</p>
        <h2>Aturan ujian</h2>
        <ul>
          <li>Ujian berjalan dalam <b>layar penuh</b>. Jangan keluar dari layar penuh.</li>
          <li>Jangan pindah tab, membuka aplikasi lain, atau membuka ujian di tab/perangkat lain.</li>
          <li>Copy, paste, klik kanan, print, dan screenshot diblokir dan dicatat.</li>
          <li>Setiap pelanggaran dicatat dan dilaporkan ke guru.{data.maxViolations > 0 && <> Setelah <b>{data.maxViolations} pelanggaran</b>, ujian otomatis dikumpulkan.</>}</li>
          <li>Jawaban tersimpan otomatis setiap kali kamu memilih.</li>
        </ul>
        {viol > 0 && <p className="badge warn">Pelanggaran tercatat sejauh ini: {viol}</p>}
        <div style={{ marginTop: 16 }}><button className="pri" onClick={start}>Saya mengerti, mulai ujian</button></div>
      </div></main>
    );
  }

  const q = qs[cur];
  const answered = Object.keys(answers).filter((k) => answers[k] !== undefined).length;
  const mm = remaining == null ? "--:--" : `${String(Math.floor(remaining / 60000)).padStart(2, "0")}:${String(Math.floor((remaining % 60000) / 1000)).padStart(2, "0")}`;
  const marks = Array.from({ length: 40 }, (_, i) => <span key={i}>{data.name} · {data.nis}</span>);

  return (
    <div className="exam">
      <div className="watermark" aria-hidden>{marks}</div>
      <div className="topbar">
        <div><b>{data.title}</b><div className="muted">{data.name} · {answered}/{qs.length} terjawab</div></div>
        <div style={{ textAlign: "right" }}>
          <div className={"timer" + (remaining != null && remaining < 60000 ? " low" : "")}>{mm}</div>
          <span className={"badge " + (viol ? "bad" : "ok")}>Pelanggaran: {viol}{data.maxViolations ? "/" + data.maxViolations : ""}</span>
        </div>
      </div>
      <main className="wrap">
        <div className="card">
          <div className="muted">Soal {cur + 1} dari {qs.length}</div>
          <div className="q">{q.text}</div>
          {q.options.map((o, i) => (
            <div key={i} className={"opt" + (answers[q.id] === i ? " sel" : "")} onClick={() => choose(q.id, i)}>
              <b>{LETTERS[i]}.</b><span>{o}</span>
            </div>
          ))}
          <div className="row" style={{ marginTop: 16 }}>
            <button disabled={cur === 0} onClick={() => setCur(cur - 1)}>← Sebelumnya</button>
            {cur < qs.length - 1 ? <button className="pri" onClick={() => setCur(cur + 1)}>Berikutnya →</button> : <button className="pri" onClick={() => setConfirmSubmit(true)}>Kumpulkan</button>}
          </div>
        </div>
        <div className="card">
          <div className="nav">{qs.map((x, i) => <button key={x.id} className={(answers[x.id] !== undefined ? "done " : "") + (i === cur ? "cur" : "")} onClick={() => setCur(i)}>{i + 1}</button>)}</div>
          <div style={{ marginTop: 12 }}><button className="bad" onClick={() => setConfirmSubmit(true)}>Kumpulkan ujian</button></div>
        </div>
      </main>
      {fsOut && (
        <div className="overlay"><div className="box"><h2>Kamu keluar dari layar penuh</h2><p>Ini dicatat sebagai pelanggaran. Soal disembunyikan sampai kamu kembali ke layar penuh.</p><button className="pri" onClick={enterFs}>Kembali ke layar penuh</button></div></div>
      )}
      {confirmSubmit && (
        <div className="overlay"><div className="box"><h2>Kumpulkan ujian?</h2>
          <p>{qs.length - answered > 0 ? `Masih ada ${qs.length - answered} soal yang belum dijawab.` : "Semua soal sudah dijawab."} Setelah dikumpulkan, jawaban tidak bisa diubah.</p>
          <div className="row"><button onClick={() => setConfirmSubmit(false)}>Batal</button><button className="pri" onClick={doSubmit}>Ya, kumpulkan</button></div></div></div>
      )}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
