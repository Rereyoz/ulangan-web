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

export default function Guru() {
  const [auth, setAuth] = useState(null);
  const [exams, setExams] = useState([]);
  const [view, setView] = useState("list"); // list | form | results
  const [selected, setSelected] = useState(null);

  const load = useCallback(async () => {
    const r = await api("/api/guru/exams");
    if (r.status === 401) return setAuth(false);
    setAuth(true);
    setExams(r.d.exams || []);
  }, []);
  useEffect(() => { load(); }, [load]);

  if (auth === null) return <main className="wrap">Memuat...</main>;
  if (!auth) return <Login onDone={load} />;

  return (
    <main className="wrap">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h1 style={{ flex: "none" }}>Halaman Guru</h1>
        <div className="row" style={{ flex: "none" }}>
          {view !== "list" && <button onClick={() => { setView("list"); load(); }}>← Daftar ujian</button>}
          <button onClick={async () => { await api("/api/guru/logout", "POST"); setAuth(false); }}>Keluar</button>
        </div>
      </div>
      {view === "list" && <ExamList exams={exams} reload={load} onNew={() => { setSelected(null); setView("form"); }} onEdit={(e) => { setSelected(e); setView("form"); }} onResults={(e) => { setSelected(e); setView("results"); }} />}
      {view === "form" && <ExamForm exam={selected} onSaved={() => { setView("list"); load(); }} />}
      {view === "results" && <Results code={selected.code} />}
    </main>
  );
}

function Login({ onDone }) {
  const [pw, setPw] = useState("");
  const [error, setError] = useState("");
  return (
    <main className="wrap" style={{ maxWidth: 420 }}><div className="card">
      <h1>Masuk Guru</h1>
      <form onSubmit={async (e) => { e.preventDefault(); const r = await api("/api/guru/login", "POST", { password: pw }); if (!r.ok) return setError(r.d.error); onDone(); }}>
        <label>Password</label>
        <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus />
        {error && <div className="error">{error}</div>}
        <div style={{ marginTop: 16 }}><button className="pri">Masuk</button></div>
      </form>
    </div></main>
  );
}

function ExamList({ exams, reload, onNew, onEdit, onResults }) {
  return (
    <>
      <div className="card row" style={{ justifyContent: "space-between" }}>
        <div className="muted" style={{ flex: 2 }}>Buat ujian, lalu klik <b>Buka</b> saat siswa siap. Bagikan <b>kode ujian</b> ke siswa. Siswa masuk lewat halaman utama website.</div>
        <button className="pri" style={{ flex: "none" }} onClick={onNew}>+ Ujian baru</button>
      </div>
      {exams.length === 0 && <p className="muted">Belum ada ujian.</p>}
      {exams.map((e) => (
        <div className="card" key={e.code}>
          <div className="row" style={{ justifyContent: "space-between" }}>
            <div style={{ flex: 2 }}>
              <h2 style={{ marginBottom: 4 }}>{e.title}</h2>
              <div className="muted">{e.questions.length} soal · {e.durationMin} menit · batas pelanggaran {e.maxViolations || "tanpa batas"}</div>
            </div>
            <div style={{ flex: "none", textAlign: "right" }}>
              <div style={{ fontSize: "1.4rem", letterSpacing: 3, fontWeight: 700 }}>{e.code}</div>
              <span className={"badge " + (e.active ? "ok" : "")}>{e.active ? "Dibuka" : "Ditutup"}</span>
            </div>
          </div>
          <div className="row" style={{ marginTop: 12 }}>
            <button className={e.active ? "" : "pri"} onClick={async () => { await api("/api/guru/exams", "PATCH", { code: e.code, active: !e.active }); reload(); }}>{e.active ? "Tutup ujian" : "Buka ujian"}</button>
            <button onClick={() => onResults(e)}>Hasil &amp; pelanggaran</button>
            <button onClick={() => onEdit(e)}>Edit</button>
            <button className="bad" onClick={async () => { if (window.confirm(`Hapus ujian "${e.title}"?`)) { await api("/api/guru/exams", "PATCH", { code: e.code, remove: true }); reload(); } }}>Hapus</button>
          </div>
        </div>
      ))}
    </>
  );
}

