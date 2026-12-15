"use client";
import { Fragment, useCallback, useEffect, useState } from "react";

const CONTOH = `1. Ibu kota Indonesia adalah ...
A. Bandung
*B. Jakarta
C. Surabaya
D. Medan

2. 7 x 8 = ...
A. 54
*B. 56
C. 58
D. 64`;

const api = async (url, method = "GET", payload) => {
  const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: payload ? JSON.stringify(payload) : undefined });
  const d = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, d };
};
const fmt = (t) => (t ? new Date(t).toLocaleString("id-ID", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "short" }) : "-");
const countQ = (text) => (String(text).match(/^\s*\d+[.)]/gm) || []).length;

export default function Guru() {
  const [auth, setAuth] = useState(null);
  const [exams, setExams] = useState([]);
  const [view, setView] = useState("list");
  const [selected, setSelected] = useState(null);

  const load = useCallback(async () => {
    const r = await api("/api/guru/exams");
    if (r.status === 401) return setAuth(false);
    setAuth(true);
    setExams(r.d.exams || []);
  }, []);
  useEffect(() => { load(); }, [load]);

  if (auth === null) return <div className="solo"><p className="muted">Memuat...</p></div>;
  if (!auth) return <Login onDone={load} />;

  const back = () => { setView("list"); load(); window.scrollTo({ top: 0 }); };
  return (
    <>
      <header className="top"><div className="top-in">
        <button className="mark btn ghost" style={{ padding: 0 }} onClick={back}><i>U</i>Panel guru</button>
        <div className="row">
          {view !== "list" && <button className="btn sm" onClick={back}>Kembali</button>}
          <button className="btn sm ghost" onClick={async () => { await api("/api/guru/logout", "POST"); setAuth(false); }}>Keluar</button>
        </div>
      </div></header>
      <main className="wrap">
        {view === "list" && <ExamList exams={exams} reload={load} onNew={() => { setSelected(null); setView("form"); }} onEdit={(e) => { setSelected(e); setView("form"); }} onResults={(e) => { setSelected(e); setView("results"); }} />}
        {view === "form" && <ExamForm exam={selected} onSaved={back} onCancel={back} />}
        {view === "results" && <Results code={selected.code} />}
      </main>
    </>
  );
}

function Login({ onDone }) {
  const [pw, setPw] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="solo"><div className="card" style={{ maxWidth: 400 }}>
      <div className="mark"><i>U</i>Panel guru</div>
      <h1 className="mt24">Masuk</h1>
      <p className="muted mt8">Kelola ujian dan lihat hasil siswa.</p>
      <form onSubmit={async (e) => { e.preventDefault(); setBusy(true); setError(""); const r = await api("/api/guru/login", "POST", { password: pw }); setBusy(false); if (!r.ok) return setError(r.d.error); onDone(); }}>
        <label className="lbl" htmlFor="pw">Password</label>
        <input id="pw" type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus />
        {error && <div className="alert">{error}</div>}
        <button className="btn pri block mt24" disabled={busy}>{busy ? "Memeriksa..." : "Masuk"}</button>
      </form>
      <p className="small muted mt16"><a href="/">Halaman siswa</a></p>
    </div></div>
  );
}

