# Panduan Git: dari folder ini sampai ada di GitHub

Cukup sekali. Total sekitar 10 menit. Semua perintah dijalankan di terminal, di dalam folder `rcms-roemah-craft`.

## 0. Persiapan (sekali saja)
1. Pasang Git: https://git-scm.com/downloads
2. Buat akun GitHub (https://github.com) bila belum punya.
3. Perkenalkan diri ke Git:
   ```bash
   git config --global user.name "Nama Kamu"
   git config --global user.email "email-github-kamu@contoh.com"
   ```

## 1. Buat repositori kosong di GitHub
1. Di GitHub klik **New repository**.
2. Nama: `rcms-roemah-craft`. Pilih **Private** dulu (ubah ke Public saat siap dikumpulkan).
3. **Jangan** centang "Add README", ".gitignore", atau "license" (repo harus kosong).
4. Klik **Create repository**. Salin URL-nya, bentuknya `https://github.com/USERNAME/rcms-roemah-craft.git`.

## 2. Unggah proyek
```bash
cd rcms-roemah-craft
git init -b main
git add .
git status            # cek: tidak boleh ada .env atau node_modules
git commit -m "Initial commit: RCMS Roemah Craft (Full-Stack + Data Science)"
git remote add origin https://github.com/USERNAME/rcms-roemah-craft.git
git push -u origin main
```
Jika diminta login, pakai **Personal Access Token** (GitHub -> Settings -> Developer settings -> Personal access tokens -> Fine-grained, izin *Contents: Read and write*) sebagai kata sandi. Atau pasang GitHub CLI lalu `gh auth login`.

## 3. Pastikan berhasil
- Buka halaman repo: harus ada folder `backend`, `frontend`, `data-science`, `docs`, `paper`, `e2e`.
- Tab **Actions** menjalankan CI otomatis (tes backend, frontend, data science). Tanda hijau = lulus.

## 4. Kerja bareng teman (Data Science)
Pemilik repo: **Settings -> Collaborators -> Add people** -> masukkan username temanmu.

Alur harian yang aman (pakai cabang, jangan langsung ke `main`):
```bash
git pull                              # ambil perubahan terbaru
git switch -c fitur/nama-fitur        # cabang baru, mis. ds/perbaikan-model
# ... ubah file ...
git add .
git commit -m "Jelaskan perubahan secara singkat"
git push -u origin fitur/nama-fitur
```
Lalu di GitHub klik **Compare & pull request** -> teman me-review -> **Merge**. Pembagian folder agar tidak bentrok: kamu di `backend/` dan `frontend/`, temanmu di `data-science/`.

## 5. Bila ada masalah
| Pesan | Solusi |
|---|---|
| `remote origin already exists` | `git remote set-url origin URL_BARU` |
| `failed to push ... fetch first` | `git pull --rebase origin main`, lalu `git push` |
| Terlanjur commit `.env` / kata sandi | Ganti kata sandi itu sekarang juga, lalu hapus dari riwayat (cari "git filter-repo"). Menghapus file saja tidak cukup |
| `node_modules` ikut ter-commit | `git rm -r --cached node_modules` lalu commit ulang |
| File > 100 MB ditolak | Tidak terjadi di repo ini (total sekitar 18 MB) |

## 6. Sebelum mengumpulkan
- [ ] Ganti kata sandi akun demo dan `JWT_SECRET` di server produksi (jangan di repo).
- [ ] Tambahkan tautan aplikasi yang sudah di-deploy dan tautan paper di `README.md`.
- [ ] Ubah repo ke **Public** bila diminta program.