function ExamForm({ exam, onSaved }) {
  const [f, setF] = useState({
    title: exam?.title || "", durationMin: exam?.durationMin || 60, maxViolations: exam?.maxViolations ?? 3,
    showScore: exam?.showScore ?? false, shuffleQuestions: exam?.shuffleQuestions ?? true, shuffleOptions: exam?.shuffleOptions ?? true,
    questionsText: exam?.questionsText || "",
  });
  const [error, setError] = useState("");
  const set = (k, v) => setF({ ...f, [k]: v });
  return (
    <div className="card">
      <h2>{exam ? `Edit ujian ${exam.code}` : "Ujian baru"}</h2>
      <label>Judul</label>
      <input value={f.title} onChange={(e) => set("title", e.target.value)} placeholder="Ulangan Harian Matematika Kelas 8A" />
      <div className="row">
        <div><label>Durasi (menit)</label><input type="number" min="1" value={f.durationMin} onChange={(e) => set("durationMin", e.target.value)} /></div>
        <div><label>Batas pelanggaran (0 = tanpa batas)</label><input type="number" min="0" value={f.maxViolations} onChange={(e) => set("maxViolations", e.target.value)} /></div>
      </div>
      <div className="row" style={{ marginTop: 12 }}>
        <label className="check"><input type="checkbox" checked={f.shuffleQuestions} onChange={(e) => set("shuffleQuestions", e.target.checked)} /> Acak urutan soal</label>
        <label className="check"><input type="checkbox" checked={f.shuffleOptions} onChange={(e) => set("shuffleOptions", e.target.checked)} /> Acak urutan pilihan</label>
        <label className="check"><input type="checkbox" checked={f.showScore} onChange={(e) => set("showScore", e.target.checked)} /> Tampilkan nilai ke siswa</label>
      </div>
      <label>Soal</label>
      <p className="muted" style={{ marginTop: 0 }}>Tulis nomor soal (<code>1.</code>), lalu pilihan (<code>A.</code> <code>B.</code> ...). Beri tanda <code>*</code> di depan pilihan yang benar. <a href="#" onClick={(e) => { e.preventDefault(); set("questionsText", CONTOH); }}>Isi contoh</a></p>
      <textarea value={f.questionsText} onChange={(e) => set("questionsText", e.target.value)} placeholder={CONTOH} />
      {error && <div className="error">{error}</div>}
      <div style={{ marginTop: 16 }}>
        <button className="pri" onClick={async () => { setError(""); const r = await api("/api/guru/exams", "POST", { ...f, code: exam?.code }); if (!r.ok) return setError(r.d.error); onSaved(); }}>Simpan</button>
      </div>
    </div>
  );
}

function Results({ code }) {
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(null);
  const load = useCallback(async () => { const r = await api(`/api/guru/results?code=${encodeURIComponent(code)}`); setData(r.d); }, [code]);
  useEffect(() => { load(); const t = setInterval(load, 10000); return () => clearInterval(t); }, [load]);
  if (!data) return <p>Memuat...</p>;
  if (data.error) return <p className="error">{data.error}</p>;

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

  return (
    <div className="card">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <div style={{ flex: 2 }}><h2 style={{ marginBottom: 0 }}>{data.exam.title} ({data.exam.code})</h2><div className="muted">{data.rows.length} siswa · diperbarui otomatis tiap 10 detik</div></div>
        <button style={{ flex: "none" }} onClick={csv}>Unduh CSV</button>
      </div>
      <div style={{ overflowX: "auto", marginTop: 12 }}>
        <table>
          <thead><tr><th>Nama</th><th>NIS</th><th>Status</th><th>Nilai</th><th>Terjawab</th><th>Pelanggaran</th><th></th></tr></thead>
          <tbody>
            {data.rows.map((r) => (
              <Fragment key={r.token}>
                <tr>
                  <td>{r.name}</td><td>{r.nis}</td>
                  <td>{r.status === "submitted" ? <span className="badge ok">Selesai</span> : <span className="badge warn">Mengerjakan</span>}{r.status === "active" && r.lastSeen && Date.now() - r.lastSeen > 30000 && <div className="muted">tidak aktif sejak {fmt(r.lastSeen)}</div>}{r.reason && <div className="muted">{r.reason}</div>}</td>
                  <td>{r.score ?? "-"}</td>
                  <td>{r.answered}/{data.exam.total}</td>
                  <td><button onClick={() => setOpen(open === r.token ? null : r.token)} className={r.violations.length ? "bad" : ""}>{r.violations.length} {open === r.token ? "▲" : "▼"}</button></td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    {r.status === "active" && <button onClick={() => act(r.token, "force", `Kumpulkan paksa ujian ${r.name}?`)}>Kumpulkan</button>}{" "}
                    <button className="bad" onClick={() => act(r.token, "reset", `Reset ${r.name}? Semua jawaban dan catatan pelanggarannya dihapus dan siswa bisa mengulang dari awal.`)}>Reset</button>
                  </td>
                </tr>
                {open === r.token && (
                  <tr><td colSpan={7} style={{ background: "#fafbfd" }}>
                    <div className="muted">Mulai {fmt(r.startedAt)} · Selesai {fmt(r.submittedAt)} · IP {r.ip || "-"}</div>
                    {r.violations.length === 0 ? <p>Tidak ada pelanggaran.</p> : <ol>{r.violations.map((v, i) => <li key={i}>{new Date(v.t).toLocaleTimeString("id-ID")} · {v.detail}</li>)}</ol>}
                  </td></tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
