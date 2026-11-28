# Uji manual PR-1 M4 (`feat/m4-01-02-hardening`)

**Status:** langkah uji untuk Owner, dibuat 2026-11-28 (UTC) saat loop review workflow `m4-pr1-hardening` ditahan Owner. Temuan yang dijawab: review pass 2 U4 (A3 dan AM1 melewati batas waktu tes 90 detik saat mesin sibuk). Rincian tes: TEST-PLAN §12; keputusan: DECISIONS §2.22.

## Cara pakai

- Jalankan semua perintah di **Command Prompt (cmd)** dari folder repo `C:\Users\BinaryVerse\Documents\Websites\mahira-id\mahira-foundation`. Jangan di PowerShell 5.1: di sana `>` menulis file UTF-16, sehingga log sulit dibaca.
- Setiap perintah menulis seluruh keluarannya ke file `.log` di folder `docs\`, jadi layar tetap kosong sampai perintah selesai. Baris kedua setiap langkah menambahkan kode keluar (`exit=0` berarti sukses) ke akhir log yang sama. Jalankan baris kedua **tepat sesudah** baris pertama selesai.
- File `docs\*.log` dan `docs\*.txt` diabaikan git (`.gitignore`) dan tidak pernah di-commit, karena log server bisa memuat host atau user database. Hapus file log sesudah hasilnya dicatat.
- Untuk melihat progres selagi tes jalan, buka jendela kedua dan jalankan (ganti nama file sesuai langkah):
  `powershell -NoProfile -Command "Get-Content docs\m4-pr1-C-e2e-a3.log -Encoding UTF8 -Wait -Tail 30"`. Tutup jendela itu dengan Ctrl+C.
- Laporkan hasilnya per langkah, misalnya "P lulus, A lulus, C lulus, …". Orchestrator membaca log langsung dari `docs\`.

## P. Persiapan

1. `git branch --show-current` menampilkan `feat/m4-01-02-hardening`, dan `git log --oneline -2` menampilkan commit dokumen M4 PR-1 (`docs(M4): …`) di atas `165b3bc`. Kode aplikasi dan tes sama dengan `165b3bc`; commit dokumen hanya mengubah berkas di `docs/`.
2. Tutup aplikasi berat (browser dengan banyak tab, Docker, dev server lain). A3 memakai sekitar 50 detik sampai 1,4 menit dari batas 300 detik (sejak `165b3bc`; sebelumnya 90 detik gagal saat CPU 83–96%).
3. `netstat -ano | findstr ":3200"` tidak menampilkan baris `LISTENING`. Port 3200 dipakai server tes E2E.
4. Tidak ada akun staf lain selain akun Admin Anda. Guard tes menolak berjalan bila ada akun staf tambahan; hapus sendiri lewat `/admin` bila perlu.

✅ lulus bila keempat butir benar.

## A. Lint, tipe, dan unit test

```
bun run lint > docs\m4-pr1-A-lint.log 2>&1
echo exit=%ERRORLEVEL% >> docs\m4-pr1-A-lint.log
bunx tsc --noEmit > docs\m4-pr1-A-tsc.log 2>&1
echo exit=%ERRORLEVEL% >> docs\m4-pr1-A-tsc.log
bun run test > docs\m4-pr1-A-unit.log 2>&1
echo exit=%ERRORLEVEL% >> docs\m4-pr1-A-unit.log
```

✅ lulus bila ketiga log berakhir dengan `exit=0`; log lint menyebut `0 errors` (8 warning lama di file migrasi boleh); log unit memuat `pass 277` dan `fail 0`.

## B. E2E penuh (build + semua tes)

**Sudah dijalankan Owner pada 2026-11-28** (jam lokal 14:55 GMT+9 = 05:55 UTC, HEAD `e03c014`, tanpa file log): 31 passed, 21 skipped (sengaja: tes desktop-only di project mobile), 0 failed, total 7,4 menit; keempat run A3 51,3 s, 48,6 s, 50,3 s, 49,1 s; AM1 29,3 s; semua halaman axe 0 pelanggaran kecuali known issue A4 (`/xx/publications`, `html-has-lang`); penutup `[e2e] 0 fixtures left; Owner guard ok`. Run ini adalah run hijau di HEAD yang diminta review U4.

Ulangi langkah ini hanya bila kode berubah, atau bila build `.next` sudah ditimpa (misalnya oleh langkah E):

```
bun run test:e2e > docs\m4-pr1-B-e2e-full.log 2>&1
echo exit=%ERRORLEVEL% >> docs\m4-pr1-B-e2e-full.log
```

✅ lulus bila log memuat `31 passed` dan `21 skipped` tanpa baris `failed`, berakhir dengan `[e2e] 0 fixtures left; Owner guard ok`, lalu `exit=0`.

## C. A3 saja (audit axe semua halaman publik, uji stabilitas)

Memakai build dari langkah B (`--skip-build`), jadi jalankan sebelum langkah E. Bila langkah E sudah jalan, hapus `--skip-build`.

```
bun run test:e2e --skip-build --grep "A3" > docs\m4-pr1-C-e2e-a3.log 2>&1
echo exit=%ERRORLEVEL% >> docs\m4-pr1-C-e2e-a3.log
```

✅ lulus bila log memuat `4 passed` (desktop ID dan EN, mobile ID dan EN), setiap baris A3 selesai di bawah 300 s (contoh `(51.3s)`; 1,4 menit di mesin yang sibuk tetap lulus), setiap baris `[a11y]` berisi `0 violations`, log berakhir dengan `0 fixtures left; Owner guard ok`, lalu `exit=0`. Bila gagal dengan `Test timeout of 300000ms exceeded`, catat beban CPU di Task Manager saat itu dan laporkan.

## D. Admin AM1–AM3 (desktop)

```
bun run test:e2e --skip-build --project desktop --grep "AM[1-3]" > docs\m4-pr1-D-e2e-admin.log 2>&1
echo exit=%ERRORLEVEL% >> docs\m4-pr1-D-e2e-admin.log
```

Runner membuat akun Editor fixture (`fixture-test-…`) dan menghapusnya di akhir; akun Admin Anda tidak dipakai. Baris `WARN: No email adapter provided` normal (DECISIONS §2.22 keputusan 12).

✅ lulus bila log memuat `3 passed` (AM1 login → dashboard → halaman edit + drawer upload tanpa iframe → logout; AM2 password salah ditolak; AM3 tab Preview tanpa iframe), AM1 di bawah 270 s (`test.slow()`), log berakhir dengan `0 fixtures left; Owner guard ok`, lalu `exit=0`.

## E. Matriks build

Menimpa folder `.next`, jadi jalankan sesudah C dan D. Durasinya beberapa menit per mode.

```
bun run test:build-matrix > docs\m4-pr1-E-build-matrix.log 2>&1
echo exit=%ERRORLEVEL% >> docs\m4-pr1-E-build-matrix.log
```

✅ lulus bila keenam mode tercatat PASS (`absent`, `prodsim`, `partial`, `authpartial`, `authoff`, `full`), lalu `exit=0`.

## F. Integrasi penuh (opsional)

Kode yang diuji tes integrasi tidak berubah sejak gate pass 1 (`5967707`, semua 316 tes lulus), jadi langkah ini tidak wajib. Durasinya 30–40 menit terhadap `mahira-cms`. Sebelum mulai, minta orchestrator menjalankan pemeriksaan read-only (pooler, akun staf, teks `[FIXTURE]` di global About dan Learning Hub).

```
bun run test:integration > docs\m4-pr1-F-integration.log 2>&1
echo exit=%ERRORLEVEL% >> docs\m4-pr1-F-integration.log
```

Bila satu area gagal karena koneksi pooler (`Connection terminated unexpectedly` atau timeout), ulangi area itu saja (ganti `<area>` dengan nama area di log):

```
bun run test:integration --skip-build --only <area> > docs\m4-pr1-F-rerun-<area>.log 2>&1
echo exit=%ERRORLEVEL% >> docs\m4-pr1-F-rerun-<area>.log
```

✅ lulus bila setiap area lulus (di run penuh atau run ulang) dan log terakhir berakhir dengan `exit=0`. Laporkan berapa run yang dibutuhkan.

## Sesudah merge (bukan bagian uji ini)

Smoke anonim ke Production: `bun run test:e2e --smoke --base-url https://mahira.id --production`. Jangan dijalankan sebelum PR-1 merge: Production masih memakai kode lama, sehingga header keamanan dan halaman privasi belum ada.
