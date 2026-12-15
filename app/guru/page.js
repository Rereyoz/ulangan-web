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

  if (auth === null) return <div className="center-page"><p className="muted">Memuat...</p></div>;
  if (!auth) return <Login onDone={load} />;

  const back = () => { setView("list"); load(); };
  return (
    <>
      <header className="appbar"><div className="appbar-in">
        <div className="brand" style={{ cursor: "pointer" }} onClick={back}><div className="logo">✎</div>Panel Guru</div>
        <div className="row">
          {view !== "list" && <button className="btn sm" onClick={back}>← Daftar ujian</button>}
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
    <div className="center-page" style={{ background: "var(--grad)" }}>
      <div className="card" style={{ maxWidth: 400, boxShadow: "var(--shadow-lg)", border: "none" }}>
        <div className="brand" style={{ marginBottom: 20 }}><div className="logo" style={{ background: "var(--grad)", color: "#fff" }}>✎</div>Panel Guru</div>
        <h1>Selamat datang</h1>
        <p className="muted" style={{ marginTop: 0 }}>Masuk untuk mengelola ujian dan melihat hasil siswa.</p>
        <form onSubmit={async (e) => { e.preventDefault(); setBusy(true); setError(""); const r = await api("/api/guru/login", "POST", { password: pw }); setBusy(false); if (!r.ok) return setError(r.d.error); onDone(); }}>
          <label className="lbl">Password</label>
          <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus placeholder="••••••••" />
          {error && <div className="error">{error}</div>}
          <button className="btn pri lg block" disabled={busy} style={{ marginTop: 20 }}>{busy ? "Memeriksa..." : "Masuk"}</button>
        </form>
        <p className="muted small center" style={{ marginBottom: 0, marginTop: 18 }}><a href="/">← Halaman siswa</a></p>
      </div>
    </div>
  );
}

