"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

const NOTES = [
  "Urutan soal dan pilihan jawaban berbeda untuk setiap siswa.",
  "Sisa waktu dihitung oleh server, bukan oleh jam di perangkatmu.",
  "Jawaban tersimpan setiap kali kamu memilih, jadi aman jika koneksi putus.",
];

export default function Masuk() {
  const r = useRouter();
  const [f, setF] = useState({ code: "", name: "", nis: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError("");
    const res = await fetch("/api/start", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(f) });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) { setBusy(false); return setError(d.error || "Gagal masuk."); }
    r.push("/ujian");
  }

  return (
    <main className="entry">
      <div className="entry-intro">
        <div className="headline">
          <div className="mark"><i>U</i>Ulangan Online</div>
          <h1 className="mt24">Kerjakan ulangan dengan tenang.</h1>
          <p className="lead">Masukkan kode dari gurumu untuk mulai. Ujian berjalan dalam layar penuh dan diawasi otomatis.</p>
        </div>
        <ol className="notes">
          {NOTES.map((n, i) => <li key={i}><span>0{i + 1}</span>{n}</li>)}
        </ol>
      </div>
      <div className="entry-form card">
        <h2>Masuk ujian</h2>
        <form onSubmit={submit}>
          <label className="lbl" htmlFor="code">Kode ujian</label>
          <input id="code" className="code-in" value={f.code} onChange={set("code")} maxLength={8} autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} placeholder="······" required />
          <label className="lbl" htmlFor="name">Nama lengkap</label>
          <input id="name" value={f.name} onChange={set("name")} autoComplete="off" required />
          <label className="lbl" htmlFor="nis">NIS</label>
          <input id="nis" value={f.nis} onChange={set("nis")} autoComplete="off" inputMode="numeric" required />
          {error && <div className="alert">{error}</div>}
          <button className="btn pri block mt24" disabled={busy}>{busy ? "Memeriksa..." : "Masuk"}</button>
        </form>
        <p className="small muted mt16">Guru? <a href="/guru">Buka panel guru</a></p>
      </div>
    </main>
  );
}