function ExamList({ exams, reload, onNew, onEdit, onResults }) {
  const [copied, setCopied] = useState("");
  const active = exams.filter((e) => e.active).length;
  const copy = (code) => { navigator.clipboard?.writeText(code); setCopied(code); setTimeout(() => setCopied(""), 1500); };
  return (
    <>
      <div className="head">
        <div><p className="eyebrow">Ujian</p><h1 className="mt8">Daftar ujian</h1></div>
        <button className="btn pri" onClick={onNew}>Buat ujian</button>
      </div>
      <div className="kpis">
        <div><span className="xs muted">Total ujian</span><b>{exams.length}</b></div>
        <div><span className="xs muted">Sedang dibuka</span><b style={{ color: active ? "var(--ok)" : undefined }}>{active}</b></div>
        <div><span className="xs muted">Total soal</span><b>{exams.reduce((a, e) => a + e.questions.length, 0)}</b></div>
        <div><span className="xs muted">Ditutup</span><b>{exams.length - active}</b></div>
      </div>
      {exams.length === 0 ? (
        <div className="card empty"><h2>Belum ada ujian</h2><p className="muted mt8">Buat ujian pertama, lalu buka saat siswa siap.</p><button className="btn pri mt16" onClick={onNew}>Buat ujian</button></div>
      ) : (
        <div className="list">
          {exams.map((e) => (
            <div className="item" key={e.code}>
              <div>
                <div className="row" style={{ gap: 8 }}>
                  <span className={"tag " + (e.active ? "ok" : "")}>{e.active ? "Dibuka" : "Ditutup"}</span>
                  <button className="chip-code" title="Salin kode" onClick={() => copy(e.code)}>{copied === e.code ? "TERSALIN" : e.code}</button>
                </div>
                <h2 className="mt12">{e.title}</h2>
                <p className="meta">{e.questions.length} soal · {e.durationMin} menit · batas {e.maxViolations || "tanpa batas"} pelanggaran</p>
              </div>
              <div className="row acts">
                <button className={"btn sm " + (e.active ? "" : "pri")} onClick={async () => { await api("/api/guru/exams", "PATCH", { code: e.code, active: !e.active }); reload(); }}>{e.active ? "Tutup" : "Buka"}</button>
                <button className="btn sm" onClick={() => onResults(e)}>Hasil</button>
                <button className="btn sm" onClick={() => onEdit(e)}>Edit</button>
                <button className="btn sm bad" onClick={async () => { if (window.confirm(`Hapus ujian "${e.title}"?`)) { await api("/api/guru/exams", "PATCH", { code: e.code, remove: true }); reload(); } }}>Hapus</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

function ExamForm({ exam, onSaved, onCancel }) {
  const [f, setF] = useState({
    title: exam?.title || "", durationMin: exam?.durationMin || 60, maxViolations: exam?.maxViolations ?? 3,
    showScore: exam?.showScore ?? false, shuffleQuestions: exam?.shuffleQuestions ?? true, shuffleOptions: exam?.shuffleOptions ?? true,
    questionsText: exam?.questionsText || "",
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setF({ ...f, [k]: v });
  return (
    <>
      <div className="head"><div><p className="eyebrow">{exam ? `Kode ${exam.code}` : "Baru"}</p><h1 className="mt8">{exam ? "Edit ujian" : "Buat ujian"}</h1></div></div>
      <div className="card">
        <h2>Pengaturan</h2>
        <label className="lbl" htmlFor="t">Judul</label>
        <input id="t" value={f.title} onChange={(e) => set("title", e.target.value)} placeholder="Ulangan Harian Matematika 8A" />
        <div className="two">
          <div><label className="lbl" htmlFor="d">Durasi (menit)</label><input id="d" type="number" inputMode="numeric" min="1" value={f.durationMin} onChange={(e) => set("durationMin", e.target.value)} /></div>
          <div><label className="lbl" htmlFor="m">Batas pelanggaran (0 = tanpa batas)</label><input id="m" type="number" inputMode="numeric" min="0" value={f.maxViolations} onChange={(e) => set("maxViolations", e.target.value)} /></div>
        </div>
        <div className="mt12">
          <label className="check"><input type="checkbox" checked={f.shuffleQuestions} onChange={(e) => set("shuffleQuestions", e.target.checked)} /> Acak urutan soal</label>
          <label className="check"><input type="checkbox" checked={f.shuffleOptions} onChange={(e) => set("shuffleOptions", e.target.checked)} /> Acak urutan pilihan</label>
          <label className="check" style={{ borderBottom: "none" }}><input type="checkbox" checked={f.showScore} onChange={(e) => set("showScore", e.target.checked)} /> Tampilkan nilai ke siswa setelah selesai</label>
        </div>
      </div>
      <div className="card mt16">
        <div className="section-title"><h2>Soal</h2><span className="tag plain mono">{countQ(f.questionsText)} soal</span></div>
        <p className="small muted">Tulis nomor soal (<code>1.</code>) lalu pilihan (<code>A.</code> <code>B.</code> …). Tandai jawaban benar dengan <code>*</code> di depannya. <a href="#" onClick={(e) => { e.preventDefault(); set("questionsText", CONTOH); }}>Pakai contoh</a></p>
        <textarea className="mt12" value={f.questionsText} onChange={(e) => set("questionsText", e.target.value)} placeholder={CONTOH} />
        {error && <div className="alert">{error}</div>}
        <div className="row mt16" style={{ justifyContent: "flex-end" }}>
          <button className="btn" onClick={onCancel}>Batal</button>
          <button className="btn pri" disabled={busy} onClick={async () => { setBusy(true); setError(""); const r = await api("/api/guru/exams", "POST", { ...f, code: exam?.code }); setBusy(false); if (!r.ok) return setError(r.d.error); onSaved(); }}>{busy ? "Menyimpan..." : "Simpan"}</button>
        </div>
      </div>
    </>
  );
}

function Results({ code }) {
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(null);
  const [q, setQ] = useState("");
  const load = useCallback(async () => { const r = await api(`/api/guru/results?code=${encodeURIComponent(code)}`); setData(r.d); }, [code]);
  useEffect(() => { load(); const t = setInterval(load, 10000); return () => clearInterval(t); }, [load]);
  if (!data) return <p className="muted">Memuat...</p>;
  if (data.error) return <div className="alert">{data.error}</div>;

  const rows = data.rows.filter((r) => (r.name + " " + r.nis).toLowerCase().includes(q.toLowerCase()));
  const done = data.rows.filter((r) => r.status === "submitted");
  const avg = done.length ? Math.round((done.reduce((a, r) => a + (r.score || 0), 0) / done.length) * 10) / 10 : "–";
  const flagged = data.rows.filter((r) => r.violations.length > 0).length;

  const csv = () => {
    const head = ["Nama", "NIS", "Status", "Nilai", "Benar", "Terjawab", "Pelanggaran", "Mulai", "Selesai", "Keterangan"];
    const lines = data.rows.map((r) => [r.name, r.nis, r.status === "submitted" ? "Selesai" : "Mengerjakan", r.score ?? "", r.correct ?? "", r.answered, r.violations.length, fmt(r.startedAt), fmt(r.submittedAt), r.reason || ""]);
    const text = [head, ...lines].map((l) => l.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + text], { type: "text/csv" }));
    a.download = `hasil-${code}.csv`;
    a.click();
  };
  const act = async (token, action, msg) => { if (window.confirm(msg)) { await api("/api/guru/results", "POST", { token, action }); load(); } };
  const tone = (s) => (s >= 75 ? "var(--ok)" : s >= 50 ? "var(--warn)" : "var(--bad)");

  return (
    <>
      <div className="head">
        <div><p className="eyebrow">Hasil · <span className="mono">{data.exam.code}</span></p><h1 className="mt8">{data.exam.title}</h1><p className="small muted mt8">{data.exam.total} soal · diperbarui tiap 10 detik</p></div>
        <button className="btn" onClick={csv}>Unduh CSV</button>
      </div>
      <div className="kpis">
        <div><span className="xs muted">Peserta</span><b>{data.rows.length}</b></div>
        <div><span className="xs muted">Selesai</span><b>{done.length}</b></div>
        <div><span className="xs muted">Rata-rata</span><b>{avg}</b></div>
        <div><span className="xs muted">Ada pelanggaran</span><b style={{ color: flagged ? "var(--bad)" : undefined }}>{flagged}</b></div>
      </div>
      <div className="list">
        <div className="search"><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari nama atau NIS" /></div>
        <table className="resp">
          <thead><tr><th>Siswa</th><th>Status</th><th>Nilai</th><th>Dijawab</th><th>Pelanggaran</th><th></th></tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={6} className="muted" style={{ padding: 40, textAlign: "center" }}>Belum ada siswa.</td></tr>}
            {rows.map((r) => {
              const idle = r.status === "active" && r.lastSeen && Date.now() - r.lastSeen > 30000;
              return (
                <Fragment key={r.token}>
                  <tr className="main">
                    <td className="who"><b>{r.name}</b><div className="xs muted mono">{r.nis}</div></td>
                    <td data-l="Status">
                      <span>
                        {r.status === "submitted" ? <span className="tag ok">Selesai</span> : idle ? <span className="tag">Tidak aktif</span> : <span className="tag warn">Mengerjakan</span>}
                        {r.reason && r.reason !== "Dikumpulkan siswa" && <span className="xs muted" style={{ display: "block", marginTop: 4 }}>{r.reason}</span>}
                      </span>
                    </td>
                    <td data-l="Nilai" className="num">{r.score != null ? <b style={{ color: tone(r.score) }}>{r.score}</b> : <span className="muted">–</span>}</td>
                    <td data-l="Dijawab" className="num">{r.answered}/{data.exam.total}</td>
                    <td data-l="Pelanggaran"><button className={"btn sm" + (r.violations.length ? " bad" : "")} onClick={() => setOpen(open === r.token ? null : r.token)}><span className="mono">{r.violations.length}</span> {open === r.token ? "Tutup" : "Lihat"}</button></td>
                    <td className="acts" style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                      {r.status === "active" && <button className="btn sm" onClick={() => act(r.token, "force", `Kumpulkan paksa ujian ${r.name}?`)}>Kumpulkan</button>}{" "}
                      <button className="btn sm bad" onClick={() => act(r.token, "reset", `Reset ${r.name}? Semua jawaban dan catatan pelanggarannya dihapus dan siswa bisa mengulang dari awal.`)}>Reset</button>
                    </td>
                  </tr>
                  {open === r.token && (
                    <tr className="detail"><td colSpan={6}>
                      <p className="xs muted">Mulai {fmt(r.startedAt)} · Selesai {fmt(r.submittedAt)} · IP <span className="mono">{r.ip || "-"}</span></p>
                      {r.violations.length === 0 ? <p className="small mt8">Tidak ada pelanggaran.</p> : (
                        <ul className="log">{r.violations.map((v, i) => <li key={i}><time>{new Date(v.t).toLocaleTimeString("id-ID")}</time><span>{v.detail}</span></li>)}</ul>
                      )}
                    </td></tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