function ExamList({ exams, reload, onNew, onEdit, onResults }) {
  const [copied, setCopied] = useState("");
  const active = exams.filter((e) => e.active).length;
  const totalQ = exams.reduce((a, e) => a + e.questions.length, 0);
  const copy = (code) => { navigator.clipboard?.writeText(code); setCopied(code); setTimeout(() => setCopied(""), 1500); };
  return (
    <>
      <div className="page-head">
        <div><h1>Daftar ujian</h1><p className="muted" style={{ margin: 0 }}>Buat ujian, klik <b>Buka</b> saat siswa siap, lalu bagikan kode ujiannya.</p></div>
        <button className="btn pri" onClick={onNew}>+ Ujian baru</button>
      </div>
      <div className="stats">
        <div className="stat"><div className="k">Total ujian</div><div className="v">{exams.length}</div></div>
        <div className="stat"><div className="k">Sedang dibuka</div><div className="v" style={{ color: "var(--ok)" }}>{active}</div></div>
        <div className="stat"><div className="k">Total soal</div><div className="v">{totalQ}</div></div>
        <div className="stat"><div className="k">Ditutup</div><div className="v" style={{ color: "var(--muted)" }}>{exams.length - active}</div></div>
      </div>
      {exams.length === 0 ? (
        <div className="card empty"><div className="big">📝</div><h2>Belum ada ujian</h2><p className="muted">Mulai dengan membuat ujian pertama Anda.</p><button className="btn pri" onClick={onNew}>+ Buat ujian</button></div>
      ) : (
        <div className="exam-list">
          {exams.map((e) => (
            <div className="card exam-card" key={e.code}>
              <div className="row between">
                <span className={"badge " + (e.active ? "ok" : "")}><span className="dot" />{e.active ? "Dibuka" : "Ditutup"}</span>
                <button className="code" title="Klik untuk menyalin" onClick={() => copy(e.code)}>{copied === e.code ? "Tersalin" : e.code}</button>
              </div>
              <div>
                <h2 style={{ marginBottom: 6 }}>{e.title}</h2>
                <div className="meta"><span>📄 {e.questions.length} soal</span><span>⏱ {e.durationMin} menit</span><span>⚠️ {e.maxViolations || "∞"} pelanggaran</span></div>
              </div>
              <div className="row" style={{ marginTop: "auto" }}>
                <button className={"btn sm " + (e.active ? "" : "pri")} onClick={async () => { await api("/api/guru/exams", "PATCH", { code: e.code, active: !e.active }); reload(); }}>{e.active ? "Tutup" : "Buka ujian"}</button>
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
  const n = countQ(f.questionsText);
  return (
    <>
      <div className="page-head"><div><h1>{exam ? "Edit ujian" : "Ujian baru"}</h1><p className="muted" style={{ margin: 0 }}>{exam ? `Kode ${exam.code}` : "Isi detail ujian dan daftar soal."}</p></div></div>
      <div className="card">
        <h2>Pengaturan</h2>
        <label className="lbl">Judul ujian</label>
        <input value={f.title} onChange={(e) => set("title", e.target.value)} placeholder="Ulangan Harian Matematika Kelas 8A" />
        <div className="form-grid">
          <div><label className="lbl">Durasi (menit)</label><input type="number" min="1" value={f.durationMin} onChange={(e) => set("durationMin", e.target.value)} /></div>
          <div><label className="lbl">Batas pelanggaran (0 = tanpa batas)</label><input type="number" min="0" value={f.maxViolations} onChange={(e) => set("maxViolations", e.target.value)} /></div>
        </div>
        <div className="opts">
          <label className="check"><input type="checkbox" checked={f.shuffleQuestions} onChange={(e) => set("shuffleQuestions", e.target.checked)} /> Acak urutan soal</label>
          <label className="check"><input type="checkbox" checked={f.shuffleOptions} onChange={(e) => set("shuffleOptions", e.target.checked)} /> Acak urutan pilihan</label>
          <label className="check"><input type="checkbox" checked={f.showScore} onChange={(e) => set("showScore", e.target.checked)} /> Tampilkan nilai ke siswa</label>
        </div>
      </div>
      <div className="card" style={{ marginTop: 16 }}>
        <div className="row between"><h2 style={{ margin: 0 }}>Soal</h2><span className="badge pri">{n} soal terdeteksi</span></div>
        <p className="muted" style={{ marginTop: 8 }}>Tulis nomor soal (<code>1.</code>), lalu pilihan (<code>A.</code> <code>B.</code> ...). Beri tanda <code>*</code> di depan pilihan yang benar. <a href="#" onClick={(e) => { e.preventDefault(); set("questionsText", CONTOH); }}>Isi contoh</a></p>
        <textarea value={f.questionsText} onChange={(e) => set("questionsText", e.target.value)} placeholder={CONTOH} />
        {error && <div className="error">{error}</div>}
        <div className="row" style={{ marginTop: 18, justifyContent: "flex-end" }}>
          <button className="btn" onClick={onCancel}>Batal</button>
          <button className="btn pri" disabled={busy} onClick={async () => { setBusy(true); setError(""); const r = await api("/api/guru/exams", "POST", { ...f, code: exam?.code }); setBusy(false); if (!r.ok) return setError(r.d.error); onSaved(); }}>{busy ? "Menyimpan..." : "Simpan ujian"}</button>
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
  if (data.error) return <div className="error">{data.error}</div>;

  const rows = data.rows.filter((r) => (r.name + " " + r.nis).toLowerCase().includes(q.toLowerCase()));
  const done = data.rows.filter((r) => r.status === "submitted");
  const avg = done.length ? Math.round((done.reduce((a, r) => a + (r.score || 0), 0) / done.length) * 10) / 10 : "-";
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
  const scoreColor = (s) => (s >= 75 ? "var(--ok)" : s >= 50 ? "var(--warn)" : "var(--bad)");

  return (
    <>
      <div className="page-head">
        <div><h1>{data.exam.title}</h1><p className="muted" style={{ margin: 0 }}>Kode {data.exam.code} · {data.exam.total} soal · diperbarui otomatis tiap 10 detik</p></div>
        <button className="btn" onClick={csv}>⬇ Unduh CSV</button>
      </div>
      <div className="stats">
        <div className="stat"><div className="k">Peserta</div><div className="v">{data.rows.length}</div></div>
        <div className="stat"><div className="k">Selesai</div><div className="v" style={{ color: "var(--ok)" }}>{done.length}</div></div>
        <div className="stat"><div className="k">Rata-rata nilai</div><div className="v" style={{ color: "var(--pri)" }}>{avg}</div></div>
        <div className="stat"><div className="k">Siswa dengan pelanggaran</div><div className="v" style={{ color: flagged ? "var(--bad)" : "inherit" }}>{flagged}</div></div>
      </div>
      <div className="card" style={{ padding: 0 }}>
        <div style={{ padding: 16 }}><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="🔍 Cari nama atau NIS..." /></div>
        <div className="table-wrap" style={{ border: "none", borderRadius: 0 }}>
          <table>
            <thead><tr><th>Siswa</th><th>Status</th><th>Nilai</th><th>Terjawab</th><th>Pelanggaran</th><th style={{ textAlign: "right" }}>Aksi</th></tr></thead>
            <tbody>
              {rows.length === 0 && <tr><td colSpan={6} className="center muted" style={{ padding: 40 }}>Belum ada siswa yang masuk.</td></tr>}
              {rows.map((r) => {
                const idle = r.status === "active" && r.lastSeen && Date.now() - r.lastSeen > 30000;
                return (
                  <Fragment key={r.token}>
                    <tr>
                      <td><b>{r.name}</b><div className="muted small">NIS {r.nis}</div></td>
                      <td>
                        {r.status === "submitted" ? <span className="badge ok"><span className="dot" />Selesai</span> : idle ? <span className="badge"><span className="dot" />Tidak aktif</span> : <span className="badge warn"><span className="dot" />Mengerjakan</span>}
                        {r.reason && r.reason !== "Dikumpulkan siswa" && <div className="muted small" style={{ marginTop: 4 }}>{r.reason}</div>}
                      </td>
                      <td>{r.score != null ? <span className="score" style={{ color: scoreColor(r.score) }}>{r.score}</span> : <span className="muted">-</span>}</td>
                      <td>{r.answered}/{data.exam.total}</td>
                      <td><button className={"btn sm " + (r.violations.length ? "bad" : "")} onClick={() => setOpen(open === r.token ? null : r.token)}>{r.violations.length} {open === r.token ? "▲" : "▼"}</button></td>
                      <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                        {r.status === "active" && <button className="btn sm" onClick={() => act(r.token, "force", `Kumpulkan paksa ujian ${r.name}?`)}>Kumpulkan</button>}{" "}
                        <button className="btn sm bad" onClick={() => act(r.token, "reset", `Reset ${r.name}? Semua jawaban dan catatan pelanggarannya dihapus dan siswa bisa mengulang dari awal.`)}>Reset</button>
                      </td>
                    </tr>
                    {open === r.token && (
                      <tr className="detail"><td colSpan={6}>
                        <div className="muted small">Mulai {fmt(r.startedAt)} · Selesai {fmt(r.submittedAt)} · IP {r.ip || "-"}</div>
                        {r.violations.length === 0 ? <p className="small">✓ Tidak ada pelanggaran.</p> : (
                          <ul className="tl">{r.violations.map((v, i) => <li key={i}><time>{new Date(v.t).toLocaleTimeString("id-ID")}</time><span>{v.detail}</span></li>)}</ul>
                        )}
                      </td></tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
